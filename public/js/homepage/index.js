import { fetchHomeSummary } from './api.js';
import { renderHomeSummary, renderHomeSummaryError } from './ui.js';

const HOME_SUMMARY_REFRESH_MS = 10000;

function updateClock() {
  const clock = document.getElementById('homeClock');
  if (!clock) return;
  clock.textContent = new Date().toLocaleString('zh-CN');
}

function bindHomepageEvents() {
  const scrollBtn = document.getElementById('scrollModulesBtn');
  const moduleSection = document.getElementById('moduleSection');

  scrollBtn?.addEventListener('click', () => {
    moduleSection?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
}

// ========== Bilibili 和 GitHub 数据加载 ==========

const PROFILE_CONFIG_KEY = 'dashhhh:profile:config';

function normalizeProfileConfig(input = {}) {
  const defaults = {
    bilibiliUsername: '兜丢兜大王',
    githubUsername: 'dodio12138',
    githubRepos: [],
  };

  const hasBilibili = Object.prototype.hasOwnProperty.call(input, 'bilibiliUsername');
  const bilibiliUsername = hasBilibili
    ? String(input.bilibiliUsername || '').trim()
    : defaults.bilibiliUsername;

  const githubUsernameRaw = input.githubUsername ?? input.username;
  const githubUsername = String(githubUsernameRaw || '').trim() || defaults.githubUsername;

  const reposRaw = Array.isArray(input.githubRepos)
    ? input.githubRepos
    : Array.isArray(input.repos)
      ? input.repos
      : defaults.githubRepos;

  const githubRepos = reposRaw.map((repo) => String(repo || '').trim()).filter(Boolean);

  return {
    bilibiliUsername,
    githubUsername,
    githubRepos,
  };
}

async function loadProfileConfig() {
  let localConfig = {};
  try {
    const stored = localStorage.getItem(PROFILE_CONFIG_KEY);
    if (stored) {
      localConfig = JSON.parse(stored);
    }
  } catch {
    // 忽略本地缓存解析错误
  }

  try {
    const response = await fetch('/api/config');
    const payload = await response.json();
    if (!response.ok) throw new Error(payload?.error?.message || `HTTP ${response.status}`);

    const normalized = normalizeProfileConfig({ ...localConfig, ...(payload.config || {}) });
    localStorage.setItem(PROFILE_CONFIG_KEY, JSON.stringify(normalized));
    return normalized;
  } catch {
    return normalizeProfileConfig(localConfig);
  }
}

async function saveProfileConfig(config) {
  const normalized = normalizeProfileConfig(config);

  try {
    localStorage.setItem(PROFILE_CONFIG_KEY, JSON.stringify(normalized));
  } catch {
    // 忽略本地存储错误
  }

  try {
    const currentRes = await fetch('/api/config');
    const currentPayload = await currentRes.json();
    const currentConfig = currentRes.ok ? (currentPayload.config || {}) : {};

    const nextServerConfig = {
      ...currentConfig,
      username: normalized.githubUsername,
      repos: normalized.githubRepos,
      bilibiliUsername: normalized.bilibiliUsername,
    };

    const saveRes = await fetch('/api/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(nextServerConfig),
    });

    const savePayload = await saveRes.json();
    if (!saveRes.ok) {
      throw new Error(savePayload?.error?.message || `HTTP ${saveRes.status}`);
    }
  } catch (error) {
    console.warn(`配置同步到服务端失败: ${error.message}`);
  }
}

// 获取 Bilibili 用户信息
async function fetchBilibiliUser(username) {
  try {
    const response = await fetch(`/api/bilibili/user/${encodeURIComponent(username)}`);
    const json = await response.json();
    if (!response.ok) {
      throw new Error(json?.error?.message || `HTTP ${response.status}`);
    }
    if (json.status !== 'ok' || !json.data) throw new Error(json.error || 'Unknown error');
    return json.data;
  } catch (error) {
    throw new Error(`获取 Bilibili 数据失败: ${error.message}`);
  }
}

// 获取 GitHub 语言数据
async function fetchGithubLanguages(config) {
  try {
    const params = new URLSearchParams();
    if (config.githubUsername) {
      params.append('username', config.githubUsername);
    }
    if (Array.isArray(config.githubRepos) && config.githubRepos.length > 0) {
      params.append('repos', config.githubRepos.join(','));
      params.append('mode', 'aggregate');
    } else if (config.githubUsername) {
      params.append('source', 'username');
    }
    const response = await fetch(`/api/github/languages?${params.toString()}`);
    const json = await response.json();
    if (!response.ok) {
      throw new Error(json?.error?.message || `HTTP ${response.status}`);
    }
    if (json.data?.languages) {
      return json.data;
    }
    if (Array.isArray(json.languages)) {
      return json;
    }
    throw new Error('No language data');
  } catch (error) {
    throw new Error(`获取 GitHub 数据失败: ${error.message}`);
  }
}

// 获取 GitHub 用户信息
async function fetchGithubUserInfo(username) {
  try {
    const response = await fetch(`https://api.github.com/users/${encodeURIComponent(username)}`);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.json();
  } catch (error) {
    console.warn(`获取 GitHub 用户信息失败: ${error.message}`);
    return null;
  }
}

// 格式化字节数
function formatBytes(bytes) {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${(bytes / Math.pow(k, i)).toFixed(2)} ${sizes[i]}`;
}

function getBilibiliProfileUrl(data, username) {
  if (data?.mid) {
    return `https://space.bilibili.com/${encodeURIComponent(data.mid)}`;
  }
  return `https://search.bilibili.com/upuser?keyword=${encodeURIComponent(username || '')}`;
}

