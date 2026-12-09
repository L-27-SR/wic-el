"""Prometheus metrics middleware for FastAPI."""

import time
from typing import Callable

from fastapi import Request
from prometheus_client import Counter, Histogram, Gauge
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.types import ASGIApp

# Request metrics
http_requests_total = Counter(
    "http_requests_total",
    "Total HTTP requests",
    labelnames=["method", "status"],
)

http_request_duration_seconds = Histogram(
    "http_request_duration_seconds",
    "HTTP request latency in seconds",
    labelnames=["method"],
    buckets=(0.005, 0.01, 0.025, 0.05, 0.075, 0.1, 0.25, 0.5, 0.75, 1.0, 2.5, 5.0),
)

http_request_exceptions_total = Counter(
    "http_request_exceptions_total",
    "Total HTTP request exceptions",
    labelnames=["method", "exception_type"],
)

# Application metrics
db_connection_pool_size = Gauge(
    "db_connection_pool_size",
    "Database connection pool size",
)

db_query_duration_seconds = Histogram(
    "db_query_duration_seconds",
    "Database query duration in seconds",
    labelnames=["query_type"],
    buckets=(0.001, 0.005, 0.01, 0.05, 0.1, 0.5, 1.0),
)

tasks_total = Gauge(
    "tasks_total",
    "Total number of tasks in database",
)

tasks_by_status = Gauge(
    "tasks_by_status",
    "Number of tasks by status",
    labelnames=["status"],
)


class PrometheusMiddleware(BaseHTTPMiddleware):
    """Middleware to track HTTP request metrics."""

    async def dispatch(self, request: Request, call_next: Callable) -> any:
        """Record metrics for each request."""
        # Skip metrics endpoint itself to prevent recursive recording
        if request.url.path == "/api/metrics":
            return await call_next(request)

        method = request.method
        path = request.url.path

        start_time = time.time()
        status_code = 500
        exception_type = None

        try:
            response = await call_next(request)
            status_code = response.status_code
            return response
        except Exception as exc:
            exception_type = type(exc).__name__
            http_request_exceptions_total.labels(
                method=method, exception_type=exception_type
            ).inc()
            raise
        finally:
            # Record timing and status
            duration = time.time() - start_time
            http_request_duration_seconds.labels(method=method).observe(duration)
            http_requests_total.labels(method=method, status=status_code).inc()
