import { Check, Leaf, Share2, TrendingDown } from 'lucide-react';
import { useState } from 'react';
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
  const [copiedAlert, setCopiedAlert] = useState(false);
  const { personalHealth, emissions, communityProjection } = plan.impact;
  const optimizedPctOfBaseline =
    personalHealth.baselineDailyDoseUg > 0
      ? Math.min(
          100,
          Math.max(
            8,
            Math.round(
              (personalHealth.optimizedDailyDoseUg / personalHealth.baselineDailyDoseUg) *
                100,
            ),
          ),
        )
      : 100;

  async function handleCopyCommunityAlert() {
    const { snapshot, windows, ventilation } = plan;
    const summary = [
      `UrbanAQ Neighborhood Smog Alert (${snapshot.location.name}):`,
      `US AQI ${snapshot.current.usAqi} (${plan.classification.label}), PM2.5 ${snapshot.current.pm25} ug/m3.`,
      `Best outdoor window: ${windows.bestWindowLabel} (${windows.bestWindowAvgPm25} ug/m3).`,
      `Indoor guidance: ${ventilation.headline}.`,
      `If ${communityProjection.familiesCount} families adopt low-emission swaps, we prevent ${communityProjection.weeklyPm25PreventedKg} kg PM2.5 and ${communityProjection.weeklyCo2SavedKg} kg CO2e/week!`,
    ].join(' ');

    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(summary);
      }
      setCopiedAlert(true);
      setTimeout(() => setCopiedAlert(false), 3000);
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'clipboard unavailable';
      console.warn(`[ImpactSimulator] Clipboard copy skipped: ${reason}`);
    }
  }

  return (
    <div className="stack">
      <div className="two-col">
        <article className="item-card card-muted">
          <h3 className="section-heading">
            <TrendingDown size={18} aria-hidden="true" />
            Direct Personal Health Impact
          </h3>
          <div className="dose-row">
            <div className="item-header item-header-tight">
              <label htmlFor="baseline-dose-bar" className="muted">
                Unmitigated Daily PM2.5 Dose
              </label>
              <strong>{personalHealth.baselineDailyDoseUg} ug/day</strong>
            </div>
            <progress
              id="baseline-dose-bar"
              className="dose-progress dose-progress-danger"
              value={100}
              max={100}
              aria-label={`Unmitigated daily PM2.5 dose: ${personalHealth.baselineDailyDoseUg} micrograms per day`}
            >
              100%
            </progress>
          </div>

          <div className="dose-row">
            <div className="item-header item-header-tight">
              <label htmlFor="optimized-dose-bar" className="muted">
                With Your UrbanAQ Plan
              </label>
              <strong>{personalHealth.optimizedDailyDoseUg} ug/day</strong>
            </div>
            <progress
              id="optimized-dose-bar"
              className="dose-progress dose-progress-primary"
              value={optimizedPctOfBaseline}
              max={100}
              aria-label={`Optimized daily PM2.5 dose: ${personalHealth.optimizedDailyDoseUg} micrograms per day`}
            >
              {optimizedPctOfBaseline}%
            </progress>
          </div>

          <p className="body-copy-tight">
            <strong>-{personalHealth.doseReductionPct}% lung dose</strong> (saves{' '}
            {personalHealth.doseReductionUg} ug/day, equivalent to avoiding{' '}
            <strong>{personalHealth.equivalentCigarettesAvoidedPerWeek} cigarettes/week</strong>{' '}
            of fine-particle burden).
          </p>
        </article>

        <article className="item-card card-muted">
          <div className="item-header">
            <h3 className="section-heading">
              <Leaf size={18} aria-hidden="true" />
              Direct Emission &amp; Community Impact
            </h3>
            <button type="button" className="btn" onClick={() => void handleCopyCommunityAlert()}>
              {copiedAlert ? (
                <Check size={14} aria-hidden="true" />
              ) : (
                <Share2 size={14} aria-hidden="true" />
              )}
              {copiedAlert ? 'Alert Copied!' : 'Copy Neighborhood Alert'}
            </button>
          </div>
          <div className="kpi-grid kpi-grid-tight">
            <div className="kpi-tile card-surface">
              <div className="kpi-label">Household CO2e Cut</div>
              <div className="kpi-value">{emissions.weeklyCo2SavedKg} kg/wk</div>
            </div>
            <div className="kpi-tile card-surface">
              <div className="kpi-label">Local PM2.5 Avoided</div>
              <div className="kpi-value">{emissions.weeklyLocalPm25PreventedGrams} g/wk</div>
            </div>
          </div>

          <div className="field-group field-group-spaced">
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
              aria-valuetext={`${communityFamilies} neighborhood families`}
              onChange={(e) => onCommunityFamiliesChange(Number(e.target.value))}
            />
          </div>

          <p className="body-copy-tight">
            Together, <strong>{communityProjection.familiesCount} families</strong> prevent{' '}
            <strong>{communityProjection.weeklyPm25PreventedKg} kg/wk</strong> of local soot and{' '}
            <strong>{communityProjection.weeklyCo2SavedKg} kg CO2e/wk</strong> (~
            {communityProjection.equivalentCarsOffRoad} cars off the road).
          </p>
        </article>
      </div>

      <h3 className="section-subheading">
        Tailored Sustainable Alternatives &amp; Why They Matter
      </h3>
      {plan.alternatives.map((alt) => (
        <article key={alt.id} className="item-card">
          <div className="item-header">
            <div>
              <span className="muted muted-uppercase">{alt.domain}</span>
              <h4 className="card-title">{alt.alternative}</h4>
            </div>
            <div className="badge-row">
              <span className="impact-pill">-{alt.weeklyCo2SavedKg} kg CO2e/wk</span>
              <span className="badge tier-good">-{alt.weeklyPm25PreventedGrams} g PM2.5/wk</span>
            </div>
          </div>
          <p className="muted muted-y">
            Replaces: <strong>{alt.currentHabit}</strong>
          </p>
          <p className="body-copy-tight">{alt.explanation}</p>
          <p className="muted muted-top">Practical tip: {alt.feasibilityNote}</p>
        </article>
      ))}
    </div>
  );
}
