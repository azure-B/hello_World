"""Relative, provisional whole-file crowd labels from cached acoustic models.

Not calibrated to people counts. Original directory names and RMS are not used
as input features. The original WAV files are never modified.
"""
from pathlib import Path
import collections
import hashlib
import json
import shutil

import numpy as np
from scipy.stats import rankdata

ROOT = Path(__file__).resolve().parent
OUTPUT = ROOT / "audio_relative_v1"


def digest(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def reference_rank(values, reference):
    reference = np.sort(reference)
    left = np.searchsorted(reference, values, side="left")
    right = np.searchsorted(reference, values, side="right")
    return np.clip(((left + right) / 2 - .5) / (len(reference) - 1), 0, 1)


def partition_three(values):
    """Globally optimal three contiguous 1-D least-squares clusters."""
    values = np.asarray(values, dtype=float)
    ordered = np.sort(values)
    n = len(ordered)
    if len(np.unique(ordered)) < 3:
        raise ValueError("Three distinct score groups cannot be established")
    sums = np.r_[0., ordered.cumsum()]
    squares = np.r_[0., (ordered * ordered).cumsum()]
    dp = np.full((4, n + 1), np.inf)
    prev = np.full((4, n + 1), -1, dtype=int)
    dp[0, 0] = 0
    for k in range(1, 4):
        for end in range(k, n + 1):
            starts = np.arange(k - 1, end)
            error = squares[end] - squares[starts] - (sums[end] - sums[starts]) ** 2 / (end - starts)
            costs = dp[k - 1, starts] + error
            best = int(np.argmin(costs))
            dp[k, end] = costs[best]
            prev[k, end] = starts[best]
    groups = []
    end = n
    for k in range(3, 0, -1):
        start = prev[k, end]
        groups.append(ordered[start:end])
        end = start
    groups.reverse()
    centers = np.array([g.mean() for g in groups])
    boundaries = (centers[:-1] + centers[1:]) / 2
    labels = np.searchsorted(boundaries, values, side="right")
    if len(np.unique(labels)) != 3:
        raise ValueError("Degenerate clusters")
    return boundaries, centers, labels


def main():
    # Independent check of the ordering and clustering boundary logic.
    cuts, _, labels = partition_three([0, .01, .49, .51, .99, 1.])
    assert labels.tolist() == [0, 0, 1, 1, 2, 2]
    assert np.allclose(reference_rank([0, 1, 2], [0, 1, 2]), [0, .5, 1])
    if OUTPUT.exists():
        raise SystemExit(f"Refusing to overwrite: {OUTPUT}")
    files = json.loads((ROOT / "audio_model_v1/files.json").read_text(encoding="utf-8"))
    expected = json.loads((ROOT / "audio_review_v1/source_hashes.json").read_text(encoding="utf-8"))
    originals = {str(p.relative_to(ROOT)) for p in (ROOT / "others/crowd-audio").rglob("*.wav")}
    assert originals == set(expected) == {f["source"] for f in files}
    rows = []
    for source in files:
        path = ROOT / source["source"]
        assert digest(path) == expected[source["source"]]
        with np.load(ROOT / "audio_model_v1/cache" / (source["id"] + ".npz")) as cached:
            crowd = cached["tags"][:, [63, 64, 65]].max(axis=1)
            attenuated_crowd = cached["attenuated_tags"][:, [63, 64, 65]].max(axis=1)
            events = cached["tags"][:, [6, 61, 62, 132, 279]].max(axis=1)
            event_fraction = float(np.mean((events >= .30) & (events > crowd)))
            overlap = float(cached["overlap_scores"][:, 1].mean())
        reasons = []
        if source["duration_seconds"] < 5:
            reasons.append("too_short_under_5s")
        if event_fraction >= .5:
            reasons.append("event_dominated")
        rows.append({"id": source["id"], "source": source["source"],
                     "source_sha256": expected[source["source"]],
                     "duration_seconds": source["duration_seconds"],
                     "crowd_score": float(crowd.mean()),
                     "crowd_score_minus_6db": float(attenuated_crowd.mean()),
                     "overlap_score": overlap,
                     "event_dominated_fraction": event_fraction,
                     "relative_score": None, "relative_candidate": None,
                     "label": None, "hold_reasons": reasons,
                     "human_verified": False})
    usable = [r for r in rows if not r["hold_reasons"]]
    crowd_ref = np.array([r["crowd_score"] for r in usable])
    overlap_ref = np.array([r["overlap_score"] for r in usable])
    # Percentile ranks make the two different models' score scales comparable.
    # Equal weights are an explicit project convention, not a learned result.
    crowd_rank = (rankdata(crowd_ref) - 1) / (len(usable) - 1)
    overlap_rank = (rankdata(overlap_ref) - 1) / (len(usable) - 1)
    scores = (crowd_rank + overlap_rank) / 2
    boundaries, centers, candidates = partition_three(scores)
    attenuated_scores = (reference_rank([r["crowd_score_minus_6db"] for r in usable], crowd_ref) + overlap_rank) / 2
    attenuated_candidates = np.searchsorted(boundaries, attenuated_scores, side="right")
    for i, row in enumerate(usable):
        row["relative_score"] = float(scores[i] * 100)
        row["crowd_percentile"] = float(crowd_rank[i] * 100)
        row["overlap_percentile"] = float(overlap_rank[i] * 100)
        row["relative_score_minus_6db"] = float(attenuated_scores[i] * 100)
        row["relative_candidate"] = int(candidates[i])
        row["candidate_minus_6db"] = int(attenuated_candidates[i])
        if candidates[i] != attenuated_candidates[i]:
            row["hold_reasons"].append("label_changes_with_minus_6db")
        # A 3-point guard band avoids presenting the fitted cutoffs as precise.
        if np.min(np.abs(boundaries - scores[i])) <= .03:
            row["hold_reasons"].append("within_3_points_of_boundary")
        if not row["hold_reasons"]:
            row["label"] = int(candidates[i])
    OUTPUT.mkdir()
    for name in ("0", "1", "2", "hold"):
        (OUTPUT / name).mkdir()
    for row in rows:
        target = "hold" if row["label"] is None else str(row["label"])
        name = row["id"] + "__" + Path(row["source"]).name
        dest = OUTPUT / target / name
        shutil.copy2(ROOT / row["source"], dest)
        assert digest(dest) == row["source_sha256"]
        row["output"] = str(dest.relative_to(OUTPUT)).replace("\\", "/")
        row["status"] = "hold" if row["label"] is None else "relative_auto_provisional"
    counts = {k: sum(("hold" if r["label"] is None else str(r["label"])) == k for r in rows)
              for k in ("0", "1", "2", "hold")}
    summary = {"source_files": len(rows), "counts": counts,
               "eligible_for_relative_reference": len(usable),
               "score_boundaries_0_100": (boundaries * 100).tolist(),
               "cluster_centers_0_100": (centers * 100).tolist(),
               "hold_reasons_nonexclusive": dict(collections.Counter(reason for r in rows for reason in r["hold_reasons"])),
               "human_verified": False, "original_hashes_unchanged": True,
               "labels_are_relative_to_this_collection": True,
               "definition": "mean of crowd-score percentile and overlap-score percentile; three optimal 1-D least-squares groups; event, duration, gain and boundary guards",
               "not_used": ["RMS", "old_label_folders", "timetable", "EfficientAT short-window results"],
               "model_provenance": json.loads((ROOT / "audio_model_v1/summary.json").read_text(encoding="utf-8"))["provenance"]}
    (OUTPUT / "summary.json").write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")
    (OUTPUT / "classification.json").write_text(json.dumps(rows, ensure_ascii=False, indent=2), encoding="utf-8")
    anchors = {}
    for label in range(3):
        group = sorted((r for r in rows if r["label"] == label),
                       key=lambda r: abs(r["relative_score"] - centers[label] * 100))
        anchors[str(label)] = [{"file": r["output"], "relative_score": r["relative_score"]}
                               for r in group[:3]]
    (OUTPUT / "reference_candidates.json").write_text(json.dumps(anchors, ensure_ascii=False, indent=2), encoding="utf-8")
    reason_names = {"too_short_under_5s": "5초 미만", "event_dominated": "박수·환호·음악·고함·바람 등 이벤트 우세",
                    "label_changes_with_minus_6db": "음량을 절반으로 줄이면 모델 상대 등급이 바뀜",
                    "within_3_points_of_boundary": "경계점에서 3점 이내"}
    lines = ["음성파일 상대 혼잡도 재분류 v1", "", f"원본 {len(rows)}개 (조각 수가 아닌 원본 파일 수)",
             *(f"{k}: {v}개" for k, v in counts.items()), "",
             "0=현재 자료 안에서 상대적으로 낮음 / 1=중간 / 2=높음", "",
             "자동 추정 임시 라벨입니다. 사람의 청취 또는 실제 인원수로 검증하지 않았습니다.",
             "기존 청취 기준의 확정 라벨과 구분하여, 사용자가 요청한 자료 내 상대 분류를 수행했습니다.",
             "군중음 모델 점수와 동시 발화 모델 점수를 각각 백분위 순위로 환산하고 1:1 평균했습니다.",
             "192개 등 고정 인원수가 아닌, 길이·방해음 조건을 통과한 참조 집합에서 경계를 계산했습니다.",
             "점수가 가까운 파일끼리 세 그룹을 만들며, 개수를 똑같이 맞추지 않았습니다.",
             f"이번 참조 집합: {len(usable)}개. 상대 점수 경계: {boundaries[0]*100:.4f}, {boundaries[1]*100:.4f}.",
             "임계값, 같은 가중치, 3점 보류 폭은 프로젝트의 임시 운영 설정이며 정확도가 검증된 값이 아닙니다.",
             "보류 조건: 5초 미만, 절반 이상 시간에서 이벤트 우세, -6dB에 따른 등급 변화, 경계 ±3점.",
             "원본의 전체 시간(짧은 꼬리 구간 포함)에 대한 캐시 분석값을 사용했습니다.",
             "RMS·기존 폴더 라벨·시간표 정보·실패한 EfficientAT 1초 결과는 점수 계산에 사용하지 않았습니다.",
             "원본과 결과 복사본의 SHA-256 일치를 검증했습니다.",
             "새 파일이 추가되면 참조 분포가 달라지므로 이 점수는 다른 자료나 실제 인원과 직접 비교할 수 없습니다.",
             "reference_candidates.json은 각 그룹 중심에 가까운 검토 후보이며, 청취로 확정한 기준 음원이 아닙니다.", "", "파일별 결과"]
    for target in ("0", "1", "2", "hold"):
        lines.extend(["", "[" + target + "]"])
        for r in rows:
            if ("hold" if r["label"] is None else str(r["label"])) != target:
                continue
            score = "미산출" if r["relative_score"] is None else f"{r['relative_score']:.2f}"
            reason = "; ".join(reason_names[x] for x in r["hold_reasons"])
            lines.append(f"{r['output']} | 상대점수 {score}" + (" | " + reason if reason else ""))
    (OUTPUT / "분류결과와_기준.txt").write_text("\n".join(lines), encoding="utf-8")
    assert sum(counts.values()) == len(rows) == len(originals)
    assert all(len(list((OUTPUT / k).glob("*.wav"))) == n for k, n in counts.items())
    assert all(digest(ROOT / name) == value for name, value in expected.items())
    print(json.dumps(summary, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
