const express = require('express');
const os = require('os');
const fs = require('fs');
const { execFile } = require('child_process');
const { promisify } = require('util');
const { nowIso } = require('../utils/http');

const execFileAsync = promisify(execFile);
const GPU_CACHE_TTL_MS = 30 * 1000;

let gpuCache = {
  value: {
    available: false,
    vendor: null,
    devices: [],
    summary: '未检测到可用 GPU',
  },
  timestamp: 0,
};

let cpuUsageSnapshot = null;
const HOST_PROC_STAT_PATH = process.env.HOST_PROC_STAT_PATH || '/host/proc/stat';

function readProcStatTotals(statPath) {
  if (!statPath || !fs.existsSync(statPath)) return null;
  try {
    const raw = fs.readFileSync(statPath, 'utf8');
    const line = raw.split('\n').find((item) => item.startsWith('cpu '));
    if (!line) return null;

    const parts = line.trim().split(/\s+/).slice(1).map((value) => Number(value));
    if (!parts.length || parts.some((value) => Number.isNaN(value))) return null;

    const idle = (parts[3] || 0) + (parts[4] || 0);
    const total = parts.reduce((sum, value) => sum + value, 0);
    if (!total) return null;

    return { idle, total, source: 'host-proc' };
  } catch (_error) {
    return null;
  }
}

function readCpuTimeTotals() {
  const hostProc = readProcStatTotals(HOST_PROC_STAT_PATH);
  if (hostProc) {
    return hostProc;
  }

  const cpus = os.cpus() || [];
  const totals = cpus.reduce((acc, cpu) => {
    const times = cpu.times || {};
    const total = (times.user || 0)
      + (times.nice || 0)
      + (times.sys || 0)
      + (times.idle || 0)
      + (times.irq || 0);

    return {
      idle: acc.idle + (times.idle || 0),
      total: acc.total + total,
    };
  }, { idle: 0, total: 0 });

  return {
    ...totals,
    source: 'container-os',
  };
}

function sampleCpuUsagePercent() {
  const current = readCpuTimeTotals();
  if (!current.total) return null;

  if (!cpuUsageSnapshot) {
    cpuUsageSnapshot = current;
    return null;
  }

  const totalDiff = current.total - cpuUsageSnapshot.total;
  const idleDiff = current.idle - cpuUsageSnapshot.idle;
  cpuUsageSnapshot = current;

  if (totalDiff <= 0) return null;
  const usagePercent = ((totalDiff - idleDiff) / totalDiff) * 100;
  return {
    value: Number(Math.max(0, Math.min(100, usagePercent)).toFixed(1)),
    source: current.source,
  };
}

function hasGenericGpuDevice() {
  return fs.existsSync('/dev/dri') || fs.existsSync('/dev/nvidia0') || fs.existsSync('/dev/nvidiactl');
}

async function detectGpuInfo() {
  const now = Date.now();
  if (now - gpuCache.timestamp < GPU_CACHE_TTL_MS) {
    return gpuCache.value;
  }

  let next = {
    available: false,
    vendor: null,
    devices: [],
    summary: '未检测到可用 GPU',
  };

  try {
    const { stdout } = await execFileAsync('nvidia-smi', [
      '--query-gpu=name,memory.total,driver_version',
      '--format=csv,noheader',
    ], {
      timeout: 1200,
      maxBuffer: 1024 * 64,
    });

    const devices = String(stdout || '')
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const parts = line.split(',').map((item) => item.trim());
        return {
          name: parts[0] || 'NVIDIA GPU',
          memory: parts[1] || '-',
          driver: parts[2] || '-',
        };
      });

    if (devices.length) {
      next = {
        available: true,
        vendor: 'NVIDIA',
        devices,
        summary: `${devices[0].name}${devices.length > 1 ? ` (+${devices.length - 1})` : ''}`,
      };
    }
  } catch (_error) {
    if (hasGenericGpuDevice()) {
      next = {
        available: true,
        vendor: 'Unknown',
        devices: [{ name: 'GPU device detected', memory: '-', driver: '-' }],
        summary: '检测到 GPU 设备（无法读取详细信息）',
      };
    }
  }

  gpuCache = {
    value: next,
    timestamp: now,
  };
  return next;
}

