# Monitoring with Prometheus + Grafana

## Implementation

### Backend Metrics (FastAPI)

**Changes**:
- Added `prometheus-client` dependency
- Created metrics middleware: `app/middleware/metrics.py`
- Metrics exposed at `/api/metrics` endpoint
- Automatic request tracking: count, latency, errors

**Metrics Collected**:
```
http_requests_total (counter)
  - Labels: method, endpoint, status
  - Tracks all HTTP requests

http_request_duration_seconds (histogram)
  - Labels: method, endpoint
  - Request latency with percentile buckets
  - Buckets: 5ms to 5s

http_request_exceptions_total (counter)
  - Labels: method, endpoint, exception_type
  - Counts errors and exceptions

db_connection_pool_size (gauge)
db_query_duration_seconds (histogram)
tasks_total (gauge)
tasks_by_status (gauge)
```

### Prometheus

**Files**:
- `helm/monitoring/prometheus-config.yaml` - Scrape configuration
- `helm/monitoring/prometheus-deployment.yaml` - Deployment, service, RBAC

**Configuration**:
- Scrape interval: 15 seconds
- Retention: 7 days
- Storage: emptyDir (1GB limit)
- Service: ClusterIP:9090

**Kubernetes Discovery**:
- Scrapes Kubernetes API server
- Discovers nodes, pods, services
- Scrapes backend via pod annotations

### Grafana

**Files**:
- `helm/monitoring/grafana-deployment.yaml` - Deployment, service, datasource, secret

**Features**:
- Pre-configured Prometheus datasource
- Dashboard provisioning
- Admin password: admin123 (change after deployment)
- Service: ClusterIP:3000

### Backend Integration

**Changes to Helm**:
- Added `prometheus.io/scrape: "true"` annotation
- Added `prometheus.io/port: "8000"` annotation
- Added `prometheus.io/path: "/api/metrics"` annotation
- Metrics port added to Deployment

## Deployment (Minikube)

```bash
# 1. Create monitoring namespace
kubectl apply -f helm/monitoring/namespace.yaml

# 2. Deploy Prometheus
kubectl apply -f helm/monitoring/prometheus-config.yaml
kubectl apply -f helm/monitoring/prometheus-deployment.yaml

# 3. Deploy Grafana
kubectl apply -f helm/monitoring/grafana-deployment.yaml

# 4. Access Prometheus
kubectl port-forward svc/prometheus -n monitoring 9090:9090
# Visit: http://localhost:9090

# 5. Access Grafana
kubectl port-forward svc/grafana -n monitoring 3000:3000
# Visit: http://localhost:3000
# Login: admin / admin123

# 6. Query metrics in Prometheus
# Examples:
#   http_requests_total
#   rate(http_requests_total[5m])
#   histogram_quantile(0.95, http_request_duration_seconds_bucket)
```

## Verification

### Backend Metrics Endpoint

```bash
# Port-forward backend
kubectl -n task-board port-forward svc/task-board-backend 8000:8000

# Scrape metrics
curl http://localhost:8000/api/metrics | head -20
```

Expected output: Prometheus-format metrics

```
# HELP http_requests_total Total HTTP requests
# TYPE http_requests_total counter
http_requests_total{endpoint="/api/tasks",method="GET",status="200"} 10.0
http_requests_total{endpoint="/api/health/ready",method="GET",status="200"} 50.0
...
```

### Prometheus UI

1. Navigate to http://localhost:9090
2. Status > Targets: Verify scrape targets
3. Graph tab: Query metrics
   - `http_requests_total`
   - `rate(http_requests_total[5m])`
   - `histogram_quantile(0.95, http_request_duration_seconds_bucket)`

### Grafana UI

1. Navigate to http://localhost:3000
2. Login: admin / admin123
3. Configuration > Data Sources: Verify Prometheus connection
4. Dashboards: View application metrics

## Configuration Files

| File | Purpose |
|---|---|
| `app/middleware/metrics.py` | Request/response tracking middleware |
| `app/api/routes/metrics.py` | /api/metrics endpoint |
| `helm/monitoring/prometheus-config.yaml` | Prometheus scrape config |
| `helm/monitoring/prometheus-deployment.yaml` | Prometheus + RBAC + service |
| `helm/monitoring/grafana-deployment.yaml` | Grafana + datasource + secret |
| `helm/monitoring/namespace.yaml` | Monitoring namespace |
| `helm/task-board/templates/backend.yaml` | Updated with metrics annotations |
| `application/backend/pyproject.toml` | Added prometheus-client |

## Metrics Queries

### Request Rate (requests/second over last 5 minutes)
```
rate(http_requests_total[5m])
```

### Error Rate
```
rate(http_request_exceptions_total[5m])
```

### Request Latency (95th percentile)
```
histogram_quantile(0.95, rate(http_request_duration_seconds_bucket[5m]))
```

### Requests by Status Code
```
sum(rate(http_requests_total[5m])) by (status)
```

### Requests by Endpoint
```
sum(rate(http_requests_total[5m])) by (endpoint)
```

## Troubleshooting

### Metrics endpoint not responding
```bash
# Check if backend pod has metrics middleware
curl http://backend-pod-ip:8000/api/metrics

# Check pod logs
kubectl -n task-board logs -l app.kubernetes.io/component=backend
```

### Prometheus not scraping metrics
```bash
# Check Prometheus configuration
kubectl describe configmap prometheus-config -n monitoring

# Check Prometheus targets
# UI: http://localhost:9090 > Status > Targets

# Check RBAC
kubectl get clusterrole prometheus
kubectl get clusterrolebinding prometheus
```

### Grafana datasource not connecting
```bash
# Check Prometheus service from Grafana namespace
kubectl exec -n monitoring deployment/grafana -- \
  wget -O- http://prometheus:9090 2>/dev/null | head

# Check service DNS
kubectl get svc -n monitoring
```

## Next Steps

1. Deploy on Minikube: `kubectl apply` all manifests
2. Generate traffic: Run smoke test
3. Verify metrics: Check Prometheus targets and Grafana dashboards
4. For production: Use managed Prometheus (AWS CloudWatch, AKS Monitor, etc.)

