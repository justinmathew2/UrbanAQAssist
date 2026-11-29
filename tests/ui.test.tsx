// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildWinterSmogSimulation, PRESET_LOCATIONS } from '../shared/airQuality.js';
import { DEFAULT_HOUSEHOLD_PROFILE, generateAssistantPlan } from '../shared/engine.js';
import { App } from '../src/App.js';
import { ErrorBoundary } from '../src/components/ErrorBoundary.tsx';
import { RoutineOptimizer } from '../src/components/RoutineOptimizer.tsx';
import { SmogOverview } from '../src/components/SmogOverview.tsx';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('Interactive UI, Accessibility & ErrorBoundary Suite', () => {
  const snapshot = buildWinterSmogSimulation(PRESET_LOCATIONS[0]);
  const plan = generateAssistantPlan(snapshot, DEFAULT_HOUSEHOLD_PROFILE, 250);

  it('renders App interactively, switches tabs via click & keyboard, and toggles accessibility modes', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('/api/presets')) {
        return new Response(
          JSON.stringify({
            presets: PRESET_LOCATIONS,
            defaultProfile: DEFAULT_HOUSEHOLD_PROFILE,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.includes('/api/plan')) {
        return new Response(JSON.stringify(plan), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('/api/locations')) {
        return new Response(JSON.stringify({ results: [PRESET_LOCATIONS[3]] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('/api/assistant')) {
        return new Response(
          JSON.stringify({
            provider: 'deterministic-grounded',
            model: 'UrbanAQ-Grounded-Engine-v1',
            answer: 'Ventilation ruling: Keep windows sealed.',
            highlights: ['Target CADR: 378 m3/h'],
            directImpactNote: 'Direct Impact: -40% lung dose.',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response(JSON.stringify({}), { status: 404 });
    });

    const { container } = render(<App />);

    await waitFor(() => {
      expect(screen.getByText(/Smog-Aware Daily Routine Schedule/i)).toBeInTheDocument();
    });

    const largeTextBtn = screen.getByRole('button', { name: /Toggle larger text size/i });
    fireEvent.click(largeTextBtn);
    expect(container.querySelector('.a11y-large-text')).not.toBeNull();

    const highContrastBtn = screen.getByRole('button', { name: /Toggle high contrast mode/i });
    fireEvent.click(highContrastBtn);
    expect(container.querySelector('.a11y-high-contrast')).not.toBeNull();

    const routinesTab = screen.getByRole('tab', { name: /Daily Routines/i });
    fireEvent.keyDown(routinesTab, { key: 'ArrowRight' });
    expect(screen.getByText(/Smart Ventilation Decision/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /Impact & Alternatives/i }));
    expect(screen.getByText(/Direct Personal Health Impact/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Copy Neighborhood Alert/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /GenAI Copilot/i }));
    expect(screen.getByRole('log', { name: /Copilot conversation/i })).toBeInTheDocument();

    // Interact with CopilotChat quick-prompt & key box
    fireEvent.click(screen.getByRole('button', { name: /Optional Gemini Key/i }));
    expect(screen.getByLabelText(/Optional Gemini API Key/i)).toBeInTheDocument();

    const chatInput = screen.getByLabelText(/Ask the UrbanAQ copilot/i);
    fireEvent.change(chatInput, { target: { value: 'How can I filter indoor air?' } });
    fireEvent.click(screen.getByRole('button', { name: /Ask Copilot/i }));
    await waitFor(() => {
      expect(screen.getByText(/Ventilation ruling/i)).toBeInTheDocument();
    });

    // Interact with HouseholdProfiler & LocationBar
    fireEvent.change(screen.getByLabelText(/Primary Daily Commute/i), {
      target: { value: 'public_transit' },
    });
    fireEvent.change(screen.getByLabelText(/Cooking Fuel/i), {
      target: { value: 'induction_electric' },
    });
    fireEvent.change(screen.getByLabelText(/Search your city/i), {
      target: { value: 'Milan' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Search City/i }));
    await waitFor(() => {
      expect(screen.getByText(/Milan, Lombardy, Italy/i)).toBeInTheDocument();
    });
  });

  it('tracks completed routines and renders accessible 24-hour hourly table', () => {
    render(<RoutineOptimizer plan={plan} />);
    const checkboxes = screen.getAllByRole('checkbox');
    expect(checkboxes.length).toBeGreaterThanOrEqual(4);
    fireEvent.click(checkboxes[0]);
    expect(screen.getByText(/Completed: 1\//i)).toBeInTheDocument();

    render(<SmogOverview plan={plan} />);
    expect(screen.getByText(/Accessible 24-Hour Air Quality Data Table/i)).toBeInTheDocument();
    expect(screen.getByRole('table')).toBeInTheDocument();
  });

  it('catches child render errors gracefully in ErrorBoundary and supports reset', () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    let shouldThrow = true;

    function Bomb() {
      if (shouldThrow) {
        throw new Error('Simulated chart crash');
      }
      return <div>Recovered Cleanly</div>;
    }

    render(
      <ErrorBoundary>
        <Bomb />
      </ErrorBoundary>,
    );

    expect(screen.getByRole('alert')).toHaveTextContent('Simulated chart crash');
    shouldThrow = false;
    fireEvent.click(screen.getByRole('button', { name: /Reload Assistant View/i }));
    expect(screen.getByText('Recovered Cleanly')).toBeInTheDocument();
    consoleSpy.mockRestore();
  });
});
