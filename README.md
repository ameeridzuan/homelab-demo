# K3s Homelab Demo Microservices

Two lightweight connected microservices built to test your Hyper-V K3s homelab (MetalLB, Envoy Gateway, Prometheus/Grafana, HPA, and Flux CD GitOps).

## Structure

```text
Homelab/
├── frontend-api/          # System A: Node.js (Express) dashboard + GET /api/order + GET /health
├── backend-service/       # System B: Python (FastAPI) GET /inventory + GET /health + GET /stress
├── docker-compose.yml     # Local verification before deploying to K3s
└── k8s-gitops/            # Copy into your k8s-homelab-gitops GitHub repository
    ├── clusters/homelab/
    │   └── apps.yaml      # Flux Kustomization pointing to ./apps/demo
    └── apps/demo/         # Namespace, Deployments, Services, HPA, Envoy HTTPRoute
```

## 1. Test Locally with Docker Compose

```powershell
docker compose up --build
```

- Dashboard: http://localhost:3000
- Order API: http://localhost:3000/api/order
- Backend inventory: http://localhost:5000/inventory
- Backend CPU stress: http://localhost:5000/stress?limit=60000

Stop when done:

```powershell
docker compose down
```

## 2. Build & Push Images (for K3s)

Build and push to GitHub Container Registry (make the GHCR packages public so K3s can pull without an `imagePullSecret`, or configure one in `demo`):

```powershell
docker build -t ghcr.io/ameeridzuan/backend-service:1.0.0 ./backend-service
docker build -t ghcr.io/ameeridzuan/frontend-api:1.0.0 ./frontend-api

docker push ghcr.io/ameeridzuan/backend-service:1.0.0
docker push ghcr.io/ameeridzuan/frontend-api:1.0.0
```

Images are already configured in:
- `k8s-gitops/apps/demo/backend-deployment.yaml`
- `k8s-gitops/apps/demo/frontend-deployment.yaml`

> **Offline / no-registry alternative:** Save tarballs (`docker save ... -o backend.tar`), copy to each K3s node via `scp`, and import with `sudo k3s ctr images import backend.tar` (keeping `imagePullPolicy: IfNotPresent`).

## 3. Deploy via Flux CD GitOps

Copy the contents of `k8s-gitops/` into your bootstrapped `k8s-homelab-gitops` repo, commit, and push to `main`:

```powershell
flux reconcile kustomization flux-system --with-source
flux reconcile kustomization apps --with-source
kubectl get all,hpa,httproute -n demo
```

## 4. Quick Verification Commands (Namespace: `demo`)

- **Test 1 — Internal DNS:**
  ```powershell
  kubectl exec -n demo deploy/frontend-api -- node -e "fetch('http://backend-svc:5000/inventory').then(r=>r.text()).then(console.log)"
  ```
- **Test 2 — Load Balancing (after scaling to 3):**
  ```powershell
  kubectl scale deployment backend-service -n demo --replicas=3
  1..10 | ForEach-Object { (Invoke-RestMethod "http://<METALLB_IP>/api/order") | Select-Object frontend_hostname, backend_hostname, response_time_ms }
  ```
- **Test 3 — HPA CPU Autoscaling:**
  ```powershell
  kubectl top pods -n demo
  kubectl get hpa -n demo -w
  # In a second terminal:
  kubectl run -i --tty load-generator --rm --image=busybox --restart=Never -n demo -- /bin/sh -c "while sleep 0.01; do wget -q -O- http://backend-svc:5000/stress > /dev/null; done"
  ```
- **Test 4 — GitOps Drift & Sync:** Edit `replicas` in `apps/demo/backend-deployment.yaml`, push to `main`, run `flux reconcile kustomization apps --with-source`.
- **Test 5 — Node Failure:** `Stop-VM -Name k8s-worker02 -TurnOff -Force` (~40s `NotReady`, ~300s default eviction; uncomment `tolerations` in deployments for ~15s eviction).
- **Test 6 — Grafana:** Forward `svc/monitoring-grafana` in `monitoring` (`3000:80`) and inspect `demo` namespace compute graphs during Test 3.
