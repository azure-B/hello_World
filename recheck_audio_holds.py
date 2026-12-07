"""Recheck only v1 holds; preserve the original reference distribution/cutoffs."""
from pathlib import Path
import collections
import hashlib
import json
import shutil

import numpy as np
import classify_audio_local as model
from classify_audio_relative import reference_rank

ROOT = Path(__file__).resolve().parent
OUT = ROOT / "audio_relative_v2"
REASONS = {
    "too_short_under_5s": "5초 미만으로 지속성 판단에 필요한 길이 부족",
    "event_dominated": "박수·환호·음악·고함·바람 등의 모델 점수가 군중음보다 우세한 프레임이 절반 이상",
    "label_changes_with_minus_6db": "신호 진폭을 절반으로 줄이면 상대 등급이 달라짐",
    "within_3_points_of_boundary": "상대 점수가 등급 경계에서 3점 이내",
}


def main():
    if OUT.exists():
        raise SystemExit("Refusing to overwrite output")
    initial = json.loads((ROOT / "audio_relative_v1/classification.json").read_text(encoding="utf-8"))
    config = json.loads((ROOT / "audio_relative_v1/summary.json").read_text(encoding="utf-8"))
    reference = [r for r in initial if r["relative_score"] is not None]
    crowd_ref = np.array([r["crowd_score"] for r in reference])
    overlap_ref = np.array([r["overlap_score"] for r in reference])
    cuts = np.array(config["score_boundaries_0_100"])
    assert len(reference) == 192
    OUT.mkdir()
    (OUT / "recheck_cache").mkdir()
    for name in ("0", "1", "2", "hold"):
        (OUT / name).mkdir()
    yam = model.session(ROOT / "audio_models/yamnet.onnx")
    rng = np.random.default_rng(20261104)
    reviews = []
    updated = []
    for original in initial:
        row = dict(original)
        if original["label"] is None:
            record = {"id": original["id"], "source": original["source"],
                      "filename": Path(original["source"]).name,
                      "duration_seconds": original["duration_seconds"],
                      "initial_reasons": original["hold_reasons"],
                      "initial_reasons_ko": [REASONS[x] for x in original["hold_reasons"]],
                      "initial_score": original["relative_score"],
                      "event_dominated_fraction": original["event_dominated_fraction"],
                      "promoted_label": None, "human_verified": False}
            if any(x in original["hold_reasons"] for x in ("too_short_under_5s", "event_dominated")):
                record["review_result"] = "length_or_interference_still_unresolved"
                record["review_result_ko"] = "길이·방해음 문제를 해소할 추가 자료가 없어 보류 유지"
            else:
                source = ROOT / original["source"]
                assert model.sha(source) == original["source_sha256"]
                audio = model.load_audio(source)
                with np.load(ROOT / "audio_model_v1/cache" / (original["id"] + ".npz")) as cache:
                    times = cache["tag_times"].copy()
                    base_tags = cache["tags"].copy()
                    half_tags = cache["attenuated_tags"].copy()
                    ot = cache["overlap_times"].copy()
                    os = cache["overlap_scores"][:, 1].copy()
                new_variants = []
                for gain in (10 ** (-1.5 / 20), 10 ** (-3 / 20)):
                    tt, tags = model.tag_scores(yam, audio, gain)
                    assert np.array_equal(tt, times)
                    new_variants.append(tags)
                variant_tags = [base_tags, *new_variants, half_tags]
                crowds = np.array([t[:, [63, 64, 65]].max(axis=1) for t in variant_tags])
                ranks = reference_rank(crowds.mean(axis=1), crowd_ref)
                overlap_rank = float(reference_rank(original["overlap_score"], overlap_ref))
                scores = (ranks + overlap_rank) * 50
                labels = np.searchsorted(cuts, scores, side="right")
                # Circular moving-block bootstrap, ~1.92 sec blocks. It tests
                # temporal stability conditional on this recording/reference,
                # not real-world prediction accuracy or a calibrated confidence.
                overlap_per_patch = []
                for t in times:
                    m = (ot >= t - .24) & (ot < t + .24)
                    overlap_per_patch.append(float(os[m].mean()) if m.any() else float(np.interp(t, ot, os)))
                overlap_per_patch = np.array(overlap_per_patch)
                n = len(times)
                nblocks = int(np.ceil(n / 4))
                starts = rng.integers(0, n, size=(2000, nblocks))
                indices = ((starts[:, :, None] + np.arange(4)) % n).reshape(2000, -1)[:, :n]
                overlap_boot = original["overlap_score"] + overlap_per_patch[indices].mean(axis=1) - overlap_per_patch.mean()
                overlap_boot = np.clip(overlap_boot, 0, 1)
                crowd_boot = crowds[:, indices].mean(axis=-1)
                score_boot = (reference_rank(crowd_boot, crowd_ref) + reference_rank(overlap_boot, overlap_ref)[None]) * 50
                label_boot = np.searchsorted(cuts, score_boot, side="right")
                stable_fraction = float(np.mean(np.all(label_boot == labels[0], axis=0)))
                intervals = np.percentile(score_boot, [2.5, 97.5], axis=1).T.tolist()
                record.update(gains_db=[0., -1.5, -3., -6.020599913279624],
                              scores=scores.tolist(), gain_labels=labels.tolist(),
                              temporal_stability_fraction=stable_fraction,
                              bootstrap_score_intervals=intervals,
                              bootstrap_repetitions=2000, bootstrap_block_frames=4)
                gain_stable = len(set(labels.tolist())) == 1
                if gain_stable and stable_fraction >= .95:
                    label = int(labels[0])
                    row["label"] = label
                    row["status"] = "relative_auto_provisional_rechecked"
                    row["hold_reasons"] = []
                    row["recheck_basis"] = "four_gain_conditions_and_temporal_block_bootstrap"
                    record["promoted_label"] = label
                    record["review_result"] = "promoted_after_additional_checks"
                    record["review_result_ko"] = f"4가지 음량 조건의 등급이 일치하고 시간 변동 안정성 검사를 통과하여 {label}로 임시 분류"
                else:
                    record["review_result"] = "gain_instability" if not gain_stable else "temporal_instability"
                    record["review_result_ko"] = "추가 음량 조건에서도 등급이 달라져 보류 유지" if not gain_stable else "구간별 변동을 반영하면 경계를 넘는 경우가 있어 보류 유지"
                np.savez_compressed(OUT / "recheck_cache" / (original["id"] + ".npz"),
                                    tags_minus_1_5db=new_variants[0], tags_minus_3db=new_variants[1],
                                    score_boot=score_boot, gain_scores=scores)
                print(original["id"], record["review_result"], round(stable_fraction, 3), flush=True)
            reviews.append(record)
        row["initial_v1_label"] = original["label"]
        target = "hold" if row["label"] is None else str(row["label"])
        dest = OUT / target / (row["id"] + "__" + Path(row["source"]).name)
        shutil.copy2(ROOT / row["source"], dest)
        assert model.sha(dest) == row["source_sha256"] == model.sha(ROOT / row["source"])
        row["output"] = str(dest.relative_to(OUT)).replace("\\", "/")
        updated.append(row)
    counts = {k: sum(("hold" if r["label"] is None else str(r["label"])) == k for r in updated)
              for k in ("0", "1", "2", "hold")}
    summary = {"initial_counts": config["counts"], "new_counts": counts,
               "initial_hold_files": len(reviews),
               "additional_model_tests": sum("gain_labels" in r for r in reviews),
               "promoted_counts": {str(k): sum(r["promoted_label"] == k for r in reviews) for k in range(3)},
               "initial_reason_counts_nonexclusive": config["hold_reasons_nonexclusive"],
               "review_outcomes": dict(collections.Counter(r["review_result"] for r in reviews)),
               "reference_distribution_and_boundaries_changed": False,
               "score_boundaries_0_100": cuts.tolist(),
               "human_verified": False, "original_hashes_unchanged": True,
               "warning": "Bootstrap stability is conditional on this recording and fixed reference; it is not model accuracy or a real crowd-density confidence interval.",
               "model_provenance": config["model_provenance"]}
    for name, content in (("classification.json", updated), ("held_121_review.json", reviews), ("summary.json", summary)):
        (OUT / name).write_text(json.dumps(content, ensure_ascii=False, indent=2), encoding="utf-8")
    assert len(reviews) == 121
    assert sum(counts.values()) == 269
    assert all(a["label"] == b["label"] for a, b in zip(initial, updated) if a["label"] is not None)
    assert all(len(list((OUT / k).glob("*.wav"))) == n for k, n in counts.items())
    print(json.dumps(summary, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
