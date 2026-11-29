import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { buildWinterSmogSimulation, PRESET_LOCATIONS } from '../shared/airQuality.js';
import { DEFAULT_HOUSEHOLD_PROFILE, generateAssistantPlan } from '../shared/engine.js';
import { App } from '../src/App.js';
import { CopilotChat } from '../src/components/CopilotChat.tsx';
import { HeaderBar } from '../src/components/HeaderBar.tsx';
import { HouseholdProfiler } from '../src/components/HouseholdProfiler.tsx';
import { ImpactSimulator } from '../src/components/ImpactSimulator.tsx';
import { IndoorAirCenter } from '../src/components/IndoorAirCenter.tsx';
import { LocationBar } from '../src/components/LocationBar.tsx';
import { RoutineOptimizer } from '../src/components/RoutineOptimizer.tsx';
import { SmogOverview } from '../src/components/SmogOverview.tsx';

describe('UI Components & Accessibility Rendering', () => {
  const snapshot = buildWinterSmogSimulation(PRESET_LOCATIONS[0]);
  const plan = generateAssistantPlan(snapshot, DEFAULT_HOUSEHOLD_PROFILE, 250);

  it('renders App shell with skip link and accessible header controls', () => {
    const html = renderToStaticMarkup(<App />);
    expect(html).toContain('Skip to main content');
    expect(html).toContain('UrbanAQ Assist');
    expect(html).toContain('Large Text');
    expect(html).toContain('High Contrast');
  });

  it('renders HeaderBar and LocationBar with ARIA attributes', () => {
    const headerHtml = renderToStaticMarkup(
      <HeaderBar
        simulateSevereSmog={true}
        onToggleSimulation={() => {}}
        largeText={true}
        onToggleLargeText={() => {}}
        highContrast={false}
        onToggleHighContrast={() => {}}
        dataSourceLabel="Winter Smog Simulation"
      />,
    );
    expect(headerHtml).toContain('aria-pressed="true"');
    expect(headerHtml).toContain('Severe Smog Mode: ON');

    const locHtml = renderToStaticMarkup(
      <LocationBar
        presets={PRESET_LOCATIONS}
        selectedLocation={PRESET_LOCATIONS[0]}
        onSelectLocation={() => {}}
      />,
    );
    expect(locHtml).toContain('New Delhi');
    expect(locHtml).toContain('sr-only');
  });

  it('renders SmogOverview with color-blind accessible tag and SVG chart', () => {
    const html = renderToStaticMarkup(<SmogOverview plan={plan} />);
    expect(html).toContain('[Level');
    expect(html).toContain('role="img"');
    expect(html).toContain('24-Hour Winter Smog');
  });

  it('renders HouseholdProfiler, RoutineOptimizer, IndoorAirCenter, ImpactSimulator, and CopilotChat', () => {
    const profilerHtml = renderToStaticMarkup(
      <HouseholdProfiler profile={DEFAULT_HOUSEHOLD_PROFILE} onChange={() => {}} />,
    );
    expect(profilerHtml).toContain('aria-valuetext');

    const routinesHtml = renderToStaticMarkup(<RoutineOptimizer plan={plan} />);
    expect(routinesHtml).toContain('Smog-Aware Daily Routine Schedule');

    const indoorHtml = renderToStaticMarkup(<IndoorAirCenter plan={plan} />);
    expect(indoorHtml).toContain('Smart Ventilation Decision');
    expect(indoorHtml).toContain('CADR');

    const impactHtml = renderToStaticMarkup(
      <ImpactSimulator
        plan={plan}
        communityFamilies={250}
        onCommunityFamiliesChange={() => {}}
      />,
    );
    expect(impactHtml).toContain('<progress');
    expect(impactHtml).toContain('250 families');

    const chatHtml = renderToStaticMarkup(
      <CopilotChat
        location={PRESET_LOCATIONS[0]}
        profile={DEFAULT_HOUSEHOLD_PROFILE}
        plan={plan}
        simulateSevereSmog={true}
      />,
    );
    expect(chatHtml).toContain('role="log"');
    expect(chatHtml).toContain('UrbanAQ Copilot replied:');
  });
});
