"""Request and job correlation identifiers for server-side logs.

HTTP middleware binds a sanitized ``X-Request-Id`` value (generated when the
client did not send a safe one) to a ContextVar. The detection pipeline binds
the job id the same way. ``RequestContextFilter`` copies both values onto log
records so every server log line can be correlated without leaking secrets.
"""

import logging
import re
import uuid
from contextvars import ContextVar, Token
from typing import Optional

_REQUEST_ID: ContextVar[str] = ContextVar("ps08_request_id", default="-")
_JOB_ID: ContextVar[str] = ContextVar("ps08_job_id", default="-")

_SAFE_REQUEST_ID = re.compile(r"^[A-Za-z0-9._-]{1,64}$")


def new_request_id() -> str:
    """Return a freshly generated request id."""
    return uuid.uuid4().hex


def sanitize_request_id(value: Optional[str]) -> Optional[str]:
    """Return the incoming request id only if it is short and safe."""
    if not value:
        return None
    candidate = value.strip()
    if _SAFE_REQUEST_ID.fullmatch(candidate):
        return candidate
    return None


def set_request_id(request_id: str) -> Token:
    return _REQUEST_ID.set(request_id)


def reset_request_id(token: Token) -> None:
    _REQUEST_ID.reset(token)


def get_request_id() -> str:
    return _REQUEST_ID.get()


def set_job_id(job_id: str) -> Token:
    return _JOB_ID.set(job_id)


def reset_job_id(token: Token) -> None:
    _JOB_ID.reset(token)


def get_job_id() -> str:
    return _JOB_ID.get()


class RequestContextFilter(logging.Filter):
    """Attach the current request_id and job_id to each log record."""

    def filter(self, record: logging.LogRecord) -> bool:
        record.request_id = get_request_id()
        record.job_id = get_job_id()
        return True
