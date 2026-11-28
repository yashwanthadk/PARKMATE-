import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  APIProvider,
  Map as GoogleMap,
  AdvancedMarker,
  InfoWindow,
  useMap,
  useMapsLibrary,
  useAdvancedMarkerRef,
} from '@vis.gl/react-google-maps';
import { MapPin, Navigation, Search, LocateFixed, X } from 'lucide-react';
import type { ParkingListing } from '../types/parkmate';
import { BENGALURU_CENTER } from '../data/bengaluruData';

const ATTRIBUTION_IDS = ['gmp_mcp_codeassist_v1_aistudio'];

function isQuotaError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return (
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('OVER_QUERY_LIMIT') ||
    msg.includes('QuotaExceededError') ||
    msg.includes('429')
  );
}

// --- Modern Places Autocomplete (AutocompleteSuggestion + SessionToken + Place.fetchFields) ---
export function BengaluruPlacesSearch({
  onPlaceSelected,
  placeholder = 'Search Bengaluru area, metro, or tech park...',
}: {
  onPlaceSelected: (coords: { lat: number; lng: number; label: string }) => void;
  placeholder?: string;
}) {
  const placesLib = useMapsLibrary('places');
  const [inputValue, setInputValue] = useState('');
  const [suggestions, setSuggestions] = useState<google.maps.places.AutocompleteSuggestion[]>([]);
  const [loading, setLoading] = useState(false);
  const sessionTokenRef = useRef<google.maps.places.AutocompleteSessionToken | null>(null);

  useEffect(() => {
    if (!placesLib || inputValue.trim().length < 2) {
      setSuggestions([]);
      return;
    }

    const timer = setTimeout(async () => {
      try {
        if (!sessionTokenRef.current) {
          sessionTokenRef.current = new placesLib.AutocompleteSessionToken();
        }
        setLoading(true);
        const res = await placesLib.AutocompleteSuggestion.fetchAutocompleteSuggestions({
          input: inputValue,
          sessionToken: sessionTokenRef.current,
          includedRegionCodes: ['in'],
          locationBias: {
            center: BENGALURU_CENTER,
            radius: 25000,
          },
        });
        setSuggestions(res.suggestions || []);
      } catch (err) {
        if (isQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        setSuggestions([]);
      } finally {
        setLoading(false);
      }
    }, 250);

    return () => clearTimeout(timer);
  }, [placesLib, inputValue]);

  const handleSelect = async (suggestion: google.maps.places.AutocompleteSuggestion) => {
    if (!placesLib || !suggestion.placePrediction) return;
    try {
      const place = suggestion.placePrediction.toPlace();
      await place.fetchFields({
        fields: ['displayName', 'formattedAddress', 'location'],
      });
      const loc = place.location;
      if (loc) {
        onPlaceSelected({
          lat: loc.lat(),
          lng: loc.lng(),
          label: place.displayName || place.formattedAddress || suggestion.placePrediction.text.text,
        });
      }
      setInputValue(suggestion.placePrediction.text.text);
      setSuggestions([]);
      sessionTokenRef.current = null;
    } catch (err) {
      if (isQuotaError(err)) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
      }
    }
  };

  return (
    <div className="relative w-full">
      <div className="relative">
        <Search className="w-4 h-4 text-[#4B636E] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value)}
          placeholder={placeholder}
          className="w-full pl-9 pr-8 py-2.5 rounded-xl border border-[#CFE3DC] bg-white text-sm text-[#102D3A] focus:outline-none focus:ring-2 focus:ring-[#079B76]"
        />
        {inputValue && (
          <button
            type="button"
            onClick={() => {
              setInputValue('');
              setSuggestions([]);
            }}
            aria-label="Clear search"
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#4B636E] hover:text-[#102D3A]"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {suggestions.length > 0 && (
        <ul className="absolute left-0 right-0 mt-1.5 bg-white border border-[#D9EAE4] rounded-xl shadow-lg z-30 max-h-56 overflow-y-auto divide-y divide-[#EEF6F3]">
          {suggestions.map((s, idx) => (
            <li key={idx}>
              <button
                type="button"
                onClick={() => void handleSelect(s)}
                className="w-full text-left px-3.5 py-2.5 text-xs hover:bg-[#F2FBF8] text-[#102D3A] flex items-start gap-2"
              >
                <MapPin className="w-3.5 h-3.5 text-[#079B76] mt-0.5 shrink-0" />
                <span>{s.placePrediction?.text.text}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {loading && (
        <span className="text-[11px] text-[#4B636E] mt-1 block">Searching Bengaluru places...</span>
      )}
    </div>
  );
}

// --- Modern Routes API Route Renderer (Route.computeRoutes via useMapsLibrary('routes')) ---
function ParkingRouteOverlay({
  origin,
  destination,
  onRouteComputed,
}: {
  origin: { lat: number; lng: number } | null;
  destination: { lat: number; lng: number } | null;
  onRouteComputed: (summary: { distanceKm: string; durationMins: number } | null) => void;
}) {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');
  const polylinesRef = useRef<google.maps.Polyline[]>([]);

  useEffect(() => {
    polylinesRef.current.forEach((p) => p.setMap(null));
    polylinesRef.current = [];

    if (!routesLib || !map || !origin || !destination) {
      onRouteComputed(null);
      return;
    }

    let cancelled = false;

    const request = {
      origin,
      destination,
      travelMode: 'DRIVING',
      fields: ['path', 'distanceMeters', 'durationMillis', 'viewport'],
    };

    const routeClass = routesLib.Route as unknown as {
      computeRoutes: (req: unknown) => Promise<{
        routes?: Array<{
          distanceMeters?: number;
          durationMillis?: number;
          viewport?: google.maps.LatLngBounds;
          createPolylines: () => google.maps.Polyline[];
        }>;
      }>;
    };

    routeClass
      .computeRoutes(request)
      .then((res) => {
        if (cancelled) return;
        const primary = res.routes?.[0];
        if (!primary) {
          onRouteComputed(null);
          return;
        }
        const lines = primary.createPolylines();
        lines.forEach((p) => {
          p.setOptions({
            strokeColor: '#079B76',
            strokeWeight: 5,
            strokeOpacity: 0.9,
          });
          p.setMap(map);
        });
        polylinesRef.current = lines;
        if (primary.viewport) {
          map.fitBounds(primary.viewport);
        }
        onRouteComputed({
          distanceKm: ((primary.distanceMeters ?? 0) / 1000).toFixed(1),
          durationMins: Math.max(1, Math.round((primary.durationMillis ?? 0) / 60000)),
        });
      })
      .catch((err) => {
        if (isQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        onRouteComputed(null);
      });

    return () => {
      cancelled = true;
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };
  }, [routesLib, map, origin, destination, onRouteComputed]);

  return null;
}

// --- Marker with InfoWindow ---
function ParkingMarkerPin({
  listing,
  selected,
  onSelect,
  onBookClick,
}: {
  listing: ParkingListing;
  selected: boolean;
  onSelect: (listing: ParkingListing) => void;
  onBookClick: (listing: ParkingListing) => void;
}) {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const isAvailable = listing.status === 'approved' && listing.availableSlots > 0;

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={{ lat: listing.lat, lng: listing.lng }}
        onClick={() => onSelect(listing)}
        title={listing.title}
      >
        <div
          className={`px-2.5 py-1 rounded-lg text-xs font-semibold font-mono tabular-nums shadow-md border transition-transform ${
            selected ? 'scale-110 ring-2 ring-[#102D3A]' : ''
          } ${
            isAvailable
              ? 'bg-[#079B76] text-white border-[#057357]'
              : 'bg-slate-500 text-white border-slate-600'
          }`}
        >
          ₹{listing.hourlyRate}/hr
        </div>
      </AdvancedMarker>

      {selected && marker && (
        <InfoWindow anchor={marker} maxWidth={260} onCloseClick={() => onSelect(listing)}>
          <div className="p-1 font-sans text-[#102D3A]">
            <p className="font-semibold text-sm leading-snug mb-1">{listing.title}</p>
            <p className="text-xs text-[#4B636E] mb-2">
              {listing.area} · {isAvailable ? `${listing.availableSlots} slots open` : 'Full'}
              {listing.isDemo ? ' · Demo listing' : ''}
            </p>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-mono font-semibold text-[#079B76]">
                ₹{listing.hourlyRate}/hr · ₹{listing.dailyRate}/day
              </span>
              <button
                type="button"
                onClick={() => onBookClick(listing)}
                className="px-2.5 py-1 rounded-lg bg-[#102D3A] text-white text-xs font-semibold hover:bg-[#0B202A]"
              >
                Details
              </button>
            </div>
          </div>
        </InfoWindow>
      )}
    </>
  );
}

function MapCameraSync({ center }: { center: { lat: number; lng: number } }) {
  const map = useMap();
  useEffect(() => {
    if (map) {
      map.panTo(center);
    }
  }, [map, center]);
  return null;
}

export function BengaluruParkingMap({
  apiKey,
  listings,
  selectedListing,
  referencePoint,
  routeTarget,
  onSelectListing,
  onOpenDetails,
  onReferencePointChange,
}: {
  apiKey: string;
  listings: ParkingListing[];
  selectedListing: ParkingListing | null;
  referencePoint: { lat: number; lng: number; label: string };
  routeTarget: ParkingListing | null;
  onSelectListing: (l: ParkingListing) => void;
  onOpenDetails: (l: ParkingListing) => void;
  onReferencePointChange: (pt: { lat: number; lng: number; label: string }) => void;
}) {
  const [routeSummary, setRouteSummary] = useState<{ distanceKm: string; durationMins: number } | null>(null);
  const [geoError, setGeoError] = useState('');

  const handleRouteComputed = useCallback(
    (summary: { distanceKm: string; durationMins: number } | null) => {
      setRouteSummary(summary);
    },
    []
  );

  const handleLocateMe = () => {
    setGeoError('');
    if (!navigator.geolocation) {
      setGeoError('Browser geolocation is unavailable.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        onReferencePointChange({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          label: 'Your Current Location',
        });
      },
      () => {
        setGeoError('Location permission denied. Using selected Bengaluru hub.');
      },
      { timeout: 6000 }
    );
  };

  if (!apiKey) {
    // Clean, clearly-labelled Demo Schematic Map Fallback when Maps API Key is unavailable
    return (
      <div className="relative w-full h-full min-h-[420px] rounded-2xl border border-[#D9EAE4] bg-[#F2FBF8] overflow-hidden flex flex-col">
        <div className="px-4 py-2.5 bg-white border-b border-[#E2EEE9] flex items-center justify-between gap-2 text-xs text-[#4B636E]">
          <span>Interactive Map Demo Fallback · Configure Google Maps API key for live map tiles</span>
          <span className="font-mono text-[#102D3A]">Bengaluru Grid</span>
        </div>
        <div className="relative flex-1 p-5">
          <svg viewBox="0 0 600 400" className="w-full h-full opacity-55">
            <path d="M50 200 Q300 180 550 210" stroke="#9FC9BA" strokeWidth="4" fill="none" />
            <path d="M290 30 Q305 200 280 370" stroke="#9FC9BA" strokeWidth="4" fill="none" />
            <circle cx="300" cy="200" r="145" stroke="#BFE0D4" strokeWidth="2" strokeDasharray="6 6" fill="none" />
          </svg>
          <div className="absolute inset-4 grid grid-cols-2 sm:grid-cols-3 gap-2.5 content-start overflow-y-auto">
            {listings.map((item) => {
              const avail = item.status === 'approved' && item.availableSlots > 0;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onOpenDetails(item)}
                  className={`p-3 rounded-xl border text-left bg-white transition-shadow hover:shadow-md ${
                    selectedListing?.id === item.id ? 'border-[#079B76] ring-2 ring-[#079B76]/20' : 'border-[#D9EAE4]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 mb-1">
                    <span
                      className={`text-[11px] font-semibold ${
                        avail ? 'text-[#079B76]' : 'text-slate-500'
                      }`}
                    >
                      {avail ? `${item.availableSlots} open` : 'Full'}
                    </span>
                    <span className="text-xs font-mono font-semibold text-[#102D3A]">₹{item.hourlyRate}/hr</span>
                  </div>
                  <p className="text-xs font-semibold text-[#102D3A] line-clamp-1">{item.title}</p>
                  <p className="text-[11px] text-[#4B636E]">{item.area}</p>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative w-full h-full min-h-[440px] rounded-2xl overflow-hidden border border-[#D9EAE4]">
      <APIProvider apiKey={apiKey} libraries={['places', 'marker', 'routes']} language="en" region="IN">
        {/* Top Overlay Search + Locate Me */}
        <div className="absolute top-3 left-3 right-3 z-20 flex flex-col sm:flex-row gap-2">
          <div className="flex-1">
            <BengaluruPlacesSearch onPlaceSelected={onReferencePointChange} />
          </div>
          <button
            type="button"
            onClick={handleLocateMe}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white border border-[#CFE3DC] text-xs font-semibold text-[#102D3A] hover:bg-[#F2FBF8] shadow-xs whitespace-nowrap shrink-0"
          >
            <LocateFixed className="w-4 h-4 text-[#079B76]" />
            Near Me
          </button>
        </div>

        {geoError && (
          <div className="absolute top-16 left-3 z-20 px-3 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-900">
            {geoError}
          </div>
        )}

        {routeSummary && routeTarget && (
          <div className="absolute bottom-3 left-3 right-3 sm:right-auto z-20 bg-white/95 backdrop-blur-sm border border-[#D9EAE4] rounded-xl px-4 py-2.5 shadow-md flex items-center gap-3">
            <Navigation className="w-4 h-4 text-[#079B76] shrink-0" />
            <div className="text-xs">
              <span className="font-semibold text-[#102D3A]">{routeTarget.title}</span>
              <span className="text-[#4B636E] block font-mono tabular-nums">
                {routeSummary.distanceKm} km · ~{routeSummary.durationMins} min drive from {referencePoint.label}
              </span>
            </div>
          </div>
        )}

        <GoogleMap
          mapId="DEMO_MAP_ID"
          defaultCenter={BENGALURU_CENTER}
          defaultZoom={12}
          gestureHandling="greedy"
          disableDefaultUI={false}
          internalUsageAttributionIds={ATTRIBUTION_IDS}
          className="w-full h-full"
        >
          <MapCameraSync center={{ lat: referencePoint.lat, lng: referencePoint.lng }} />

          {/* Origin / Search Pin */}
          <AdvancedMarker position={{ lat: referencePoint.lat, lng: referencePoint.lng }} title={referencePoint.label}>
            <div className="w-4 h-4 rounded-full bg-[#102D3A] border-2 border-white shadow-md" />
          </AdvancedMarker>

          {/* Parking Markers: Green if available, Grey if unavailable */}
          {listings.map((listing) => (
            <ParkingMarkerPin
              key={listing.id}
              listing={listing}
              selected={selectedListing?.id === listing.id}
              onSelect={onSelectListing}
              onBookClick={onOpenDetails}
            />
          ))}

          <ParkingRouteOverlay
            origin={routeTarget ? { lat: referencePoint.lat, lng: referencePoint.lng } : null}
            destination={routeTarget ? { lat: routeTarget.lat, lng: routeTarget.lng } : null}
            onRouteComputed={handleRouteComputed}
          />
        </GoogleMap>
      </APIProvider>
    </div>
  );
}

// --- Coordinate Picker for Property Owners ---
export function OwnerMapPinPicker({
  apiKey,
  lat,
  lng,
  onChange,
}: {
  apiKey: string;
  lat: number;
  lng: number;
  onChange: (coords: { lat: number; lng: number; address?: string }) => void;
}) {
  if (!apiKey) {
    return (
      <div className="p-4 rounded-xl bg-[#F7FCFA] border border-[#D9EAE4] text-xs text-[#4B636E] space-y-2">
        <p className="font-medium text-[#102D3A]">Coordinate Entry (Demo Map Fallback)</p>
        <p>Enter Bengaluru coordinates directly or configure a Google Maps API key for interactive pin placement.</p>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <APIProvider apiKey={apiKey} libraries={['places', 'marker']} language="en" region="IN">
        <BengaluruPlacesSearch
          placeholder="Search your Bengaluru street or landmark to center pin..."
          onPlaceSelected={(pt) => onChange({ lat: pt.lat, lng: pt.lng, address: pt.label })}
        />
        <div className="h-56 w-full rounded-xl overflow-hidden border border-[#CFE3DC]">
          <GoogleMap
            mapId="DEMO_MAP_ID"
            center={{ lat, lng }}
            zoom={14}
            gestureHandling="greedy"
            internalUsageAttributionIds={ATTRIBUTION_IDS}
            onClick={(ev) => {
              if (ev.detail.latLng) {
                onChange({ lat: ev.detail.latLng.lat, lng: ev.detail.latLng.lng });
              }
            }}
            className="w-full h-full"
          >
            <AdvancedMarker position={{ lat, lng }} title="Selected Parking Location">
              <div className="px-2 py-1 rounded-lg bg-[#079B76] text-white text-xs font-bold shadow-md">
                P
              </div>
            </AdvancedMarker>
          </GoogleMap>
        </div>
      </APIProvider>
      <p className="text-[11px] text-[#4B636E] font-mono tabular-nums">
        Click anywhere on the map to refine exact entry coordinates: {lat.toFixed(5)}, {lng.toFixed(5)}
      </p>
    </div>
  );
}
