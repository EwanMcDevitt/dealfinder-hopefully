import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Reads .env (if present) into process.env without overriding real env vars.
export function loadEnvFile(file = path.join(ROOT, '.env')) {
  try {
    process.loadEnvFile(file);
  } catch {
    /* no .env file: fine */
  }
}

export function loadConfig(env = process.env) {
  const aiMode = (env.AI ?? 'auto').toLowerCase();
  const hasClaudeCredentials = Boolean(env.ANTHROPIC_API_KEY || env.ANTHROPIC_AUTH_TOKEN);
  return {
    port: Number(env.PORT) || 3000,
    host: env.HOST || '127.0.0.1',
    country: (env.COUNTRY || 'us').toLowerCase(),
    currency: env.CURRENCY || 'USD',
    timeoutMs: Number(env.PROVIDER_TIMEOUT_MS) || 10_000,
    cacheMinutes: Number(env.CACHE_MINUTES ?? 15),
    searchesPerMinute: Number(env.SEARCHES_PER_MINUTE) || 30,
    demo: (env.DEMO_MODE || 'auto').toLowerCase(), // auto | on | off

    serpapiKey: env.SERPAPI_KEY || '',
    ebayClientId: env.EBAY_CLIENT_ID || '',
    ebayClientSecret: env.EBAY_CLIENT_SECRET || '',
    ebayEnv: (env.EBAY_ENV || 'production').toLowerCase(),
    ebayMarketplace: env.EBAY_MARKETPLACE || 'EBAY_US',
    bestbuyKey: env.BESTBUY_API_KEY || '',

    // AI=auto turns Claude on when ANTHROPIC_API_KEY / ANTHROPIC_AUTH_TOKEN is set.
    // AI=on also works with a saved `ant auth login` profile.
    aiEnabled: aiMode === 'on' || (aiMode === 'auto' && hasClaudeCredentials),
    claudeModel: env.CLAUDE_MODEL || 'claude-opus-5-5',
    claudeEffort: env.CLAUDE_EFFORT ?? 'low',
    aiTimeoutMs: Number(env.AI_TIMEOUT_MS) || 45_000,
    aiMaxListings: Number(env.AI_MAX_LISTINGS) || 120,
  };
}
