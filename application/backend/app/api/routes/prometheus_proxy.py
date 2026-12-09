"""Prometheus query proxy for observability data."""

import os

import httpx
from fastapi import APIRouter

router = APIRouter(tags=["observability"])

PROMETHEUS_URL = os.getenv("PROMETHEUS_URL", "http://prometheus.monitoring:9090")


@router.get("/observability/metrics", include_in_schema=False)
async def get_observability_metrics() -> dict:
    """
    Fetch current observability metrics from Prometheus.

    Returns current values for:
    - Request rate (requests per minute)
    - Response latency (p95 in milliseconds)
    - Error rate (5xx responses as percentage)
    """
    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            # Current request rate
            rate_response = await client.get(
                f"{PROMETHEUS_URL}/api/v1/query",
                params={
                    "query": 'rate(http_requests_total{method="GET",status="200"}[1m])',
                },
            )
            rate_data = rate_response.json()

            # Current latency p95
            latency_response = await client.get(
                f"{PROMETHEUS_URL}/api/v1/query",
                params={
                    "query": (
                        "histogram_quantile(0.95, "
                        'http_request_duration_seconds_bucket{method="GET"})'
                    ),
                },
            )
            latency_data = latency_response.json()

            # Current error rate
            error_response = await client.get(
                f"{PROMETHEUS_URL}/api/v1/query",
                params={
                    "query": (
                        'rate(http_requests_total{status=~"5.."}[1m]) / '
                        "rate(http_requests_total[1m]) * 100"
                    ),
                },
            )
            error_data = error_response.json()

            def extract_value(data: dict) -> float:
                """Extract first result value or 0"""
                if data.get("status") != "success":
                    return 0.0
                results = data.get("data", {}).get("result", [])
                if not results or not results[0].get("value"):
                    return 0.0
                return float(results[0]["value"][1])

            rate_per_sec = extract_value(rate_data)
            latency_sec = extract_value(latency_data)
            error_pct = extract_value(error_data)

            return {
                "status": "success",
                "request_rate": {"current": rate_per_sec * 60},  # requests/sec -> requests/min
                "latency_p95": {"current": latency_sec * 1000},  # seconds -> milliseconds
                "error_rate": {"current": error_pct},
            }
    except Exception as e:
        # Return error status so frontend knows metrics aren't available
        return {
            "status": "error",
            "detail": str(e),
        }
