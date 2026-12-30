const express = require('express');
const os = require('os');
const path = require('path');

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const BACKEND_URL = (process.env.BACKEND_URL || 'http://backend-svc:5000').replace(/\/+$/, '');
const REQUEST_TIMEOUT_MS = Number(process.env.REQUEST_TIMEOUT_MS) || 5000;

app.disable('x-powered-by');
app.use(express.static(path.join(__dirname, 'public')));

app.get('/health', (_req, res) => {
  res.status(200).json({
    status: 'ok',
    service: 'frontend-api',
    hostname: os.hostname(),
    timestamp: new Date().toISOString()
  });
});

app.get('/api/order', async (_req, res) => {
  const startNs = process.hrtime.bigint();
  const frontendHostname = os.hostname();
  const targetUrl = `${BACKEND_URL}/inventory`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(targetUrl, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal
    });

    const elapsedMs = Number(process.hrtime.bigint() - startNs) / 1e6;

    if (!response.ok) {
      return res.status(502).json({
        error: 'Backend returned non-OK status',
        status: response.status,
        frontend_hostname: frontendHostname,
        backend_url: targetUrl,
        response_time_ms: Number(elapsedMs.toFixed(2))
      });
    }

    const backendData = await response.json();

    return res.status(200).json({
      order_id: `ORD-${Date.now()}`,
      frontend_hostname: frontendHostname,
      backend_hostname: backendData.hostname || 'unknown',
      response_time_ms: Number(elapsedMs.toFixed(2)),
      timestamp: new Date().toISOString(),
      inventory: backendData.items || []
    });
  } catch (err) {
    const elapsedMs = Number(process.hrtime.bigint() - startNs) / 1e6;
    const isTimeout = err.name === 'AbortError';

    return res.status(isTimeout ? 504 : 502).json({
      error: isTimeout ? 'Backend request timed out' : 'Failed to reach backend service',
      details: err.message,
      frontend_hostname: frontendHostname,
      backend_url: targetUrl,
      response_time_ms: Number(elapsedMs.toFixed(2))
    });
  } finally {
    clearTimeout(timer);
  }
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`frontend-api listening on port ${PORT} (host=${os.hostname()}, backend=${BACKEND_URL})`);
});
