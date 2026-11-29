import { BarChart3, CalendarClock, Home, MessageSquareHeart } from 'lucide-react';
import { useEffect, useState } from 'react';
import { DEFAULT_HOUSEHOLD_PROFILE, generateAssistantPlan } from '@shared/engine';
import type { AssistantPlan, HouseholdProfile, LocationInfo } from '@shared/types';
import { fetchPlanApi, fetchPresets } from './api/client';
import { CopilotChat } from './components/CopilotChat';
import { HeaderBar } from './components/HeaderBar';
import { HouseholdProfiler } from './components/HouseholdProfiler';
import { ImpactSimulator } from './components/ImpactSimulator';
import { IndoorAirCenter } from './components/IndoorAirCenter';
import { LocationBar } from './components/LocationBar';
import { RoutineOptimizer } from './components/RoutineOptimizer';
import { SmogOverview } from './components/SmogOverview';

type ActiveTab = 'routines' | 'indoor' | 'impact' | 'copilot';

const FALLBACK_CITY: LocationInfo = {
  name: 'New Delhi',
  country: 'India',
  admin1: 'Delhi NCR',
  latitude: 28.6139,
  longitude: 77.209,
  timezone: 'Asia/Kolkata',
};

export function App() {
  const [presets, setPresets] = useState<LocationInfo[]>([FALLBACK_CITY]);
  const [selectedLocation, setSelectedLocation] = useState<LocationInfo>(FALLBACK_CITY);
  const [profile, setProfile] = useState<HouseholdProfile>(DEFAULT_HOUSEHOLD_PROFILE);
  const [communityFamilies, setCommunityFamilies] = useState<number>(250);
  const [simulateSevereSmog, setSimulateSevereSmog] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<ActiveTab>('routines');
  const [plan, setPlan] = useState<AssistantPlan | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [largeText, setLargeText] = useState<boolean>(false);
  const [highContrast, setHighContrast] = useState<boolean>(false);

  useEffect(() => {
    let active = true;
    fetchPresets()
      .then((data) => {
        if (!active) return;
        if (data.presets.length > 0) {
          setPresets(data.presets);
          setSelectedLocation(data.presets[0]);
        }
        setProfile(data.defaultProfile);
      })
      .catch(() => {
        // Fallback preset stays active
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setLoading(true);
      setError(null);
      fetchPlanApi({
        location: selectedLocation,
        profile,
        communityFamilies,
        simulateSevereSmog,
      })
        .then((nextPlan) => {
          if (!controller.signal.aborted) {
            setPlan(nextPlan);
          }
        })
        .catch((err) => {
          if (!controller.signal.aborted) {
            setError(err instanceof Error ? err.message : 'Unable to load air quality plan.');
          }
        })
        .finally(() => {
          if (!controller.signal.aborted) {
            setLoading(false);
          }
        });
    }, 120);

    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [selectedLocation, simulateSevereSmog]);

  // Instant 0ms recalculation when household profile or community slider changes
  function handleProfileChange(nextProfile: HouseholdProfile) {
    setProfile(nextProfile);
    if (plan) {
      setPlan(generateAssistantPlan(plan.snapshot, nextProfile, communityFamilies));
    }
  }

  function handleCommunityChange(nextCount: number) {
    setCommunityFamilies(nextCount);
    if (plan) {
      setPlan(generateAssistantPlan(plan.snapshot, profile, nextCount));
    }
  }

  const rootClasses = [
    'app-shell',
    largeText ? 'a11y-large-text' : '',
    highContrast ? 'a11y-high-contrast' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={rootClasses}>
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      <HeaderBar
        simulateSevereSmog={simulateSevereSmog}
        onToggleSimulation={() => setSimulateSevereSmog((v) => !v)}
        largeText={largeText}
        onToggleLargeText={() => setLargeText((v) => !v)}
        highContrast={highContrast}
        onToggleHighContrast={() => setHighContrast((v) => !v)}
        dataSourceLabel={
          plan
            ? plan.snapshot.source === 'open-meteo-live'
              ? 'Live Open-Meteo Telemetry'
              : 'Winter Smog Simulation'
            : undefined
        }
      />

      <main id="main-content" className="container main-content">
        <LocationBar
          presets={presets}
          selectedLocation={selectedLocation}
          onSelectLocation={setSelectedLocation}
        />

        {error && (
          <div className="card" role="alert" style={{ borderColor: '#b91c1c', color: '#7f1d1d' }}>
            {error}
          </div>
        )}

        {loading && !plan && (
          <div className="card" role="status">
            Loading live air quality, thermal inversion risk, and tailored family routines...
          </div>
        )}

        {plan && (
          <>
            <SmogOverview plan={plan} />

            <div className="workspace-grid">
              <HouseholdProfiler profile={profile} onChange={handleProfileChange} />

              <section className="card" aria-label="Personalized air quality recommendations">
                <div className="tablist" role="tablist" aria-label="Assistant modules">
                  <button
                    type="button"
                    role="tab"
                    id="tab-routines"
                    aria-selected={activeTab === 'routines'}
                    aria-controls="panel-routines"
                    className="tab-btn"
                    onClick={() => setActiveTab('routines')}
                  >
                    <CalendarClock size={16} aria-hidden="true" />
                    Daily Routines
                  </button>
                  <button
                    type="button"
                    role="tab"
                    id="tab-indoor"
                    aria-selected={activeTab === 'indoor'}
                    aria-controls="panel-indoor"
                    className="tab-btn"
                    onClick={() => setActiveTab('indoor')}
                  >
                    <Home size={16} aria-hidden="true" />
                    Indoor Air Hacks
                  </button>
                  <button
                    type="button"
                    role="tab"
                    id="tab-impact"
                    aria-selected={activeTab === 'impact'}
                    aria-controls="panel-impact"
                    className="tab-btn"
                    onClick={() => setActiveTab('impact')}
                  >
                    <BarChart3 size={16} aria-hidden="true" />
                    Impact &amp; Alternatives
                  </button>
                  <button
                    type="button"
                    role="tab"
                    id="tab-copilot"
                    aria-selected={activeTab === 'copilot'}
                    aria-controls="panel-copilot"
                    className="tab-btn"
                    onClick={() => setActiveTab('copilot')}
                  >
                    <MessageSquareHeart size={16} aria-hidden="true" />
                    GenAI Copilot
                  </button>
                </div>

                {activeTab === 'routines' && (
                  <div id="panel-routines" role="tabpanel" aria-labelledby="tab-routines">
                    <RoutineOptimizer plan={plan} />
                  </div>
                )}

                {activeTab === 'indoor' && (
                  <div id="panel-indoor" role="tabpanel" aria-labelledby="tab-indoor">
                    <IndoorAirCenter plan={plan} />
                  </div>
                )}

                {activeTab === 'impact' && (
                  <div id="panel-impact" role="tabpanel" aria-labelledby="tab-impact">
                    <ImpactSimulator
                      plan={plan}
                      communityFamilies={communityFamilies}
                      onCommunityFamiliesChange={handleCommunityChange}
                    />
                  </div>
                )}

                {activeTab === 'copilot' && (
                  <div id="panel-copilot" role="tabpanel" aria-labelledby="tab-copilot">
                    <CopilotChat
                      location={selectedLocation}
                      profile={profile}
                      plan={plan}
                      simulateSevereSmog={simulateSevereSmog}
                    />
                  </div>
                )}
              </section>
            </div>
          </>
        )}
      </main>

      <footer className="app-footer">
        <div className="container">
          UrbanAQ Assist — Challenge 6: Urban Air Quality Assistant • Live air quality &amp; weather data via Open-Meteo • Estimates are educational guidance and not medical advice.
        </div>
      </footer>
    </div>
  );
}
export default App;

