"""Video frame sampling service.

Yields frames at a target sampling rate while preserving the original frame
index and a timestamp derived from the native frame rate. The OpenCV capture is
always released, including when the caller stops iterating early.
"""

import math
from pathlib import Path
from typing import Iterator, Optional, Tuple

import cv2
import numpy as np

from app.config import get_settings
from app.utils.errors import InvalidVideoError

FrameSample = Tuple[int, int, np.ndarray]


def compute_step(native_fps: float, sampling_fps: Optional[float] = None) -> int:
    """Return how many native frames to advance between sampled frames.

    ASSUMPTION: when sampling_fps is higher than native_fps, every native frame
    is sampled (step = 1); we never synthesize frames.
    """
    settings = get_settings()
    target_fps = settings.SAMPLING_FPS if sampling_fps is None else sampling_fps
    if not math.isfinite(target_fps) or target_fps <= 0:
        raise InvalidVideoError("Sampling frame rate is invalid.")
    if not math.isfinite(native_fps) or native_fps <= 0:
        raise InvalidVideoError("Video has an invalid frame rate.")
    return max(1, int(round(native_fps / target_fps)))


def frame_timestamp_ms(frame_index: int, native_fps: float) -> int:
    """Convert a native frame index to milliseconds: index / fps * 1000."""
    return int(round(frame_index / native_fps * 1000.0))


def iter_sampled_frames(
    video_path: str | Path, sampling_fps: Optional[float] = None
) -> Iterator[FrameSample]:
    """Yield ``(frame_index, timestamp_ms, frame)`` tuples for one video.

    ``frame_index`` is the native frame number and ``timestamp_ms`` is
    ``frame_index / native_fps * 1000``. Frames not selected by the step are
    advanced with ``grab()`` so they are not decoded.
    """
    capture = cv2.VideoCapture(str(video_path))
    yielded = 0
    try:
        if not capture.isOpened():
            raise InvalidVideoError("Uploaded file could not be decoded as a video.")

        native_fps = float(capture.get(cv2.CAP_PROP_FPS) or 0.0)
        if not math.isfinite(native_fps) or native_fps <= 0:
            raise InvalidVideoError("Video has an invalid frame rate.")

        step = compute_step(native_fps, sampling_fps)
        frame_index = 0
        next_sample_index = 0

        while True:
            if frame_index == next_sample_index:
                ok, frame = capture.read()
                if not ok or frame is None:
                    break
                yield (
                    frame_index,
                    frame_timestamp_ms(frame_index, native_fps),
                    frame,
                )
                yielded += 1
                next_sample_index += step
                frame_index += 1
            else:
                if not capture.grab():
                    break
                frame_index += 1

        if yielded == 0:
            raise InvalidVideoError("No frames could be read from the video.")
    finally:
        capture.release()
