"""FastAPI application entry point for the PS08 backend."""

import logging
import time
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.routes import ai, detection, health, inspection, portal, upload
from app.utils.errors import error_response, register_exception_handlers
from app.utils.request_context import (
    RequestContextFilter,
    new_request_id,
    reset_request_id,
    sanitize_request_id,
    set_request_id,
)
from app.utils.retention import purge_expired_outputs

logger = logging.getLogger("ps08.request")


def _configure_request_logging() -> None:
    """Attach one request/job-aware log handler to the ``ps08`` logger tree."""
    ps_logger = logging.getLogger("ps08")
    if getattr(ps_logger, "_ps08_configured", False):
        return
    handler = logging.StreamHandler()
    handler.setFormatter(
        logging.Formatter(
            "%(asctime)s %(levelname)s [request_id=%(request_id)s] "
            "[job_id=%(job_id)s] %(name)s: %(message)s"
        )
    )
    handler.addFilter(RequestContextFilter())
    ps_logger.addHandler(handler)
    ps_logger.setLevel(logging.INFO)
    ps_logger.propagate = False
    setattr(ps_logger, "_ps08_configured", True)


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings = get_settings()
    settings.upload_dir.mkdir(parents=True, exist_ok=True)
    settings.output_dir.mkdir(parents=True, exist_ok=True)
    purge_expired_outputs()
    yield


def create_app() -> FastAPI:
    settings = get_settings()
    _configure_request_logging()

    app = FastAPI(
        title="PS08 Road Damage Detection Backend",
        version="0.1.0",
        lifespan=lifespan,
    )

    register_exception_handlers(app)

    @app.middleware("http")
    async def request_id_middleware(request: Request, call_next):
        request_id = (
            sanitize_request_id(request.headers.get("X-Request-Id"))
            or new_request_id()
        )
        request.state.request_id = request_id
        token = set_request_id(request_id)
        started = time.perf_counter()
        try:
            response = await call_next(request)
        except Exception:
            logger.exception(
                "request failed id=%s method=%s path=%s",
                request_id,
                request.method,
                request.url.path,
            )
            response = error_response(
                500, "INTERNAL_ERROR", "Unexpected server error."
            )
        response.headers["X-Request-Id"] = request_id
        logger.info(
            "request id=%s method=%s path=%s status=%d duration_ms=%.1f",
            request_id,
            request.method,
            request.url.path,
            response.status_code,
            (time.perf_counter() - started) * 1000.0,
        )
        reset_request_id(token)
        return response

    # Added after the request-id middleware so CORS wraps it and can attach
    # CORS headers even to the middleware's synthesized error responses.
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_origin_regex=r"^https://raahrakshak[a-z0-9-]*\.vercel\.app$",
        allow_credentials=False,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Content-Type", "Authorization", "X-Request-Id"],
    )

    app.include_router(health.router)
    app.include_router(ai.router)
    app.include_router(portal.router)
    app.include_router(upload.router, prefix="/api/v1")
    app.include_router(inspection.router, prefix="/api/v1")
    app.include_router(detection.router, prefix="/api/v1")

    return app


app = create_app()
