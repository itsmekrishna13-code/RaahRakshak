"""Application exceptions and consistent JSON error handlers.

Every error response uses one shape:
    {"error": {"code": "<SAFE_CODE>", "message": "<safe message>"}}

Responses never contain stack traces, SQL, secrets, or internal file paths.
"""

import logging
from typing import Any

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

logger = logging.getLogger("ps08.errors")


class AppError(Exception):
    """Base class for expected application errors."""

    status_code: int = 500
    code: str = "INTERNAL_ERROR"
    default_message: str = "Unexpected server error."

    def __init__(self, message: str | None = None):
        self.message = message or self.default_message
        super().__init__(self.message)


class InvalidVideoError(AppError):
    """Uploaded file failed validation or video decoding."""

    status_code = 400
    code = "INVALID_VIDEO"
    default_message = "The uploaded file is not a valid video."


class ModelError(AppError):
    """Detection model is missing or failed to load/run."""

    status_code = 500
    code = "MODEL_UNAVAILABLE"
    default_message = "Detection model is unavailable."


class JobNotFoundError(AppError):
    """Requested inspection job does not exist."""

    status_code = 404
    code = "JOB_NOT_FOUND"
    default_message = "Inspection job was not found."


class UploadTooLargeError(AppError):
    """Uploaded file exceeds the configured maximum size."""

    status_code = 413
    code = "UPLOAD_TOO_LARGE"
    default_message = "Uploaded file exceeds the maximum allowed size."


def error_payload(code: str, message: str) -> dict[str, Any]:
    return {"error": {"code": code, "message": message}}


def error_response(status_code: int, code: str, message: str) -> JSONResponse:
    return JSONResponse(status_code=status_code, content=error_payload(code, message))


async def app_error_handler(request: Request, exc: AppError) -> JSONResponse:
    if exc.status_code >= 500:
        logger.error("Application error %s (%s)", exc.code, type(exc).__name__)
    return error_response(exc.status_code, exc.code, exc.message)


async def validation_error_handler(
    request: Request, exc: RequestValidationError
) -> JSONResponse:
    # Only field locations and safe messages, never raw input values.
    parts: list[str] = []
    for err in exc.errors()[:5]:
        loc = ".".join(
            str(p) for p in err.get("loc", []) if p not in ("body", "query", "path")
        )
        msg = str(err.get("msg", "invalid value"))
        parts.append(f"{loc}: {msg}" if loc else msg)
    message = "Invalid request input."
    if parts:
        message = f"{message} {'; '.join(parts)}"
    return error_response(422, "VALIDATION_ERROR", message)


_HTTP_CODES = {
    400: "BAD_REQUEST",
    401: "UNAUTHENTICATED",
    403: "FORBIDDEN",
    404: "NOT_FOUND",
    405: "METHOD_NOT_ALLOWED",
    413: "UPLOAD_TOO_LARGE",
    422: "VALIDATION_ERROR",
}


async def http_exception_handler(
    request: Request, exc: StarletteHTTPException
) -> JSONResponse:
    code = _HTTP_CODES.get(exc.status_code, "HTTP_ERROR")
    message = exc.detail if isinstance(exc.detail, str) else "Request failed."
    return error_response(exc.status_code, code, message)


async def unhandled_exception_handler(request: Request, exc: Exception) -> JSONResponse:
    # Log the real exception server-side only; the client gets a safe message.
    logger.error("Unhandled error: %s", type(exc).__name__, exc_info=True)
    return error_response(500, "INTERNAL_ERROR", "Unexpected server error.")


def register_exception_handlers(app: FastAPI) -> None:
    app.add_exception_handler(AppError, app_error_handler)
    app.add_exception_handler(RequestValidationError, validation_error_handler)
    app.add_exception_handler(StarletteHTTPException, http_exception_handler)
    app.add_exception_handler(Exception, unhandled_exception_handler)
