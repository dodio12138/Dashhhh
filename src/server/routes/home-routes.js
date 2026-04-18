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

function readCpuTimeTotals() {
  const cpus = os.cpus() || [];
  return cpus.reduce((acc, cpu) => {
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
  return Number(Math.max(0, Math.min(100, usagePercent)).toFixed(1));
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
    const cpuUsagePercent = sampleCpuUsagePercent();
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
        cpuUsagePercent,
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