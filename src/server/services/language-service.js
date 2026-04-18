function normalizeLanguages(languageBytesMap, otherEnabled, otherThresholdPercent) {
  const entries = Object.entries(languageBytesMap || {});
  const totalBytes = entries.reduce((sum, [, bytes]) => sum + Number(bytes || 0), 0);

  if (!totalBytes) {
    return { totalBytes: 0, languages: [] };
  }

  const rows = entries
    .map(([name, bytes]) => {
      const safeBytes = Number(bytes || 0);
      return {
        name,
        bytes: safeBytes,
        percent: (safeBytes / totalBytes) * 100,
      };
    })
    .sort((a, b) => b.percent - a.percent);

  if (!otherEnabled) {
    return {
      totalBytes,
      languages: rows.map((row) => ({ ...row, percent: Number(row.percent.toFixed(2)) })),
    };
  }

  const main = [];
  let otherBytes = 0;

  for (const row of rows) {
    if (row.percent < otherThresholdPercent) {
      otherBytes += row.bytes;
    } else {
      main.push(row);
    }
  }

  if (otherBytes > 0) {
    main.push({
      name: 'Other',
      bytes: otherBytes,
      percent: (otherBytes / totalBytes) * 100,
    });
  }

  return {
    totalBytes,
    languages: main
      .sort((a, b) => b.percent - a.percent)
      .map((row) => ({ ...row, percent: Number(row.percent.toFixed(2)) })),
  };
}

function buildCacheKey({ mode, repos, otherEnabled, otherThreshold }) {
  return JSON.stringify({
    mode,
    repos: [...repos].sort(),
    otherEnabled,
    otherThreshold,
  });
}

async function collectLanguages({ repos, otherEnabled, otherThreshold, githubService }) {
  const aggregated = {};
  const repoBreakdown = [];
  const batchSize = 5;

  for (let index = 0; index < repos.length; index += batchSize) {
    const batch = repos.slice(index, index + batchSize);
    const batchResults = await Promise.all(
      batch.map(async (repo) => ({
        repo,
        languages: await githubService.fetchRepoLanguages(repo),
      })),
    );

    for (const { repo, languages } of batchResults) {
      const repoNormalized = normalizeLanguages(languages, otherEnabled, otherThreshold);
      repoBreakdown.push({
        repo,
        totalBytes: repoNormalized.totalBytes,
        languages: repoNormalized.languages,
      });

      for (const [language, bytes] of Object.entries(languages)) {
        aggregated[language] = Number(aggregated[language] || 0) + Number(bytes || 0);
      }
    }
  }

  return { aggregated, repoBreakdown };
}

module.exports = {
  normalizeLanguages,
  buildCacheKey,
  collectLanguages,
};