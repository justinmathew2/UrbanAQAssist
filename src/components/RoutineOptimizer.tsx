import { Clock, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import type { AssistantPlan } from '@shared/types';

interface RoutineOptimizerProps {
  plan: AssistantPlan;
}

export function RoutineOptimizer({ plan }: RoutineOptimizerProps) {
  const [completedIds, setCompletedIds] = useState<string[]>([]);

  function toggleCompleted(id: string) {
    setCompletedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  const completedCo2 = plan.routines
    .filter((r) => completedIds.includes(r.id))
    .reduce((sum, r) => sum + r.co2SavedKgPerDay, 0);

  return (
    <div className="stack">
      <div className="item-card card-muted">
        <div className="item-header">
          <h3 className="section-heading">
            <Clock size={18} aria-hidden="true" />
            Smog-Aware Daily Routine Schedule
          </h3>
          <div className="badge-row">
            <span className="impact-pill">
              Completed: {completedIds.length}/{plan.routines.length} ({completedCo2.toFixed(1)} kg CO2e/day)
            </span>
            <span className="impact-pill">
              Safe Outdoor Limit: ~{plan.impact.personalHealth.safeOutdoorMinutes} min now
            </span>
          </div>
        </div>
        <p className="muted muted-none">
          Timed around your city&apos;s hourly boundary-layer dispersion curve so errands and school runs avoid peak thermal inversion.
        </p>
      </div>

      {plan.routines.map((routine) => {
        const isChecked = completedIds.includes(routine.id);
        return (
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
            <p className="muted muted-y">{routine.rationale}</p>
            <label className="routine-check">
              <input
                type="checkbox"
                checked={isChecked}
                onChange={() => toggleCompleted(routine.id)}
              />
              {isChecked ? 'Completed today' : 'Mark routine done today'}
            </label>
          </article>
        );
      })}
    </div>
  );
}
