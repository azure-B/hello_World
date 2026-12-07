"""Local model-assisted weak annotation. Scores are not calibrated confidence.

Requires audio_models/packages/onnxruntime and the documented downloaded models.
Never uses filenames/old labels to infer a class. Never edits original WAV files.
"""
from pathlib import Path
import argparse
import collections
import csv
import hashlib
import json
import math
import shutil
import sys
import time
import wave

ROOT = Path(__file__).resolve().parent
MODELS = ROOT / "audio_models"
sys.path.insert(0, str(MODELS / "packages"))
import numpy as np
import onnxruntime as ort
from scipy.signal import resample_poly


def sha(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def load_audio(path):
    with wave.open(str(path), "rb") as reader:
        if reader.getsampwidth() != 2:
            raise ValueError("Expected PCM16")
        rate = reader.getframerate()
        audio = np.frombuffer(reader.readframes(reader.getnframes()), "<i2")
        stereo = audio.reshape(-1, reader.getnchannels()).astype(np.float32) / 32768
    mono = stereo.mean(axis=1)
    # Preserve the stronger channel if opposite-phase stereo would cancel speech.
    if np.mean(mono ** 2) < .1 * np.mean(stereo ** 2):
        mono = stereo[:, np.argmax(np.mean(stereo ** 2, axis=0))]
    divisor = math.gcd(rate, 16000)
    return resample_poly(mono, 16000 // divisor, rate // divisor).astype(np.float32)


def session(path):
    opts = ort.SessionOptions()
    opts.intra_op_num_threads = 2
    opts.inter_op_num_threads = 1
    return ort.InferenceSession(str(path), sess_options=opts, providers=["CPUExecutionProvider"])


def overlap_scores(model, audio):
    # Ten-second model contexts with 50% overlap. Average invariant overlap
    # probabilities, not permutation-dependent local speaker identities.
    size, hop = 160000, 80000
    starts = list(range(0, max(1, len(audio) - size + 1), hop))
    last = max(0, len(audio) - size)
    if starts[-1] != last:
        starts.append(last)
    grid = (np.arange(int(np.ceil(len(audio) / 160))) + .5) * .01
    sums = np.zeros((len(grid), 2))
    weights = np.zeros(len(grid))
    for start in starts:
        chunk = audio[start:start + size]
        chunk = np.pad(chunk, (0, size - len(chunk)))
        logits = model.run(None, {"x": chunk[None, None].astype(np.float32)})[0][0]
        probs = np.exp(logits - np.max(logits, axis=-1, keepdims=True))
        probs /= probs.sum(axis=-1, keepdims=True)
        centers = start / 16000 + (np.arange(len(probs)) * 270 + 991 / 2) / 16000
        speech = 1 - probs[:, 0]
        overlap = probs[:, 4:7].sum(axis=-1)
        valid = (grid >= start / 16000) & (grid < (start + size) / 16000)
        local_weight = np.interp(grid[valid], centers, np.hamming(len(probs)))
        for col, values in enumerate((speech, overlap)):
            sums[valid, col] += np.interp(grid[valid], centers, values) * local_weight
        weights[valid] += local_weight
    return grid, sums / np.maximum(weights[:, None], 1e-12)


def tag_scores(model, audio, gain):
    scores = model.run(["output_0"], {"waveform": (audio * gain).astype(np.float32)})[0]
    # YAMNet patch = .96 sec, hop = .48 sec. Ignore padded centers past EOF.
    centers = np.arange(len(scores)) * .48 + .48
    valid = centers < len(audio) / 16000
    if not valid.any():
        valid[0] = True
    return centers[valid], scores[valid]


def bin_metrics(start, tag_times, tags, seg_times, segmentation):
    bins = []
    for second in range(5):
        a, b = start + second, start + second + 1
        tm = (tag_times >= a) & (tag_times < b)
        sm = (seg_times >= a) & (seg_times < b)
        if not tm.any() or not sm.any():
            raise ValueError("Missing temporal model coverage")
        means = tags[tm].mean(axis=0)
        # Chatter/crowd/hubbub are not equivalent to single-speaker speech.
        bins.append({
            "crowd_score": float(np.max(means[[63, 64, 65]])),
            "babble_score": float(means[65]),
            "speech_score": float(means[0]),
            "silence_score": float(means[494]),
            "interference_score": float(np.max(means[[6, 61, 62, 132, 279]])),
            "overlap_fraction_050": float(np.mean(segmentation[sm, 1] >= .50)),
            "overlap_fraction_065": float(np.mean(segmentation[sm, 1] >= .65)),
            "overlap_fraction_080": float(np.mean(segmentation[sm, 1] >= .80)),
            "overlap_mean": float(np.mean(segmentation[sm, 1])),
            "speech_fraction_065": float(np.mean(segmentation[sm, 0] >= .65)),
        })
    return bins


def decide(bins, crowd_threshold=.30, overlap_threshold="065"):
    # Model-assisted proxy for the agreed listening rule, not human verification.
    crowd = [b["crowd_score"] >= crowd_threshold for b in bins]
    dense = [c and b["overlap_fraction_" + overlap_threshold] >= .5
             for c, b in zip(crowd, bins)]
    if sum(crowd) <= 1:
        return 0
    if sum(dense) >= 3:
        return 2
    return 1


def conservative_decision(variants):
    # A weak-label gate: agreement under +/- .1 crowd threshold, overlap-score
    # thresholds .5/.65/.8, and a -6dB gain perturbation. This is a stability
    # check, NOT an accuracy estimate or a calibrated probability.
    labels = {decide(bins, c, o) for bins in variants
              for c in (.20, .30, .40) for o in ("050", "065", "080")}
    nominal = decide(variants[0])
    if any(b["interference_score"] >= .30 for bins in variants for b in bins):
        return None, "music_shout_cheering_applause_or_wind", nominal
    if len(labels) != 1:
        return None, "threshold_or_gain_instability", nominal
    if nominal == 0:
        # Lack of model detections cannot by itself prove a quiet crowd.
        if max(b["crowd_score"] for bins in variants for b in bins) >= .15:
            return None, "weak_or_intermittent_crowd_evidence", nominal
        if max(b["overlap_mean"] for bins in variants for b in bins) >= .20:
            return None, "crowd_and_overlap_models_disagree", nominal
        # Require positive evidence of a quiet/single-speaker scene, instead
        # of turning every unrecognized or out-of-domain sound into class 0.
        if min(sum(b["silence_score"] >= .5 or
                   (b["speech_score"] >= .5 and b["speech_fraction_065"] >= .5)
                   for b in bins) for bins in variants) < 4:
            return None, "no_positive_quiet_or_single_speaker_evidence", nominal
    elif nominal == 1:
        if min(sum(b["crowd_score"] >= .40 for b in bins) for bins in variants) < 2:
            return None, "insufficient_positive_crowd_evidence", nominal
    return nominal, "model_agreement_unverified", nominal


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--limit", type=int, default=0)
    args = parser.parse_args()
    output = ROOT / ("audio_model_pilot" if args.limit else "audio_model_v1")
    if output.exists():
        raise SystemExit(f"Refusing to overwrite {output}")
    output.mkdir()
    (output / "cache").mkdir()
    for sub in ("segments", "files"):
        for label in ("0", "1", "2", "hold"):
            (output / sub / label).mkdir(parents=True)
    manifest = json.loads((ROOT / "audio_review_v1/manifest.json").read_text(encoding="utf-8"))
    expected_hashes = json.loads((ROOT / "audio_review_v1/source_hashes.json").read_text(encoding="utf-8"))
    grouped = collections.defaultdict(list)
    for row in manifest["records"]:
        grouped[row["source"]].append(row)
    sources = list(grouped)
    if args.limit:
        # Pilot spans the source collection, without using old labels as answers.
        sources = sources[::max(1, len(sources) // args.limit)][:args.limit]
    yam = session(MODELS / "yamnet.onnx")
    osd = session(MODELS / "sherpa-onnx-pyannote-segmentation-3-0/model.onnx")
    names = [r["display_name"] for r in csv.DictReader((MODELS / "yamnet_class_map.csv").open(encoding="utf-8"))]
    provenance = json.loads((MODELS / "download_provenance.json").read_text(encoding="utf-8"))
    provenance["weights_sha256"] = {str(p.relative_to(MODELS)): sha(p) for p in (
        MODELS / "yamnet.onnx", MODELS / "sherpa-onnx-pyannote-segmentation-3-0/model.onnx")}
    results, file_results = [], []
    begin = time.time()
    for i, source in enumerate(sources, 1):
        path = ROOT / source
        if sha(path) != expected_hashes[source]:
            raise ValueError(f"Source changed: {source}")
        audio = load_audio(path)
        st, scores = overlap_scores(osd, audio)
        tt, tags = tag_scores(yam, audio, 1.)
        tt2, tags2 = tag_scores(yam, audio, .5)
        rows = []
        for record in grouped[source]:
            row = dict(record)
            row["human_verified"] = False
            row["old_label_used_for_inference"] = False
            row["model_rule_version"] = "model_proxy_v1"
            row["candidate_label"] = None
            if record["reason"] == "needs_listening":
                bins = bin_metrics(record["start_seconds"], tt, tags, st, scores)
                bins2 = bin_metrics(record["start_seconds"], tt2, tags2, st, scores)
                label, reason, candidate = conservative_decision([bins, bins2])
                row.update(label=label, reason=reason, candidate_label=candidate,
                           bins=bins, attenuated_bins=bins2,
                           status="auto_provisional" if label is not None else "hold")
                mask = (tt >= record["start_seconds"]) & (tt < record["start_seconds"] + 5)
                means = tags[mask].mean(axis=0)
                row["top_events"] = [{"name": names[k], "score": float(means[k])}
                                     for k in np.argsort(means)[-5:][::-1]]
            target = str(row["label"]) if row["label"] is not None else "hold"
            dest = output / "segments" / target / f"{row['id']}.wav"
            shutil.copy2(ROOT / "audio_review_v1" / record["audio"], dest)
            row["audio"] = str(dest.relative_to(output)).replace("\\", "/")
            rows.append(row)
            results.append(row)
        full = [r for r in rows if r["duration_seconds"] == 5]
        accepted = [r["label"] for r in full if r["label"] is not None]
        # Only assign a whole file when every full window agrees. Short tails
        # remain unanalyzed and are explicitly recorded, so file labels stay weak.
        file_label = accepted[0] if full and len(accepted) == len(full) and len(set(accepted)) == 1 else None
        file_reason = "all_full_windows_agree_unverified" if file_label is not None else (
            "source_shorter_than_5s" if not full else "mixed_or_uncertain_windows")
        file_id = rows[0]["id"].rsplit("_", 1)[0]
        target = str(file_label) if file_label is not None else "hold"
        dest = output / "files" / target / (file_id + ".wav")
        shutil.copy2(path, dest)
        assert sha(dest) == expected_hashes[source]
        fr = {"id": file_id, "source": source, "label": file_label,
              "status": "auto_provisional" if file_label is not None else "hold",
              "reason": file_reason, "human_verified": False,
              "audio": str(dest.relative_to(output)).replace("\\", "/"),
              "source_sha256": expected_hashes[source], "duration_seconds": sum(r["duration_seconds"] for r in rows),
              "analyzed_seconds": len(full) * 5, "segment_labels": [r["label"] for r in full]}
        file_results.append(fr)
        np.savez_compressed(output / "cache" / f"{file_id}.npz", tag_times=tt,
                            tags=tags, attenuated_tags=tags2, overlap_times=st, overlap_scores=scores)
        # Save incremental progress for auditability and recovery.
        (output / "segments.json").write_text(json.dumps(results, ensure_ascii=False, indent=2), encoding="utf-8")
        (output / "files.json").write_text(json.dumps(file_results, ensure_ascii=False, indent=2), encoding="utf-8")
        print(f"{i}/{len(sources)} elapsed={time.time()-begin:.1f}s segment_counts="
              + str(dict(collections.Counter(str(r['label']) for r in results))), flush=True)
    assert all(sha(ROOT / source) == expected_hashes[source] for source in sources)
    summary = {"source_files": len(sources), "segments": len(results),
               "file_labels": dict(collections.Counter("hold" if r["label"] is None else str(r["label"]) for r in file_results)),
               "segment_labels": dict(collections.Counter("hold" if r["label"] is None else str(r["label"]) for r in results)),
               "hold_reasons": dict(collections.Counter(r["reason"] for r in results if r["label"] is None)),
               "original_hashes_unchanged": True, "all_labels_human_verified": False,
               "elapsed_seconds": round(time.time()-begin, 1), "provenance": provenance,
               "warning": "Automatic weak labels; OSD detects simultaneous speech, not crowd density or intelligibility. Accuracy is not measured."}
    (output / "summary.json").write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(summary, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
