import os
import sys
from pathlib import Path


def main():
    if len(sys.argv) < 3:
        print("Usage: extract_video_frames.py <video_path> <out_dir> [every_n_seconds]")
        return 2

    video_path = Path(sys.argv[1])
    out_dir = Path(sys.argv[2])
    every = int(sys.argv[3]) if len(sys.argv) >= 4 else 2

    if not video_path.exists():
        print(f"Video not found: {video_path}")
        return 2

    out_dir.mkdir(parents=True, exist_ok=True)

    try:
        import cv2  # type: ignore
    except Exception as e:
        print("Missing dependency: opencv-python. Install with: pip install opencv-python")
        print(str(e))
        return 3

    cap = cv2.VideoCapture(str(video_path))
    if not cap.isOpened():
        print("Failed to open video.")
        return 4

    fps = cap.get(cv2.CAP_PROP_FPS) or 30.0
    step = int(max(1, round(fps * every)))

    idx = 0
    saved = 0
    while True:
        ok, frame = cap.read()
        if not ok:
            break
        if idx % step == 0:
            saved += 1
            out_path = out_dir / f"frame_{saved:03d}.png"
            cv2.imwrite(str(out_path), frame)
        idx += 1

    cap.release()
    print(f"saved={saved} out_dir={out_dir}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

