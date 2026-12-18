"""Supabase client factory (service-role key, backend-side only)."""

import logging
from functools import lru_cache
from typing import Any, Optional

from app.config import get_settings

logger = logging.getLogger("ps08.database")


@lru_cache(maxsize=1)
def get_supabase_client() -> Optional[Any]:
    """Return a Supabase client, or None if not configured or init fails.

    The service-role key is read from environment config and never exposed.
    Returning None lets the repository switch to its local JSON fallback.
    """
    settings = get_settings()
    if not settings.SUPABASE_URL or not settings.SUPABASE_SERVICE_ROLE_KEY:
        logger.warning(
            "Supabase is not configured (missing URL or service-role key); "
            "repository will use LOCAL JSON FALLBACK."
        )
        return None
    try:
        from supabase import create_client

        return create_client(settings.SUPABASE_URL, settings.SUPABASE_SERVICE_ROLE_KEY)
    except Exception as exc:  # safe: log only the exception type
        logger.warning(
            "Supabase client initialization failed (%s); "
            "repository will use LOCAL JSON FALLBACK.",
            type(exc).__name__,
        )
        return None
