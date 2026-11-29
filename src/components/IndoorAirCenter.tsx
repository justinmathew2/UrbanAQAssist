import { Fan, Home } from 'lucide-react';
import type { AssistantPlan } from '@shared/types';

interface IndoorAirCenterProps {
  plan: AssistantPlan;
}

const VENTILATION_BADGE_CLASS: Record<
  AssistantPlan['ventilation']['action'],
  string
> = {
  CROSS_VENTILATE: 'tier-good',
  BRIEF_PURGE: 'tier-moderate',
  KEEP_SEALED: 'tier-unhealthy',
};

export function IndoorAirCenter({ plan }: IndoorAirCenterProps) {
  const { ventilation, purifierSizing, indoorHacks } = plan;
  const decisionClass = VENTILATION_BADGE_CLASS[ventilation.action];

  return (
    <div className="stack">
      <article className="item-card card-muted">
        <div className="item-header">
          <h3 className="section-heading">
            <Home size={18} aria-hidden="true" />
            Smart Ventilation Decision
          </h3>
          <span className={`badge ${decisionClass}`}>{ventilation.action.replace('_', ' ')}</span>
        </div>
        <h4 className="card-headline">{ventilation.headline}</h4>
        <p className="muted muted-none">{ventilation.explanation}</p>
        <div className="three-col">
          <div className="kpi-tile card-surface">
            <div className="kpi-label">Outdoor PM2.5</div>
            <div className="kpi-value">{ventilation.outdoorPm25} ug/m3</div>
          </div>
          <div className="kpi-tile card-surface">
            <div className="kpi-label">Est. Indoor PM2.5</div>
            <div className="kpi-value">{ventilation.estimatedIndoorPm25} ug/m3</div>
          </div>
          <div className="kpi-tile card-surface">
            <div className="kpi-label">Best Purge Window</div>
            <div className="kpi-value kpi-value-sm">{ventilation.safeWindowHours}</div>
          </div>
        </div>
      </article>

      <article className="item-card">
        <div className="item-header">
          <h3 className="section-heading">
            <Fan size={18} aria-hidden="true" />
            Room Filtration &amp; DIY Corsi-Rosenthal Sizing
          </h3>
          <span className="impact-pill">
            Target {purifierSizing.recommendedCadrM3h} m3/h CADR
          </span>
        </div>
        <div className="three-col">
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
        <h3 className="section-subheading">
          Budget-Matched Indoor Air Quality Hacks ({indoorHacks.length})
        </h3>
        {indoorHacks.map((hack) => (
          <article key={hack.id} className="item-card">
            <div className="item-header">
              <h4 className="card-title">{hack.title}</h4>
              <div className="badge-row">
                <span className="badge tier-good">-{hack.expectedPm25DropPct}% indoor PM2.5</span>
                <span className="impact-pill">~{hack.setupMinutes} min setup</span>
              </div>
            </div>
            <p className="muted muted-y">{hack.whyItWorks}</p>
            <ol className="hack-steps">
              {hack.steps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
          </article>
        ))}
      </div>
    </div>
  );
}
