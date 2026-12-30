import math
import socket
import time
from datetime import datetime, timezone

from fastapi import FastAPI, Query

app = FastAPI(title="backend-service", version="1.0.0")

SAMPLE_INVENTORY = [
    {"sku": "K8S-NODE-01", "name": "Control Plane Node", "qty": 1},
    {"sku": "K8S-WRK-01", "name": "Worker Node", "qty": 2},
    {"sku": "LAB-LB-01", "name": "MetalLB L2 VIP", "qty": 21},
]


def count_primes(limit: int) -> int:
    """CPU-bound trial-division prime count used to trigger HPA CPU scaling."""
    count = 0
    for n in range(2, limit + 1):
        is_prime = True
        for d in range(2, int(math.isqrt(n)) + 1):
            if n % d == 0:
                is_prime = False
                break
        if is_prime:
            count += 1
    return count


@app.get("/health")
def health():
    return {
        "status": "ok",
        "service": "backend-service",
        "hostname": socket.gethostname(),
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }


@app.get("/inventory")
def inventory():
    return {
        "service": "backend-service",
        "hostname": socket.gethostname(),
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "items": SAMPLE_INVENTORY,
    }


@app.get("/stress")
def stress(limit: int = Query(default=60000, ge=1000, le=200000)):
    start = time.perf_counter()
    primes_found = count_primes(limit)
    duration_ms = (time.perf_counter() - start) * 1000
    return {
        "service": "backend-service",
        "hostname": socket.gethostname(),
        "limit": limit,
        "primes_found": primes_found,
        "duration_ms": round(duration_ms, 2),
    }
