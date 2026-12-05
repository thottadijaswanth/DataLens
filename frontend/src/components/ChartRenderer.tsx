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
  '#22D3EE', // Electric cyan
  '#8B5CF6', // Violet
  '#3B82F6', // Blue
  '#22C55E', // Success green
  '#F59E0B', // Warning amber
  '#EC4899', // Pink
  '#38BDF8', // Sky
];

const DARK_TOOLTIP_STYLE = {
  backgroundColor: '#111A2E',
  borderColor: '#26344D',
  borderRadius: '12px',
  color: '#F8FAFC',
  fontSize: '12px',
};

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
          <h3 className="text-base font-semibold text-[var(--text-primary)]">{chart.title}</h3>
          <span className="rounded-full border border-[#22D3EE]/35 bg-[#22D3EE]/12 px-2.5 py-0.5 text-[11px] font-medium uppercase text-[#22D3EE]">
            {chart.chart_type.replace('_', ' ')}
          </span>
        </div>
        <p className="mt-0.5 text-xs text-[var(--text-secondary)]">{chart.subtitle}</p>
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
              <CartesianGrid strokeDasharray="3 3" stroke="#26344D" opacity={0.75} />
              <XAxis
                dataKey="name"
                tick={{ fontSize: 11, fill: '#94A3B8' }}
                interval={0}
                angle={chart.data.length > 6 ? -20 : 0}
                textAnchor={chart.data.length > 6 ? 'end' : 'middle'}
                height={44}
              />
              <YAxis tick={{ fontSize: 11, fill: '#94A3B8' }} />
              <Tooltip contentStyle={DARK_TOOLTIP_STYLE} />
              <Bar
                dataKey="value"
                name={chart.series_name}
                fill={chart.chart_type === 'histogram' ? '#3B82F6' : '#22D3EE'}
                radius={[5, 5, 0, 0]}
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
              <CartesianGrid strokeDasharray="3 3" stroke="#26344D" opacity={0.75} />
              <XAxis type="number" tick={{ fontSize: 11, fill: '#94A3B8' }} />
              <YAxis
                type="category"
                dataKey="name"
                width={100}
                tick={{ fontSize: 11, fill: '#94A3B8' }}
              />
              <Tooltip contentStyle={DARK_TOOLTIP_STYLE} />
              <Bar dataKey="value" name={chart.series_name} fill="#8B5CF6" radius={[0, 5, 5, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      );

    case 'line':
      return (
        <div className="h-[280px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chart.data} margin={{ top: 8, right: 16, left: 4, bottom: 20 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#26344D" opacity={0.75} />
              <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#94A3B8' }} />
              <YAxis tick={{ fontSize: 11, fill: '#94A3B8' }} />
              <Tooltip contentStyle={DARK_TOOLTIP_STYLE} />
              <Legend wrapperStyle={{ fontSize: '12px', color: '#94A3B8' }} />
              <Line
                type="monotone"
                dataKey="value"
                name={chart.series_name}
                stroke="#22D3EE"
                strokeWidth={2.5}
                dot={{ r: 3, fill: '#22D3EE' }}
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
              <CartesianGrid strokeDasharray="3 3" stroke="#26344D" opacity={0.75} />
              <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#94A3B8' }} />
              <YAxis tick={{ fontSize: 11, fill: '#94A3B8' }} />
              <Tooltip contentStyle={DARK_TOOLTIP_STYLE} />
              <Legend wrapperStyle={{ fontSize: '12px', color: '#94A3B8' }} />
              <Area
                type="monotone"
                dataKey="value"
                name={chart.series_name}
                stroke="#8B5CF6"
                fill="#8B5CF6"
                fillOpacity={0.22}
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
                innerRadius={chart.chart_type === 'donut' ? 54 : 0}
                outerRadius={92}
                paddingAngle={2}
                stroke="#17233B"
              >
                {chart.data.map((entry, idx) => (
                  <Cell
                    key={String(entry.name ?? idx)}
                    fill={CHART_COLORS[idx % CHART_COLORS.length]}
                  />
                ))}
              </Pie>
              <Tooltip contentStyle={DARK_TOOLTIP_STYLE} />
              <Legend wrapperStyle={{ fontSize: '12px', color: '#94A3B8' }} />
            </PieChart>
          </ResponsiveContainer>
        </div>
      );

    case 'scatter':
      return (
        <div className="h-[280px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ScatterChart margin={{ top: 10, right: 16, left: 4, bottom: 20 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#26344D" opacity={0.75} />
              <XAxis
                type="number"
                dataKey="x"
                name={chart.x_label}
                tick={{ fontSize: 11, fill: '#94A3B8' }}
              />
              <YAxis
                type="number"
                dataKey="y"
                name={chart.y_label}
                tick={{ fontSize: 11, fill: '#94A3B8' }}
              />
              <ZAxis range={[48, 48]} />
              <Tooltip contentStyle={DARK_TOOLTIP_STYLE} cursor={{ strokeDasharray: '3 3' }} />
              <Scatter name={chart.series_name} data={chart.data} fill="#22D3EE" />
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
    return <p className="text-xs text-[var(--text-secondary)]">No correlation matrix available.</p>;
  }

  const getCellStyle = (val: number | null) => {
    if (val === null) return { backgroundColor: '#111A2E', color: '#94A3B8' };
    const abs = Math.min(1, Math.abs(val));
    if (val >= 0) {
      return {
        backgroundColor: `rgba(34, 211, 238, ${(0.14 + abs * 0.68).toFixed(2)})`,
        color: abs > 0.55 ? '#0B1020' : '#F8FAFC',
      };
    }
    return {
      backgroundColor: `rgba(139, 92, 246, ${(0.14 + abs * 0.68).toFixed(2)})`,
      color: '#F8FAFC',
    };
  };

  return (
    <div className="overflow-x-auto">
      <table className="min-w-full border-collapse text-center text-xs">
        <thead>
          <tr>
            <th className="p-2 text-left text-[11px] font-semibold text-[var(--text-secondary)]">
              Variable
            </th>
            {matrix.columns.map((col) => (
              <th
                key={col}
                className="max-w-[110px] truncate p-2 text-[11px] font-semibold text-[var(--text-primary)]"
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
                className="max-w-[130px] truncate p-2 text-left text-[11px] font-semibold text-[var(--text-primary)]"
                title={rowCol}
              >
                {rowCol}
              </th>
              {matrix.matrix[rIdx].map((val, cIdx) => (
                <td key={`${rowCol}-${matrix.columns[cIdx]}`} className="p-1">
                  <div
                    className="rounded-lg px-2 py-2 font-mono text-[11px] font-semibold"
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
    return <p className="text-xs text-[var(--text-secondary)]">No distribution data available.</p>;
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

  const scaleY = (val: number) => padTop + ((globalMax - val) / span) * plotHeight;

  return (
    <div className="space-y-3">
      <div className="overflow-x-auto">
        <svg
          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
          className="h-[220px] min-w-[320px] w-full"
          role="img"
          aria-label={`${isViolin ? 'Violin' : 'Box'} plot for ${yLabel}`}
        >
          {[0, 0.25, 0.5, 0.75, 1].map((t) => {
            const val = globalMin + t * span;
            const y = scaleY(val);
            return (
              <g key={t}>
                <line
                  x1={48}
                  y1={y}
                  x2={svgWidth - 12}
                  y2={y}
                  stroke="#26344D"
                  strokeDasharray="3 3"
                />
                <text x={42} y={y + 3} textAnchor="end" fontSize="10" fill="#94A3B8">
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
                  <path
                    d={violinPath}
                    fill="#8B5CF6"
                    fillOpacity={0.22}
                    stroke="#8B5CF6"
                    strokeWidth={1.2}
                  />
                )}
                <line
                  x1={cx}
                  y1={yWhiskerLow}
                  x2={cx}
                  y2={yWhiskerHigh}
                  stroke="#94A3B8"
                  strokeWidth={1.5}
                />
                <line
                  x1={cx - 10}
                  y1={yWhiskerLow}
                  x2={cx + 10}
                  y2={yWhiskerLow}
                  stroke="#94A3B8"
                  strokeWidth={1.5}
                />
                <line
                  x1={cx - 10}
                  y1={yWhiskerHigh}
                  x2={cx + 10}
                  y2={yWhiskerHigh}
                  stroke="#94A3B8"
                  strokeWidth={1.5}
                />
                <rect
                  x={cx - 16}
                  y={yQ3}
                  width={32}
                  height={Math.max(2, yQ1 - yQ3)}
                  fill="#3B82F6"
                  fillOpacity={0.26}
                  stroke="#3B82F6"
                  strokeWidth={1.8}
                  rx={4}
                />
                <line
                  x1={cx - 16}
                  y1={yMed}
                  x2={cx + 16}
                  y2={yMed}
                  stroke="#22D3EE"
                  strokeWidth={2.5}
                />
                {group.outliers.map((out, oIdx) => (
                  <circle
                    key={`${group.group}-out-${oIdx}`}
                    cx={cx}
                    cy={scaleY(out)}
                    r={3}
                    fill="#F59E0B"
                  />
                ))}
                <text x={cx} y={svgHeight - 10} textAnchor="middle" fontSize="11" fill="#94A3B8">
                  {group.group.length > 12 ? `${group.group.slice(0, 11)}…` : group.group}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      <div className="overflow-x-auto rounded-xl border border-[var(--border-color)]">
        <table className="min-w-full divide-y divide-[var(--border-color)] text-left text-[11px]">
          <thead className="bg-[var(--bg-secondary)]">
            <tr>
              <th className="px-2.5 py-1.5 font-semibold text-[var(--text-secondary)]">Group</th>
              <th className="px-2.5 py-1.5 font-semibold text-[var(--text-secondary)]">n</th>
              <th className="px-2.5 py-1.5 font-semibold text-[var(--text-secondary)]">Min</th>
              <th className="px-2.5 py-1.5 font-semibold text-[var(--text-secondary)]">Q1</th>
              <th className="px-2.5 py-1.5 font-semibold text-[var(--text-secondary)]">Median</th>
              <th className="px-2.5 py-1.5 font-semibold text-[var(--text-secondary)]">Q3</th>
              <th className="px-2.5 py-1.5 font-semibold text-[var(--text-secondary)]">Max</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-color)]">
            {stats.map((s) => (
              <tr key={s.group}>
                <td className="px-2.5 py-1.5 font-medium text-[var(--text-primary)]">{s.group}</td>
                <td className="px-2.5 py-1.5 text-[var(--text-secondary)]">{s.count}</td>
                <td className="px-2.5 py-1.5 text-[var(--text-secondary)]">{s.min}</td>
                <td className="px-2.5 py-1.5 text-[var(--text-secondary)]">{s.q1}</td>
                <td className="px-2.5 py-1.5 font-semibold text-[#22D3EE]">{s.median}</td>
                <td className="px-2.5 py-1.5 text-[var(--text-secondary)]">{s.q3}</td>
                <td className="px-2.5 py-1.5 text-[var(--text-secondary)]">{s.max}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
