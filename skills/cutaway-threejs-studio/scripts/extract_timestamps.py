#!/usr/bin/env python3
"""Generic word-level timestamp extractor using ffmpeg PCM decode + faster-whisper."""

from __future__ import annotations

import argparse
import json
import subprocess
from pathlib import Path

import numpy as np
from faster_whisper import WhisperModel


def probe_audio(path: Path) -> dict:
    cmd = [
        "ffprobe",
        "-v", "error",
        "-show_format",
        "-show_streams",
        "-of", "json",
        str(path),
    ]
    res = subprocess.run(cmd, check=True, capture_output=True, text=True)
    data = json.loads(res.stdout)
    stream = next((s for s in data.get("streams", []) if s.get("codec_type") == "audio"), {})
    fmt = data.get("format", {})
    duration = float(fmt.get("duration") or stream.get("duration") or 0.0)
    return {
        "duration": round(duration, 6),
        "format": fmt.get("format_name", "unknown"),
        "codec": stream.get("codec_name", "unknown"),
        "sampleRate": int(stream.get("sample_rate", 0)),
        "channels": int(stream.get("channels", 0)),
        "file": path.name,
    }


def decode_audio_pcm16k(path: Path) -> np.ndarray:
    """Decode any audio format to 16kHz mono float32 PCM via ffmpeg (avoids PyAV bugs)."""
    cmd = [
        "ffmpeg", "-v", "error",
        "-i", str(path),
        "-f", "f32le",
        "-acodec", "pcm_f32le",
        "-ac", "1",
        "-ar", "16000",
        "-",
    ]
    pcm_bytes = subprocess.run(cmd, check=True, capture_output=True).stdout
    return np.frombuffer(pcm_bytes, dtype=np.float32)


def find_keyword_time(segments: list[dict], keywords: list[str], fallback: float) -> float:
    for seg in segments:
        txt = seg["text"]
        for kw in keywords:
            if kw in txt:
                words = seg.get("words") or []
                acc = ""
                for w in words:
                    acc += w["word"]
                    if kw in acc:
                        return round(float(w["start"]), 3)
                return round(float(seg["start"]), 3)
    return round(fallback, 3)


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Extract word timestamps into src/timeline.json")
    parser.add_argument("--audio", required=True, help="Path to voiceover audio file (WAV/MP3/M4A)")
    parser.add_argument("--out", default="src/timeline.json", help="Output JSON path")
    parser.add_argument("--title", default="3D 剖面科普视频", help="Video title metadata")
    parser.add_argument("--model", default="medium", help="faster-whisper model size (default: medium)")
    parser.add_argument("--language", default="zh", help="Language code (default: zh)")
    parser.add_argument("--prompt", default="", help="Optional initial_prompt domain vocabulary")
    parser.add_argument(
        "--scene-keywords",
        nargs=4,
        metavar=("EARLY", "DEEP", "NEAR", "FINAL"),
        default=["关键", "表面", "注意", "所以"],
        help="Four anchor keywords to suggest initial boundaries for stages 2-5",
    )
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    audio_path = Path(args.audio).expanduser().resolve()
    out_path = Path(args.out).expanduser().resolve()

    if not audio_path.exists():
        raise FileNotFoundError(f"Audio file not found: {audio_path}")

    meta = probe_audio(audio_path)
    duration = meta["duration"]
    print(f"[audio] {meta}")

    model_name = args.model
    print(f"[whisper] Loading model={model_name}, compute_type=int8 ...")
    try:
        model = WhisperModel(model_name, device="cpu", compute_type="int8")
    except Exception as exc:
        if model_name != "small":
            print(f"[whisper] {model_name} failed ({exc}), falling back to small ...")
            model_name = "small"
            model = WhisperModel(model_name, device="cpu", compute_type="int8")
        else:
            raise

    print("[whisper] Decoding audio via ffmpeg to 16kHz mono float32 PCM ...")
    audio_np = decode_audio_pcm16k(audio_path)

    segments_gen, info = model.transcribe(
        audio_np,
        language=args.language,
        word_timestamps=True,
        vad_filter=True,
        initial_prompt=args.prompt or None,
    )

    segments: list[dict] = []
    words: list[dict] = []
    for seg in segments_gen:
        seg_words = []
        if seg.words:
            for w in seg.words:
                text = w.word.strip()
                if not text:
                    continue
                entry = {
                    "word": text,
                    "start": round(float(w.start), 3),
                    "end": round(float(w.end), 3),
                }
                seg_words.append(entry)
                words.append(entry)
        segments.append(
            {
                "start": round(float(seg.start), 3),
                "end": round(float(seg.end), 3),
                "text": seg.text.strip(),
                "words": seg_words,
            }
        )
        print(f"  [{seg.start:6.2f} -> {seg.end:6.2f}] {seg.text.strip()}")

    kw_early, kw_deep, kw_near, kw_final = args.scene_keywords
    t_early = find_keyword_time(segments, [kw_early], duration * 0.14)
    t_deep = find_keyword_time(segments, [kw_deep], duration * 0.30)
    t_near = find_keyword_time(segments, [kw_near], duration * 0.56)
    t_final = find_keyword_time(segments, [kw_final], duration * 0.82)

    timeline = {
        "title": args.title,
        "duration": duration,
        "audioMeta": meta,
        "asrModel": model_name,
        "language": info.language,
        "words": words,
        "segments": [{"start": s["start"], "end": s["end"], "text": s["text"]} for s in segments],
        "scenes": {
            "Start": {
                "label": "起始画面 · 悬念钩子",
                "start": 0.0,
                "end": t_early,
                "reference": "assets/reference_1.png",
            },
            "Early Middle": {
                "label": "前段画面 · 平滑剖开",
                "start": t_early,
                "end": t_deep,
                "reference": "assets/reference_2.png",
            },
            "Deep Middle": {
                "label": "中段核心 · 内部运作",
                "start": t_deep,
                "end": t_near,
                "reference": "assets/reference_3.png",
            },
            "Near-Ending": {
                "label": "接近结尾 · 关键高潮",
                "start": t_near,
                "end": t_final,
                "reference": "assets/reference_4.png",
            },
            "Final Ending": {
                "label": "最终结尾 · 全景收束",
                "start": t_final,
                "end": duration,
                "reference": "assets/reference_5.png",
            },
        },
    }

    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(timeline, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"[done] Saved {len(words)} raw tokens and 5 scenes to {out_path}")
    print("[note] Review words for homophones, merge Chinese chars into semantic words, and verify scene boundaries.")


if __name__ == "__main__":
    main()
