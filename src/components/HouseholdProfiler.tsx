import { Users } from 'lucide-react';
import type { HouseholdProfile } from '@shared/types';

interface HouseholdProfilerProps {
  profile: HouseholdProfile;
  onChange: (next: HouseholdProfile) => void;
}

interface SelectOption<T extends string> {
  value: T;
  label: string;
}

function SelectField<T extends string>({
  id,
  label,
  value,
  options,
  onSelect,
}: {
  id: string;
  label: string;
  value: T;
  options: ReadonlyArray<SelectOption<T>>;
  onSelect: (next: T) => void;
}) {
  return (
    <div className="field-group">
      <label htmlFor={id}>{label}</label>
      <select
        id={id}
        className="select"
        value={value}
        onChange={(e) => onSelect(e.target.value as T)}
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
    </div>
  );
}

const COMMUTE_OPTIONS: ReadonlyArray<SelectOption<HouseholdProfile['commuteMode']>> = [
  { value: 'car_petrol', label: 'Petrol / Diesel Car' },
  { value: 'two_wheeler', label: 'Fuel Two-Wheeler / Scooter' },
  { value: 'public_transit', label: 'Metro / Public Bus' },
  { value: 'walk_cycle', label: 'Walk / Bicycle' },
  { value: 'wfh', label: 'Work / Study From Home' },
];

const COOKING_OPTIONS: ReadonlyArray<SelectOption<HouseholdProfile['cookingFuel']>> = [
  { value: 'gas_lpg', label: 'Gas / LPG Stove' },
  { value: 'biomass_wood', label: 'Wood / Biomass / Charcoal' },
  { value: 'induction_electric', label: 'Electric / Induction' },
];

const HEATING_OPTIONS: ReadonlyArray<SelectOption<HouseholdProfile['heatingSource']>> = [
  { value: 'space_heater_resistive', label: 'Electric Space Heater' },
  { value: 'electric_heat_pump', label: 'Heat Pump / Inverter AC' },
  { value: 'gas_radiator', label: 'Unvented Gas Heater' },
  { value: 'wood_coal_stove', label: 'Wood / Coal Fireplace' },
  { value: 'none', label: 'No Active Heating' },
];

const SEAL_OPTIONS: ReadonlyArray<SelectOption<HouseholdProfile['housingSeal']>> = [
  { value: 'drafty', label: 'Drafty / Older Frames' },
  { value: 'standard', label: 'Standard Urban Apartment' },
  { value: 'well_sealed', label: 'Well-Sealed Double Glazed' },
];

const BUDGET_OPTIONS: ReadonlyArray<SelectOption<HouseholdProfile['budgetTier']>> = [
  { value: 'zero_cost', label: 'Zero-Cost Habits Only' },
  { value: 'low_cost', label: 'Low-Cost DIY (< $40)' },
  { value: 'moderate_upgrade', label: 'HEPA / Clean Tech Upgrade' },
];

export function HouseholdProfiler({ profile, onChange }: HouseholdProfilerProps) {
  function update<K extends keyof HouseholdProfile>(key: K, value: HouseholdProfile[K]) {
    onChange({ ...profile, [key]: value });
  }

  return (
    <aside className="card" aria-label="Household context and lifestyle profile">
      <h2 className="section-heading">
        <Users size={18} aria-hidden="true" />
        Household &amp; Lifestyle Context
      </h2>
      <p className="muted muted-y">
        Every routine, indoor hack, and impact calculation adapts dynamically to your home.
      </p>

      <div className="profiler-form">
        <fieldset className="fieldset-clean">
          <legend className="legend-label">Sensitive Household Members</legend>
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

        <SelectField
          id="commute-mode"
          label="Primary Daily Commute"
          value={profile.commuteMode}
          options={COMMUTE_OPTIONS}
          onSelect={(v) => update('commuteMode', v)}
        />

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
            aria-valuetext={`${profile.commuteKmRoundTrip} kilometers per day`}
            onChange={(e) => update('commuteKmRoundTrip', Number(e.target.value))}
          />
        </div>

        <SelectField
          id="cooking-fuel"
          label="Cooking Fuel"
          value={profile.cookingFuel}
          options={COOKING_OPTIONS}
          onSelect={(v) => update('cookingFuel', v)}
        />

        <SelectField
          id="heating-source"
          label="Winter Heating Method"
          value={profile.heatingSource}
          options={HEATING_OPTIONS}
          onSelect={(v) => update('heatingSource', v)}
        />

        <SelectField
          id="housing-seal"
          label="Window & Door Sealing"
          value={profile.housingSeal}
          options={SEAL_OPTIONS}
          onSelect={(v) => update('housingSeal', v)}
        />

        <div className="field-group">
          <label htmlFor="room-area">Main Living/Bedroom Size: {profile.roomAreaSqm} m2</label>
          <input
            id="room-area"
            type="range"
            min={10}
            max={80}
            step={2}
            value={profile.roomAreaSqm}
            aria-valuetext={`${profile.roomAreaSqm} square meters`}
            onChange={(e) => update('roomAreaSqm', Number(e.target.value))}
          />
        </div>

        <SelectField
          id="budget-tier"
          label="Action Budget Preference"
          value={profile.budgetTier}
          options={BUDGET_OPTIONS}
          onSelect={(v) => update('budgetTier', v)}
        />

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
