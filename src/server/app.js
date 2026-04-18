const express = require('express');
const path = require('path');
const {
  PUBLIC_DIR,
  CACHE_TTL_SECONDS,
  DOCKER_DISCOVERY_ENABLED,
  DOCKER_SOCKET_PATH,
  DOCKER_DISCOVERY_TIMEOUT_MS,
  APP_CONTAINER_NAME,
  BILIBILI_DEFAULT_MID,
} = require('./config/env');
const { nowIso } = require('./utils/http');
const { createCacheService } = require('./services/cache-service');
const { createConfigRouter } = require('./routes/config-routes');
const { createGitHubRouter } = require('./routes/github-routes');
const { createHomeRouter } = require('./routes/home-routes');
const { createBilibiliRouter } = require('./routes/bilibili-routes');
const { createBilibiliService } = require('./services/bilibili-service');
const { createDockerDiscoveryService } = require('./services/docker-discovery-service');

function createApp({ configStore, githubService }) {
  const app = express();
  const cacheService = createCacheService({ ttlSeconds: CACHE_TTL_SECONDS });
  const bilibiliService = createBilibiliService({
    cacheService,
    cacheTtlSeconds: CACHE_TTL_SECONDS,
    defaultMid: BILIBILI_DEFAULT_MID,
  });
  const dockerDiscoveryService = createDockerDiscoveryService({
    enabled: DOCKER_DISCOVERY_ENABLED,
    socketPath: DOCKER_SOCKET_PATH,
    timeoutMs: DOCKER_DISCOVERY_TIMEOUT_MS,
    appContainerName: APP_CONTAINER_NAME,
  });

  app.use(express.json());
  app.use(express.static(PUBLIC_DIR));

  app.use('/api/config', createConfigRouter({ configStore }));
  app.use('/api/github', createGitHubRouter({ cacheService, configStore, githubService }));
  app.use('/api/bilibili', createBilibiliRouter({ bilibiliService, cacheService }));
  app.use('/api/home', createHomeRouter({
    configStore,
    cacheTtlSeconds: CACHE_TTL_SECONDS,
    dockerDiscoveryService,
  }));

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      timestamp: nowIso(),
      cacheTtlSeconds: CACHE_TTL_SECONDS,
    });
  });

  app.get(['/dashboard', '/modules/github-language', '/github-language'], (_req, res) => {
    res.sendFile(path.join(PUBLIC_DIR, 'pages', 'dashboard', 'index.html'));
  });

  app.get('/', (_req, res) => {
    res.sendFile(path.join(PUBLIC_DIR, 'index.html'));
  });

  app.get('*', (_req, res) => {
    res.sendFile(path.join(PUBLIC_DIR, 'index.html'));
  });

  return app;
}

module.exports = {
  createApp,
};