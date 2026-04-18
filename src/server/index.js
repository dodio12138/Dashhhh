const { PORT, CACHE_TTL_SECONDS, DATA_DIR, CONFIG_FILE, GITHUB_TOKEN } = require('./config/env');
const { createApp } = require('./app');
const { createConfigStore } = require('./services/config-store');
const { createGitHubService } = require('./services/github-service');

async function startServer() {
  const configStore = createConfigStore({ dataDir: DATA_DIR, configFile: CONFIG_FILE });
  await configStore.load();

  const githubService = createGitHubService({ githubToken: GITHUB_TOKEN });
  const app = createApp({ configStore, githubService });

  app.listen(PORT, () => {
    console.log(`server listening on port ${PORT}`);
    console.log(`cache ttl = ${CACHE_TTL_SECONDS}s`);
  });
}

module.exports = {
  startServer,
};