import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts';
import type { BoxGroupStat, ChartConfigSpec } from '../types/analytics';

const CHART_COLORS = [
  '#3730a3', // deep indigo
  '#2563eb', // blue
  '#0d9488', // teal
  '#d97706', // amber
  '#059669', // emerald
  '#7c3aed', // violet
  '#e11d48', // rose
];

interface ChartRendererProps {
  chart: ChartConfigSpec;
}

export function ChartRenderer({ chart }: ChartRendererProps) {
  return (
    <article
      id={`chart-${chart.id}`}
      className={`dl-card rounded-2xl p-5 ${
        chart.chart_type === 'heatmap' ? 'xl:col-span-2' : ''
      }`}
    >
      <div className="mb-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">
            {chart.title}
          </h3>
          <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-medium uppercase text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
            {chart.chart_type.replace('_', ' ')}
          </span>
        </div>
        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{chart.subtitle}</p>
      </div>

      <div className="w-full">{renderChartBody(chart)}</div>
    </article>
  );
}

function renderChartBody(chart: ChartConfigSpec) {
  switch (chart.chart_type) {
    case 'bar':
    case 'histogram':
      return (
        <div className="h-[280px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chart.data} margin={{ top: 8, right: 16, left: 4, bottom: 24 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" opacity={0.45} />
              <XAxis
                dataKey="name"
                tick={{ fontSize: 11, fill: '#64748b' }}
                interval={0}
                angle={chart.data.length > 6 ? -20 : 0}
                textAnchor={chart.data.length > 6 ? 'end' : 'middle'}
                height={44}
              />
              <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
              <Tooltip />
              <Bar
                dataKey="value"
                name={chart.series_name}
                fill={chart.chart_type === 'histogram' ? '#2563eb' : '#3730a3'}
                radius={[4, 4, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      );

    case 'horizontal_bar':
      return (
        <div className="h-[290px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={chart.data}
              layout="vertical"
              margin={{ top: 8, right: 20, left: 12, bottom: 8 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" opacity={0.45} />
              <XAxis type="number" tick={{ fontSize: 11, fill: '#64748b' }} />
              <YAxis
                type="category"
                dataKey="name"
                width={100}
                tick={{ fontSize: 11, fill: '#64748b' }}
              />
              <Tooltip />
              <Bar dataKey="value" name={chart.series_name} fill="#0d9488" radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      );

    case 'line':
      return (
        <div className="h-[280px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chart.data} margin={{ top: 8, right: 16, left: 4, bottom: 20 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" opacity={0.45} />
              <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748b' }} />
              <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
              <Tooltip />
              <Legend />
              <Line
                type="monotone"
                dataKey="value"
                name={chart.series_name}
                stroke="#3730a3"
                strokeWidth={2.5}
                dot={{ r: 3 }}
                activeDot={{ r: 5 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      );

    case 'area':
      return (
        <div className="h-[280px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chart.data} margin={{ top: 8, right: 16, left: 4, bottom: 20 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" opacity={0.45} />
              <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748b' }} />
              <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
              <Tooltip />
              <Legend />
              <Area
                type="monotone"
                dataKey="value"
                name={chart.series_name}
                stroke="#2563eb"
                fill="#2563eb"
                fillOpacity={0.18}
                strokeWidth={2}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      );

    case 'pie':
    case 'donut':
      return (
        <div className="h-[280px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={chart.data}
                dataKey="value"
                nameKey="name"
                cx="50%"
                cy="50%"
                innerRadius={chart.chart_type === 'donut' ? 52 : 0}
                outerRadius={92}
                paddingAngle={2}
              >
                {chart.data.map((entry, idx) => (
                  <Cell
                    key={String(entry.name ?? idx)}
                    fill={CHART_COLORS[idx % CHART_COLORS.length]}
                  />
                ))}
              </Pie>
              <Tooltip />
              <Legend />
            </PieChart>
          </ResponsiveContainer>
        </div>
      );

    case 'scatter':
      return (
        <div className="h-[280px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ScatterChart margin={{ top: 10, right: 16, left: 4, bottom: 20 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" opacity={0.45} />
              <XAxis
                type="number"
                dataKey="x"
                name={chart.x_label}
                tick={{ fontSize: 11, fill: '#64748b' }}
              />
              <YAxis
                type="number"
                dataKey="y"
                name={chart.y_label}
                tick={{ fontSize: 11, fill: '#64748b' }}
              />
              <ZAxis range={[45, 45]} />
              <Tooltip cursor={{ strokeDasharray: '3 3' }} />
              <Scatter name={chart.series_name} data={chart.data} fill="#0d9488" />
            </ScatterChart>
          </ResponsiveContainer>
        </div>
      );

    case 'heatmap':
      return <CorrelationHeatmap matrix={chart.heatmap_matrix} />;

    case 'box':
    case 'violin':
      return (
        <BoxViolinPlot
          stats={chart.box_stats}
          isViolin={chart.chart_type === 'violin'}
          yLabel={chart.y_label}
        />
      );
  }
}

function CorrelationHeatmap({
  matrix,
}: {
  matrix: ChartConfigSpec['heatmap_matrix'];
}) {
  if (!matrix || matrix.columns.length === 0) {
    return <p className="text-xs text-slate-500">No correlation matrix available.</p>;
  }

  const getCellStyle = (val: number | null) => {
    if (val === null) return { backgroundColor: '#e2e8f0', color: '#475569' };
    const abs = Math.min(1, Math.abs(val));
    if (val >= 0) {
      return {
        backgroundColor: `rgba(55, 48, 163, ${(0.1 + abs * 0.78).toFixed(2)})`,
        color: abs > 0.45 ? '#ffffff' : '#1e293b',
      };
    }
    return {
      backgroundColor: `rgba(225, 29, 72, ${(0.1 + abs * 0.72).toFixed(2)})`,
      color: abs > 0.45 ? '#ffffff' : '#1e293b',
    };
  };

  return (
    <div className="overflow-x-auto">
      <table className="min-w-full border-collapse text-center text-xs">
        <thead>
          <tr>
            <th className="p-2 text-left text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              Variable
            </th>
            {matrix.columns.map((col) => (
              <th
                key={col}
                className="max-w-[110px] truncate p-2 text-[11px] font-semibold text-slate-700 dark:text-slate-200"
                title={col}
              >
                {col}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {matrix.columns.map((rowCol, rIdx) => (
            <tr key={rowCol}>
              <th
                className="max-w-[130px] truncate p-2 text-left text-[11px] font-semibold text-slate-700 dark:text-slate-200"
                title={rowCol}
              >
                {rowCol}
              </th>
              {matrix.matrix[rIdx].map((val, cIdx) => (
                <td key={`${rowCol}-${matrix.columns[cIdx]}`} className="p-1">
                  <div
                    className="rounded-md px-2 py-2 font-mono text-[11px] font-semibold"
                    style={getCellStyle(val)}
                    title={`${rowCol} × ${matrix.columns[cIdx]}: ${val ?? 'N/A'}`}
                  >
                    {val === null ? '—' : val.toFixed(2)}
                  </div>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function BoxViolinPlot({
  stats,
  isViolin,
  yLabel,
}: {
  stats: BoxGroupStat[];
  isViolin: boolean;
  yLabel: string;
}) {
  if (stats.length === 0) {
    return <p className="text-xs text-slate-500">No distribution data available.</p>;
  }

  const globalMin = Math.min(...stats.map((s) => s.min));
  const globalMax = Math.max(...stats.map((s) => s.max));
  const span = globalMax - globalMin || 1;
  const svgHeight = 220;
  const padTop = 18;
  const padBottom = 34;
  const plotHeight = svgHeight - padTop - padBottom;
  const colWidth = 110;
  const svgWidth = Math.max(320, stats.length * colWidth + 60);

  const scaleY = (val: number) =>
    padTop + ((globalMax - val) / span) * plotHeight;

  return (
    <div className="space-y-3">
      <div className="overflow-x-auto">
        <svg
          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
          className="h-[220px] min-w-[320px] w-full"
          role="img"
          aria-label={`${isViolin ? 'Violin' : 'Box'} plot for ${yLabel}`}
        >
          {/* Horizontal reference ticks */}
          {[0, 0.25, 0.5, 0.75, 1].map((t) => {
            const val = globalMin + t * span;
            const y = scaleY(val);
            return (
              <g key={t}>
                <line x1={48} y1={y} x2={svgWidth - 12} y2={y} stroke="#e2e8f0" strokeDasharray="3 3" />
                <text x={42} y={y + 3} textAnchor="end" fontSize="10" fill="#64748b">
                  {val.toFixed(1)}
                </text>
              </g>
            );
          })}

          {stats.map((group, idx) => {
            const cx = 56 + idx * colWidth + colWidth / 2;
            const yWhiskerLow = scaleY(group.whisker_low);
            const yWhiskerHigh = scaleY(group.whisker_high);
            const yQ1 = scaleY(group.q1);
            const yQ3 = scaleY(group.q3);
            const yMed = scaleY(group.median);

            let violinPath = '';
            if (isViolin && group.density && group.density.length > 1) {
              const rightSide = group.density
                .map((pt) => `${(cx + pt.density * 28).toFixed(1)},${scaleY(pt.y).toFixed(1)}`)
                .join(' L ');
              const leftSide = [...group.density]
                .reverse()
                .map((pt) => `${(cx - pt.density * 28).toFixed(1)},${scaleY(pt.y).toFixed(1)}`)
                .join(' L ');
              violinPath = `M ${rightSide} L ${leftSide} Z`;
            }

            return (
              <g key={group.group}>
                {violinPath && (
                  <path d={violinPath} fill="#2563eb" fillOpacity={0.2} stroke="#2563eb" strokeWidth={1.2} />
                )}
                <line x1={cx} y1={yWhiskerLow} x2={cx} y2={yWhiskerHigh} stroke="#475569" strokeWidth={1.5} />
                <line x1={cx - 10} y1={yWhiskerLow} x2={cx + 10} y2={yWhiskerLow} stroke="#475569" strokeWidth={1.5} />
                <line x1={cx - 10} y1={yWhiskerHigh} x2={cx + 10} y2={yWhiskerHigh} stroke="#475569" strokeWidth={1.5} />
                <rect
                  x={cx - 16}
                  y={yQ3}
                  width={32}
                  height={Math.max(2, yQ1 - yQ3)}
                  fill="#3730a3"
                  fillOpacity={0.22}
                  stroke="#3730a3"
                  strokeWidth={1.8}
                  rx={3}
                />
                <line x1={cx - 16} y1={yMed} x2={cx + 16} y2={yMed} stroke="#0d9488" strokeWidth={2.5} />
                {group.outliers.map((out, oIdx) => (
                  <circle
                    key={`${group.group}-out-${oIdx}`}
                    cx={cx}
                    cy={scaleY(out)}
                    r={3}
                    fill="#d97706"
                  />
                ))}
                <text x={cx} y={svgHeight - 10} textAnchor="middle" fontSize="11" fill="#475569">
                  {group.group.length > 12 ? `${group.group.slice(0, 11)}…` : group.group}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      <div className="overflow-x-auto rounded-lg border border-[var(--border-subtle)]">
        <table className="min-w-full divide-y divide-[var(--border-subtle)] text-left text-[11px]">
          <thead className="bg-[var(--bg-subtle)]">
            <tr>
              <th className="px-2.5 py-1.5 font-semibold">Group</th>
              <th className="px-2.5 py-1.5 font-semibold">n</th>
              <th className="px-2.5 py-1.5 font-semibold">Min</th>
              <th className="px-2.5 py-1.5 font-semibold">Q1</th>
              <th className="px-2.5 py-1.5 font-semibold">Median</th>
              <th className="px-2.5 py-1.5 font-semibold">Q3</th>
              <th className="px-2.5 py-1.5 font-semibold">Max</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-subtle)]">
            {stats.map((s) => (
              <tr key={s.group}>
                <td className="px-2.5 py-1.5 font-medium">{s.group}</td>
                <td className="px-2.5 py-1.5">{s.count}</td>
                <td className="px-2.5 py-1.5">{s.min}</td>
                <td className="px-2.5 py-1.5">{s.q1}</td>
                <td className="px-2.5 py-1.5 font-semibold text-teal-700 dark:text-teal-300">{s.median}</td>
                <td className="px-2.5 py-1.5">{s.q3}</td>
                <td className="px-2.5 py-1.5">{s.max}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
