import structlog
from contextlib import asynccontextmanager
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.config import settings
from app.core.exceptions import AppException
from app.api.v1 import novels, chapters, outlines, characters, world_settings, knowledge, generation, styles, usage, short_stories

logger = structlog.get_logger()


@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("app_startup", app_name=settings.APP_NAME)
    yield
    logger.info("app_shutdown")


app = FastAPI(
    title=settings.APP_NAME,
    version="0.1.0",
    lifespan=lifespan,
)

# CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.FRONTEND_URL, "http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# Exception handler
@app.exception_handler(AppException)
async def app_exception_handler(request: Request, exc: AppException):
    return JSONResponse(
        status_code=exc.status_code,
        content={"detail": exc.detail, "error_code": exc.error_code, "status_code": exc.status_code},
    )


# Health check
@app.get("/health")
async def health_check():
    return {"status": "healthy", "version": "0.1.0"}


# Register routes
app.include_router(novels.router, prefix="/api/v1", tags=["novels"])
app.include_router(chapters.router, prefix="/api/v1", tags=["chapters"])
app.include_router(outlines.router, prefix="/api/v1", tags=["outlines"])
app.include_router(characters.router, prefix="/api/v1", tags=["characters"])
app.include_router(world_settings.router, prefix="/api/v1", tags=["world-settings"])
app.include_router(knowledge.router, prefix="/api/v1", tags=["knowledge"])
app.include_router(generation.router, prefix="/api/v1", tags=["generation"])
app.include_router(short_stories.router, prefix="/api/v1", tags=["short-stories"])
app.include_router(styles.router, prefix="/api/v1", tags=["styles"])
app.include_router(usage.router, prefix="/api/v1", tags=["usage"])
