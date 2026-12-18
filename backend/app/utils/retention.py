"""Simple age-based retention sweep for the local outputs/ directory.

ASSUMPTION: local job output folders (evidence images and fallback
results.json) are kept for OUTPUT_RETENTION_DAYS (default 7) and then removed
on startup and after each processed job. A value <= 0 disables the sweep.
"""

import logging
import math
import shutil
import time
from typing import Optional

from app.config import get_settings

logger = logging.getLogger("ps08.retention")


def purge_expired_outputs(now: Optional[float] = None) -> int:
    """Delete outputs/ entries older than the configured retention window.

    Returns the number of removed entries. Symlinks and unreadable entries are
    skipped; errors never propagate to the caller.
    """
    settings = get_settings()
    retention_s = settings.output_retention_seconds
    if not math.isfinite(retention_s) or retention_s <= 0:
        return 0
    root = settings.output_dir
    if not root.is_dir():
        return 0

    current = time.time() if now is None else now
    cutoff = current - retention_s
    removed = 0
    for entry in root.iterdir():
        try:
            if entry.is_symlink():
                continue
            if entry.stat().st_mtime >= cutoff:
                continue
            if entry.is_dir():
                shutil.rmtree(entry, ignore_errors=True)
            else:
                entry.unlink(missing_ok=True)
            removed += 1
        except OSError:
            logger.warning("Retention skipped an unreadable outputs entry")
    if removed:
        logger.info("Retention removed %d expired outputs entries", removed)
    return removed
