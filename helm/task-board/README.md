# Task Board Helm chart

The chart deploys the existing React, FastAPI, and PostgreSQL application. It
uses a persistent volume claim for PostgreSQL and runs Alembic as a pre-install
and pre-upgrade Job. API probes use the app's liveness/readiness endpoints.

Create the namespace and database Secret before Argo CD's first sync. Generate
an alphanumeric password and keep it out of Git and shell history:

```bash
kubectl create namespace task-board
read -s POSTGRES_PASSWORD
kubectl -n task-board create secret generic task-board-db \
  --from-literal=POSTGRES_PASSWORD="$POSTGRES_PASSWORD"
unset POSTGRES_PASSWORD
```

Make the GHCR packages public for a demo cluster, or create a registry pull
Secret and set `imagePullSecrets` in a private values overlay. The chart's
committed defaults use the `local` image tag; the trusted main-branch publisher
replaces it with an immutable commit SHA after the tests and Trivy gates pass.
Argo CD then reconciles that Git commit. Configure GitHub Actions to allow the
workflow's scoped `contents: write` and `packages: write` permissions.

For direct Helm use, pass a published SHA tag:

```bash
helm upgrade --install task-board ./helm/task-board \
  --namespace task-board --create-namespace --wait --timeout 5m \
  --set images.frontend.tag="$GIT_SHA" \
  --set images.backend.tag="$GIT_SHA"
kubectl -n task-board port-forward service/task-board-frontend 8080:8080
```

The example uses the cluster's default StorageClass. Review storage and
resource sizing before using a shared or production environment. The included
PostgreSQL deployment is for a demonstration, not a highly available database.
