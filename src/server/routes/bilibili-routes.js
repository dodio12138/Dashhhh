const express = require('express');
const { createErrorResponse, nowIso } = require('../utils/http');

function createBilibiliRouter({ bilibiliService, cacheService }) {
  const router = express.Router();

  /**
   * 获取 Bilibili 用户信息
   * GET /api/bilibili/user/:username
   */
  router.get('/user/:username', async (req, res) => {
    try {
      const { username } = req.params;

      if (!username || !username.trim()) {
        const err = createErrorResponse('INVALID_USERNAME', 'Username is required', 400);
        return res.status(err.status).json(err.body);
      }

      const userInfo = await bilibiliService.getUserInfo(username.trim());

      res.json({
        status: 'ok',
        timestamp: nowIso(),
        data: userInfo,
      });
    } catch (error) {
      const status = error.code === 'BILIBILI_USER_NOT_FOUND' ? 404 : 502;
      const err = createErrorResponse(error.code || 'BILIBILI_FETCH_FAILED', error.message || 'Failed to fetch user info', status);
      res.status(err.status).json(err.body);
    }
  });

  /**
   * 健康检查
   * GET /api/bilibili/health
   */
  router.get('/health', (_req, res) => {
    res.json({
      status: 'ok',
      timestamp: nowIso(),
      service: 'bilibili',
    });
  });

  return router;
}

module.exports = {
  createBilibiliRouter,
};
