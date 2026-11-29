import { Users } from 'lucide-react';
import type { HouseholdProfile } from '@shared/types';

interface HouseholdProfilerProps {
  profile: HouseholdProfile;
  onChange: (next: HouseholdProfile) => void;
}

export function HouseholdProfiler({ profile, onChange }: HouseholdProfilerProps) {
  function update<K extends keyof HouseholdProfile>(key: K, value: HouseholdProfile[K]) {
    onChange({ ...profile, [key]: value });
  }

  return (
    <aside className="card" aria-label="Household context and lifestyle profile">
      <h2 style={{ margin: '0 0 0.25rem', fontSize: '1.05rem', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
        <Users size={18} aria-hidden="true" />
        Household &amp; Lifestyle Context
      </h2>
      <p className="muted" style={{ margin: '0 0 0.9rem' }}>
        Every routine, indoor hack, and impact calculation adapts dynamically to your home.
      </p>

      <div className="profiler-form">
        <fieldset style={{ border: 'none', padding: 0, margin: 0 }}>
          <legend style={{ fontSize: '0.82rem', fontWeight: 700, marginBottom: '0.35rem' }}>
            Sensitive Household Members
          </legend>
          <div className="checkbox-list">
            <label className="checkbox-item">
              <input
                type="checkbox"
                checked={profile.hasChildren}
                onChange={(e) => update('hasChildren', e.target.checked)}
              />
              Children under 12
            </label>
            <label className="checkbox-item">
              <input
                type="checkbox"
                checked={profile.hasElderly}
                onChange={(e) => update('hasElderly', e.target.checked)}
              />
              Seniors (65+)
            </label>
            <label className="checkbox-item">
              <input
                type="checkbox"
                checked={profile.hasRespiratoryCondition}
                onChange={(e) => update('hasRespiratoryCondition', e.target.checked)}
              />
              Asthma / Respiratory sensitivity
            </label>
          </div>
        </fieldset>

        <div className="field-group">
          <label htmlFor="commute-mode">Primary Daily Commute</label>
          <select
            id="commute-mode"
            className="select"
            value={profile.commuteMode}
            onChange={(e) =>
              update('commuteMode', e.target.value as HouseholdProfile['commuteMode'])
            }
          >
            <option value="car_petrol">Petrol / Diesel Car</option>
            <option value="two_wheeler">Fuel Two-Wheeler / Scooter</option>
            <option value="public_transit">Metro / Public Bus</option>
            <option value="walk_cycle">Walk / Bicycle</option>
            <option value="wfh">Work / Study From Home</option>
          </select>
        </div>

        <div className="field-group">
          <label htmlFor="commute-km">
            Round-Trip Commute Distance: {profile.commuteKmRoundTrip} km/day
          </label>
          <input
            id="commute-km"
            type="range"
            min={0}
            max={60}
            step={2}
            value={profile.commuteKmRoundTrip}
            onChange={(e) => update('commuteKmRoundTrip', Number(e.target.value))}
          />
        </div>

        <div className="field-group">
          <label htmlFor="cooking-fuel">Cooking Fuel</label>
          <select
            id="cooking-fuel"
            className="select"
            value={profile.cookingFuel}
            onChange={(e) =>
              update('cookingFuel', e.target.value as HouseholdProfile['cookingFuel'])
            }
          >
            <option value="gas_lpg">Gas / LPG Stove</option>
            <option value="biomass_wood">Wood / Biomass / Charcoal</option>
            <option value="induction_electric">Electric / Induction</option>
          </select>
        </div>

        <div className="field-group">
          <label htmlFor="heating-source">Winter Heating Method</label>
          <select
            id="heating-source"
            className="select"
            value={profile.heatingSource}
            onChange={(e) =>
              update('heatingSource', e.target.value as HouseholdProfile['heatingSource'])
            }
          >
            <option value="space_heater_resistive">Electric Space Heater</option>
            <option value="electric_heat_pump">Heat Pump / Inverter AC</option>
            <option value="gas_radiator">Unvented Gas Heater</option>
            <option value="wood_coal_stove">Wood / Coal Fireplace</option>
            <option value="none">No Active Heating</option>
          </select>
        </div>

        <div className="field-group">
          <label htmlFor="housing-seal">Window &amp; Door Sealing</label>
          <select
            id="housing-seal"
            className="select"
            value={profile.housingSeal}
            onChange={(e) =>
              update('housingSeal', e.target.value as HouseholdProfile['housingSeal'])
            }
          >
            <option value="drafty">Drafty / Older Frames</option>
            <option value="standard">Standard Urban Apartment</option>
            <option value="well_sealed">Well-Sealed Double Glazed</option>
          </select>
        </div>

        <div className="field-group">
          <label htmlFor="room-area">Main Living/Bedroom Size: {profile.roomAreaSqm} m2</label>
          <input
            id="room-area"
            type="range"
            min={10}
            max={80}
            step={2}
            value={profile.roomAreaSqm}
            onChange={(e) => update('roomAreaSqm', Number(e.target.value))}
          />
        </div>

        <div className="field-group">
          <label htmlFor="budget-tier">Action Budget Preference</label>
          <select
            id="budget-tier"
            className="select"
            value={profile.budgetTier}
            onChange={(e) =>
              update('budgetTier', e.target.value as HouseholdProfile['budgetTier'])
            }
          >
            <option value="zero_cost">Zero-Cost Habits Only</option>
            <option value="low_cost">Low-Cost DIY (&lt; $40)</option>
            <option value="moderate_upgrade">HEPA / Clean Tech Upgrade</option>
          </select>
        </div>

        <label className="checkbox-item">
          <input
            type="checkbox"
            checked={profile.hasHepaPurifier}
            onChange={(e) => update('hasHepaPurifier', e.target.checked)}
          />
          Already running a HEPA purifier
        </label>
      </div>
    </aside>
  );
}

