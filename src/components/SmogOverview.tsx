import { AlertTriangle, CheckCircle2, CloudFog, ThermometerSnowflake } from 'lucide-react';
import type { AssistantPlan } from '@shared/types';

interface SmogOverviewProps {
  plan: AssistantPlan;
}

export function SmogOverview({ plan }: SmogOverviewProps) {
  const { snapshot, classification, windows } = plan;
  const { current, hourly, inversionRisk, location } = snapshot;

  const maxPm = Math.max(80, ...hourly.map((h) => h.pm25));
  const chartWidth = 640;
  const chartHeight = 155;
  const padX = 28;
  const padY = 18;
  const plotW = chartWidth - padX * 2;
  const plotH = chartHeight - padY * 2;

  const points = hourly
    .map((point, idx) => {
      const x = padX + (idx / Math.max(1, hourly.length - 1)) * plotW;
      const y = padY + plotH - (point.pm25 / maxPm) * plotH;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  const TierIcon =
    classification.tier === 'good'
      ? CheckCircle2
      : classification.tier === 'moderate' || classification.tier === 'sensitive'
        ? CloudFog
        : AlertTriangle;

  return (
    <section className="overview-grid" aria-live="polite" aria-label="Current air quality and 24-hour smog forecast">
      <div className="card">
        <div className="item-header">
          <div>
            <h2 style={{ margin: 0, fontSize: '1.15rem' }}>
              {location.name}, {location.country}
            </h2>
            <p className="muted" style={{ margin: '0.15rem 0 0' }}>
              {snapshot.source === 'open-meteo-live'
                ? 'Live Open-Meteo atmospheric & AQI telemetry'
                : 'Winter thermal-inversion smog simulation'}
            </p>
          </div>
          <span className={`badge tier-${classification.tier}`}>
            <TierIcon size={15} aria-hidden="true" />
            {classification.accessibleTag} {classification.label}
          </span>
        </div>

        <p style={{ margin: '0.65rem 0 0', fontSize: '0.92rem' }}>
          {classification.guidance}
        </p>

        <div className="kpi-grid">
          <div className="kpi-tile">
            <div className="kpi-label">US AQI</div>
            <div className="kpi-value">{current.usAqi}</div>
          </div>
          <div className="kpi-tile">
            <div className="kpi-label">PM2.5</div>
            <div className="kpi-value">{current.pm25} ug/m3</div>
          </div>
          <div className="kpi-tile">
            <div className="kpi-label">NO2 / Temp</div>
            <div className="kpi-value">
              {current.no2} / {current.tempC}°C
            </div>
          </div>
          <div className="kpi-tile">
            <div className="kpi-label">Wind / Mixing Lid</div>
            <div className="kpi-value">
              {current.windKmh} km/h • {current.boundaryLayerM}m
            </div>
          </div>
        </div>
      </div>

      <div className="card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
        <div>
          <div className="item-header">
            <h2 style={{ margin: 0, fontSize: '1.05rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <ThermometerSnowflake size={18} aria-hidden="true" />
              24-Hour Winter Smog &amp; Dispersion Curve
            </h2>
            <span className="impact-pill">
              Inversion Risk: {inversionRisk.level} ({inversionRisk.score}/100)
            </span>
          </div>
          <p className="muted" style={{ margin: '0.2rem 0 0.65rem' }}>
            {inversionRisk.reason}
          </p>
        </div>

        <svg
          viewBox={`0 0 ${chartWidth} ${chartHeight}`}
          role="img"
          aria-label={`24 hour PM2.5 forecast chart. Best outdoor window ${windows.bestWindowLabel} averaging ${windows.bestWindowAvgPm25} micrograms per cubic meter. Worst smog window ${windows.worstWindowLabel} averaging ${windows.worstWindowAvgPm25}.`}
          style={{ width: '100%', height: 'auto', maxHeight: '175px' }}
        >
          <line
            x1={padX}
            y1={padY + plotH - (35 / maxPm) * plotH}
            x2={chartWidth - padX}
            y2={padY + plotH - (35 / maxPm) * plotH}
            stroke="#0f766e"
            strokeDasharray="4 4"
            strokeWidth="1.2"
          />
          <text
            x={padX + 4}
            y={padY + plotH - (35 / maxPm) * plotH - 4}
            fontSize="10"
            fill="#0f766e"
            fontWeight="700"
          >
            35 ug/m3 caution threshold
          </text>

          <polyline
            fill="none"
            stroke="#0369a1"
            strokeWidth="3"
            strokeLinejoin="round"
            strokeLinecap="round"
            points={points}
          />

          {hourly.map((pt, idx) => {
            if (idx % 4 !== 0 && idx !== hourly.length - 1) return null;
            const x = padX + (idx / Math.max(1, hourly.length - 1)) * plotW;
            const y = padY + plotH - (pt.pm25 / maxPm) * plotH;
            return (
              <g key={pt.time}>
                <circle cx={x} cy={y} r="3.5" fill="#0f766e" />
                <text
                  x={x}
                  y={chartHeight - 3}
                  textAnchor="middle"
                  fontSize="10"
                  fill="#475569"
                >
                  {pt.hourLabel}
                </text>
              </g>
            );
          })}
        </svg>

        <div className="two-col" style={{ marginTop: '0.5rem' }}>
          <div className="kpi-tile">
            <div className="kpi-label">Best Outdoor Window</div>
            <div style={{ fontWeight: 800, color: '#14532d' }}>
              {windows.bestWindowLabel} ({windows.bestWindowAvgPm25} ug/m3)
            </div>
          </div>
          <div className="kpi-tile">
            <div className="kpi-label">Peak Smog Trap (Stay Indoors)</div>
            <div style={{ fontWeight: 800, color: '#7f1d1d' }}>
              {windows.worstWindowLabel} ({windows.worstWindowAvgPm25} ug/m3)
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

