"""The FastAPI application: the entry point of the backend.

FastAPI is a Python web framework. Each function decorated with
@app.get(...) answers HTTP requests sent to that path.
"""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import FRONTEND_ORIGINS
from app.database import database_is_reachable

app = FastAPI(title="RideAlong API")

# CORS ("Cross-Origin Resource Sharing"): browsers block a page on one address
# (the frontend, port 3000) from reading responses from another address (this
# API, port 8000) unless the API says it is allowed. This middleware says so.
app.add_middleware(
    CORSMiddleware,
    allow_origins=FRONTEND_ORIGINS,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
def health() -> dict:
    """Health check: tells us the API is running and whether the database answers.

    Docker, CI and the frontend home page use this to check the system is up.
    """
    return {
        "status": "ok",
        "database": "ok" if database_is_reachable() else "unreachable",
    }
