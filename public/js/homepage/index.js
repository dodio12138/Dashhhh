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

function initHomepage() {
  bindHomepageEvents();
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
}

initHomepage();