"""Prepare blind audio annotation segments; never infer labels from old folders or volume."""
from pathlib import Path
import hashlib
import json
import wave
from datetime import datetime, timezone


ROOT = Path(__file__).resolve().parent
SOURCE = ROOT / "others" / "crowd-audio"
OUTPUT = ROOT / "audio_review_v1"


def digest(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def main():
    if OUTPUT.exists():
        raise SystemExit(f"Output already exists; refusing to overwrite: {OUTPUT}")
    sources = sorted(SOURCE.rglob("*.wav"))
    if not sources:
        raise SystemExit("No source WAV files found")
    before = {str(p.relative_to(ROOT)): digest(p) for p in sources}
    OUTPUT.mkdir()
    for name in ("0", "1", "2", "hold"):
        (OUTPUT / name).mkdir()
    records = []
    total_source_frames = total_output_frames = 0
    for file_index, source in enumerate(sources, 1):
        with wave.open(str(source), "rb") as reader:
            params = reader.getparams()
            frames = reader.getnframes()
            rate = reader.getframerate()
            total_source_frames += frames
            step = rate * 5
            for segment_index, start in enumerate(range(0, frames, step), 1):
                count = min(step, frames - start)
                content = reader.readframes(count)
                expected = count * params.nchannels * params.sampwidth
                if len(content) != expected:
                    raise ValueError(f"Truncated source: {source}")
                segment_id = f"audio_{file_index:03d}_{segment_index:02d}"
                relative_output = f"hold/{segment_id}.wav"
                with wave.open(str(OUTPUT / relative_output), "wb") as writer:
                    writer.setparams(params)
                    writer.writeframes(content)
                with wave.open(str(OUTPUT / relative_output), "rb") as check:
                    assert check.getnframes() == count
                    assert check.readframes(count) == content
                total_output_frames += count
                records.append({
                    "id": segment_id,
                    "audio": relative_output,
                    "source": str(source.relative_to(ROOT)),
                    "source_sha256": before[str(source.relative_to(ROOT))],
                    "start_frame": start,
                    "end_frame_exclusive": start + count,
                    "sample_rate": rate,
                    "start_seconds": start / rate,
                    "duration_seconds": count / rate,
                    "label": None,
                    "status": "hold",
                    "reason": "needs_listening" if count == step else (
                        "source_shorter_than_5s" if start == 0 else "tail_shorter_than_5s"
                    ),
                })
    after = {str(p.relative_to(ROOT)): digest(p) for p in sources}
    assert before == after, "Source files changed"
    assert total_source_frames == total_output_frames, "Frames were dropped or duplicated"
    summary = {
        "created_utc": datetime.now(timezone.utc).isoformat(),
        "rule_version": "audio_proxy_v1",
        "source_files": len(sources),
        "segments": len(records),
        "full_5s_segments": sum(r["reason"] == "needs_listening" for r in records),
        "short_source_segments": sum(r["reason"] == "source_shorter_than_5s" for r in records),
        "short_tail_segments": sum(r["reason"] == "tail_shorter_than_5s" for r in records),
        "confirmed_labels": {"0": 0, "1": 0, "2": 0},
        "hold_segments": len(records),
        "original_hashes_unchanged": True,
        "pcm_frames_preserved": True,
        "note": "No auditory review or automatic crowd/overlap inference has been performed.",
    }
    (OUTPUT / "manifest.json").write_text(json.dumps({"summary": summary, "records": records}, ensure_ascii=False, indent=2), encoding="utf-8")
    (OUTPUT / "source_hashes.json").write_text(json.dumps(before, ensure_ascii=False, indent=2), encoding="utf-8")
    # Only anonymous IDs are passed to the reviewer: existing folder labels stay hidden.
    blind = [{k: r[k] for k in ("id", "audio", "duration_seconds", "reason")} for r in records]
    template = (ROOT / "audio_review_template.html").read_text(encoding="utf-8")
    (OUTPUT / "review.html").write_text(template.replace("__SEGMENTS__", json.dumps(blind, ensure_ascii=False)), encoding="utf-8")
    (OUTPUT / "안내.txt").write_text(
        "음성 기준 v1 검토 준비 결과\n\n"
        "원본 others/crowd-audio는 변경하지 않았습니다. SHA-256으로 검증했습니다.\n"
        "0/1/2 폴더는 아직 비어 있습니다. 실제 청취를 하지 않았으므로 확정 분류가 아닙니다.\n"
        "hold 폴더에는 원본 PCM을 그대로 잘라낸 모든 구간이 있습니다.\n"
        "5초 미만 원본과 5초 미만 잔여 구간은 기준 적용 대상에서 보류합니다.\n"
        "review.html을 브라우저에서 열면 기존 라벨을 숨긴 채 검토할 수 있습니다.\n"
        "군중음이 1초의 절반 이상 들리면 해당 칸에 표시합니다.\n"
        "여러 말소리가 겹쳐 개별 대화 추적이 어려우면 강한 겹침에도 표시합니다.\n"
        "군중음 0~1칸: 0 / 강한 겹침 3칸 이상: 2 / 그 외: 1.\n"
        "음악·방송·환호 등으로 판단이 불가능하면 보류합니다.\n"
        "검토 화면은 파일을 이동하지 않으며, 내보내기로 판정 JSON을 저장합니다.\n"
        "판정은 브라우저 임시 저장에 의존하지 않으므로 닫기 전에 내보내세요.\n"
        "팀원은 각자 별도로 검토하고, 내보낸 결과의 불일치를 대조하세요.\n\n"
        + json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(summary, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
