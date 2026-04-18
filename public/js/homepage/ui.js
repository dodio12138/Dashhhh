function escapeHtml(input = '') {
  return String(input)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function formatDuration(seconds) {
  const safe = Math.max(0, Number(seconds) || 0);
  const days = Math.floor(safe / 86400);
  const hours = Math.floor((safe % 86400) / 3600);
  const minutes = Math.floor((safe % 3600) / 60);

  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
}

function detectClientSystem() {
  const uaDataPlatform = navigator.userAgentData?.platform;
  const platform = String(uaDataPlatform || navigator.platform || '').toLowerCase();
  const ua = String(navigator.userAgent || '').toLowerCase();

  if (platform.includes('mac') || ua.includes('mac os')) return 'macOS';
  if (platform.includes('win') || ua.includes('windows')) return 'Windows';
  if (platform.includes('iphone') || platform.includes('ipad') || ua.includes('iphone') || ua.includes('ipad')) return 'iOS';
  if (platform.includes('android') || ua.includes('android')) return 'Android';
  if (platform.includes('linux') || ua.includes('linux')) return 'Linux';
  return uaDataPlatform || navigator.platform || 'Unknown';
}

function getLanServiceUrl(service) {
  const browserHost = window.location.hostname || 'localhost';
  const publicPorts = Array.isArray(service?.publicPorts)
    ? service.publicPorts.map((value) => Number(value)).filter((value) => Number.isFinite(value) && value > 0)
    : [];

  if (publicPorts.length > 0) {
    const port = publicPorts[0];
    const protocol = port === 443 ? 'https' : 'http';
    return `${protocol}://${browserHost}:${port}`;
  }

  const primary = String(service?.primaryUrl || '').trim();
  if (!primary) return null;

  try {
    const parsed = new URL(primary);
    if (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1') {
      parsed.hostname = browserHost;
      return parsed.toString();
    }
    return parsed.toString();
  } catch (_error) {
    return null;
  }
}

function renderDockerCards(summary) {
  const dockerGrid = document.getElementById('dockerServicesGrid');
  const discoveryMeta = document.getElementById('dockerDiscoveryMeta');
  if (!dockerGrid || !discoveryMeta) return;

  const docker = summary.docker || {};
  const services = Array.isArray(docker.services) ? docker.services : [];
  const source = docker.source || 'unknown';

  if (!docker.enabled) {
    discoveryMeta.textContent = '检测已关闭';
    dockerGrid.innerHTML = '<div class="docker-empty">Docker 自动发现未启用</div>';
    return;
  }

  if (docker.error) {
    discoveryMeta.textContent = `检测失败 (${source})`;
    dockerGrid.innerHTML = `<div class="docker-empty">${escapeHtml(docker.error)}</div>`;
    return;
  }

  discoveryMeta.textContent = `${services.length} 服务 · ${source}`;

  if (!services.length) {
    dockerGrid.innerHTML = '<div class="docker-empty">未检测到其他运行中的 Docker 服务</div>';
    return;
  }

  dockerGrid.innerHTML = services.map((service) => {
    const serviceUrl = getLanServiceUrl(service);
    return `
    <article class="docker-service-card">
      <div class="docker-service-head">
        <strong>${escapeHtml(service.name || '-')}</strong>
        <span class="docker-state">${escapeHtml(service.state || '-')}</span>
      </div>
      <div class="docker-service-row"><span>镜像</span><span>${escapeHtml(service.image || '-')}</span></div>
      <div class="docker-service-row"><span>端口</span><span>${escapeHtml(service.ports || '-')}</span></div>
      <div class="docker-service-row"><span>状态</span><span>${escapeHtml(service.status || '-')}</span></div>
      ${serviceUrl ? `<a class="docker-link" href="${escapeHtml(serviceUrl)}" target="_blank" rel="noreferrer noopener">打开服务</a>` : '<span class="docker-link disabled">无可用端口</span>'}
    </article>
  `;
  }).join('');
}

export function renderHomeSummary(summary) {
  const systemStatusList = document.getElementById('systemStatusList');
  const quickLinksList = document.getElementById('quickLinksList');
  const moduleStatusList = document.getElementById('moduleStatusList');
  const statusPill = document.getElementById('homeStatusPill');
  const moduleCount = document.getElementById('homeModuleCount');

  if (statusPill) {
    statusPill.textContent = summary.status === 'ok' ? 'System Online' : 'Status Unknown';
  }

  if (moduleCount) {
    moduleCount.textContent = `${summary.modules.length} active module(s)`;
  }

  if (systemStatusList) {
    const host = summary.runtime?.host || {};
    const gpu = summary.runtime?.gpu || {};
    const memory = summary.runtime?.memory || {};
    const runtimeProcess = summary.runtime?.process || {};
    const clientSystem = detectClientSystem();

    systemStatusList.innerHTML = [
      ['系统', clientSystem],
      ['架构', host.arch || '-'],
      ['CPU', host.cpuModel || '-'],
      ['CPU占用', Number.isFinite(host.cpuUsagePercent) ? `${host.cpuUsagePercent}%` : '-'],
      ['GPU', gpu.summary || (gpu.available ? '已检测到' : '未检测到可用 GPU')],
      ['负载(1m)', host.loadAvg1m ?? '-'],
      ['内存占用', Number.isFinite(memory.usedPercent) ? `${memory.usedPercent}%` : '-'],
      ['主机运行', formatDuration(host.uptimeSeconds)],
      ['进程运行', formatDuration(runtimeProcess.uptimeSeconds)],
    ].map(([label, value]) => `
      <div class="status-row">
        <strong>${label}</strong>
        <span>${value}</span>
      </div>
    `).join('');
  }

  if (quickLinksList) {
    quickLinksList.innerHTML = summary.quickLinks.map((item) => `
      <div class="quick-link-item">
        <a href="${item.href}">${item.label}</a>
        <span>${item.href}</span>
      </div>
    `).join('');
  }

  if (moduleStatusList) {
    moduleStatusList.innerHTML = summary.modules.map((module) => `
      <div class="module-status-row">
        <div>
          <strong>${escapeHtml(module.name)}</strong>
          <div>${escapeHtml(module.description)}</div>
        </div>
        <div class="module-state-pill">${escapeHtml(module.status)}</div>
      </div>
    `).join('');
  }

  renderDockerCards(summary);
}

export function renderHomeSummaryError(message) {
  const targets = ['systemStatusList', 'quickLinksList', 'moduleStatusList', 'dockerServicesGrid'];
  targets.forEach((id) => {
    const element = document.getElementById(id);
    if (element) {
      element.innerHTML = `<div class="status-row"><strong>加载失败</strong><span>${escapeHtml(message)}</span></div>`;
    }
  });

  const discoveryMeta = document.getElementById('dockerDiscoveryMeta');
  if (discoveryMeta) {
    discoveryMeta.textContent = '加载失败';
  }
}