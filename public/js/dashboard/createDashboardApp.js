import { FALLBACK_CONFIG, applyConfigToUI, createDashboardState, createLanguageColorResolver, getConfigFromUI, parseReposInput, syncJsonEditor } from './config.js';
import {
  buildDashboardApiUrl,
  fetchDashboardData,
  loadDashboardConfig,
  readDashboardDataCache,
  resetDashboardConfig,
  saveDashboardConfig,
  writeDashboardDataCache,
} from './api.js';
import { createDashboardCharts } from './charts.js';
import { getDashboardElements } from './dom.js';
import { createDashboardUi } from './ui.js';

export function initDashboardApp() {
  const state = createDashboardState();
  const els = getDashboardElements();
  let saveTimer = null;
  const colorForLanguage = createLanguageColorResolver();
  const parseRepos = () => parseReposInput(els.reposInput.value || '');
  const getConfig = () => getConfigFromUI({ state, els, parseRepos });
  const syncEditor = () => syncJsonEditor({ els, getConfig });

  const ui = createDashboardUi({
    state,
    els,
    parseRepos,
    colorForLanguage,
    getConfig,
    syncEditor,
  });
  const charts = createDashboardCharts({ state, els, colorForLanguage });

  function renderPayload(payload) {
    state.data = payload;
    ui.renderViewLayout();
    charts.renderCharts(payload);
    ui.renderDetails(payload);
    ui.renderDashboardTitle(payload);
    els.lastUpdated.textContent = `最后更新时间: ${new Date(payload.fetchedAt).toLocaleString()}`;
  }

  function applyDashboardConfig(config = {}) {
    applyConfigToUI({
      state,
      els,
      config,
      parseRepos,
      renderViewLayout: ui.renderViewLayout,
      renderConfigSummary: ui.renderConfigSummary,
      renderDashboardTitle: ui.renderDashboardTitle,
      syncEditor,
    });
  }

  function scheduleSaveConfig() {
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(async () => {
      try {
        await saveDashboardConfig(getConfig());
        ui.setStatus('配置已自动保存。');
      } catch (error) {
        ui.setStatus(`自动保存失败: ${error.message}`, true);
      }
    }, 500);
  }

  async function loadData(manual = false) {
    try {
      const repos = parseRepos();
      const username = (els.usernameInput.value || '').trim();

      if (state.source === 'username') {
        if (!username) {
          ui.setStatus('请先输入 GitHub 用户名，例如 torvalds', true);
          return;
        }
      } else if (!repos.length) {
        ui.setStatus('请先输入至少一个仓库，例如 owner/repo', true);
        return;
      }

      if (state.source === 'username' && state.mode !== 'aggregate') {
        state.mode = 'aggregate';
        applyDashboardConfig(getConfig());
      }

      const requestUrl = buildDashboardApiUrl({ state, repos, username });
      const cached = readDashboardDataCache(requestUrl);
      let renderedFromCache = false;

      if (cached?.payload) {
        renderPayload(cached.payload);
        renderedFromCache = true;

        if (manual) {
          ui.setStatus('已显示上次缓存，正在后台刷新...');
        } else if (cached.isStale) {
          ui.setStatus('已加载上次缓存数据，正在后台静默刷新...');
        } else {
          ui.setStatus('已加载缓存数据，正在后台静默刷新...');
        }
      } else if (state.source === 'repos' && state.mode === 'single' && repos.length > 1) {
        ui.setStatus('单仓库模式下将只使用第一个仓库。');
      } else if (state.source === 'username') {
        ui.setStatus(manual ? '正在刷新用户公开仓库语言数据...' : '正在加载用户公开仓库语言数据...');
      } else {
        ui.setStatus(manual ? '正在刷新数据...' : '正在加载数据...');
      }

      const payload = await fetchDashboardData(requestUrl);
      renderPayload(payload);
      writeDashboardDataCache(requestUrl, payload);

      if (!payload.languages.length) {
        ui.setStatus('当前输入无可展示的语言数据。');
        return;
      }

      ui.setStatus(
        renderedFromCache
          ? `后台刷新完成，已更新 ${payload.languages.length} 项语言数据，覆盖 ${payload.repoCount || 0} 个仓库。`
          : `已加载 ${payload.languages.length} 项语言数据，覆盖 ${payload.repoCount || 0} 个仓库。`,
      );
    } catch (error) {
      if (state.data) {
        ui.setStatus(`后台刷新失败，当前展示为缓存数据: ${error.message}`, true);
      } else {
        ui.setStatus(`加载失败: ${error.message}`, true);
        els.detailList.innerHTML = '<p>加载失败，请检查仓库权限、token 或稍后重试。</p>';
      }
    }
  }

  function bindChartVisibilityEvents() {
    const pairs = [
      ['donut', els.showDonutToggle],
      ['bar', els.showBarToggle],
      ['detail', els.showDetailToggle],
      ['repoBreakdown', els.showRepoBreakdownToggle],
    ];

    pairs.forEach(([key, checkbox]) => {
      checkbox.addEventListener('change', () => {
        state.chartVisibility[key] = checkbox.checked;
        ui.renderViewLayout();
        ui.refreshConfigView();
        scheduleSaveConfig();
        if (state.data) charts.renderCharts(state.data);
      });
    });
  }

  function bindEvents() {
    let resizeTimer = null;
    window.addEventListener('resize', () => {
      if (resizeTimer) clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        if (state.data) charts.renderCharts(state.data);
      }, 120);
    });

    els.openSettingsBtn.addEventListener('click', ui.openSettingsPanel);
    els.closeSettingsBtn.addEventListener('click', ui.closeSettingsPanel);
    els.settingsBackdrop.addEventListener('click', ui.closeSettingsPanel);

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && state.settingsOpen) ui.closeSettingsPanel();
    });

    els.sourceBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        state.source = btn.dataset.source;
        applyDashboardConfig(getConfig());
        scheduleSaveConfig();
        loadData();
      });
    });

    els.modeBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        state.mode = btn.dataset.mode;
        applyDashboardConfig(getConfig());
        scheduleSaveConfig();
        loadData();
      });
    });

    bindChartVisibilityEvents();

    els.otherToggle.addEventListener('change', () => {
      state.otherEnabled = els.otherToggle.checked;
      ui.refreshConfigView();
      scheduleSaveConfig();
      loadData();
    });

    els.otherThreshold.addEventListener('change', () => {
      const next = Number(els.otherThreshold.value);
      state.otherThreshold = Number.isNaN(next) ? 1 : Math.max(0, Math.min(20, next));
      els.otherThreshold.value = String(state.otherThreshold);
      ui.refreshConfigView();
      scheduleSaveConfig();
      loadData();
    });

    els.refreshBtn.addEventListener('click', () => loadData(true));

    els.reposInput.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        ui.renderConfigSummary();
        loadData();
      }
    });
    els.reposInput.addEventListener('input', () => {
      ui.refreshConfigView();
      scheduleSaveConfig();
    });

    els.usernameInput.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        state.source = 'username';
        applyDashboardConfig(getConfig());
        loadData();
      }
    });
    els.usernameInput.addEventListener('input', () => {
      ui.refreshConfigView();
      scheduleSaveConfig();
    });

    els.applyJsonBtn.addEventListener('click', () => {
      try {
        applyDashboardConfig(JSON.parse(els.configJsonInput.value || '{}'));
        scheduleSaveConfig();
        loadData();
      } catch (error) {
        ui.setStatus(`JSON 解析失败: ${error.message}`, true);
      }
    });

    els.saveConfigBtn.addEventListener('click', async () => {
      try {
        await saveDashboardConfig(getConfig());
        syncEditor();
        ui.setStatus('配置已保存。');
      } catch (error) {
        ui.setStatus(`配置保存失败: ${error.message}`, true);
      }
    });

    els.resetDefaultBtn.addEventListener('click', async () => {
      try {
        const config = await resetDashboardConfig();
        applyDashboardConfig(config);
        loadData();
        ui.setStatus('已恢复默认配置。');
      } catch (error) {
        ui.setStatus(`恢复默认配置失败: ${error.message}`, true);
      }
    });
  }

  async function init() {
    bindEvents();
    ui.renderSettingsPanel();

    try {
      const config = await loadDashboardConfig();
      applyDashboardConfig(config);
    } catch (error) {
      ui.setStatus(`配置加载失败，已使用本地默认值: ${error.message}`, true);
      applyDashboardConfig(FALLBACK_CONFIG);
    }

    loadData();
  }

  init();
}