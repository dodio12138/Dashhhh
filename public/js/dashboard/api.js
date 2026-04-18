export async function saveDashboardConfig(config) {
  const response = await fetch('/api/config', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(config),
  });

  const payload = await response.json();
  if (!response.ok) {
    throw new Error(payload?.error?.message || '配置保存失败');
  }

  return payload.config;
}

const DASHBOARD_DATA_CACHE_PREFIX = 'dashhhh:dashboard:languages:v1';
const DASHBOARD_DATA_STALE_MS = 5 * 60 * 1000;

function buildDashboardDataCacheKey(requestUrl) {
  return `${DASHBOARD_DATA_CACHE_PREFIX}:${requestUrl}`;
}

export function readDashboardDataCache(requestUrl) {
  try {
    const storage = window.localStorage;
    const raw = storage.getItem(buildDashboardDataCacheKey(requestUrl));
    if (!raw) return null;

    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || !parsed.payload) return null;

    const cachedAt = Number(parsed.cachedAt);
    const ageMs = Number.isFinite(cachedAt) ? Math.max(0, Date.now() - cachedAt) : null;
    return {
      payload: parsed.payload,
      cachedAt: Number.isFinite(cachedAt) ? cachedAt : null,
      ageMs,
      isStale: ageMs === null ? true : ageMs > DASHBOARD_DATA_STALE_MS,
    };
  } catch (error) {
    return null;
  }
}

export function writeDashboardDataCache(requestUrl, payload) {
  try {
    const storage = window.localStorage;
    storage.setItem(buildDashboardDataCacheKey(requestUrl), JSON.stringify({
      payload,
      cachedAt: Date.now(),
    }));
  } catch (error) {
    // Ignore cache write failures (private mode/quota/full storage).
  }
}

export async function loadDashboardConfig() {
  const response = await fetch('/api/config');
  const payload = await response.json();

  if (!response.ok) {
    throw new Error(payload?.error?.message || '配置加载失败');
  }

  return payload.config;
}

export async function resetDashboardConfig() {
  const response = await fetch('/api/config/reset', { method: 'POST' });
  const payload = await response.json();

  if (!response.ok) {
    throw new Error(payload?.error?.message || '恢复默认配置失败');
  }

  return payload.config;
}

export function buildDashboardApiUrl({ state, repos, username }) {
  const params = new URLSearchParams();

  if (state.source === 'username') {
    params.set('mode', 'aggregate');
    params.set('username', username);
  } else if (state.mode === 'single') {
    params.set('mode', 'single');
    params.set('repo', repos[0] || '');
  } else {
    params.set('mode', 'aggregate');
    params.set('repos', repos.join(','));
  }

  params.set('other', String(state.otherEnabled));
  params.set('otherThreshold', String(state.otherThreshold));
  return `/api/github/languages?${params.toString()}`;
}

export async function fetchDashboardData(requestUrl) {
  const response = await fetch(requestUrl);
  const payload = await response.json();

  if (!response.ok) {
    throw new Error(payload?.error?.message || '请求失败');
  }

  return payload;
}