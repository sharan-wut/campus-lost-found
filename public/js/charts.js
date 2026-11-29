// public/js/charts.js
// Small Chart.js helpers used by the admin dashboard.
// Chart.js is loaded from the pinned CDN <script> in admin.html before this module runs.

const charts = new Map();

// Every chart has a canvas plus a hidden <p> used for empty/error states.
const CHART_PANELS = [
  { canvasId: 'type-chart', emptyId: 'type-empty' },
  { canvasId: 'category-chart', emptyId: 'category-empty' },
  { canvasId: 'claims-chart', emptyId: 'claims-empty' },
  { canvasId: 'daily-chart', emptyId: 'daily-empty' }
];

// Matches the CSS design tokens: navy ink, blue accent, red lost, green found, amber pending.
const FONT = '"Plus Jakarta Sans", system-ui, sans-serif';
const PALETTE = {
  ink: '#0F172A',
  inkSoft: '#64748B',
  surface: '#FFFFFF',
  grid: '#EEF2F7',
  lost: '#DC2626',
  found: '#16A34A',
  pending: '#D97706',
  approved: '#16A34A',
  rejected: '#DC2626',
  line: '#2563EB',
  category: ['#2563EB', '#0F172A', '#16A34A', '#D97706', '#7C3AED', '#0891B2', '#94A3B8']
};

/**
 * Show either the canvas or a friendly message, never both.
 * The original HTML message is cached once so an error message can be undone later.
 */
function setChartState(canvasId, emptyId, hasData) {
  const canvas = document.getElementById(canvasId);
  const empty = document.getElementById(emptyId);

  if (empty && !empty.dataset.defaultText) {
    empty.dataset.defaultText = empty.textContent;
  }

  if (canvas) canvas.hidden = !hasData;
  if (empty) {
    empty.textContent = empty.dataset.defaultText;
    empty.hidden = hasData;
  }

  // No data: destroy the old instance so a stale chart is never left behind.
  if (!hasData && charts.has(canvasId)) {
    charts.get(canvasId).destroy();
    charts.delete(canvasId);
  }

  return hasData;
}

/** Replace all four panels with one message (used when stats or the CDN fail). */
export function showChartsUnavailable(message) {
  CHART_PANELS.forEach(({ canvasId, emptyId }) => {
    setChartState(canvasId, emptyId, false);
    const empty = document.getElementById(emptyId);
    if (empty) empty.textContent = message;
  });
}

/** Create (or refresh) one responsive Chart.js chart. */
function renderChart(canvasId, type, labels, values, title, colors) {
  const canvas = document.getElementById(canvasId);
  if (!canvas || !window.Chart) return null;

  // Destroy the old instance first so refresh does not stack duplicate charts.
  if (charts.has(canvasId)) {
    charts.get(canvasId).destroy();
  }

  const background = typeof colors === 'string' ? colors : colors || PALETTE.category;
  const hasScales = type === 'line' || type === 'bar';

  const chart = new window.Chart(canvas.getContext('2d'), {
    type,
    data: {
      labels,
      datasets: [
        {
          label: title,
          data: values,
          backgroundColor: background,
          borderColor: type === 'line' ? background : PALETTE.surface,
          borderWidth: type === 'line' ? 2.5 : 2,
          borderRadius: type === 'bar' ? 6 : undefined,
          maxBarThickness: 36,
          pointBackgroundColor: background,
          pointRadius: type === 'line' ? 3 : undefined,
          tension: 0.35,
          fill: type === 'line' ? { target: 'origin', above: 'rgba(37, 99, 235, 0.08)' } : false
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: type === 'doughnut' ? '68%' : undefined,
      plugins: {
        title: { display: false, text: title },
        legend: {
          display: type === 'doughnut',
          position: 'bottom',
          labels: {
            color: PALETTE.inkSoft,
            font: { family: FONT, size: 12, weight: '500' },
            usePointStyle: true,
            pointStyle: 'circle',
            boxWidth: 8,
            padding: 16
          }
        },
        tooltip: {
          backgroundColor: PALETTE.ink,
          titleFont: { family: FONT, weight: '600' },
          bodyFont: { family: FONT },
          padding: 10,
          cornerRadius: 8
        }
      },
      scales: hasScales
        ? {
            x: {
              grid: { display: false },
              border: { display: false },
              ticks: { color: PALETTE.inkSoft, font: { family: FONT, size: 11 } }
            },
            y: {
              beginAtZero: true,
              border: { display: false },
              grid: { color: PALETTE.grid },
              ticks: {
                precision: 0,
                color: PALETTE.inkSoft,
                font: { family: FONT, size: 11 }
              }
            }
          }
        : undefined
    }
  });

  charts.set(canvasId, chart);
  return chart;
}

/** Render all four admin charts from GET /api/admin/stats. */
export function renderAdminCharts(stats) {
  if (!stats) return;

  // The CDN script may be blocked; fail visibly instead of showing blank canvases.
  if (!window.Chart) {
    showChartsUnavailable('Charts could not load. Check the Chart.js connection and refresh.');
    return;
  }

  const typeRows = stats.itemsByType || [];
  if (setChartState('type-chart', 'type-empty', typeRows.some((row) => row.count > 0))) {
    renderChart(
      'type-chart',
      'doughnut',
      typeRows.map((row) => row.type),
      typeRows.map((row) => row.count),
      'Lost vs found items',
      typeRows.map((row) => PALETTE[row.type] || PALETTE.inkSoft)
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
      PALETTE.category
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
      claimRows.map((row) => PALETTE[row.status] || PALETTE.inkSoft)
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
      PALETTE.line
    );
  }
}
