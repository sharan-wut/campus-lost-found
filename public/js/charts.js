// public/js/charts.js
// Small Chart.js helpers used by the admin dashboard.
// Chart.js is loaded from /vendor/chart.umd.js before this ES module runs.

const charts = new Map();

const ACCESSIBLE_COLORS = {
  lost: '#d95d45',
  found: '#2a9d8f',
  pending: '#f4b740',
  approved: '#2a9d8f',
  rejected: '#d95d45',
  line: '#4c6ef5',
  category: ['#4c6ef5', '#2a9d8f', '#f4b740', '#d95d45', '#845ef7', '#20c997', '#868e96']
};

/** Show either the canvas or a friendly empty message, never both. */
function setChartState(canvasId, emptyId, hasData) {
  const canvas = document.getElementById(canvasId);
  const empty = document.getElementById(emptyId);

  if (canvas) canvas.hidden = !hasData;
  if (empty) empty.hidden = hasData;

  if (!hasData && charts.has(canvasId)) {
    charts.get(canvasId).destroy();
    charts.delete(canvasId);
  }

  return hasData;
}

/** Create (or refresh) one responsive Chart.js chart. */
function renderChart(canvasId, type, labels, values, title, colors) {
  const canvas = document.getElementById(canvasId);
  if (!canvas || !window.Chart) return null;

  // Destroy the old instance first so refresh does not stack duplicate charts.
  if (charts.has(canvasId)) {
    charts.get(canvasId).destroy();
  }

  const background = typeof colors === 'string' ? colors : colors || ACCESSIBLE_COLORS.category;
  const chart = new window.Chart(canvas.getContext('2d'), {
    type,
    data: {
      labels,
      datasets: [
        {
          label: title,
          data: values,
          backgroundColor: background,
          borderColor: type === 'line' ? background : '#ffffff',
          borderWidth: type === 'line' ? 2 : 1,
          pointBackgroundColor: background,
          tension: 0.3,
          fill: false
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        title: { display: true, text: title },
        legend: { display: true, position: 'bottom' }
      },
      scales:
        type === 'line' || type === 'bar'
          ? { y: { beginAtZero: true, ticks: { precision: 0 } } }
          : undefined
    }
  });

  charts.set(canvasId, chart);
  return chart;
}

/** Render all four admin charts from GET /api/admin/stats. */
export function renderAdminCharts(stats) {
  if (!stats) return;

  const typeRows = stats.itemsByType || [];
  if (setChartState('type-chart', 'type-empty', typeRows.some((row) => row.count > 0))) {
    renderChart(
      'type-chart',
      'doughnut',
      typeRows.map((row) => row.type),
      typeRows.map((row) => row.count),
      'Lost vs found items',
      typeRows.map((row) => ACCESSIBLE_COLORS[row.type] || '#868e96')
    );
  }

  const categoryRows = stats.itemsByCategory || [];
  if (setChartState('category-chart', 'category-empty', categoryRows.some((row) => row.count > 0))) {
    renderChart(
      'category-chart',
      'bar',
      categoryRows.map((row) => row.category),
      categoryRows.map((row) => row.count),
      'Items by category',
      ACCESSIBLE_COLORS.category
    );
  }

  const claimRows = stats.claimsByStatus || [];
  if (setChartState('claims-chart', 'claims-empty', claimRows.some((row) => row.count > 0))) {
    renderChart(
      'claims-chart',
      'doughnut',
      claimRows.map((row) => row.status),
      claimRows.map((row) => row.count),
      'Claims by status',
      claimRows.map((row) => ACCESSIBLE_COLORS[row.status] || '#868e96')
    );
  }

  const dayRows = stats.itemsPerDay || [];
  if (setChartState('daily-chart', 'daily-empty', dayRows.some((row) => row.count > 0))) {
    renderChart(
      'daily-chart',
      'line',
      dayRows.map((row) => row.date.slice(5)),
      dayRows.map((row) => row.count),
      'Items reported per day (last 14 days)',
      ACCESSIBLE_COLORS.line
    );
  }
}
