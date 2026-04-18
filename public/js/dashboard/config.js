import { DEFAULT_STATE, FALLBACK_CONFIG, GITHUB_LANGUAGE_COLORS } from './constants.js';

export { FALLBACK_CONFIG };

export function createDashboardState() {
  return structuredClone(DEFAULT_STATE);
}

export function parseReposInput(value = '') {
  return String(value)
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

export function createLanguageColorResolver() {
  const languageColorMap = new Map();

  return function colorForLanguage(languageName) {
    if (!languageColorMap.has(languageName)) {
      const known = GITHUB_LANGUAGE_COLORS[languageName];
      if (known) {
        languageColorMap.set(languageName, known);
      } else {
        const hash = Array.from(languageName).reduce((acc, ch) => ((acc * 33) + ch.charCodeAt(0)) % 360, 17);
        languageColorMap.set(languageName, `hsl(${hash}, 62%, 48%)`);
      }
    }

    return languageColorMap.get(languageName);
  };
}

export function setButtonState(buttons, selectedValue, attrName) {
  buttons.forEach((button) => {
    button.classList.toggle('active', button.dataset[attrName] === selectedValue);
  });
}

export function getConfigFromUI({ state, els, parseRepos }) {
  return {
    source: state.source,
    mode: state.mode,
    view: state.view,
    username: (els.usernameInput.value || '').trim(),
    repos: parseRepos(),
    chartVisibility: { ...state.chartVisibility },
    otherEnabled: state.otherEnabled,
    otherThreshold: state.otherThreshold,
  };
}

export function syncJsonEditor({ els, getConfig }) {
  if (!els.configJsonInput) return;
  els.configJsonInput.value = JSON.stringify(getConfig(), null, 2);
}

export function applyConfigToUI({
  state,
  els,
  config = {},
  parseRepos,
  renderViewLayout,
  renderConfigSummary,
  renderDashboardTitle,
  syncEditor,
}) {
  const nextSource = String(config.source || state.source).toLowerCase();
  state.source = nextSource === 'username' ? 'username' : 'repos';

  const nextMode = String(config.mode || state.mode).toLowerCase();
  state.mode = nextMode === 'single' ? 'single' : 'aggregate';

  const nextView = String(config.view || state.view).toLowerCase();
  state.view = (nextView === 'donut+detail' || nextView === 'donut+bar+detail') ? nextView : 'donut+bar';

  els.usernameInput.value = String(config.username || '').trim();

  const repos = Array.isArray(config.repos)
    ? config.repos.map((item) => String(item || '').trim()).filter(Boolean)
    : parseRepos();
  els.reposInput.value = repos.join(',');

  const visibility = config.chartVisibility || {};
  state.chartVisibility.donut = typeof visibility.donut === 'boolean' ? visibility.donut : state.chartVisibility.donut;
  state.chartVisibility.bar = typeof visibility.bar === 'boolean' ? visibility.bar : state.chartVisibility.bar;
  state.chartVisibility.detail = typeof visibility.detail === 'boolean' ? visibility.detail : state.chartVisibility.detail;
  state.chartVisibility.repoBreakdown = typeof visibility.repoBreakdown === 'boolean'
    ? visibility.repoBreakdown
    : state.chartVisibility.repoBreakdown;

  els.showDonutToggle.checked = state.chartVisibility.donut;
  els.showBarToggle.checked = state.chartVisibility.bar;
  els.showDetailToggle.checked = state.chartVisibility.detail;
  els.showRepoBreakdownToggle.checked = state.chartVisibility.repoBreakdown;

  state.otherEnabled = typeof config.otherEnabled === 'boolean' ? config.otherEnabled : state.otherEnabled;
  els.otherToggle.checked = state.otherEnabled;

  const threshold = Number(config.otherThreshold);
  state.otherThreshold = Number.isNaN(threshold) ? 1 : Math.max(0, Math.min(20, threshold));
  els.otherThreshold.value = String(state.otherThreshold);

  setButtonState(els.sourceBtns, state.source, 'source');
  setButtonState(els.modeBtns, state.mode, 'mode');
  renderViewLayout();
  renderConfigSummary();
  renderDashboardTitle();
  syncEditor();
}