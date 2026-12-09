"""Kubernetes cluster health and information client.

This module provides minimal, safe access to Kubernetes cluster information
using the in-cluster service account. It is designed to work in both local
Minikube and production Kubernetes environments, with graceful degradation
when Kubernetes is unavailable or in-cluster authentication is not configured.
"""

import json
import logging
import os
from dataclasses import dataclass
from typing import Optional

import httpx

logger = logging.getLogger(__name__)

# Kubernetes in-cluster configuration paths
KUBERNETES_SERVICE_HOST = os.environ.get("KUBERNETES_SERVICE_HOST")
KUBERNETES_SERVICE_PORT = os.environ.get("KUBERNETES_SERVICE_PORT", "443")
SERVICE_ACCOUNT_PATH = "/var/run/secrets/kubernetes.io/serviceaccount"
CA_CERT_PATH = os.path.join(SERVICE_ACCOUNT_PATH, "ca.crt")
TOKEN_PATH = os.path.join(SERVICE_ACCOUNT_PATH, "token")
NAMESPACE_PATH = os.path.join(SERVICE_ACCOUNT_PATH, "namespace")


@dataclass
class KubernetesClusterInfo:
    """Information about the Kubernetes cluster."""

    connected: bool
    version: Optional[str] = None
    nodes_ready: int = 0
    nodes_total: int = 0
    pods_running: int = 0
    pods_total: int = 0
    namespace: Optional[str] = None
    error: Optional[str] = None


class KubernetesClient:
    """Client for querying Kubernetes cluster information.

    This client uses the Kubernetes API with the in-cluster service account.
    It is safe to use in Docker and fails gracefully when not in Kubernetes.
    """

    def __init__(self):
        self._client: Optional[httpx.Client] = None
        self._connected: bool = False
        self._connection_error: Optional[str] = None

    def _get_client(self) -> Optional[httpx.Client]:
        """Lazily create and validate the Kubernetes API client."""
        if self._client is not None:
            return self._client

        # Check if we're in a Kubernetes cluster
        if not KUBERNETES_SERVICE_HOST:
            logger.debug("Not in Kubernetes cluster (KUBERNETES_SERVICE_HOST not set)")
            self._connection_error = "Not running in Kubernetes"
            return None

        # Check if service account credentials exist
        if not os.path.exists(TOKEN_PATH):
            logger.debug(f"Service account token not found at {TOKEN_PATH}")
            self._connection_error = "Service account not configured"
            return None

        try:
            # Read the service account token
            with open(TOKEN_PATH, "r") as f:
                token = f.read().strip()

            # Read the CA certificate
            verify: bool | str = True
            if os.path.exists(CA_CERT_PATH):
                verify = CA_CERT_PATH

            # Create HTTP client with in-cluster config
            api_url = f"https://{KUBERNETES_SERVICE_HOST}:{KUBERNETES_SERVICE_PORT}"
            self._client = httpx.Client(
                base_url=api_url,
                headers={"Authorization": f"Bearer {token}"},
                verify=verify,
                timeout=5.0,
            )
            self._connected = True
            logger.info(f"Kubernetes API client initialized: {api_url}")
            return self._client

        except Exception as e:
            logger.warning(f"Failed to initialize Kubernetes client: {e}")
            self._connection_error = str(e)
            return None

    def get_cluster_info(self) -> KubernetesClusterInfo:
        """Get current cluster health and information."""
        client = self._get_client()

        if client is None:
            return KubernetesClusterInfo(
                connected=False,
                error=self._connection_error,
            )

        try:
            # Get cluster version
            version_response = client.get("/api/v1")
            if version_response.status_code == 200:
                version_data = version_response.json()
                version = version_data.get("gitVersion", "unknown")
            else:
                version = "unknown"

            # Get nodes
            nodes_response = client.get("/api/v1/nodes")
            nodes_data = nodes_response.json() if nodes_response.status_code == 200 else {}
            nodes = nodes_data.get("items", [])
            nodes_ready = sum(
                1
                for node in nodes
                for condition in node.get("status", {}).get("conditions", [])
                if condition.get("type") == "Ready" and condition.get("status") == "True"
            )

            # Get pods in task-board namespace
            pods_response = client.get("/api/v1/namespaces/task-board/pods")
            pods_data = pods_response.json() if pods_response.status_code == 200 else {}
            pods = pods_data.get("items", [])
            pods_running = sum(
                1
                for pod in pods
                if pod.get("status", {}).get("phase") == "Running"
            )

            # Get current namespace
            namespace = None
            if os.path.exists(NAMESPACE_PATH):
                with open(NAMESPACE_PATH, "r") as f:
                    namespace = f.read().strip()

            return KubernetesClusterInfo(
                connected=True,
                version=version,
                nodes_ready=nodes_ready,
                nodes_total=len(nodes),
                pods_running=pods_running,
                pods_total=len(pods),
                namespace=namespace,
            )

        except Exception as e:
            logger.warning(f"Failed to query cluster info: {e}")
            return KubernetesClusterInfo(
                connected=True,  # We connected, but query failed
                error=str(e),
            )

    def close(self) -> None:
        """Close the HTTP client."""
        if self._client:
            self._client.close()
            self._client = None


# Global instance
_k8s_client = KubernetesClient()


def get_kubernetes_client() -> KubernetesClient:
    """Get the global Kubernetes client instance."""
    return _k8s_client


def get_cluster_info() -> KubernetesClusterInfo:
    """Get cluster information."""
    return _k8s_client.get_cluster_info()
