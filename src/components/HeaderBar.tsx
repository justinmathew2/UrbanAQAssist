import { Contrast, ShieldAlert, Type, Wind } from 'lucide-react';

interface HeaderBarProps {
  simulateSevereSmog: boolean;
  onToggleSimulation: () => void;
  largeText: boolean;
  onToggleLargeText: () => void;
  highContrast: boolean;
  onToggleHighContrast: () => void;
  dataSourceLabel?: string;
}

export function HeaderBar({
  simulateSevereSmog,
  onToggleSimulation,
  largeText,
  onToggleLargeText,
  highContrast,
  onToggleHighContrast,
  dataSourceLabel,
}: HeaderBarProps) {
  return (
    <header className="top-header">
      <div className="container header-inner">
        <div className="brand">
          <div className="brand-icon" aria-hidden="true">
            <Wind size={22} />
          </div>
          <div>
            <h1>UrbanAQ Assist</h1>
            <p>
              Family &amp; Community Winter Smog Copilot
              {dataSourceLabel ? ` • ${dataSourceLabel}` : ''}
            </p>
          </div>
        </div>

        <div className="header-controls" role="group" aria-label="Display and scenario controls">
          <button
            type="button"
            className={`btn ${simulateSevereSmog ? 'btn-smog-active' : ''}`}
            aria-pressed={simulateSevereSmog}
            onClick={onToggleSimulation}
            title="Test severe winter thermal-inversion smog conditions"
          >
            <ShieldAlert size={16} aria-hidden="true" />
            {simulateSevereSmog ? 'Severe Smog Mode: ON' : 'Simulate Winter Smog'}
          </button>

          <button
            type="button"
            className={`btn ${largeText ? 'btn-active' : ''}`}
            aria-pressed={largeText}
            onClick={onToggleLargeText}
            aria-label="Toggle larger text size"
          >
            <Type size={16} aria-hidden="true" />
            Large Text
          </button>

          <button
            type="button"
            className={`btn ${highContrast ? 'btn-active' : ''}`}
            aria-pressed={highContrast}
            onClick={onToggleHighContrast}
            aria-label="Toggle high contrast mode"
          >
            <Contrast size={16} aria-hidden="true" />
            High Contrast
          </button>
        </div>
      </div>
    </header>
  );
}

