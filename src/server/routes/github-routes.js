const express = require('express');
const { createErrorResponse, nowIso } = require('../utils/http');
const { buildCacheKey, collectLanguages, normalizeLanguages } = require('../services/language-service');

function createGitHubRouter({ cacheService, configStore, githubService }) {
  const router = express.Router();

  router.get('/languages', async (req, res) => {
    try {
      const persistedConfig = configStore.get();
      const requestedSource = String(req.query.source || '').trim().toLowerCase();
      const requestedMode = String(req.query.mode || '').trim().toLowerCase();
      const requestedRepo = String(req.query.repo || '').trim();
      const requestedReposRaw = String(req.query.repos || '').trim();
      const requestedUsername = String(req.query.username || '').trim();

      const hasExplicitTarget = Boolean(requestedRepo || requestedReposRaw || requestedUsername);
      const source = requestedSource || (hasExplicitTarget ? (requestedUsername ? 'username' : 'repos') : persistedConfig.source);
      const mode = requestedMode || (source === 'username' ? 'aggregate' : persistedConfig.mode);
      const repo = requestedRepo;
      const reposRaw = requestedReposRaw || persistedConfig.repos.join(',');
      const username = requestedUsername || persistedConfig.username;

      const otherEnabled = configStore.parseBoolean(req.query.other, persistedConfig.otherEnabled);
      const otherThreshold = configStore.clampThreshold(req.query.otherThreshold ?? persistedConfig.otherThreshold);

      let repos = [];
      const resolvedSource = source === 'username' ? 'username' : 'repos';
      const normalizedReposFromInput = reposRaw.split(',').map((item) => item.trim()).filter(Boolean);

      let requestCacheKey = null;
      if (mode === 'single' && repo) {
        requestCacheKey = buildCacheKey({
          mode: 'single:repos',
          repos: [repo],
          otherEnabled,
          otherThreshold,
        });
      } else if (mode === 'aggregate' && resolvedSource === 'repos' && normalizedReposFromInput.length) {
        requestCacheKey = buildCacheKey({
          mode: 'aggregate:repos',
          repos: normalizedReposFromInput,
          otherEnabled,
          otherThreshold,
        });
      } else if (mode === 'aggregate' && resolvedSource === 'username' && username) {
        // Username aggregate cache avoids fetching repo list from GitHub on every page load.
        requestCacheKey = buildCacheKey({
          mode: `aggregate:username:${username.toLowerCase()}`,
          repos: ['__username_aggregate__'],
          otherEnabled,
          otherThreshold,
        });
      }

      if (requestCacheKey) {
        const requestCached = cacheService.get(requestCacheKey);
        if (requestCached) {
          return res.json(requestCached);
        }
      }

      if (mode === 'single') {
        if (!repo) {
          const err = createErrorResponse('INVALID_INPUT', 'Missing required query: repo for mode=single', 400);
          return res.status(err.status).json(err.body);
        }
        repos = [repo];
      } else if (mode === 'aggregate') {
        if (resolvedSource === 'username') {
          repos = await githubService.fetchUserPublicRepos(username);
        } else {
          repos = reposRaw.split(',').map((item) => item.trim()).filter(Boolean);
        }

        if (!repos.length) {
          const message = resolvedSource === 'username'
            ? 'Missing required query: username for source=username'
            : 'Missing required query: repos for source=repos';
          const err = createErrorResponse('INVALID_INPUT', message, 400);
          return res.status(err.status).json(err.body);
        }
      } else {
        repos = repo
          ? [repo]
          : reposRaw.split(',').map((item) => item.trim()).filter(Boolean);

        if (!repos.length && username && resolvedSource === 'username') {
          repos = await githubService.fetchUserPublicRepos(username);
        }

        if (!repos.length) {
          const err = createErrorResponse('INVALID_INPUT', 'Provide repo, repos, or username query parameter', 400);
          return res.status(err.status).json(err.body);
        }
      }

      if (username && mode === 'single') {
        const err = createErrorResponse('INVALID_INPUT', 'username is only supported for aggregate mode', 400);
        return res.status(err.status).json(err.body);
      }

      const resolvedMode = mode || (repos.length > 1 ? 'aggregate' : 'single');
      const cacheKey = buildCacheKey({
        mode: `${resolvedMode}:${resolvedSource}:${username || ''}`,
        repos,
        otherEnabled,
        otherThreshold,
      });

      const cached = cacheService.get(cacheKey);
      if (cached) {
        return res.json(cached);
      }

      const languageData = await collectLanguages({
        repos,
        otherEnabled,
        otherThreshold,
        githubService,
      });
      const normalized = normalizeLanguages(languageData.aggregated, otherEnabled, otherThreshold);

      const response = {
        repo: resolvedMode === 'single' ? repos[0] : repos.join(','),
        mode: resolvedMode,
        source: resolvedSource,
        username: resolvedSource === 'username' ? username : null,
        repoCount: repos.length,
        repos,
        other: {
          enabled: otherEnabled,
          thresholdPercent: otherThreshold,
        },
        totalBytes: normalized.totalBytes,
        languages: normalized.languages,
        repoBreakdown: languageData.repoBreakdown,
        fetchedAt: nowIso(),
      };

      cacheService.set(cacheKey, response);
      if (requestCacheKey && requestCacheKey !== cacheKey) {
        cacheService.set(requestCacheKey, response);
      }
      return res.json(response);
    } catch (error) {
      const err = createErrorResponse('UPSTREAM_ERROR', error.message || 'Unexpected server error', 502);
      return res.status(err.status).json(err.body);
    }
  });

  return router;
}

module.exports = {
  createGitHubRouter,
};