"""API router aggregation."""

from fastapi import APIRouter

from app.api.routes import health, tasks, metrics, prometheus_proxy

api_router = APIRouter()
api_router.include_router(health.router)
api_router.include_router(tasks.router)
api_router.include_router(metrics.router)
api_router.include_router(prometheus_proxy.router)
