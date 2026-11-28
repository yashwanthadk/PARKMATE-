import React, { useState, useEffect } from 'react';
import {
  PlusCircle,
  Building,
  IndianRupee,
  CalendarCheck,
  ShieldCheck,
  Bell,
  Pause,
  Play,
  Trash2,
  Edit3,
  CheckCircle2,
} from 'lucide-react';
import { OwnerMapPinPicker } from '../components/GoogleMapsExplore';
import { TARGET_AREAS } from '../data/bengaluruData';
import {
  subscribeOwnerListings,
  subscribeOwnerBookings,
  subscribeUserPayments,
  subscribeOwnerVerifications,
  subscribeNotifications,
  createParkingListing,
  updateListingDetails,
  toggleListingPause,
  deleteListing,
  ownerUpdateBookingStatus,
  submitOwnerVerification,
  markNotificationRead,
} from '../lib/store';
import type {
  UserProfile,
  UserPrivateInfo,
  ParkingListing,
  Booking,
  PaymentRecord,
  OwnerVerification,
  NotificationItem,
  PropertyType,
  VehicleType,
  AccountType,
} from '../types/parkmate';

interface HostDashboardProps {
  mapsApiKey: string;
  user: UserProfile | null;
  privateInfo: UserPrivateInfo | null;
  isAdminUser: boolean;
  onRequireAuth: () => void;
}

type HostTab = 'earnings' | 'listings' | 'create' | 'bookings' | 'kyc' | 'notifications';

const SAMPLE_GALLERY_OPTIONS = [
  { label: 'Commercial Stilt Hub', url: '/src/assets/images/parking_koramangala_hub_1795880867546.jpg' },
  { label: 'Residential Shaded Driveway', url: '/src/assets/images/parking_indiranagar_villa_1795880867224.jpg' },
  { label: 'Tech Park EV Deck', url: '/src/assets/images/parking_whitefield_tech_1795880868256.jpg' },
  { label: 'Apartment Boom Barrier', url: '/src/assets/images/parking_hsr_covered_1795880868703.jpg' },
  { label: 'Central Complex Ramp', url: '/src/assets/images/parking_mgroad_valet_1795880867477.jpg' },
];

const SECURITY_OPTIONS = [
  '24x7 CCTV',
  'Security Guard',
  'Covered Roof',
  'Boom Barrier',
  'Gated Compound',
  'EV Charging Point',
  'LED Lit Bay',
];

