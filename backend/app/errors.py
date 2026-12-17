from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException
import logging

logger = logging.getLogger("sms")


class AppError(Exception):
    """Business-rule error with an HTTP status and optional per-field messages."""

    def __init__(self, status_code: int, message: str, errors: list[tuple[str, str]] | None = None):
        self.status_code = status_code
        self.message = message
        self.errors = [{"field": f, "message": m} for f, m in (errors or [])]


def _body(message: str, errors: list[dict] | None = None) -> dict:
    return {"detail": message, "errors": errors or []}


def register_error_handlers(app: FastAPI) -> None:
    @app.exception_handler(AppError)
    async def app_error(_: Request, exc: AppError):
        return JSONResponse(_body(exc.message, exc.errors), status_code=exc.status_code)

    @app.exception_handler(RequestValidationError)
    async def validation_error(_: Request, exc: RequestValidationError):
        errors = []
        for err in exc.errors():
            loc = [str(p) for p in err["loc"] if p not in ("body", "query", "path")]
            message = err["msg"].removeprefix("Value error, ")
            errors.append({"field": ".".join(loc) or "request", "message": message})
        return JSONResponse(_body("Please correct the highlighted fields.", errors), status_code=422)

    @app.exception_handler(StarletteHTTPException)
    async def http_error(_: Request, exc: StarletteHTTPException):
        return JSONResponse(_body(str(exc.detail)), status_code=exc.status_code)

    @app.exception_handler(Exception)
    async def unhandled(_: Request, exc: Exception):
        logger.exception("Unhandled error", exc_info=exc)
        return JSONResponse(_body("Something went wrong on the server. Please try again."), status_code=500)
