const express = require('express');
const { createErrorResponse, nowIso } = require('../utils/http');

function createConfigRouter({ configStore }) {
  const router = express.Router();

  router.get('/', (_req, res) => {
    res.json({
      config: configStore.get(),
      updatedAt: nowIso(),
    });
  });

  router.post('/', async (req, res) => {
    try {
      const next = await configStore.save(req.body || {});
      res.json({
        config: next,
        saved: true,
        updatedAt: nowIso(),
      });
    } catch (error) {
      const err = createErrorResponse('CONFIG_SAVE_FAILED', error.message || 'Failed to save config', 500);
      res.status(err.status).json(err.body);
    }
  });

  router.post('/reset', async (_req, res) => {
    try {
      const next = await configStore.reset();
      res.json({
        config: next,
        reset: true,
        updatedAt: nowIso(),
      });
    } catch (error) {
      const err = createErrorResponse('CONFIG_RESET_FAILED', error.message || 'Failed to reset config', 500);
      res.status(err.status).json(err.body);
    }
  });

  return router;
}

module.exports = {
  createConfigRouter,
};