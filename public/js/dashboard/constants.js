export const DEFAULT_STATE = {
  mode: 'aggregate',
  source: 'username',
  view: 'donut+bar+detail',
  chartVisibility: {
    donut: true,
    bar: true,
    detail: true,
    repoBreakdown: true,
  },
  otherEnabled: false,
  otherThreshold: 1,
  settingsOpen: false,
  data: null,
};

export const FALLBACK_CONFIG = {
  source: 'username',
  username: 'dodio12138',
  mode: 'aggregate',
  view: 'donut+bar+detail',
  repos: [],
  chartVisibility: {
    donut: true,
    bar: true,
    detail: true,
    repoBreakdown: true,
  },
  otherEnabled: false,
  otherThreshold: 1,
};

export const GITHUB_LANGUAGE_COLORS = {
  JavaScript: '#f1e05a',
  TypeScript: '#3178c6',
  Python: '#3572A5',
  HTML: '#e34c26',
  CSS: '#563d7c',
  Shell: '#89e051',
  Swift: '#F05138',
  'C#': '#178600',
  'C++': '#f34b7d',
  C: '#555555',
  Kotlin: '#A97BFF',
  Dockerfile: '#384d54',
  PLpgSQL: '#336790',
  Other: '#6e7781',
};