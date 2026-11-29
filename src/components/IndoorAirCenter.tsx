import { Fan, Home } from 'lucide-react';
import type { AssistantPlan } from '@shared/types';

interface IndoorAirCenterProps {
  plan: AssistantPlan;
}

export function IndoorAirCenter({ plan }: IndoorAirCenterProps) {
  const { ventilation, purifierSizing, indoorHacks } = plan;

  const decisionClass =
    ventilation.action === 'CROSS_VENTILATE'
      ? 'tier-good'
      : ventilation.action === 'BRIEF_PURGE'
        ? 'tier-moderate'
        : 'tier-unhealthy';

  return (
    <div className="stack">
      <article className="item-card" style={{ background: 'var(--surface-muted)' }}>
        <div className="item-header">
          <h3 style={{ margin: 0, fontSize: '1rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <Home size={18} aria-hidden="true" />
            Smart Ventilation Decision
          </h3>
          <span className={`badge ${decisionClass}`}>{ventilation.action.replace('_', ' ')}</span>
        </div>
        <h4 style={{ margin: '0.25rem 0', fontSize: '1.05rem' }}>{ventilation.headline}</h4>
        <p className="muted" style={{ margin: 0 }}>
          {ventilation.explanation}
        </p>
        <div className="three-col" style={{ marginTop: '0.75rem' }}>
          <div className="kpi-tile" style={{ background: 'var(--surface)' }}>
            <div className="kpi-label">Outdoor PM2.5</div>
            <div className="kpi-value">{ventilation.outdoorPm25} ug/m3</div>
          </div>
          <div className="kpi-tile" style={{ background: 'var(--surface)' }}>
            <div className="kpi-label">Est. Indoor PM2.5</div>
            <div className="kpi-value">{ventilation.estimatedIndoorPm25} ug/m3</div>
          </div>
          <div className="kpi-tile" style={{ background: 'var(--surface)' }}>
            <div className="kpi-label">Best Purge Window</div>
            <div className="kpi-value" style={{ fontSize: '1rem' }}>
              {ventilation.safeWindowHours}
            </div>
          </div>
        </div>
      </article>

      <article className="item-card">
        <div className="item-header">
          <h3 style={{ margin: 0, fontSize: '1rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <Fan size={18} aria-hidden="true" />
            Room Filtration &amp; DIY Corsi-Rosenthal Sizing
          </h3>
          <span className="impact-pill">
            Target {purifierSizing.recommendedCadrM3h} m3/h CADR
          </span>
        </div>
        <div className="three-col" style={{ marginTop: '0.5rem' }}>
          <div className="kpi-tile">
            <div className="kpi-label">Room Volume</div>
            <div className="kpi-value">{purifierSizing.roomVolumeM3} m3</div>
          </div>
          <div className="kpi-tile">
            <div className="kpi-label">Time to Halve PM2.5</div>
            <div className="kpi-value">~{purifierSizing.estimatedTimeToHalfPm25Min} min</div>
          </div>
          <div className="kpi-tile">
            <div className="kpi-label">Filtered Indoor Target</div>
            <div className="kpi-value">{purifierSizing.projectedIndoorPm25WithFilter} ug/m3</div>
          </div>
        </div>
      </article>

      <div className="stack">
        <h3 style={{ margin: '0.2rem 0 0', fontSize: '0.98rem' }}>
          Budget-Matched Indoor Air Quality Hacks ({indoorHacks.length})
        </h3>
        {indoorHacks.map((hack) => (
          <article key={hack.id} className="item-card">
            <div className="item-header">
              <h4 style={{ margin: 0, fontSize: '0.98rem' }}>{hack.title}</h4>
              <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                <span className="badge tier-good">-{hack.expectedPm25DropPct}% indoor PM2.5</span>
                <span className="impact-pill">~{hack.setupMinutes} min setup</span>
              </div>
            </div>
            <p className="muted" style={{ margin: '0.25rem 0 0.5rem' }}>
              {hack.whyItWorks}
            </p>
            <ol style={{ margin: 0, paddingLeft: '1.2rem', fontSize: '0.88rem' }}>
              {hack.steps.map((step) => (
                <li key={step} style={{ marginBottom: '0.2rem' }}>
                  {step}
                </li>
              ))}
            </ol>
          </article>
        ))}
      </div>
    </div>
  );
}

