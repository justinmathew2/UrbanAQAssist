import { Clock, ShieldCheck } from 'lucide-react';
import type { AssistantPlan } from '@shared/types';

interface RoutineOptimizerProps {
  plan: AssistantPlan;
}

export function RoutineOptimizer({ plan }: RoutineOptimizerProps) {
  return (
    <div className="stack">
      <div className="item-card" style={{ background: 'var(--surface-muted)' }}>
        <div className="item-header">
          <h3 style={{ margin: 0, fontSize: '1rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <Clock size={18} aria-hidden="true" />
            Smog-Aware Daily Routine Schedule
          </h3>
          <span className="impact-pill">
            Safe Outdoor Limit: ~{plan.impact.personalHealth.safeOutdoorMinutes} min now
          </span>
        </div>
        <p className="muted" style={{ margin: 0 }}>
          Timed around your city&apos;s hourly boundary-layer dispersion curve so errands and school runs avoid peak thermal inversion.
        </p>
      </div>

      {plan.routines.map((routine) => (
        <article key={routine.id} className="item-card">
          <div className="item-header">
            <div>
              <span className="muted" style={{ fontWeight: 700 }}>
                {routine.period} • {routine.timeWindow}
              </span>
              <h4 style={{ margin: '0.2rem 0 0', fontSize: '1rem' }}>{routine.title}</h4>
            </div>
            <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
              <span
                className={`badge ${
                  routine.priority === 'critical' ? 'tier-unhealthy' : 'tier-good'
                }`}
              >
                <ShieldCheck size={13} aria-hidden="true" />
                {routine.priority === 'critical' ? 'High Priority' : 'Recommended'}
              </span>
              <span className="impact-pill">{routine.impactBadge}</span>
            </div>
          </div>
          <p className="muted" style={{ margin: '0.35rem 0 0' }}>
            {routine.rationale}
          </p>
        </article>
      ))}
    </div>
  );
}

