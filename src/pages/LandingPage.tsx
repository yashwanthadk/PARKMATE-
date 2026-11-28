import React, { useState } from 'react';
import {
  MapPin,
  Search,
  ShieldCheck,
  QrCode,
  Wallet,
  Clock,
  ChevronDown,
  ChevronRight,
  Check,
  Star,
  ArrowRight,
  Send,
} from 'lucide-react';
import { ResilientImage, BrandLogo } from '../components/BrandLogo';
import { TARGET_AREAS, FAQ_ITEMS, DEMO_REVIEWS } from '../data/bengaluruData';
import type { ParkingListing, SearchCriteria, VehicleType, AppView } from '../types/parkmate';

interface LandingPageProps {
  listings: ParkingListing[];
  onSearchSubmit: (criteria: SearchCriteria) => void;
  onSelectArea: (areaName: string) => void;
  onSelectListing: (listing: ParkingListing) => void;
  onNavigate: (view: AppView) => void;
}

export function LandingPage({
  listings,
  onSearchSubmit,
  onSelectArea,
  onSelectListing,
  onNavigate,
}: LandingPageProps) {
  const [query, setQuery] = useState('');
  const [area, setArea] = useState('All');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [arrivalTime, setArrivalTime] = useState('10:00');
  const [vehicleType, setVehicleType] = useState<'All' | VehicleType>('Car');
  const [howTrack, setHowTrack] = useState<'driver' | 'host'>('driver');
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  // Contact form
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [contactMessage, setContactMessage] = useState('');
  const [contactBusy, setContactBusy] = useState(false);
  const [contactStatus, setContactStatus] = useState<{ ok: boolean; text: string } | null>(null);

  const handleHeroSearch = (e: React.FormEvent) => {
    e.preventDefault();
    onSearchSubmit({
      query,
      area,
      date,
      arrivalTime,
      vehicleType,
      rateType: 'hourly',
    });
  };

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setContactBusy(true);
    setContactStatus(null);
    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: contactName,
          email: contactEmail,
          phone: contactPhone,
          topic: 'Bengaluru Parking Inquiry',
          message: contactMessage,
        }),
      });
      const data = (await res.json()) as { success?: boolean; message?: string; error?: string; referenceId?: string };
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Could not send inquiry.');
      }
      setContactStatus({
        ok: true,
        text: `${data.message} Reference: ${data.referenceId}`,
      });
      setContactName('');
      setContactEmail('');
      setContactPhone('');
      setContactMessage('');
    } catch (err) {
      setContactStatus({
        ok: false,
        text: err instanceof Error ? err.message : 'Unable to send message.',
      });
    } finally {
      setContactBusy(false);
    }
  };

  return (
    <div className="bg-white text-[#102D3A]">
      {/* HERO SECTION */}
      <section className="relative bg-gradient-to-b from-[#ECFDF8] via-[#F7FCFA] to-white border-b border-[#E5F2ED]">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-14 lg:pt-14 lg:pb-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
              <div>
                <p className="text-xs font-semibold tracking-wide text-[#079B76] mb-2">
                  Bengaluru, Karnataka · Smart Parking Marketplace
                </p>
                <h1
                  className="font-display font-bold text-[#102D3A] tracking-tight leading-[1.08] text-balance"
                  style={{ fontSize: 'clamp(2.25rem, 4vw, 3.65rem)' }}
                >
                  Find Your Perfect Parking Spot.
                </h1>
                <p className="mt-4 text-base sm:text-lg text-[#395561] leading-relaxed max-w-xl">
                  Discover verified parking spaces near you in Bengaluru. Your space. Your time. Your parking.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onNavigate('explore')}
                  className="px-6 py-3 rounded-xl bg-[#079B76] hover:bg-[#068263] text-white text-sm font-semibold transition-colors inline-flex items-center gap-2 whitespace-nowrap"
                >
                  Find Parking
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('host')}
                  className="px-6 py-3 rounded-xl border border-[#102D3A] text-[#102D3A] hover:bg-[#102D3A] hover:text-white text-sm font-semibold transition-colors whitespace-nowrap"
                >
                  Become a Host
                </button>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="h-full min-h-[280px] lg:min-h-[380px] rounded-2xl overflow-hidden border border-[#D4E9E1] shadow-[0_18px_45px_rgba(16,45,58,0.08)]">
                <ResilientImage
                  src="/src/assets/images/hero_bengaluru_parking_1795880867465.jpg"
                  alt="Modern covered smart parking plaza in Bengaluru"
                  className="w-full h-full object-cover"
                  fallbackLabel="PARKMATE Bengaluru Plaza"
                />
              </div>
            </div>
          </div>

          {/* INTEGRATED SEARCH BAR */}
          <form
            onSubmit={handleHeroSearch}
            className="mt-8 bg-white border border-[#D4E9E1] rounded-2xl p-4 sm:p-5 shadow-[0_14px_38px_rgba(16,45,58,0.07)] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end"
          >
            <div className="lg:col-span-4">
              <label className="block text-xs font-medium text-[#395561] mb-1">Bengaluru Location or Area</label>
              <div className="relative">
                <MapPin className="w-4 h-4 text-[#079B76] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Koramangala, Indiranagar, MG Road..."
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-[#CFE3DC] text-sm focus:outline-none focus:ring-2 focus:ring-[#079B76]"
                />
              </div>
            </div>

            <div className="lg:col-span-2">
              <label className="block text-xs font-medium text-[#395561] mb-1">Area Filter</label>
              <select
                value={area}
                onChange={(e) => setArea(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-[#CFE3DC] text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#079B76]"
              >
                <option value="All">All Bengaluru</option>
                {TARGET_AREAS.map((a) => (
                  <option key={a.name} value={a.name}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="lg:col-span-2">
              <label className="block text-xs font-medium text-[#395561] mb-1">Date</label>
              <input
                type="date"
                value={date}
                min={new Date().toISOString().slice(0, 10)}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-[#CFE3DC] text-sm focus:outline-none focus:ring-2 focus:ring-[#079B76]"
              />
            </div>

            <div className="lg:col-span-1">
              <label className="block text-xs font-medium text-[#395561] mb-1">Arrival</label>
              <input
                type="time"
                value={arrivalTime}
                onChange={(e) => setArrivalTime(e.target.value)}
                className="w-full px-2.5 py-2.5 rounded-xl border border-[#CFE3DC] text-sm focus:outline-none focus:ring-2 focus:ring-[#079B76]"
              />
            </div>

            <div className="lg:col-span-1">
              <label className="block text-xs font-medium text-[#395561] mb-1">Vehicle</label>
              <select
                value={vehicleType}
                onChange={(e) => setVehicleType(e.target.value as 'All' | VehicleType)}
                className="w-full px-2.5 py-2.5 rounded-xl border border-[#CFE3DC] text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#079B76]"
              >
                <option value="Car">Car</option>
                <option value="Bike">Bike</option>
                <option value="Both">Both</option>
                <option value="All">All</option>
              </select>
            </div>

            <div className="lg:col-span-2">
              <button
                type="submit"
                className="w-full py-2.5 px-4 rounded-xl bg-[#102D3A] hover:bg-[#0B202A] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
              >
                <Search className="w-4 h-4" />
                Search Parking
              </button>
            </div>
          </form>
        </div>
      </section>

      {/* POPULAR TARGET BENGALURU AREAS */}
      <section className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-14 border-b border-[#EEF6F3]">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#102D3A]">
              Target Bengaluru Parking Corridors
            </h2>
            <p className="text-sm text-[#4B636E] mt-1">
              Priority launch neighbourhoods across Bengaluru (target marketplace coverage areas, not claims of existing verified inventory).
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('explore')}
            className="text-sm font-semibold text-[#079B76] hover:underline whitespace-nowrap self-start md:self-auto"
          >
            Open Live Bengaluru Map →
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {TARGET_AREAS.map((loc) => (
            <button
              key={loc.name}
              type="button"
              onClick={() => onSelectArea(loc.name)}
              className="group p-4 rounded-xl border border-[#DFECE7] bg-white hover:border-[#079B76] hover:bg-[#F7FCFA] text-left transition-colors"
            >
              <p className="font-display font-semibold text-sm text-[#102D3A] group-hover:text-[#079B76] flex items-center justify-between">
                {loc.name}
                <ChevronRight className="w-4 h-4 opacity-50 group-hover:opacity-100" />
              </p>
              <p className="text-xs text-[#4B636E] mt-1">{loc.corridor}</p>
            </button>
          ))}
        </div>
      </section>

      {/* HOW PARKMATE WORKS */}
      <section id="how-it-works" className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-16 border-b border-[#EEF6F3]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-10">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#102D3A]">
              How PARKMATE Works
            </h2>
            <p className="text-sm text-[#4B636E] mt-1">A Smarter Parking Marketplace for Everyone.</p>
          </div>

          <div className="inline-flex p-1 bg-[#F2FBF8] border border-[#D9EAE4] rounded-xl self-start">
            <button
              type="button"
              onClick={() => setHowTrack('driver')}
              className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                howTrack === 'driver' ? 'bg-white text-[#102D3A] shadow-xs' : 'text-[#4B636E]'
              }`}
            >
              For Drivers
            </button>
            <button
              type="button"
              onClick={() => setHowTrack('host')}
              className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                howTrack === 'host' ? 'bg-white text-[#102D3A] shadow-xs' : 'text-[#4B636E]'
              }`}
            >
              For Property Owners
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {(howTrack === 'driver'
            ? [
                {
                  num: '01.',
                  title: 'Search Bengaluru Map',
                  desc: 'Filter by area, vehicle type, and hourly, daily, or monthly pricing near your destination.',
                },
                {
                  num: '02.',
                  title: 'Compare Verified Bays',
                  desc: 'Check real entrance photos, CCTV coverage, gate timings, and slot capacity before booking.',
                },
                {
                  num: '03.',
                  title: 'Pay via Razorpay Test Mode',
                  desc: 'Lock your reservation window instantly using UPI, card, or NetBanking with zero double-booking.',
                },
                {
                  num: '04.',
                  title: 'Navigate & Scan QR',
                  desc: 'Follow turn-by-turn routes to the bay entrance and present your unique PARKMATE QR pass.',
                },
              ]
            : [
                {
                  num: '01.',
                  title: 'Verify Ownership',
                  desc: 'Submit your individual or commercial KYC and property authorization details for Admin review.',
                },
                {
                  num: '02.',
                  title: 'Pin Exact Entry Gate',
                  desc: 'Drop a Google Maps pin on your driveway, stilt bay, or commercial ramp and upload photos.',
                },
                {
                  num: '03.',
                  title: 'Set Dynamic Pricing',
                  desc: 'Configure hourly, daily, monthly, and weekend rates, or pause availability anytime.',
                },
                {
                  num: '04.',
                  title: 'Track Payouts & Bookings',
                  desc: 'Receive instant booking alerts, check in arriving vehicles, and monitor monthly revenue.',
                },
              ]
          ).map((step) => (
            <div key={step.num} className="p-6 rounded-2xl border border-[#DFECE7] bg-[#F9FDFB]">
              <span className="font-mono text-sm font-semibold text-[#079B76]">{step.num}</span>
              <h3 className="font-display text-lg font-semibold text-[#102D3A] mt-2 mb-2">{step.title}</h3>
              <p className="text-sm text-[#4B636E] leading-relaxed">{step.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* BENEFITS FOR DRIVERS & PROPERTY OWNERS */}
      <section className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-16 border-b border-[#EEF6F3]">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <div className="p-8 rounded-2xl bg-[#102D3A] text-white space-y-5">
            <p className="text-xs font-semibold text-[#4FD8B4]">For Bengaluru Drivers</p>
            <h3 className="font-display text-2xl font-bold leading-snug">
              Stop circling congested high streets. Reserve ahead in 30 seconds.
            </h3>
            <ul className="space-y-3 text-sm text-white/85">
              {[
                'Guaranteed bay reservation with slot-lock protection against double booking',
                'Transparent hourly, daily & monthly passes for cars and two-wheelers',
                'Covered, CCTV-monitored residential and commercial bays across key hubs',
                'Instant QR entry pass, route guidance & policy-backed cancellations',
              ].map((pt) => (
                <li key={pt} className="flex items-start gap-2.5">
                  <Check className="w-4 h-4 text-[#079B76] shrink-0 mt-1" />
                  <span>{pt}</span>
                </li>
              ))}
            </ul>
            <button
              type="button"
              onClick={() => onNavigate('explore')}
              className="px-5 py-2.5 rounded-xl bg-[#079B76] hover:bg-[#068263] text-white text-sm font-semibold transition-colors"
            >
              Explore Available Spaces
            </button>
          </div>

          <div className="p-8 rounded-2xl bg-[#F2FBF8] border border-[#CFE3DC] space-y-5">
            <p className="text-xs font-semibold text-[#079B76]">For Property Owners & Societies</p>
            <h3 className="font-display text-2xl font-bold text-[#102D3A] leading-snug">
              Turn idle driveways, stilt slots & office bays into recurring monthly income.
            </h3>
            <ul className="space-y-3 text-sm text-[#395561]">
              {[
                'Full schedule control: choose active days, gate hours, and pause anytime',
                'Separate hourly, daily, monthly & weekend surge pricing controls',
                'KYC-screened drivers with registered vehicle plates and booking history',
                'Clear earnings ledger, commission breakdown & payout tracking dashboard',
              ].map((pt) => (
                <li key={pt} className="flex items-start gap-2.5">
                  <Check className="w-4 h-4 text-[#079B76] shrink-0 mt-1" />
                  <span>{pt}</span>
                </li>
              ))}
            </ul>
            <button
              type="button"
              onClick={() => onNavigate('host')}
              className="px-5 py-2.5 rounded-xl bg-[#102D3A] hover:bg-[#0B202A] text-white text-sm font-semibold transition-colors"
            >
              List Your Parking Space
            </button>
          </div>
        </div>
      </section>

      {/* VERIFIED & DEMO PARKING SPACES PREVIEW */}
      <section className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-16 border-b border-[#EEF6F3]">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#102D3A]">
              Featured Bengaluru Parking Spaces
            </h2>
            <p className="text-sm text-[#4B636E] mt-1">
              Preview sample listings across Bengaluru. Listings marked Demo listing showcase marketplace booking and QR flows.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('explore')}
            className="text-sm font-semibold text-[#079B76] hover:underline whitespace-nowrap"
          >
            View All on Map →
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {listings.slice(0, 3).map((spot) => (
            <div
              key={spot.id}
              className="rounded-2xl border border-[#DFECE7] bg-white overflow-hidden hover:shadow-[0_12px_32px_rgba(16,45,58,0.07)] transition-shadow flex flex-col"
            >
              <div className="aspect-[4/3] overflow-hidden border-b border-[#EEF6F3]">
                <ResilientImage
                  src={spot.photos[0] || spot.entrancePhoto}
                  alt={spot.title}
                  className="w-full h-full object-cover"
                  fallbackLabel={spot.title}
                />
              </div>
              <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                <div>
                  <p className="text-xs text-[#4B636E] mb-1">
                    {spot.area} · {spot.vehicleTypes} · {spot.isDemo ? 'Demo listing' : 'Verified Host'}
                  </p>
                  <h3 className="font-display text-base font-bold text-[#102D3A]">{spot.title}</h3>
                  <p className="text-xs text-[#4B636E] mt-1 line-clamp-2">{spot.address}</p>
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-[#EEF6F3]">
                  <div className="font-mono tabular-nums">
                    <span className="text-base font-bold text-[#079B76]">₹{spot.hourlyRate}</span>
                    <span className="text-xs text-[#4B636E]">/hr · ₹{spot.dailyRate}/day</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onSelectListing(spot)}
                    className="px-3.5 py-2 rounded-xl bg-[#102D3A] text-white text-xs font-semibold hover:bg-[#0B202A]"
                  >
                    Book Spot
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* REVIEWS & TRUST */}
      <section className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-16 border-b border-[#EEF6F3]">
        <div className="mb-8">
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#102D3A]">
            Trusted by Bengaluru Commuters
          </h2>
          <p className="text-sm text-[#4B636E] mt-1">
            Illustrative commuter experiences demonstrating PARKMATE check-in and monthly pass workflows.
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {DEMO_REVIEWS.map((rev) => (
            <div key={rev.id} className="p-6 rounded-2xl border border-[#DFECE7] bg-[#F9FDFB] space-y-3">
              <div className="flex items-center gap-1 text-amber-500">
                {Array.from({ length: rev.rating }).map((_, i) => (
                  <Star key={i} className="w-4 h-4 fill-current" />
                ))}
              </div>
              <p className="text-sm text-[#102D3A] leading-relaxed">"{rev.comment}"</p>
              <p className="text-xs font-semibold text-[#4B636E] pt-1">{rev.customerName}</p>
            </div>
          ))}
        </div>
      </section>

      {/* FAQ + CONTACT */}
      <section className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
          <div className="lg:col-span-7 space-y-4">
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#102D3A] mb-4">
              Frequently Asked Questions
            </h2>
            <div className="divide-y divide-[#E2EEE9] border border-[#DFECE7] rounded-2xl overflow-hidden">
              {FAQ_ITEMS.map((item, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div key={idx} className="bg-white">
                    <button
                      type="button"
                      onClick={() => setOpenFaq(isOpen ? null : idx)}
                      className="w-full px-5 py-4 text-left flex items-center justify-between gap-4 hover:bg-[#F7FCFA]"
                    >
                      <span className="text-sm font-semibold text-[#102D3A]">{item.question}</span>
                      <ChevronDown
                        className={`w-4 h-4 text-[#079B76] shrink-0 transition-transform ${
                          isOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <div className="px-5 pb-4 text-sm text-[#4B636E] leading-relaxed">
                        {item.answer}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="p-6 sm:p-7 rounded-2xl border border-[#D4E9E1] bg-[#F7FCFA] space-y-4">
              <h2 className="font-display text-xl font-bold text-[#102D3A]">Contact PARKMATE Bengaluru</h2>
              <p className="text-xs text-[#4B636E]">
                Partner your commercial complex, RWA apartment, or reach our driver support team.
              </p>

              {contactStatus && (
                <div
                  className={`p-3 rounded-xl text-xs border ${
                    contactStatus.ok
                      ? 'bg-[#ECFDF8] border-[#B7EBDC] text-[#066B52]'
                      : 'bg-red-50 border-red-200 text-red-800'
                  }`}
                >
                  {contactStatus.text}
                </div>
              )}

              <form onSubmit={handleContactSubmit} className="space-y-3">
                <input
                  type="text"
                  required
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                  placeholder="Full Name"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#CFE3DC] bg-white text-sm"
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="email"
                    required
                    value={contactEmail}
                    onChange={(e) => setContactEmail(e.target.value)}
                    placeholder="Email Address"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#CFE3DC] bg-white text-sm"
                  />
                  <input
                    type="tel"
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    placeholder="Phone (+91)"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#CFE3DC] bg-white text-sm"
                  />
                </div>
                <textarea
                  rows={3}
                  required
                  value={contactMessage}
                  onChange={(e) => setContactMessage(e.target.value)}
                  placeholder="Tell us about your parking need or Bengaluru property..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#CFE3DC] bg-white text-sm"
                />
                <button
                  type="submit"
                  disabled={contactBusy}
                  className="w-full py-2.5 px-4 rounded-xl bg-[#079B76] hover:bg-[#068263] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
                >
                  <Send className="w-4 h-4" />
                  {contactBusy ? 'Sending...' : 'Send Inquiry'}
                </button>
              </form>
            </div>
          </div>
        </div>
      </section>

      {/* FOOTER */}
      <footer className="bg-[#102D3A] text-white border-t border-[#1C4253]">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-12">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-8 pb-8 border-b border-white/10">
            <div className="md:col-span-2 space-y-3">
              <div className="flex items-center gap-2.5">
                <BrandLogo size={30} />
                <span className="font-display text-lg font-bold tracking-tight">PARKMATE</span>
              </div>
              <p className="text-sm text-white/80 max-w-sm">
                A Smarter Parking Marketplace for Everyone. Your space. Your time. Your parking.
              </p>
              <p className="text-xs text-white/60">Bengaluru, Karnataka, India</p>
            </div>

            <div className="space-y-2 text-xs">
              <p className="font-semibold text-white mb-2">Marketplace</p>
              <button type="button" onClick={() => onNavigate('explore')} className="block text-white/75 hover:text-white">
                Find Parking in Bengaluru
              </button>
              <button type="button" onClick={() => onNavigate('host')} className="block text-white/75 hover:text-white">
                List Your Parking Space
              </button>
              <button type="button" onClick={() => onNavigate('driver')} className="block text-white/75 hover:text-white">
                Driver Dashboard & QR Passes
              </button>
            </div>

            <div className="space-y-2 text-xs text-white/75">
              <p className="font-semibold text-white mb-2">Trust & Support</p>
              <p className="flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-[#079B76]" />
                Admin-reviewed host verification
              </p>
              <p className="flex items-center gap-1.5">
                <QrCode className="w-3.5 h-3.5 text-[#079B76]" />
                Unique QR pass per booking
              </p>
              <p className="flex items-center gap-1.5">
                <Wallet className="w-3.5 h-3.5 text-[#079B76]" />
                Razorpay Test Mode integration
              </p>
              <p className="flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-[#079B76]" />
                support@parkmate.in
              </p>
            </div>
          </div>

          <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-white/60">
            <p>© {new Date().getFullYear()} PARKMATE Bengaluru. All rights reserved.</p>
            <p>
              Maps powered by Google Maps Platform · Subject to{' '}
              <a
                href="https://cloud.google.com/maps-platform/terms?utm_campaign=gmp_mcp_codeassist_v1_aistudio"
                target="_blank"
                rel="noopener noreferrer"
                className="underline hover:text-white"
              >
                Google Maps Platform Terms of Service
              </a>
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