const DAYS_LIST = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function HostDashboard({
  mapsApiKey,
  user,
  privateInfo,
  isAdminUser,
  onRequireAuth,
}: HostDashboardProps) {
  const [tab, setTab] = useState<HostTab>('earnings');
  const [listings, setListings] = useState<ParkingListing[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [verifications, setVerifications] = useState<OwnerVerification[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Listing Form State
  const [title, setTitle] = useState('');
  const [area, setArea] = useState('Koramangala');
  const [address, setAddress] = useState('');
  const [lat, setLat] = useState(12.9352);
  const [lng, setLng] = useState(77.6245);
  const [propertyType, setPropertyType] = useState<PropertyType>('Apartment');
  const [vehicleTypes, setVehicleTypes] = useState<VehicleType>('Both');
  const [capacity, setCapacity] = useState(4);
  const [hourlyRate, setHourlyRate] = useState(50);
  const [dailyRate, setDailyRate] = useState(300);
  const [monthlyRate, setMonthlyRate] = useState(3800);
  const [weekendMultiplier, setWeekendMultiplier] = useState(1.2);
  const [securityFeatures, setSecurityFeatures] = useState<string[]>(['24x7 CCTV', 'Gated Compound']);
  const [availableDays, setAvailableDays] = useState<string[]>(DAYS_LIST);
  const [openTime, setOpenTime] = useState('06:00');
  const [closeTime, setCloseTime] = useState('23:00');
  const [photoUrl, setPhotoUrl] = useState(SAMPLE_GALLERY_OPTIONS[0].url);
  const [entrancePhotoUrl, setEntrancePhotoUrl] = useState(SAMPLE_GALLERY_OPTIONS[3].url);

  // KYC Form State
  const [kycName, setKycName] = useState(user?.displayName || '');
  const [accountType, setAccountType] = useState<AccountType>('individual');
  const [idType, setIdType] = useState('Aadhaar / PAN');
  const [idLast4, setIdLast4] = useState('');
  const [propertyDocTitle, setPropertyDocTitle] = useState('Khata Extract / RWA NOC');
  const [docSummary, setDocSummary] = useState('');

  useEffect(() => {
    if (!user) return;
    setKycName(user.displayName);
    const u1 = subscribeOwnerListings(user.uid, setListings);
    const u2 = subscribeOwnerBookings(user.uid, setBookings);
    const u3 = subscribeUserPayments('ownerId', user.uid, setPayments);
    const u4 = subscribeOwnerVerifications(user.uid, setVerifications);
    const u5 = subscribeNotifications(user.uid, setNotifications);
    return () => {
      u1();
      u2();
      u3();
      u4();
      u5();
    };
  }, [user]);

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
        <div className="p-8 rounded-2xl border border-[#D9EAE4] bg-[#F7FCFA] space-y-4">
          <h1 className="font-display text-2xl font-bold text-[#102D3A]">Property Owner / Host Portal</h1>
          <p className="text-sm text-[#4B636E]">
            Sign in with Google to verify your Bengaluru parking property, publish slots on Google Maps, and manage earnings.
          </p>
          <button
            type="button"
            onClick={onRequireAuth}
            className="px-6 py-3 rounded-xl bg-[#079B76] hover:bg-[#068263] text-white text-sm font-semibold"
          >
            Sign In as Property Owner
          </button>
        </div>
      </div>
    );
  }

  const capturedPayments = payments.filter((p) => p.status === 'captured');
  const totalEarnings = capturedPayments.reduce((acc, p) => acc + p.ownerPayout, 0);
  const pendingPayouts = capturedPayments
    .filter((p) => p.payoutStatus === 'pending')
    .reduce((acc, p) => acc + p.ownerPayout, 0);
  const completedCount = bookings.filter((b) => b.status === 'completed').length;
  const unreadNotifs = notifications.filter((n) => !n.read).length;

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setAddress('');
    setCapacity(4);
    setHourlyRate(50);
    setDailyRate(300);
    setMonthlyRate(3800);
    setWeekendMultiplier(1.2);
  };

  const handleEditClick = (item: ParkingListing) => {
    setEditingId(item.id);
    setTitle(item.title);
    setArea(item.area);
    setAddress(item.address);
    setLat(item.lat);
    setLng(item.lng);
    setPropertyType(item.propertyType);
    setVehicleTypes(item.vehicleTypes);
    setCapacity(item.capacity);
    setHourlyRate(item.hourlyRate);
    setDailyRate(item.dailyRate);
    setMonthlyRate(item.monthlyRate);
    setWeekendMultiplier(item.weekendMultiplier);
    setSecurityFeatures(item.securityFeatures);
    setAvailableDays(item.availableDays);
    setOpenTime(item.openTime);
    setCloseTime(item.closeTime);
    setPhotoUrl(item.photos[0] || SAMPLE_GALLERY_OPTIONS[0].url);
    setEntrancePhotoUrl(item.entrancePhoto || SAMPLE_GALLERY_OPTIONS[3].url);
    setTab('create');
  };

  const handleListingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const payload = {
        ownerId: user.uid,
        ownerName: user.displayName,
        title,
        area,
        address,
        lat: Number(lat),
        lng: Number(lng),
        propertyType,
        vehicleTypes,
        capacity: Number(capacity),
        availableSlots: Number(capacity),
        hourlyRate: Number(hourlyRate),
        dailyRate: Number(dailyRate),
        monthlyRate: Number(monthlyRate),
        weekendMultiplier: Number(weekendMultiplier),
        securityFeatures,
        availableDays: availableDays.length > 0 ? availableDays : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
        openTime,
        closeTime,
        photos: [photoUrl],
        entrancePhoto: entrancePhotoUrl,
      };

      if (editingId) {
        await updateListingDetails(editingId, payload);
        setFeedback({ type: 'ok', text: 'Parking listing updated successfully.' });
      } else {
        await createParkingListing(payload, isAdminUser);
        setFeedback({
          type: 'ok',
          text: isAdminUser
            ? 'Parking listing published live.'
            : 'Parking listing submitted for Admin verification & approval.',
        });
      }
      resetForm();
      setTab('listings');
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Unable to save listing.' });
    } finally {
      setBusy(false);
    }
  };

  const handleKycSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      await submitOwnerVerification({
        ownerId: user.uid,
        ownerName: kycName,
        accountType,
        idType,
        idNumberLast4: idLast4,
        propertyDocTitle,
        documentSummary: docSummary,
      });
      setIdLast4('');
      setDocSummary('');
      setFeedback({ type: 'ok', text: 'Verification submitted. Admin will review your documents shortly.' });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Verification submission failed.' });
    } finally {
      setBusy(false);
    }
  };

  const chartDays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const weeklyBarHeights = [32, 48, 40, 65, 78, 92, 60];

  return (
    <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[#102D3A] text-white rounded-2xl p-6">
        <div>
          <p className="text-xs font-semibold text-[#4FD8B4]">
            Property Owner Dashboard · {user.hostVerified ? 'KYC Verified Host' : 'Verification Pending'}
          </p>
          <h1 className="font-display text-2xl font-bold mt-0.5">{user.displayName}</h1>
          <p className="text-xs text-white/75 mt-1">
            {privateInfo?.businessName || 'Individual Bengaluru Host'} · {listings.length} parking properties
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            resetForm();
            setTab('create');
          }}
          className="px-4 py-2.5 rounded-xl bg-[#079B76] hover:bg-[#068263] text-white text-xs font-semibold inline-flex items-center gap-2 self-start sm:self-auto"
        >
          <PlusCircle className="w-4 h-4" />
          List New Parking Space
        </button>
      </div>

      {feedback && (
        <div
          className={`p-3.5 rounded-xl border text-xs flex items-center gap-2 ${
            feedback.type === 'ok'
              ? 'bg-[#ECFDF8] border-[#B7EBDC] text-[#066B52]'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-1.5 p-1 bg-[#F2FBF8] border border-[#D9EAE4] rounded-xl">
        {[
          { id: 'earnings' as const, label: 'Earnings & Charts', icon: IndianRupee },
          { id: 'listings' as const, label: `My Listings (${listings.length})`, icon: Building },
          { id: 'create' as const, label: editingId ? 'Edit Listing' : 'Add Parking Space', icon: PlusCircle },
          { id: 'bookings' as const, label: `Bookings (${bookings.length})`, icon: CalendarCheck },
          { id: 'kyc' as const, label: 'Owner KYC', icon: ShieldCheck },
          { id: 'notifications' as const, label: `Alerts (${unreadNotifs})`, icon: Bell },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              tab === t.id ? 'bg-white text-[#102D3A] shadow-xs' : 'text-[#4B636E] hover:text-[#102D3A]'
            }`}
          >
            <t.icon className="w-3.5 h-3.5 text-[#079B76]" />
            {t.label}
          </button>
        ))}
      </div>

      {/* EARNINGS DASHBOARD */}
      {tab === 'earnings' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { label: 'Total Net Earnings', val: `₹${totalEarnings.toLocaleString('en-IN')}` },
              { label: 'Pending Payouts', val: `₹${pendingPayouts.toLocaleString('en-IN')}` },
              { label: 'Completed Bookings', val: String(completedCount) },
              { label: 'Active Listings', val: String(listings.filter((l) => l.status === 'approved').length) },
            ].map((kpi) => (
              <div key={kpi.label} className="p-5 rounded-2xl border border-[#DFECE7] bg-white">
                <p className="text-xs text-[#4B636E]">{kpi.label}</p>
                <p className="font-mono text-2xl font-bold text-[#102D3A] mt-1 tabular-nums">{kpi.val}</p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 p-6 rounded-2xl border border-[#DFECE7] bg-white space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-bold text-[#102D3A]">Weekly Demand Pattern</h2>
                <span className="text-xs text-[#4B636E]">Occupancy index</span>
              </div>
              <div className="h-44 flex items-end gap-3 pt-4">
                {chartDays.map((day, i) => (
                  <div key={day} className="flex-1 flex flex-col items-center gap-2">
                    <div className="w-full bg-[#F2FBF8] rounded-lg h-32 flex items-end overflow-hidden">
                      <div
                        className="w-full bg-[#079B76] rounded-t-md transition-all"
                        style={{ height: `${weeklyBarHeights[i]}%` }}
                      />
                    </div>
                    <span className="text-[11px] font-mono text-[#4B636E]">{day}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-7 bg-white border border-[#DFECE7] rounded-2xl overflow-x-auto">
              <div className="px-5 py-4 border-b border-[#EEF6F3]">
                <h2 className="font-display text-base font-bold text-[#102D3A]">Transaction & Payout Ledger</h2>
              </div>
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#E2EEE9] bg-[#F7FCFA] text-[#4B636E]">
                    <th className="py-2.5 px-4">Booking</th>
                    <th className="py-2.5 px-4">Method</th>
                    <th className="py-2.5 px-4">Payout</th>
                    <th className="py-2.5 px-4 text-right">Net Share</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF6F3]">
                  {payments.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-8 text-center text-[#4B636E]">
                        Transactions from driver bookings will appear here.
                      </td>
                    </tr>
                  ) : (
                    payments.map((p) => (
                      <tr key={p.id}>
                        <td className="py-2.5 px-4 font-mono font-semibold">{p.bookingCode}</td>
                        <td className="py-2.5 px-4">{p.method}</td>
                        <td className="py-2.5 px-4 capitalize">{p.payoutStatus}</td>
                        <td className="py-2.5 px-4 text-right font-mono font-bold text-[#079B76] tabular-nums">
                          ₹{p.ownerPayout}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* MY LISTINGS */}
      {tab === 'listings' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {listings.length === 0 ? (
            <div className="md:col-span-2 p-10 rounded-2xl border border-[#DFECE7] bg-white text-center space-y-3">
              <p className="text-sm font-semibold text-[#102D3A]">No parking spaces listed yet</p>
              <button
                type="button"
                onClick={() => setTab('create')}
                className="px-4 py-2 rounded-xl bg-[#079B76] text-white text-xs font-semibold"
              >
                Create Your First Listing
              </button>
            </div>
          ) : (
            listings.map((item) => (
              <div key={item.id} className="p-5 rounded-2xl border border-[#DFECE7] bg-white space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-mono uppercase text-[#079B76] font-semibold">
                      {item.status} · {item.area}
                    </p>
                    <h3 className="font-display text-base font-bold text-[#102D3A] mt-0.5">{item.title}</h3>
                    <p className="text-xs text-[#4B636E] mt-0.5">{item.address}</p>
                  </div>
                  <span className="font-mono text-sm font-bold text-[#102D3A] tabular-nums shrink-0">
                    ₹{item.hourlyRate}/hr
                  </span>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#EEF6F3] text-xs">
                  <span className="text-[#4B636E] font-mono tabular-nums">
                    {item.capacity} bays · ₹{item.dailyRate}/day · ₹{item.monthlyRate}/mo
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleEditClick(item)}
                      className="px-2.5 py-1.5 rounded-lg border border-[#CFE3DC] text-[#102D3A] hover:bg-[#F2FBF8] inline-flex items-center gap-1"
                    >
                      <Edit3 className="w-3.5 h-3.5" /> Edit
                    </button>
                    {(item.status === 'approved' || item.status === 'paused') && (
                      <button
                        type="button"
                        onClick={() => void toggleListingPause(item.id, item.status as 'approved' | 'paused')}
                        className="px-2.5 py-1.5 rounded-lg border border-[#CFE3DC] text-[#102D3A] hover:bg-[#F2FBF8] inline-flex items-center gap-1"
                      >
                        {item.status === 'approved' ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                        {item.status === 'approved' ? 'Pause' : 'Resume'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void deleteListing(item.id)}
                      className="p-1.5 rounded-lg border border-red-200 text-red-700 hover:bg-red-50"
                      aria-label="Delete listing"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* CREATE / EDIT LISTING */}
      {tab === 'create' && (
        <form onSubmit={handleListingSubmit} className="bg-white border border-[#DFECE7] rounded-2xl p-6 space-y-6">
          <div className="flex items-center justify-between border-b border-[#EEF6F3] pb-4">
            <div>
              <h2 className="font-display text-lg font-bold text-[#102D3A]">
                {editingId ? 'Update Parking Space' : 'List Your Bengaluru Parking Space'}
              </h2>
              <p className="text-xs text-[#4B636E]">
                Set exact Google Maps entrance coordinates, capacity, security details, and pricing tiers.
              </p>
            </div>
            {editingId && (
              <button type="button" onClick={resetForm} className="text-xs font-semibold text-[#079B76] hover:underline">
                Cancel Edit
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#395561] mb-1">Parking Space Title</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Indiranagar 100ft Rd Covered Basement Bay"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#CFE3DC] text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#395561] mb-1">Bengaluru Area</label>
                  <select
                    value={area}
                    onChange={(e) => {
                      const name = e.target.value;
                      setArea(name);
                      const found = TARGET_AREAS.find((a) => a.name === name);
                      if (found) {
                        setLat(found.lat);
                        setLng(found.lng);
                      }
                    }}
                    className="w-full px-3 py-2.5 rounded-xl border border-[#CFE3DC] bg-white text-sm"
                  >
                    {TARGET_AREAS.map((a) => (
                      <option key={a.name} value={a.name}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#395561] mb-1">Property Type</label>
                  <select
                    value={propertyType}
                    onChange={(e) => setPropertyType(e.target.value as PropertyType)}
                    className="w-full px-3 py-2.5 rounded-xl border border-[#CFE3DC] bg-white text-sm"
                  >
                    <option value="House">House</option>
                    <option value="Apartment">Apartment</option>
                    <option value="Commercial">Commercial</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#395561] mb-1">Vehicle Support</label>
                  <select
                    value={vehicleTypes}
                    onChange={(e) => setVehicleTypes(e.target.value as VehicleType)}
                    className="w-full px-3 py-2.5 rounded-xl border border-[#CFE3DC] bg-white text-sm"
                  >
                    <option value="Car">Car</option>
                    <option value="Bike">Bike</option>
                    <option value="Both">Both</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#395561] mb-1">Complete Street Address</label>
                <textarea
                  rows={2}
                  required
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Door/Plot No, Street, Landmark, Bengaluru PIN"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#CFE3DC] text-sm"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#395561] mb-1">Bays</label>
                  <input
                    type="number"
                    min={1}
                    max={500}
                    required
                    value={capacity}
                    onChange={(e) => setCapacity(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-[#CFE3DC] text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#395561] mb-1">Hourly (₹)</label>
                  <input
                    type="number"
                    min={10}
                    max={2000}
                    required
                    value={hourlyRate}
                    onChange={(e) => setHourlyRate(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-[#CFE3DC] text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#395561] mb-1">Daily (₹)</label>
                  <input
                    type="number"
                    min={50}
                    max={10000}
                    required
                    value={dailyRate}
                    onChange={(e) => setDailyRate(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-[#CFE3DC] text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#395561] mb-1">Monthly (₹)</label>
                  <input
                    type="number"
                    min={500}
                    max={50000}
                    required
                    value={monthlyRate}
                    onChange={(e) => setMonthlyRate(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-[#CFE3DC] text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#395561] mb-1">Weekend (x)</label>
                  <input
                    type="number"
                    step="0.1"
                    min={1}
                    max={2}
                    required
                    value={weekendMultiplier}
                    onChange={(e) => setWeekendMultiplier(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-[#CFE3DC] text-sm font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#395561] mb-1">Opening Time</label>
                  <input
                    type="time"
                    value={openTime}
                    onChange={(e) => setOpenTime(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#CFE3DC] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#395561] mb-1">Closing Time</label>
                  <input
                    type="time"
                    value={closeTime}
                    onChange={(e) => setCloseTime(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#CFE3DC] text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#395561] mb-1.5">Available Days</label>
                <div className="flex flex-wrap gap-1.5">
                  {DAYS_LIST.map((d) => {
                    const active = availableDays.includes(d);
                    return (
                      <button
                        key={d}
                        type="button"
                        onClick={() =>
                          setAvailableDays((prev) => (prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d]))
                        }
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${
                          active
                            ? 'bg-[#079B76] text-white border-[#079B76]'
                            : 'bg-white text-[#4B636E] border-[#CFE3DC]'
                        }`}
                      >
                        {d}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#395561] mb-1.5">Security Features</label>
                <div className="flex flex-wrap gap-1.5">
                  {SECURITY_OPTIONS.map((sec) => {
                    const active = securityFeatures.includes(sec);
                    return (
                      <button
                        key={sec}
                        type="button"
                        onClick={() =>
                          setSecurityFeatures((prev) =>
                            prev.includes(sec) ? prev.filter((x) => x !== sec) : [...prev, sec]
                          )
                        }
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium border ${
                          active
                            ? 'bg-[#102D3A] text-white border-[#102D3A]'
                            : 'bg-white text-[#4B636E] border-[#CFE3DC]'
                        }`}
                      >
                        {sec}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#395561] mb-1.5">
                  Google Maps Exact Location Pin
                </label>
                <OwnerMapPinPicker
                  apiKey={mapsApiKey}
                  lat={lat}
                  lng={lng}
                  onChange={(coords) => {
                    setLat(coords.lat);
                    setLng(coords.lng);
                    if (coords.address && !address) {
                      setAddress(coords.address);
                    }
                  }}
                />
                <div className="grid grid-cols-2 gap-3 mt-2">
                  <input
                    type="number"
                    step="0.00001"
                    value={lat}
                    onChange={(e) => setLat(Number(e.target.value))}
                    className="px-3 py-2 rounded-xl border border-[#CFE3DC] text-xs font-mono"
                    aria-label="Latitude"
                  />
                  <input
                    type="number"
                    step="0.00001"
                    value={lng}
                    onChange={(e) => setLng(Number(e.target.value))}
                    className="px-3 py-2 rounded-xl border border-[#CFE3DC] text-xs font-mono"
                    aria-label="Longitude"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#395561] mb-1">Property Bay Photo</label>
                  <select
                    value={photoUrl}
                    onChange={(e) => setPhotoUrl(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#CFE3DC] bg-white text-xs"
                  >
                    {SAMPLE_GALLERY_OPTIONS.map((opt) => (
                      <option key={opt.url} value={opt.url}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#395561] mb-1">Entrance Gate Photo</label>
                  <select
                    value={entrancePhotoUrl}
                    onChange={(e) => setEntrancePhotoUrl(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#CFE3DC] bg-white text-xs"
                  >
                    {SAMPLE_GALLERY_OPTIONS.map((opt) => (
                      <option key={opt.url} value={opt.url}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full py-3 px-5 rounded-xl bg-[#079B76] hover:bg-[#068263] text-white text-sm font-semibold transition-colors disabled:opacity-60"
              >
                {busy
                  ? 'Saving Listing...'
                  : editingId
                  ? 'Update Parking Listing'
                  : 'Submit Listing for Admin Approval'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* INCOMING BOOKINGS */}
      {tab === 'bookings' && (
        <div className="space-y-3">
          {bookings.length === 0 ? (
            <div className="p-10 rounded-2xl border border-[#DFECE7] bg-white text-center text-xs text-[#4B636E]">
              Incoming driver reservations for your parking spaces will appear here.
            </div>
          ) : (
            bookings.map((b) => (
              <div
                key={b.id}
                className="p-5 rounded-2xl border border-[#DFECE7] bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <p className="text-xs font-mono text-[#079B76] font-semibold">
                    {b.bookingCode} · {b.status.toUpperCase()}
                  </p>
                  <h3 className="font-display text-base font-bold text-[#102D3A]">
                    {b.customerName} · {b.vehicleType} ({b.vehicleNumber})
                  </h3>
                  <p className="text-xs text-[#4B636E]">
                    {b.listingTitle} · {b.date} · {b.startTime}–{b.endTime} · ₹{b.baseAmount} base
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  {b.status === 'confirmed' && (
                    <button
                      type="button"
                      onClick={() => {
                        void ownerUpdateBookingStatus(b.id, 'active');
                        void fetch(`/api/supabase/bookings/${encodeURIComponent(b.bookingCode)}`, {
                          method: 'PATCH',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ status: 'active' }),
                        }).catch(() => undefined);
                      }}
                      className="px-3.5 py-2 rounded-xl bg-[#079B76] text-white text-xs font-semibold"
                    >
                      Check-In Vehicle
                    </button>
                  )}
                  {b.status === 'active' && (
                    <button
                      type="button"
                      onClick={() => {
                        void ownerUpdateBookingStatus(b.id, 'completed');
                        void fetch(`/api/supabase/bookings/${encodeURIComponent(b.bookingCode)}`, {
                          method: 'PATCH',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ status: 'completed' }),
                        }).catch(() => undefined);
                      }}
                      className="px-3.5 py-2 rounded-xl bg-[#102D3A] text-white text-xs font-semibold"
                    >
                      Mark Completed
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* OWNER KYC VERIFICATION */}
      {tab === 'kyc' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleKycSubmit}
            className="lg:col-span-6 p-6 rounded-2xl border border-[#DFECE7] bg-white space-y-4"
          >
            <h2 className="font-display text-lg font-bold text-[#102D3A]">
              Identity & Property Ownership Verification
            </h2>
            <p className="text-xs text-[#4B636E]">
              Required before listings go live in Bengaluru. Verified documents are reviewed by PARKMATE Admin.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#395561] mb-1">Full Legal Name</label>
                <input
                  type="text"
                  required
                  value={kycName}
                  onChange={(e) => setKycName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#CFE3DC] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#395561] mb-1">Account Type</label>
                <select
                  value={accountType}
                  onChange={(e) => setAccountType(e.target.value as AccountType)}
                  className="w-full px-3 py-2 rounded-xl border border-[#CFE3DC] bg-white text-sm"
                >
                  <option value="individual">Individual Owner</option>
                  <option value="business">Business / Commercial</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#395561] mb-1">Government ID Type</label>
                <input
                  type="text"
                  required
                  value={idType}
                  onChange={(e) => setIdType(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#CFE3DC] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#395561] mb-1">ID Last 4 Digits</label>
                <input
                  type="text"
                  required
                  minLength={4}
                  maxLength={8}
                  value={idLast4}
                  onChange={(e) => setIdLast4(e.target.value)}
                  placeholder="e.g. 4829"
                  className="w-full px-3 py-2 rounded-xl border border-[#CFE3DC] text-sm font-mono"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#395561] mb-1">Ownership Document Type</label>
              <input
                type="text"
                required
                value={propertyDocTitle}
                onChange={(e) => setPropertyDocTitle(e.target.value)}
                placeholder="BBMP Khata / Sale Deed / RWA Society Approval"
                className="w-full px-3 py-2 rounded-xl border border-[#CFE3DC] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#395561] mb-1">Document Reference & Notes</label>
              <textarea
                rows={3}
                required
                value={docSummary}
                onChange={(e) => setDocSummary(e.target.value)}
                placeholder="Enter Khata number, society block, or commercial lease authorization details..."
                className="w-full px-3 py-2 rounded-xl border border-[#CFE3DC] text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 px-4 rounded-xl bg-[#079B76] text-white text-sm font-semibold"
            >
              Submit Verification Packet
            </button>
          </form>

          <div className="lg:col-span-6 space-y-3">
            <h2 className="font-display text-lg font-bold text-[#102D3A]">Submitted Verifications</h2>
            {verifications.length === 0 ? (
              <div className="p-8 rounded-2xl border border-[#DFECE7] bg-white text-center text-xs text-[#4B636E]">
                No KYC packets submitted yet.
              </div>
            ) : (
              verifications.map((v) => (
                <div key={v.id} className="p-4 rounded-xl border border-[#DFECE7] bg-white space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#102D3A]">
                      {v.propertyDocTitle} ({v.accountType})
                    </span>
                    <span className="font-mono uppercase font-semibold text-[#079B76]">{v.status}</span>
                  </div>
                  <p className="text-xs text-[#4B636E]">
                    {v.idType} ending {v.idNumberLast4} · {v.documentSummary}
                  </p>
                  {v.adminRemark && (
                    <p className="text-xs text-[#102D3A] pt-1 border-t border-[#EEF6F3]">
                      Admin remark: {v.adminRemark}
                    </p>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* OWNER NOTIFICATIONS */}
      {tab === 'notifications' && (
        <div className="space-y-2.5">
          {notifications.length === 0 ? (
            <div className="p-10 rounded-2xl border border-[#DFECE7] bg-white text-center text-xs text-[#4B636E]">
              No notifications yet.
            </div>
          ) : (
            notifications.map((n) => (
              <div
                key={n.id}
                className={`p-4 rounded-xl border flex items-start justify-between gap-4 ${
                  n.read ? 'bg-white border-[#E2EEE9]' : 'bg-[#F2FBF8] border-[#B7EBDC]'
                }`}
              >
                <div>
                  <p className="text-sm font-semibold text-[#102D3A]">{n.title}</p>
                  <p className="text-xs text-[#4B636E] mt-0.5">{n.message}</p>
                </div>
                {!n.read && (
                  <button
                    type="button"
                    onClick={() => void markNotificationRead(n.id)}
                    className="text-xs font-semibold text-[#079B76] hover:underline shrink-0"
                  >
                    Mark read
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
