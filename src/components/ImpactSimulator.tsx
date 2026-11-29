import { Leaf, TrendingDown } from 'lucide-react';
import type { AssistantPlan } from '@shared/types';

interface ImpactSimulatorProps {
  plan: AssistantPlan;
  communityFamilies: number;
  onCommunityFamiliesChange: (count: number) => void;
}

export function ImpactSimulator({
  plan,
  communityFamilies,
  onCommunityFamiliesChange,
}: ImpactSimulatorProps) {
  const { personalHealth, emissions, communityProjection } = plan.impact;
  const optimizedPctOfBaseline =
    personalHealth.baselineDailyDoseUg > 0
      ? Math.round(
          (personalHealth.optimizedDailyDoseUg / personalHealth.baselineDailyDoseUg) * 100,
        )
      : 100;

  return (
    <div className="stack">
      <div className="two-col">
        <article className="item-card" style={{ background: 'var(--surface-muted)' }}>
          <h3 style={{ margin: '0 0 0.5rem', fontSize: '1rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <TrendingDown size={18} aria-hidden="true" />
            Direct Personal Health Impact
          </h3>
          <div style={{ marginBottom: '0.6rem' }}>
            <div className="item-header" style={{ marginBottom: '0.25rem' }}>
              <span className="muted">Unmitigated Daily PM2.5 Dose</span>
              <strong>{personalHealth.baselineDailyDoseUg} ug/day</strong>
            </div>
            <div className="bar-track" aria-hidden="true">
              <div className="bar-fill-danger" style={{ width: '100%' }} />
            </div>
          </div>

          <div style={{ marginBottom: '0.65rem' }}>
            <div className="item-header" style={{ marginBottom: '0.25rem' }}>
              <span className="muted">With Your UrbanAQ Plan</span>
              <strong>{personalHealth.optimizedDailyDoseUg} ug/day</strong>
            </div>
            <div className="bar-track" aria-hidden="true">
              <div
                className="bar-fill"
                style={{ width: `${Math.min(100, Math.max(8, optimizedPctOfBaseline))}%` }}
              />
            </div>
          </div>

          <p style={{ margin: 0, fontSize: '0.9rem' }}>
            <strong>-{personalHealth.doseReductionPct}% lung dose</strong> (saves{' '}
            {personalHealth.doseReductionUg} ug/day, equivalent to avoiding{' '}
            <strong>{personalHealth.equivalentCigarettesAvoidedPerWeek} cigarettes/week</strong> of fine-particle burden).
          </p>
        </article>

        <article className="item-card" style={{ background: 'var(--surface-muted)' }}>
          <h3 style={{ margin: '0 0 0.5rem', fontSize: '1rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <Leaf size={18} aria-hidden="true" />
            Direct Emission &amp; Community Impact
          </h3>
          <div className="kpi-grid" style={{ marginTop: 0 }}>
            <div className="kpi-tile" style={{ background: 'var(--surface)' }}>
              <div className="kpi-label">Household CO2e Cut</div>
              <div className="kpi-value">{emissions.weeklyCo2SavedKg} kg/wk</div>
            </div>
            <div className="kpi-tile" style={{ background: 'var(--surface)' }}>
              <div className="kpi-label">Local PM2.5 Avoided</div>
              <div className="kpi-value">{emissions.weeklyLocalPm25PreventedGrams} g/wk</div>
            </div>
          </div>

          <div className="field-group" style={{ marginTop: '0.75rem' }}>
            <label htmlFor="community-families-slider">
              Neighborhood Adoption Simulator: {communityFamilies} families
            </label>
            <input
              id="community-families-slider"
              type="range"
              min={25}
              max={2000}
              step={25}
              value={communityFamilies}
              onChange={(e) => onCommunityFamiliesChange(Number(e.target.value))}
            />
          </div>

          <p style={{ margin: '0.45rem 0 0', fontSize: '0.88rem' }}>
            Together, <strong>{communityProjection.familiesCount} families</strong> prevent{' '}
            <strong>{communityProjection.weeklyPm25PreventedKg} kg/wk</strong> of local soot and{' '}
            <strong>{communityProjection.weeklyCo2SavedKg} kg CO2e/wk</strong> (~
            {communityProjection.equivalentCarsOffRoad} cars off the road).
          </p>
        </article>
      </div>

      <h3 style={{ margin: '0.2rem 0 0', fontSize: '0.98rem' }}>
        Tailored Sustainable Alternatives &amp; Why They Matter
      </h3>
      {plan.alternatives.map((alt) => (
        <article key={alt.id} className="item-card">
          <div className="item-header">
            <div>
              <span className="muted" style={{ textTransform: 'uppercase', fontWeight: 700 }}>
                {alt.domain}
              </span>
              <h4 style={{ margin: '0.15rem 0 0', fontSize: '0.98rem' }}>{alt.alternative}</h4>
            </div>
            <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
              <span className="impact-pill">-{alt.weeklyCo2SavedKg} kg CO2e/wk</span>
              <span className="badge tier-good">-{alt.weeklyPm25PreventedGrams} g PM2.5/wk</span>
            </div>
          </div>
          <p className="muted" style={{ margin: '0.25rem 0' }}>
            Replaces: <strong>{alt.currentHabit}</strong>
          </p>
          <p style={{ margin: '0.25rem 0 0', fontSize: '0.9rem' }}>{alt.explanation}</p>
          <p className="muted" style={{ margin: '0.25rem 0 0' }}>
            Practical tip: {alt.feasibilityNote}
          </p>
        </article>
      ))}
    </div>
  );
}

