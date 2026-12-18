from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from ripple_api import __version__
from ripple_api.config import settings

app = FastAPI(title="Ripple API", version=__version__)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_methods=["GET"],
    allow_headers=["*"],
)


@app.get("/health")
def health() -> dict[str, str]:
    """Liveness check used by the host and CI."""
    return {"status": "ok", "version": __version__, "environment": settings.environment}
