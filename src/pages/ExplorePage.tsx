import React, { useState, useMemo } from 'react';
import { MapPin, Heart, Navigation, SlidersHorizontal, Star, Map as MapIcon, List } from 'lucide-react';
import { BengaluruParkingMap } from '../components/GoogleMapsExplore';
import { ResilientImage } from '../components/BrandLogo';
import { TARGET_AREAS, BENGALURU_CENTER } from '../data/bengaluruData';
import { haversineKm } from '../lib/store';
import type { ParkingListing, SearchCriteria, RateType, VehicleType } from '../types/parkmate';

interface ExplorePageProps {
  mapsApiKey: string;
  listings: ParkingListing[];
  initialCriteria: SearchCriteria;
  favoriteIds: Set<string>;
  onToggleFavorite: (listingId: string) => void;
  onOpenListing: (listing: ParkingListing) => void;
  routeTarget: ParkingListing | null;
  onSetRouteTarget: (listing: ParkingListing | null) => void;
}

export function ExplorePage({
  mapsApiKey,
  listings,
  initialCriteria,
  favoriteIds,
  onToggleFavorite,
  onOpenListing,
  routeTarget,
  onSetRouteTarget,
}: ExplorePageProps) {
  const [searchQuery, setSearchQuery] = useState(initialCriteria.query || '');
  const [selectedArea, setSelectedArea] = useState(initialCriteria.area || 'All');
  const [vehicleFilter, setVehicleFilter] = useState<'All' | VehicleType>(initialCriteria.vehicleType || 'All');
  const [rateType, setRateType] = useState<RateType>(initialCriteria.rateType || 'hourly');
  const [maxPrice, setMaxPrice] = useState<number>(6000);
  const [onlyAvailable, setOnlyAvailable] = useState(false);
  const [selectedListing, setSelectedListing] = useState<ParkingListing | null>(null);
  const [mobileMode, setMobileMode] = useState<'list' | 'map'>('list');

  const initialCenter = useMemo(() => {
    const areaMatch = TARGET_AREAS.find((a) => a.name === initialCriteria.area);
    return areaMatch
      ? { lat: areaMatch.lat, lng: areaMatch.lng, label: areaMatch.name }
      : { ...BENGALURU_CENTER, label: 'MG Road / Bengaluru Center' };
  }, [initialCriteria.area]);

  const [referencePoint, setReferencePoint] = useState(initialCenter);

  const handleAreaChange = (areaName: string) => {
    setSelectedArea(areaName);
    const found = TARGET_AREAS.find((a) => a.name === areaName);
    if (found) {
      setReferencePoint({ lat: found.lat, lng: found.lng, label: found.name });
    }
  };

  const filteredListings = useMemo(() => {
    return listings
      .filter((item) => {
        if (selectedArea !== 'All' && item.area !== selectedArea) return false;
        if (vehicleFilter !== 'All' && item.vehicleTypes !== 'Both' && item.vehicleTypes !== vehicleFilter) {
          return false;
        }
        if (onlyAvailable && (item.availableSlots <= 0 || item.status !== 'approved')) return false;
        const price =
          rateType === 'hourly' ? item.hourlyRate : rateType === 'daily' ? item.dailyRate : item.monthlyRate;
        if (price > maxPrice) return false;
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          const match =
            item.title.toLowerCase().includes(q) ||
            item.area.toLowerCase().includes(q) ||
            item.address.toLowerCase().includes(q);
          if (!match) return false;
        }
        return true;
      })
      .map((item) => ({
        ...item,
        distanceKm: haversineKm(referencePoint.lat, referencePoint.lng, item.lat, item.lng),
      }))
      .sort((a, b) => a.distanceKm - b.distanceKm);
  }, [listings, selectedArea, vehicleFilter, onlyAvailable, rateType, maxPrice, searchQuery, referencePoint]);

  return (
    <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
      {/* Filter Toolbar */}
      <div className="bg-white border border-[#D9EAE4] rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-xl font-bold text-[#102D3A]">
              Explore Bengaluru Parking Spaces
            </h1>
            <p className="text-xs text-[#4B636E]">
              Showing {filteredListings.length} spaces · Sorted by proximity to {referencePoint.label}
            </p>
          </div>

          <div className="flex items-center gap-2 lg:hidden">
            <div className="inline-flex p-1 bg-[#F2FBF8] border border-[#D9EAE4] rounded-xl">
              <button
                type="button"
                onClick={() => setMobileMode('list')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 ${
                  mobileMode === 'list' ? 'bg-white text-[#102D3A] shadow-xs' : 'text-[#4B636E]'
                }`}
              >
                <List className="w-3.5 h-3.5" /> List
              </button>
              <button
                type="button"
                onClick={() => setMobileMode('map')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 ${
                  mobileMode === 'map' ? 'bg-white text-[#102D3A] shadow-xs' : 'text-[#4B636E]'
                }`}
              >
                <MapIcon className="w-3.5 h-3.5" /> Map
              </button>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-center">
          <div className="lg:col-span-3">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter by street or name..."
              className="w-full px-3.5 py-2 rounded-xl border border-[#CFE3DC] text-sm focus:outline-none focus:ring-2 focus:ring-[#079B76]"
            />
          </div>

          <div className="lg:col-span-2">
            <select
              value={selectedArea}
              onChange={(e) => handleAreaChange(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[#CFE3DC] text-sm bg-white"
            >
              <option value="All">All Areas</option>
              {TARGET_AREAS.map((a) => (
                <option key={a.name} value={a.name}>
                  {a.name}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-3 flex items-center gap-1 p-1 bg-[#F2FBF8] border border-[#D9EAE4] rounded-xl">
            {(['All', 'Car', 'Bike', 'Both'] as const).map((vt) => (
              <button
                key={vt}
                type="button"
                onClick={() => setVehicleFilter(vt)}
                className={`flex-1 py-1.5 px-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  vehicleFilter === vt ? 'bg-white text-[#102D3A] shadow-xs' : 'text-[#4B636E]'
                }`}
              >
                {vt}
              </button>
            ))}
          </div>

          <div className="lg:col-span-2 flex items-center gap-1 p-1 bg-[#F2FBF8] border border-[#D9EAE4] rounded-xl">
            {(['hourly', 'daily', 'monthly'] as RateType[]).map((rt) => (
              <button
                key={rt}
                type="button"
                onClick={() => {
                  setRateType(rt);
                  setMaxPrice(rt === 'hourly' ? 500 : rt === 'daily' ? 2000 : 15000);
                }}
                className={`flex-1 py-1.5 px-2 rounded-lg text-xs font-semibold capitalize transition-colors whitespace-nowrap ${
                  rateType === rt ? 'bg-white text-[#102D3A] shadow-xs' : 'text-[#4B636E]'
                }`}
              >
                {rt}
              </button>
            ))}
          </div>

          <div className="lg:col-span-2 flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-[#CFE3DC] bg-white">
            <label className="flex items-center gap-2 text-xs font-medium text-[#102D3A] cursor-pointer">
              <input
                type="checkbox"
                checked={onlyAvailable}
                onChange={(e) => setOnlyAvailable(e.target.checked)}
                className="accent-[#079B76]"
              />
              Available only
            </label>
            <SlidersHorizontal className="w-3.5 h-3.5 text-[#4B636E]" />
          </div>
        </div>
      </div>

      {/* Split Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Listings List */}
        <div
          className={`lg:col-span-5 space-y-3 max-h-[680px] overflow-y-auto pr-1 ${
            mobileMode === 'map' ? 'hidden lg:block' : 'block'
          }`}
        >
          {filteredListings.length === 0 ? (
            <div className="p-8 rounded-2xl border border-[#D9EAE4] bg-[#F7FCFA] text-center space-y-2">
              <p className="text-sm font-semibold text-[#102D3A]">No matching spaces found</p>
              <p className="text-xs text-[#4B636E]">
                Try switching to All Areas or widening your price/vehicle filter.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSelectedArea('All');
                  setVehicleFilter('All');
                  setOnlyAvailable(false);
                  setSearchQuery('');
                  setMaxPrice(15000);
                }}
                className="mt-2 px-4 py-2 rounded-xl bg-[#079B76] text-white text-xs font-semibold"
              >
                Reset Filters
              </button>
            </div>
          ) : (
            filteredListings.map((item) => {
              const avail = item.status === 'approved' && item.availableSlots > 0;
              const displayPrice =
                rateType === 'hourly' ? item.hourlyRate : rateType === 'daily' ? item.dailyRate : item.monthlyRate;
              const rateUnit = rateType === 'hourly' ? '/hr' : rateType === 'daily' ? '/day' : '/mo';
              const isSelected = selectedListing?.id === item.id;
              const isFav = favoriteIds.has(item.id);

              return (
                <div
                  key={item.id}
                  className={`p-4 rounded-2xl border bg-white transition-all ${
                    isSelected ? 'border-[#079B76] ring-2 ring-[#079B76]/15' : 'border-[#DFECE7] hover:border-[#B6D6CA]'
                  }`}
                >
                  <div className="flex gap-3.5">
                    <div className="w-24 h-24 rounded-xl overflow-hidden shrink-0 border border-[#E2EEE9]">
                      <ResilientImage
                        src={item.photos[0] || item.entrancePhoto}
                        alt={item.title}
                        className="w-full h-full object-cover"
                        fallbackLabel={item.area}
                      />
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-[11px] text-[#4B636E] truncate">
                          {item.area} · {item.vehicleTypes} · {item.isDemo ? 'Demo listing' : 'Verified Host'}
                        </p>
                        <button
                          type="button"
                          onClick={() => onToggleFavorite(item.id)}
                          aria-label="Toggle favorite"
                          className="text-[#4B636E] hover:text-rose-600 shrink-0"
                        >
                          <Heart className={`w-4 h-4 ${isFav ? 'fill-rose-600 text-rose-600' : ''}`} />
                        </button>
                      </div>

                      <h3 className="font-display text-sm font-bold text-[#102D3A] mt-0.5 truncate">{item.title}</h3>
                      <p className="text-xs text-[#4B636E] flex items-center gap-1 mt-0.5 truncate">
                        <MapPin className="w-3.5 h-3.5 text-[#079B76] shrink-0" />
                        <span className="truncate">{item.address}</span>
                      </p>

                      <div className="flex flex-wrap items-center justify-between gap-2 mt-2.5 pt-2 border-t border-[#EEF6F3]">
                        <div className="flex items-center gap-2.5 text-xs">
                          <span className="font-mono font-bold text-[#079B76] tabular-nums">
                            ₹{displayPrice}
                            {rateUnit}
                          </span>
                          <span className="text-[#4B636E] font-mono tabular-nums">{item.distanceKm} km</span>
                          <span className="inline-flex items-center gap-0.5 text-[#102D3A] font-mono">
                            <Star className="w-3 h-3 text-amber-500 fill-amber-500" />
                            {item.ratingAvg.toFixed(1)}
                          </span>
                          <span className={`font-semibold ${avail ? 'text-[#079B76]' : 'text-slate-500'}`}>
                            {avail ? `${item.availableSlots} open` : 'Full'}
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedListing(item);
                              onSetRouteTarget(item);
                              setMobileMode('map');
                            }}
                            title="Show driving route on map"
                            className="p-1.5 rounded-lg border border-[#D9EAE4] text-[#102D3A] hover:bg-[#F2FBF8]"
                          >
                            <Navigation className="w-3.5 h-3.5 text-[#079B76]" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenListing(item)}
                            className="px-3 py-1.5 rounded-lg bg-[#102D3A] text-white text-xs font-semibold hover:bg-[#0B202A]"
                          >
                            View & Book
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Interactive Google Map */}
        <div
          className={`lg:col-span-7 h-[560px] lg:h-[680px] ${
            mobileMode === 'list' ? 'hidden lg:block' : 'block'
          }`}
        >
          <BengaluruParkingMap
            apiKey={mapsApiKey}
            listings={filteredListings}
            selectedListing={selectedListing}
            referencePoint={referencePoint}
            routeTarget={routeTarget}
            onSelectListing={(l) => setSelectedListing(l)}
            onOpenDetails={onOpenListing}
            onReferencePointChange={setReferencePoint}
          />
        </div>
      </div>
    </div>
  );
}