function createHomeRouter({ configStore, cacheTtlSeconds, dockerDiscoveryService }) {
  const router = express.Router();

  // 图片代理端点，用于绕过 CORS 和 referrer 问题
  router.get('/proxy-image', async (req, res) => {
    try {
      const { url } = req.query;
      if (!url) {
        return res.status(400).json({ error: 'URL parameter required' });
      }

      let imageUrl;
      try {
        imageUrl = Buffer.from(decodeURIComponent(url), 'base64').toString('utf8');
      } catch {
        imageUrl = decodeURIComponent(url);
      }

      // 验证 URL 是否来自允许的域名
      const allowedDomains = ['i1.hdslb.com', 'i0.hdslb.com', 'avatars.githubusercontent.com', 'github.githubassets.com'];
      const urlObj = new URL(imageUrl);
      if (!allowedDomains.some((domain) => urlObj.hostname.includes(domain))) {
        return res.status(403).json({ error: 'Domain not allowed' });
      }

      const https = require('https');
      const http = require('http');
      const protocol = imageUrl.startsWith('https') ? https : http;

      protocol.get(
        imageUrl,
        {
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
            'Referer': 'https://space.bilibili.com/',
          },
          timeout: 5000,
        },
        (imgRes) => {
          if (imgRes.statusCode !== 200) {
            return res.status(imgRes.statusCode).end();
          }

          res.set({
            'Content-Type': imgRes.headers['content-type'] || 'image/jpeg',
            'Cache-Control': 'public, max-age=86400',
            'Access-Control-Allow-Origin': '*',
          });

          imgRes.pipe(res);
        }
      ).on('error', () => {
        res.status(502).json({ error: 'Failed to fetch image' });
      });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });

  router.get('/summary', async (_req, res) => {
    const currentConfig = configStore.get();
    const gpu = await detectGpuInfo();
    const docker = dockerDiscoveryService
      ? await dockerDiscoveryService.discoverRunningServices()
      : {
        enabled: false,
        source: 'disabled',
        services: [],
        message: 'docker discovery service unavailable',
      };
    const totalMemMb = Math.round(os.totalmem() / 1024 / 1024);
    const freeMemMb = Math.round(os.freemem() / 1024 / 1024);
    const usedMemMb = Math.max(0, totalMemMb - freeMemMb);
    const usedMemPercent = totalMemMb > 0 ? Number(((usedMemMb / totalMemMb) * 100).toFixed(1)) : 0;
    const cpuUsage = sampleCpuUsagePercent();
    const dockerHost = docker && typeof docker === 'object' ? docker.host : null;
    const resolvedPlatform = dockerHost?.operatingSystem || `${os.platform()} ${os.release()}`;
    const resolvedArch = dockerHost?.architecture || os.arch();
    const runtime = {
      host: {
        hostname: os.hostname(),
        platform: resolvedPlatform,
        arch: resolvedArch,
        cpuModel: (os.cpus() || [])[0]?.model?.replace(/\s+/g, ' ').trim() || 'Unknown CPU',
        cpuCount: (os.cpus() || []).length,
        cpuUsagePercent: cpuUsage?.value ?? null,
        cpuUsageSource: cpuUsage?.source || null,
        loadAvg1m: Number(os.loadavg()[0].toFixed(2)),
        uptimeSeconds: Math.floor(os.uptime()),
      },
      gpu,
      memory: {
        totalMb: totalMemMb,
        usedMb: usedMemMb,
        freeMb: freeMemMb,
        usedPercent: usedMemPercent,
      },
      process: {
        pid: process.pid,
        uptimeSeconds: Math.floor(process.uptime()),
        rssMb: Math.round(process.memoryUsage().rss / 1024 / 1024),
      },
    };

    res.json({
      status: 'ok',
      timestamp: nowIso(),
      cacheTtlSeconds,
      runtime,
      config: {
        source: currentConfig.source,
        mode: currentConfig.mode,
        username: currentConfig.username,
        repoCount: Array.isArray(currentConfig.repos) ? currentConfig.repos.length : 0,
        chartsEnabled: Object.entries(currentConfig.chartVisibility || {})
          .filter(([, enabled]) => enabled)
          .map(([key]) => key),
      },
      modules: [
        {
          id: 'github-language',
          name: 'GitHub Language Dashboard',
          route: '/modules/github-language',
          status: 'online',
          description: 'GitHub 仓库语言构成模块页',
        },
      ],
      quickLinks: [
        {
          label: '打开 GitHub 语言模块',
          href: '/modules/github-language',
        },
        {
          label: '查看健康检查',
          href: '/api/health',
        },
        {
          label: '查看当前配置',
          href: '/api/config',
        },
      ],
      docker: {
        ...docker,
        detectedAt: nowIso(),
      },
    });
  });

  return router;
}

module.exports = {
  createHomeRouter,
};