import React, { useState } from 'react';

/**
 * Responsive Bar Chart (SVG + HTML legend/tooltips) with light/dark theme support.
 */
export function BarChart({
  data = [],
  color = '#2563eb',
  formatValue = (v) => String(v),
  emptyText = 'No chart data yet',
}) {
  const [hoveredIdx, setHoveredIdx] = useState(null);

  if (!data || data.length === 0) {
    return <div className="h-44 flex items-center justify-center text-xs text-slate-400">{emptyText}</div>;
  }

  const maxVal = Math.max(...data.map((d) => Number(d.value) || 0), 1);
  const w = 520;
  const h = 190;
  const padLeft = 10;
  const padRight = 10;
  const padTop = 22;
  const padBottom = 28;
  const chartH = h - padTop - padBottom;
  const slotW = (w - padLeft - padRight) / data.length;
  const barW = Math.max(14, Math.min(42, slotW * 0.56));

  return (
    <div className="w-full select-none">
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-48 overflow-visible">
        {[0.25, 0.5, 0.75, 1].map((frac) => {
          const y = padTop + chartH * (1 - frac);
          return (
            <line
              key={frac}
              x1={padLeft}
              x2={w - padRight}
              y1={y}
              y2={y}
              stroke="currentColor"
              strokeOpacity="0.1"
              strokeDasharray="3 3"
            />
          );
        })}

        {data.map((d, idx) => {
          const val = Number(d.value) || 0;
          const barH = Math.max(val > 0 ? 4 : 1, (val / maxVal) * chartH);
          const cx = padLeft + slotW * idx + slotW / 2;
          const x = cx - barW / 2;
          const y = padTop + chartH - barH;
          const isHovered = hoveredIdx === idx;

          return (
            <g
              key={`${d.label}-${idx}`}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              className="cursor-pointer"
            >
              <rect
                x={x}
                y={y}
                width={barW}
                height={barH}
                rx={5}
                fill={color}
                fillOpacity={isHovered ? 1 : 0.85}
                className="transition-all duration-200"
              />
              {(isHovered || val > 0) && (
                <text
                  x={cx}
                  y={Math.max(12, y - 6)}
                  textAnchor="middle"
                  fontSize="10"
                  fontWeight="700"
                  fill="currentColor"
                  fillOpacity={isHovered ? 0.95 : 0.65}
                >
                  {formatValue(val)}
                </text>
              )}
              <text
                x={cx}
                y={h - 8}
                textAnchor="middle"
                fontSize="10.5"
                fill="currentColor"
                fillOpacity="0.65"
              >
                {String(d.label || '').slice(0, 10)}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/**
 * Smooth SVG Area / Line Trend Chart for attendance & revenue over time.
 */
export function AreaTrendChart({
  data = [],
  color = '#10b981',
  maxFixed = null,
  formatValue = (v) => String(v),
  emptyText = 'No trend data yet',
}) {
  const [hoveredIdx, setHoveredIdx] = useState(null);

  if (!data || data.length === 0) {
    return <div className="h-44 flex items-center justify-center text-xs text-slate-400">{emptyText}</div>;
  }

  const maxVal = maxFixed != null ? maxFixed : Math.max(...data.map((d) => Number(d.value) || 0), 1);
  const w = 520;
  const h = 190;
  const padX = 24;
  const padTop = 24;
  const padBottom = 28;
  const chartH = h - padTop - padBottom;
  const stepX = data.length > 1 ? (w - padX * 2) / (data.length - 1) : 0;

  const pts = data.map((d, i) => {
    const val = Number(d.value) || 0;
    const x = data.length === 1 ? w / 2 : padX + i * stepX;
    const y = padTop + chartH - (val / maxVal) * chartH;
    return { x, y, val, label: d.label };
  });

  const linePath = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  const areaPath =
    pts.length > 1
      ? `${linePath} L ${pts[pts.length - 1].x.toFixed(1)} ${padTop + chartH} L ${pts[0].x.toFixed(1)} ${padTop + chartH} Z`
      : '';

  return (
    <div className="w-full select-none">
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-48 overflow-visible">
        {[0.25, 0.5, 0.75, 1].map((frac) => {
          const y = padTop + chartH * (1 - frac);
          return (
            <line
              key={frac}
              x1={padX}
              x2={w - padX}
              y1={y}
              y2={y}
              stroke="currentColor"
              strokeOpacity="0.1"
              strokeDasharray="3 3"
            />
          );
        })}

        {areaPath && <path d={areaPath} fill={color} fillOpacity="0.15" />}
        {pts.length > 1 && <path d={linePath} fill="none" stroke={color} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />}

        {pts.map((p, i) => {
          const active = hoveredIdx === i;
          return (
            <g
              key={`${p.label}-${i}`}
              onMouseEnter={() => setHoveredIdx(i)}
              onMouseLeave={() => setHoveredIdx(null)}
              className="cursor-pointer"
            >
              <circle cx={p.x} cy={p.y} r={active ? 6 : 4} fill={color} stroke="#ffffff" strokeWidth="1.5" />
              <text
                x={p.x}
                y={Math.max(12, p.y - 10)}
                textAnchor="middle"
                fontSize="10"
                fontWeight="700"
                fill="currentColor"
                fillOpacity={active ? 0.95 : 0.7}
              >
                {formatValue(p.val)}
              </text>
              <text x={p.x} y={h - 8} textAnchor="middle" fontSize="10.5" fill="currentColor" fillOpacity="0.65">
                {p.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/**
 * Donut Chart with center metric & color legend.
 */
export function DonutChart({
  segments = [],
  centerLabel = 'Total',
  centerValue = '0',
  formatValue = (v) => String(v),
}) {
  const total = segments.reduce((s, seg) => s + (Number(seg.value) || 0), 0);
  const r = 52;
  const c = 2 * Math.PI * r;

  let offset = 0;
  const arcs = segments.map((seg) => {
    const val = Number(seg.value) || 0;
    const len = total > 0 ? (val / total) * c : 0;
    const dashArray = `${len} ${Math.max(0, c - len)}`;
    const dashOffset = -offset;
    offset += len;
    return { ...seg, val, dashArray, dashOffset };
  });

  return (
    <div className="flex flex-col sm:flex-row items-center gap-5">
      <div className="relative w-36 h-36 shrink-0">
        <svg viewBox="0 0 140 140" className="w-full h-full -rotate-90">
          <circle cx="70" cy="70" r={r} fill="none" stroke="currentColor" strokeOpacity="0.1" strokeWidth="18" />
          {total > 0 &&
            arcs.map((a, idx) =>
              a.val > 0 ? (
                <circle
                  key={`${a.label}-${idx}`}
                  cx="70"
                  cy="70"
                  r={r}
                  fill="none"
                  stroke={a.color || '#2563eb'}
                  strokeWidth="18"
                  strokeDasharray={a.dashArray}
                  strokeDashoffset={a.dashOffset}
                />
              ) : null
            )}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
          <span className="text-[10px] font-semibold uppercase text-slate-400">{centerLabel}</span>
          <span className="text-base font-extrabold text-slate-900">{centerValue}</span>
        </div>
      </div>

      <div className="flex-1 w-full space-y-2 text-xs">
        {arcs.map((a, idx) => {
          const pct = total > 0 ? Math.round((a.val / total) * 100) : 0;
          return (
            <div key={`${a.label}-${idx}`} className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: a.color || '#2563eb' }} />
                <span className="font-medium text-slate-700 truncate">{a.label}</span>
              </div>
              <span className="font-bold text-slate-900 shrink-0">
                {formatValue(a.val)} <span className="text-[11px] font-normal text-slate-400">({pct}%)</span>
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
