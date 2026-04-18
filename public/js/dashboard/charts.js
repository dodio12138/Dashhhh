export function createDashboardCharts({ state, els, colorForLanguage }) {
  let donutChart;
  let barChart;
  let repoBreakdownChart;

  function renderMainCharts(data) {
    const labels = data.languages.map((item) => item.name);
    const percents = data.languages.map((item) => Number(item.percent));
    const colors = data.languages.map((item) => colorForLanguage(item.name));

    if (donutChart) {
      donutChart.destroy();
      donutChart = null;
    }

    if (state.chartVisibility.donut) {
      donutChart = new Chart(els.donutCanvas, {
        type: 'doughnut',
        data: {
          labels,
          datasets: [{ data: percents, backgroundColor: colors, borderWidth: 0, hoverOffset: 8 }],
        },
        options: {
          animation: { duration: 600 },
          layout: { padding: { top: 10, right: 10, bottom: 10, left: 10 } },
          onHover(event, activeElements) {
            event.native.target.style.cursor = activeElements.length ? 'pointer' : 'default';
          },
          plugins: {
            legend: { position: 'bottom' },
            tooltip: {
              callbacks: {
                label(ctx) {
                  return `${ctx.label}: ${ctx.raw.toFixed(2)}%`;
                },
              },
            },
          },
        },
      });
    }

    if (barChart) {
      barChart.destroy();
      barChart = null;
    }

    if (state.chartVisibility.bar) {
      const titleNode = els.barContainer.querySelector('h2');
      const titleBlock = (titleNode?.offsetHeight || 0) + 20;
      const verticalPadding = 44;
      const availableHeight = Math.max(220, Math.floor(els.barContainer.clientHeight - titleBlock - verticalPadding));
      const dataDrivenHeight = Math.max(220, labels.length * 24 + 36);
      const dynamicBarHeight = Math.max(dataDrivenHeight, availableHeight);
      const dynamicBarWidth = Math.max(320, els.barContainer.clientWidth - 8);
      els.barCanvas.style.height = `${dynamicBarHeight}px`;
      els.barCanvas.style.width = `${dynamicBarWidth}px`;
      els.barCanvas.width = dynamicBarWidth;
      els.barCanvas.height = dynamicBarHeight;

      barChart = new Chart(els.barCanvas, {
        type: 'bar',
        data: {
          labels,
          datasets: [{
            label: '占比 %',
            data: percents,
            backgroundColor: colors,
            borderRadius: 6,
            barPercentage: 0.84,
            categoryPercentage: 0.9,
            maxBarThickness: 22,
          }],
        },
        options: {
          indexAxis: 'y',
          animation: { duration: 650 },
          responsive: false,
          maintainAspectRatio: false,
          layout: { padding: { left: 6, right: 6 } },
          scales: {
            x: { beginAtZero: true, max: 100 },
            y: {
              ticks: { autoSkip: false, padding: 8, font: { size: 12 } },
              grid: { display: false },
            },
          },
          plugins: { legend: { display: false } },
        },
      });
    }
  }

  function renderRepoBreakdownChart(data) {
    if (repoBreakdownChart) {
      repoBreakdownChart.destroy();
      repoBreakdownChart = null;
    }

    const rows = Array.isArray(data.repoBreakdown) ? data.repoBreakdown : [];
    if (!rows.length || !state.chartVisibility.repoBreakdown) return;

    const ownerPrefix = data?.source === 'username' && data?.username ? `${data.username}/` : '';
    const repoMeta = rows.map((row) => {
      const full = String(row.repo || '');
      let short = full;
      if (ownerPrefix && full.startsWith(ownerPrefix)) {
        short = full.slice(ownerPrefix.length);
      } else if (full.includes('/')) {
        short = full.split('/').slice(1).join('/') || full;
      }
      return { full, short, url: `https://github.com/${full}` };
    });

    const repoLabels = repoMeta.map((item) => item.short);
    const languageSet = new Set();
    rows.forEach((row) => row.languages.forEach((lang) => languageSet.add(lang.name)));

    const orderedLanguages = Array.from(languageSet).sort((a, b) => {
      const aSum = rows.reduce((sum, row) => sum + (row.languages.find((lang) => lang.name === a)?.percent || 0), 0);
      const bSum = rows.reduce((sum, row) => sum + (row.languages.find((lang) => lang.name === b)?.percent || 0), 0);
      return bSum - aSum;
    });

    const titleNode = els.repoBreakdownContainer.querySelector('h2');
    const scrollNode = els.repoBreakdownContainer.querySelector('.repo-breakdown-scroll');
    const titleBlock = (titleNode?.offsetHeight || 0) + 20;
    const verticalPadding = 44;
    const availableHeightFromCard = Math.max(220, Math.floor(els.repoBreakdownContainer.clientHeight - titleBlock - verticalPadding));
    const availableHeightFromScroll = scrollNode ? Math.floor(scrollNode.clientHeight - 4) : 0;
    const availableHeight = Math.max(availableHeightFromCard, availableHeightFromScroll, 220);
    const dataDrivenHeight = Math.max(220, rows.length * 28 + 28);
    const compressed = dataDrivenHeight > availableHeight;

    if (scrollNode) {
      scrollNode.style.overflow = 'hidden';
    }

    const visiblePercentFloor = 0.005;
    const datasets = orderedLanguages.map((langName) => ({
      label: langName,
      data: rows.map((row) => {
        const hit = row.languages.find((lang) => lang.name === langName);
        if (!hit) return null;
        const value = Number(hit.percent);
        return value >= visiblePercentFloor ? value : null;
      }),
      backgroundColor: colorForLanguage(langName),
      stack: 'language-share',
      borderWidth: 0,
      borderRadius: 4,
      barPercentage: compressed ? 0.7 : 0.84,
      categoryPercentage: compressed ? 0.8 : 0.9,
      maxBarThickness: compressed ? 16 : 22,
    }));

    repoBreakdownChart = new Chart(els.repoBreakdownCanvas, {
      type: 'bar',
      data: { labels: repoLabels, datasets },
      options: {
        indexAxis: 'y',
        animation: { duration: 700 },
        onHover(event, _activeElements, chart) {
          if (!event?.native?.target || !chart) return;
          const yScale = chart.scales?.y;
          const rawIndex = yScale ? yScale.getValueForPixel(event.y) : Number.NaN;
          const idx = Number.isFinite(rawIndex) ? Math.round(rawIndex) : -1;
          event.native.target.style.cursor = idx >= 0 && idx < repoMeta.length ? 'pointer' : 'default';
        },
        onClick(event, activeElements, chart) {
          if (!chart) return;
          let rowIndex = -1;
          if (activeElements.length) {
            rowIndex = activeElements[0].index;
          } else {
            const yScale = chart.scales?.y;
            const rawIndex = yScale ? yScale.getValueForPixel(event.y) : Number.NaN;
            rowIndex = Number.isFinite(rawIndex) ? Math.round(rawIndex) : -1;
          }
          const target = repoMeta[rowIndex];
          if (target?.url) {
            window.open(target.url, '_blank', 'noopener,noreferrer');
          }
        },
        responsive: true,
        maintainAspectRatio: false,
        layout: { padding: { left: 6, right: 6 } },
        scales: {
          x: {
            stacked: true,
            beginAtZero: true,
            max: 100,
            title: { display: true, text: '占比 %' },
          },
          y: {
            stacked: true,
            ticks: {
              autoSkip: compressed,
              padding: 8,
              font: { size: compressed ? 10 : 12 },
            },
            grid: { display: false },
          },
        },
        plugins: {
          legend: { position: 'bottom' },
          tooltip: {
            callbacks: {
              label(ctx) {
                return `${ctx.dataset.label}: ${Number(ctx.raw).toFixed(2)}%`;
              },
            },
          },
        },
      },
    });
  }

  function renderCharts(data) {
    renderMainCharts(data);
    renderRepoBreakdownChart(data);
  }

  return {
    renderCharts,
  };
}