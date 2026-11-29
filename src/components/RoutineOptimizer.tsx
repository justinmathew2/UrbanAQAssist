import { Clock, ShieldCheck } from 'lucide-react';
import type { AssistantPlan } from '@shared/types';

interface RoutineOptimizerProps {
  plan: AssistantPlan;
}

export function RoutineOptimizer({ plan }: RoutineOptimizerProps) {
  return (
    <div className="stack">
      <div className="item-card card-muted">
        <div className="item-header">
          <h3 className="section-heading">
            <Clock size={18} aria-hidden="true" />
            Smog-Aware Daily Routine Schedule
          </h3>
          <span className="impact-pill">
            Safe Outdoor Limit: ~{plan.impact.personalHealth.safeOutdoorMinutes} min now
          </span>
        </div>
        <p className="muted muted-none">
          Timed around your city&apos;s hourly boundary-layer dispersion curve so errands and school runs avoid peak thermal inversion.
        </p>
      </div>

      {plan.routines.map((routine) => (
        <article key={routine.id} className="item-card">
          <div className="item-header">
            <div>
              <span className="muted muted-bold">
                {routine.period} • {routine.timeWindow}
              </span>
              <h4 className="card-title">{routine.title}</h4>
            </div>
            <div className="badge-row">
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
          <p className="muted muted-top">{routine.rationale}</p>
        </article>
      ))}
    </div>
  );
}