function getBilibiliAvatarUrl(data) {
  if (data?.avatar) {
    // 使用代理端点而不是直接使用原始 URL
    return `/api/home/proxy-image?url=${encodeURIComponent(btoa(data.avatar))}`;
  }
  return 'https://api.iconify.design/simple-icons:bilibili.svg?color=%2300A1D6';
}

function getGithubProfileUrl(username) {
  return `https://github.com/${encodeURIComponent(username || '')}`;
}

// 渲染 Bilibili 信息
async function renderBilibiliInfo(config) {
  const container = document.getElementById('bilibiliContent');

  if (!config.bilibiliUsername) {
    container.innerHTML = '<p style="color: rgba(246, 249, 255, 0.6); font-size: 12px;">未配置</p>';
    return;
  }

  try {
    const data = await fetchBilibiliUser(config.bilibiliUsername);
    const profileUrl = getBilibiliProfileUrl(data, config.bilibiliUsername);
    const avatarUrl = getBilibiliAvatarUrl(data);

    const html = `
      <a class="platform-link-card" href="${profileUrl}" target="_blank" rel="noreferrer noopener">
        <div class="platform-row">
          <img class="user-avatar-mini" src="${avatarUrl}" alt="${data.name}" referrerpolicy="no-referrer-when-downgrade" />
          <div class="user-info-text-mini">
            <p class="user-name-mini">${data.name}</p>
          </div>
          <span class="stat-value bilibili-stat-value">粉丝 ${Number(data.followers).toLocaleString('zh-CN')}</span>
        </div>
      </a>
    `;
    container.innerHTML = html;
  } catch (error) {
    container.innerHTML = `<div class="error-message">${error.message}</div>`;
  }
}

// 渲染 GitHub 信息
async function renderGithubInfo(config) {
  const container = document.getElementById('githubContent');

  if (!config.githubUsername && (!config.githubRepos || config.githubRepos.length === 0)) {
    container.innerHTML = '<p style="color: rgba(246, 249, 255, 0.6); font-size: 12px;">未配置</p>';
    return;
  }

  try {
    const langData = await fetchGithubLanguages(config);
    let userInfo = null;
    if (config.githubUsername) {
      userInfo = await fetchGithubUserInfo(config.githubUsername);
    }

    const totalBytes = langData.totalBytes || 0;
    const profileUrl = getGithubProfileUrl(config.githubUsername || userInfo?.login || '');
    const avatarUrl = userInfo?.avatar_url || 'https://github.githubassets.com/favicons/favicon.svg';
    const displayName = userInfo?.name || userInfo?.login || config.githubUsername || 'GitHub User';

    const html = `
      <a class="platform-link-card" href="${profileUrl}" target="_blank" rel="noreferrer noopener">
        <div class="platform-row">
          <img class="user-avatar-mini" src="${avatarUrl}" alt="${displayName}" referrerpolicy="no-referrer-when-downgrade" />
          <div class="user-info-text-mini">
            <p class="user-name-mini">${displayName}</p>
          </div>
          <span class="stat-value github-stat-value">代码 ${formatBytes(totalBytes)}</span>
        </div>
      </a>
    `;

    container.innerHTML = html;
  } catch (error) {
    container.innerHTML = `<div class="error-message">${error.message}</div>`;
  }
}

// 刷新所有数据
async function refreshStats() {
  const config = await loadProfileConfig();
  await Promise.all([renderBilibiliInfo(config), renderGithubInfo(config)]);
}

// Bilibili 设置模态框处理
function bindBilibiliSettings() {
  const settingsBtn = document.getElementById('bilibiliSettingsBtn');
  const modal = document.getElementById('bilibiliSettingsModal');
  const backdrop = document.getElementById('bilibiliModalBackdrop');
  const closeBtn = document.getElementById('closeBilibiliModal');
  const cancelBtn = document.getElementById('cancelBilibiliSettings');
  const saveBtn = document.getElementById('saveBilibiliSettings');
  const usernameField = document.getElementById('bilibiliUsernameField');

  if (!settingsBtn || !modal) return;

  function openModal() {
    loadProfileConfig()
      .then((config) => {
        usernameField.value = config.bilibiliUsername || '';
        modal.style.display = 'flex';
      })
      .catch(() => {
        usernameField.value = '';
        modal.style.display = 'flex';
      });
  }

  function closeModal() {
    modal.style.display = 'none';
  }

  async function saveSettings() {
    const username = (usernameField.value || '').trim();
    if (!username) {
      alert('请输入 Bilibili 用户名');
      return;
    }
    const config = await loadProfileConfig();
    config.bilibiliUsername = username;
    await saveProfileConfig(config);
    closeModal();
    refreshStats();
  }

  settingsBtn.addEventListener('click', openModal);
  closeBtn?.addEventListener('click', closeModal);
  backdrop?.addEventListener('click', closeModal);
  cancelBtn?.addEventListener('click', closeModal);
  saveBtn?.addEventListener('click', saveSettings);
}

function initHomepage() {
  bindHomepageEvents();
  bindBilibiliSettings();
  updateClock();
  window.setInterval(updateClock, 1000);

  const loadSummary = () => {
    fetchHomeSummary()
      .then(renderHomeSummary)
      .catch((error) => {
        renderHomeSummaryError(error.message);
      });
  };

  loadSummary();
  window.setInterval(loadSummary, HOME_SUMMARY_REFRESH_MS);

  // 加载个人统计数据
  loadProfileConfig().then((config) => Promise.all([renderBilibiliInfo(config), renderGithubInfo(config)]));

  // 刷新按钮
  document.getElementById('refreshStatsBtn')?.addEventListener('click', refreshStats);
}

initHomepage();