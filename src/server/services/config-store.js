const fs = require('fs/promises');
const { DEFAULT_USER_CONFIG } = require('../config/default-config');

function clampThreshold(value) {
  const parsed = Number(value);
  if (Number.isNaN(parsed)) return 1;
  return Math.max(0, Math.min(100, parsed));
}

function parseBoolean(value, defaultValue) {
  if (value === undefined) return defaultValue;
  if (typeof value === 'boolean') return value;
  const normalized = String(value).toLowerCase();
  if (normalized === 'true' || normalized === '1' || normalized === 'yes') return true;
  if (normalized === 'false' || normalized === '0' || normalized === 'no') return false;
  return defaultValue;
}

function sanitizeRepos(repos) {
  if (!Array.isArray(repos)) return [...DEFAULT_USER_CONFIG.repos];
  return repos.map((repo) => String(repo || '').trim()).filter(Boolean);
}

function sanitizeChartVisibility(input = {}) {
  return {
    donut: parseBoolean(input.donut, DEFAULT_USER_CONFIG.chartVisibility.donut),
    bar: parseBoolean(input.bar, DEFAULT_USER_CONFIG.chartVisibility.bar),
    detail: parseBoolean(input.detail, DEFAULT_USER_CONFIG.chartVisibility.detail),
    repoBreakdown: parseBoolean(input.repoBreakdown, DEFAULT_USER_CONFIG.chartVisibility.repoBreakdown),
  };
}

function sanitizeUserConfig(input = {}) {
  const next = { ...DEFAULT_USER_CONFIG };

  const source = String(input.source || next.source).toLowerCase();
  next.source = source === 'username' ? 'username' : 'repos';

  const mode = String(input.mode || next.mode).toLowerCase();
  next.mode = mode === 'single' ? 'single' : 'aggregate';

  const view = String(input.view || next.view).toLowerCase();
  next.view = (view === 'donut+detail' || view === 'donut+bar+detail') ? view : 'donut+bar';

  next.username = String(input.username || next.username).trim() || DEFAULT_USER_CONFIG.username;
  next.bilibiliUsername = String(input.bilibiliUsername || next.bilibiliUsername).trim() || DEFAULT_USER_CONFIG.bilibiliUsername;
  next.repos = sanitizeRepos(input.repos);
  next.chartVisibility = sanitizeChartVisibility(input.chartVisibility);
  next.otherEnabled = parseBoolean(input.otherEnabled, next.otherEnabled);
  next.otherThreshold = clampThreshold(input.otherThreshold ?? next.otherThreshold);

  return next;
}

function createConfigStore({ dataDir, configFile }) {
  let persistedConfig = { ...DEFAULT_USER_CONFIG };

  async function load() {
    try {
      await fs.mkdir(dataDir, { recursive: true });
      const raw = await fs.readFile(configFile, 'utf8');
      persistedConfig = sanitizeUserConfig(JSON.parse(raw));
    } catch (error) {
      if (error.code === 'ENOENT') {
        persistedConfig = { ...DEFAULT_USER_CONFIG };
        await fs.writeFile(configFile, JSON.stringify(persistedConfig, null, 2), 'utf8');
        return persistedConfig;
      }
      throw error;
    }

    return persistedConfig;
  }

  async function save(config) {
    const sanitized = sanitizeUserConfig(config);
    await fs.mkdir(dataDir, { recursive: true });
    await fs.writeFile(configFile, JSON.stringify(sanitized, null, 2), 'utf8');
    persistedConfig = sanitized;
    return persistedConfig;
  }

  async function reset() {
    return save(DEFAULT_USER_CONFIG);
  }

  function get() {
    return persistedConfig;
  }

  return {
    load,
    save,
    reset,
    get,
    sanitizeUserConfig,
    parseBoolean,
    clampThreshold,
  };
}

module.exports = {
  createConfigStore,
};