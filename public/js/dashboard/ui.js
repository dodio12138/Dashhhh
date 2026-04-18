export function createDashboardUi({ state, els, parseRepos, colorForLanguage, getConfig, syncEditor }) {
  function setStatus(message, isError = false) {
    els.status.textContent = message;
    els.status.classList.toggle('error', isError);
  }

  function renderConfigSummary() {
    const sourceText = state.source === 'username'
      ? `用户名: ${(els.usernameInput.value || '').trim() || '--'}`
      : `仓库数: ${parseRepos().length}`;
    const modeText = state.source === 'username' ? '模式: aggregate' : `模式: ${state.mode}`;
    const chartText = `显示: ${Object.entries(state.chartVisibility).filter(([, enabled]) => enabled).map(([key]) => key).join(',') || 'none'}`;
    const otherText = `Other: ${state.otherEnabled ? `ON(<${state.otherThreshold}%)` : 'OFF'}`;
    els.activeConfigSummary.textContent = `当前配置 | ${sourceText} | ${modeText} | ${chartText} | ${otherText}`;
  }

  function renderDashboardTitle(payload = null) {
    if (!els.dashboardTitle) return;

    if (payload?.source === 'username' && payload?.username) {
      els.dashboardTitle.textContent = `代码语言构成看板 · @${payload.username}`;
      return;
    }

    if (payload?.source === 'repos' && Array.isArray(payload?.repos)) {
      els.dashboardTitle.textContent = `代码语言构成看板 · ${payload.repos.length} 仓库`;
      return;
    }

    if (state.source === 'username' && (els.usernameInput.value || '').trim()) {
      els.dashboardTitle.textContent = `代码语言构成看板 · @${(els.usernameInput.value || '').trim()}`;
    } else {
      els.dashboardTitle.textContent = '代码语言构成看板';
    }
  }

  function renderViewLayout() {
    els.donutContainer.classList.toggle('hidden', !state.chartVisibility.donut);
    els.barContainer.classList.toggle('hidden', !state.chartVisibility.bar);
    els.detailContainer.classList.toggle('hidden', !state.chartVisibility.detail);
    els.repoBreakdownContainer.classList.toggle('hidden', !state.chartVisibility.repoBreakdown);
  }

  function renderSettingsPanel() {
    els.settingsPanel.classList.toggle('open', state.settingsOpen);
    els.settingsBackdrop.classList.toggle('open', state.settingsOpen);
    document.body.classList.toggle('settings-open', state.settingsOpen);
  }

  function openSettingsPanel() {
    state.settingsOpen = true;
    renderSettingsPanel();
  }

  function closeSettingsPanel() {
    state.settingsOpen = false;
    renderSettingsPanel();
  }

  function formatBytes(bytes) {
    if (bytes < 1024) return `${bytes} B`;
    const units = ['KB', 'MB', 'GB', 'TB'];
    let value = bytes / 1024;
    let index = 0;
    while (value >= 1024 && index < units.length - 1) {
      value /= 1024;
      index += 1;
    }
    return `${value.toFixed(2)} ${units[index]}`;
  }

  function renderDetails(data) {
    if (!data.languages.length) {
      els.detailList.innerHTML = '<p>暂无数据</p>';
      return;
    }

    els.detailList.innerHTML = data.languages.map((lang) => `
      <div class="detail-row">
        <div><span class="badge" style="background:${colorForLanguage(lang.name)}"></span>${lang.name}</div>
        <div>${lang.percent.toFixed(2)}%</div>
        <div>${formatBytes(lang.bytes)}</div>
      </div>
    `).join('');
  }

  function refreshConfigView() {
    renderConfigSummary();
    syncEditor();
  }

  return {
    setStatus,
    renderConfigSummary,
    renderDashboardTitle,
    renderViewLayout,
    renderSettingsPanel,
    openSettingsPanel,
    closeSettingsPanel,
    renderDetails,
    refreshConfigView,
  };
}