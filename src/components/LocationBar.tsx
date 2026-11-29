import { LocateFixed, MapPin, Search } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import type { LocationInfo } from '@shared/types';
import { searchLocationsApi } from '../api/client';

interface LocationBarProps {
  presets: LocationInfo[];
  selectedLocation: LocationInfo;
  onSelectLocation: (loc: LocationInfo) => void;
}

export function LocationBar({
  presets,
  selectedLocation,
  onSelectLocation,
}: LocationBarProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<LocationInfo[]>([]);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSearch(e: FormEvent) {
    e.preventDefault();
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setError('Enter at least 2 characters to search a city.');
      return;
    }
    setError(null);
    setSearching(true);
    try {
      const found = await searchLocationsApi(trimmed);
      setResults(found);
      if (found.length === 0) {
        setError('No matching cities found. Try a nearby major city.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to search locations.');
    } finally {
      setSearching(false);
    }
  }

  function handleUseMyLocation() {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setError('Browser geolocation is unavailable. Search your city above.');
      return;
    }
    setError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        onSelectLocation({
          name: 'My Current Location',
          country: 'GPS',
          latitude: Number(pos.coords.latitude.toFixed(4)),
          longitude: Number(pos.coords.longitude.toFixed(4)),
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'auto',
        });
      },
      () => {
        setError('Location access denied. Select a preset or search your city.');
      },
      { timeout: 6000 },
    );
  }

  return (
    <section className="card location-bar" aria-label="City and air quality location selector">
      <form className="search-row" onSubmit={handleSearch}>
        <div className="search-input-wrap">
          <label htmlFor="city-search-input" className="sr-only">
            Search your city
          </label>
          <input
            id="city-search-input"
            type="search"
            className="input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search any city (e.g., Delhi, Lahore, Milan, Chicago)..."
          />
        </div>
        <button type="submit" className="btn btn-primary" disabled={searching}>
          <Search size={16} aria-hidden="true" />
          {searching ? 'Searching...' : 'Search City'}
        </button>
        <button type="button" className="btn" onClick={handleUseMyLocation}>
          <LocateFixed size={16} aria-hidden="true" />
          Use My Location
        </button>
      </form>

      {error && (
        <p role="alert" className="error-text">
          {error}
        </p>
      )}

      {results.length > 0 && (
        <ul className="search-results" aria-label="City search results">
          {results.map((loc) => (
            <li key={`${loc.name}-${loc.latitude}-${loc.longitude}`}>
              <button
                type="button"
                className="chip"
                onClick={() => {
                  onSelectLocation(loc);
                  setResults([]);
                }}
              >
                <MapPin size={12} aria-hidden="true" /> {loc.name}
                {loc.admin1 ? `, ${loc.admin1}` : ''}, {loc.country}
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="preset-chips" role="group" aria-label="Winter smog city presets">
        <span className="muted muted-bold">Quick cities:</span>
        {presets.map((preset) => {
          const isSelected =
            preset.name === selectedLocation.name &&
            preset.country === selectedLocation.country;
          return (
            <button
              key={`${preset.name}-${preset.country}`}
              type="button"
              className="chip"
              aria-pressed={isSelected}
              onClick={() => onSelectLocation(preset)}
            >
              {preset.name}
            </button>
          );
        })}
      </div>
    </section>
  );
}
