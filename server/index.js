// HTTP server: serves the web app and the search API.
//   GET /api/search?q=...   -> search results (JSON)
//   GET /api/status         -> which sources and AI are configured
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT, loadEnvFile, loadConfig } from './config.js';
import { activeProviders, providerStatus } from './providers/index.js';
import { createAI } from './ai.js';
import { createSearch, UserError, safeMessage } from './search.js';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.json': 'application/json',
};
const PUBLIC = path.join(ROOT, 'public');
const SHARED = path.join(ROOT, 'shared');

function send(res, status, body, type = 'application/json; charset=utf-8') {
  res.writeHead(status, { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store' });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}

async function serveStatic(res, pathname) {
  const [base, rel] = pathname.startsWith('/shared/') ? [SHARED, pathname.slice(8)] : [PUBLIC, pathname === '/' ? 'index.html' : pathname.slice(1)];
  const file = path.resolve(base, decodeURIComponent(rel));
  if (!file.startsWith(base + path.sep)) return send(res, 403, { error: 'Forbidden' });
  try {
    const data = await fs.readFile(file);
    send(res, 200, data, MIME[path.extname(file)] ?? 'application/octet-stream');
  } catch {
    send(res, 404, { error: 'Not found' });
  }
}

// Tiny per-IP limiter so a public deployment can't burn through paid API credits.
function rateLimiter(perMinute) {
  const hits = new Map();
  return (ip) => {
    const now = Date.now();
    const recent = (hits.get(ip) ?? []).filter((t) => now - t < 60_000);
    recent.push(now);
    hits.set(ip, recent);
    if (hits.size > 5000) hits.clear();
    return recent.length <= perMinute;
  };
}

export function createServer(cfg = loadConfig()) {
  const providers = activeProviders(cfg);
  const ai = createAI(cfg);
  const search = createSearch({ cfg, providers, ai });
  const allow = rateLimiter(cfg.searchesPerMinute);

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    try {
      if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, { error: 'Method not allowed' });
      if (url.pathname === '/api/status') {
        return send(res, 200, { sources: providerStatus(cfg), ai: ai ? { enabled: true, model: ai.model } : { enabled: false } });
      }
      if (url.pathname === '/api/search') {
        if (!allow(req.socket.remoteAddress ?? '?')) return send(res, 429, { error: 'Too many searches. Try again in a minute.' });
        return send(res, 200, await search(url.searchParams.get('q')));
      }
      return serveStatic(res, url.pathname);
    } catch (err) {
      if (err instanceof UserError) return send(res, 400, { error: err.message });
      console.error(err);
      return send(res, 500, { error: safeMessage(err) });
    }
  });
  return { server, providers, ai };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  loadEnvFile();
  const cfg = loadConfig();
  const { server, providers, ai } = createServer(cfg);
  server.listen(cfg.port, cfg.host, () => {
    console.log(`DealFinder running at http://${cfg.host === '0.0.0.0' ? 'localhost' : cfg.host}:${cfg.port}`);
    console.log(`  Sources: ${providers.map((p) => p.label).join(', ') || 'none'}`);
    console.log(`  Filters: ${ai ? `designed by Claude (${ai.model})` : 'built-in rules (set ANTHROPIC_API_KEY to let Claude design them)'}`);
  });
}
