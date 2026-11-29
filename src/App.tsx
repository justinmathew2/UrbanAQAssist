import { BarChart3, CalendarClock, Home, MessageSquareHeart } from 'lucide-react';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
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
import { loadStoredValue, saveStoredValue } from './utils/storage';

type ActiveTab = 'routines' | 'indoor' | 'impact' | 'copilot';

const TAB_ITEMS: ReadonlyArray<{ id: ActiveTab; label: string }> = [
  { id: 'routines', label: 'Daily Routines' },
  { id: 'indoor', label: 'Indoor Air Hacks' },
  { id: 'impact', label: 'Impact & Alternatives' },
  { id: 'copilot', label: 'GenAI Copilot' },
];

const FALLBACK_CITY: LocationInfo = {
  name: 'New Delhi',
  country: 'India',
  admin1: 'Delhi NCR',
  latitude: 28.6139,
  longitude: 77.209,
  timezone: 'Asia/Kolkata',
};

function resolveDataSourceLabel(plan: AssistantPlan | null): string | undefined {
  if (!plan) return undefined;
  return plan.snapshot.source === 'open-meteo-live'
    ? 'Live Open-Meteo Telemetry'
    : 'Winter Smog Simulation';
}

function renderActiveTabPanel(params: {
  activeTab: ActiveTab;
  plan: AssistantPlan;
  location: LocationInfo;
  profile: HouseholdProfile;
  communityFamilies: number;
  simulateSevereSmog: boolean;
  onCommunityFamiliesChange: (nextCount: number) => void;
}) {
  const { activeTab, plan } = params;
  if (activeTab === 'routines') {
    return (
      <div id="panel-routines" role="tabpanel" aria-labelledby="tab-routines">
        <RoutineOptimizer plan={plan} />
      </div>
    );
  }
  if (activeTab === 'indoor') {
    return (
      <div id="panel-indoor" role="tabpanel" aria-labelledby="tab-indoor">
        <IndoorAirCenter plan={plan} />
      </div>
    );
  }
  if (activeTab === 'impact') {
    return (
      <div id="panel-impact" role="tabpanel" aria-labelledby="tab-impact">
        <ImpactSimulator
          plan={plan}
          communityFamilies={params.communityFamilies}
          onCommunityFamiliesChange={params.onCommunityFamiliesChange}
        />
      </div>
    );
  }
  return (
    <div id="panel-copilot" role="tabpanel" aria-labelledby="tab-copilot">
      <CopilotChat
        location={params.location}
        profile={params.profile}
        plan={plan}
        simulateSevereSmog={params.simulateSevereSmog}
      />
    </div>
  );
}

function renderTabIcon(id: ActiveTab) {
  switch (id) {
    case 'routines':
      return <CalendarClock size={16} aria-hidden="true" />;
    case 'indoor':
      return <Home size={16} aria-hidden="true" />;
    case 'impact':
      return <BarChart3 size={16} aria-hidden="true" />;
    case 'copilot':
      return <MessageSquareHeart size={16} aria-hidden="true" />;
  }
}

export function App() {
  const [presets, setPresets] = useState<LocationInfo[]>([FALLBACK_CITY]);
  const [selectedLocation, setSelectedLocation] = useState<LocationInfo>(FALLBACK_CITY);
  const [profile, setProfile] = useState<HouseholdProfile>(() =>
    loadStoredValue('urbanaq_profile', DEFAULT_HOUSEHOLD_PROFILE),
  );
  const [communityFamilies, setCommunityFamilies] = useState<number>(250);
  const [simulateSevereSmog, setSimulateSevereSmog] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<ActiveTab>('routines');
  const [plan, setPlan] = useState<AssistantPlan | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [largeText, setLargeText] = useState<boolean>(() =>
    loadStoredValue('urbanaq_large_text', false),
  );
  const [highContrast, setHighContrast] = useState<boolean>(() =>
    loadStoredValue('urbanaq_high_contrast', false),
  );

  const profileRef = useRef(profile);
  const communityFamiliesRef = useRef(communityFamilies);
  const tabRefs = useRef<Partial<Record<ActiveTab, HTMLButtonElement | null>>>({});

  useEffect(() => {
    profileRef.current = profile;
    communityFamiliesRef.current = communityFamilies;
  }, [profile, communityFamilies]);

  useEffect(() => {
    saveStoredValue('urbanaq_large_text', largeText);
  }, [largeText]);

  useEffect(() => {
    saveStoredValue('urbanaq_high_contrast', highContrast);
  }, [highContrast]);

  useEffect(() => {
    let active = true;
    fetchPresets()
      .then((data) => {
        if (!active) return;
        if (data.presets.length > 0) {
          setPresets(data.presets);
          setSelectedLocation(data.presets[0]);
        }
      })
      .catch((err) => {
        const message = err instanceof Error ? err.message : 'preset fetch failed';
        console.warn(`[App] Using fallback preset city: ${message}`);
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
        profile: profileRef.current,
        communityFamilies: communityFamiliesRef.current,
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

  function handleProfileChange(nextProfile: HouseholdProfile) {
    setProfile(nextProfile);
    saveStoredValue('urbanaq_profile', nextProfile);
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

  function handleTabKeyDown(event: KeyboardEvent<HTMLButtonElement>, currentIndex: number) {
    const keyMap: Record<string, number> = {
      ArrowRight: (currentIndex + 1) % TAB_ITEMS.length,
      ArrowLeft: (currentIndex - 1 + TAB_ITEMS.length) % TAB_ITEMS.length,
      Home: 0,
      End: TAB_ITEMS.length - 1,
    };
    const targetIndex = keyMap[event.key];
    if (targetIndex !== undefined) {
      event.preventDefault();
      const targetTab = TAB_ITEMS[targetIndex].id;
      setActiveTab(targetTab);
      tabRefs.current[targetTab]?.focus();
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
        dataSourceLabel={resolveDataSourceLabel(plan)}
      />

      <main id="main-content" className="container main-content">
        <LocationBar
          presets={presets}
          selectedLocation={selectedLocation}
          onSelectLocation={setSelectedLocation}
        />

        {error && (
          <div className="card card-alert" role="alert">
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

              <section className="card" aria-labelledby="recommendations-heading">
                <h2 id="recommendations-heading" className="sr-only">
                  Personalized Air Quality Recommendations
                </h2>

                <nav aria-label="Assistant modules">
                  <div className="tablist" role="tablist">
                    {TAB_ITEMS.map((tab, index) => {
                      const isSelected = activeTab === tab.id;
                      return (
                        <button
                          key={tab.id}
                          ref={(el) => {
                            tabRefs.current[tab.id] = el;
                          }}
                          type="button"
                          role="tab"
                          id={`tab-${tab.id}`}
                          tabIndex={isSelected ? 0 : -1}
                          aria-selected={isSelected}
                          aria-controls={`panel-${tab.id}`}
                          className="tab-btn"
                          onClick={() => setActiveTab(tab.id)}
                          onKeyDown={(e) => handleTabKeyDown(e, index)}
                        >
                          {renderTabIcon(tab.id)}
                          {tab.label}
                        </button>
                      );
                    })}
                  </div>
                </nav>

                {renderActiveTabPanel({
                  activeTab,
                  plan,
                  location: selectedLocation,
                  profile,
                  communityFamilies,
                  simulateSevereSmog,
                  onCommunityFamiliesChange: handleCommunityChange,
                })}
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
