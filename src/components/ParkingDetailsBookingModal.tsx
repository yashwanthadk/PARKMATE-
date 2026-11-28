import React, { useState, useEffect } from 'react';
import {
  X,
  MapPin,
  ShieldCheck,
  Clock,
  Star,
  Heart,
  Navigation,
  CreditCard,
  Smartphone,
  Building2,
  CheckCircle2,
  AlertCircle,
  QrCode,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { ResilientImage } from './BrandLogo';
import {
  checkSlotAvailability,
  computeBookingPrice,
  createConfirmedBookingAtomic,
  haversineKm,
} from '../lib/store';
import type {
  ParkingListing,
  Review,
  UserProfile,
  UserPrivateInfo,
  PlatformSettings,
  RateType,
  SingleVehicleType,
  Booking,
} from '../types/parkmate';

interface Props {
  listing: ParkingListing | null;
  onClose: () => void;
  user: UserProfile | null;
  privateInfo: UserPrivateInfo | null;
  reviews: Review[];
  isFavorite: boolean;
  onToggleFavorite: (listingId: string) => void;
  referencePoint: { lat: number; lng: number; label: string };
  settings: PlatformSettings;
  razorpaySandboxMode: boolean;
  onRequireAuth: () => void;
  onShowDirections: (listing: ParkingListing) => void;
  onBookingComplete: (booking: Booking) => void;
}

type Step = 'details' | 'book' | 'payment' | 'confirmed';

export function ParkingDetailsBookingModal({
  listing,
  onClose,
  user,
  privateInfo,
  reviews,
  isFavorite,
  onToggleFavorite,
  referencePoint,
  settings,
  razorpaySandboxMode,
  onRequireAuth,
  onShowDirections,
  onBookingComplete,
}: Props) {
  const [step, setStep] = useState<Step>('details');
  const [activePhotoIdx, setActivePhotoIdx] = useState(0);
  const [rateType, setRateType] = useState<RateType>('hourly');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [startTime, setStartTime] = useState('10:00');
  const [endTime, setEndTime] = useState('13:00');
  const [vehicleType, setVehicleType] = useState<SingleVehicleType>('Car');
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'UPI' | 'Card' | 'NetBanking'>('UPI');
  const [upiId, setUpiId] = useState('driver@okhdfcbank');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [confirmedBooking, setConfirmedBooking] = useState<Booking | null>(null);
  const [slotStatus, setSlotStatus] = useState<{ checked: boolean; available: boolean; count: number }>({
    checked: false,
    available: true,
    count: 0,
  });

  useEffect(() => {
    if (listing) {
      setStep('details');
      setActivePhotoIdx(0);
      setError('');
      setConfirmedBooking(null);
      setVehicleType(listing.vehicleTypes === 'Bike' ? 'Bike' : 'Car');
      setVehicleNumber(privateInfo?.vehicleNumber || 'KA-01-MJ-4821');
    }
  }, [listing, privateInfo?.vehicleNumber]);

  if (!listing) return null;

  const listingReviews = reviews.filter((r) => r.listingId === listing.id);
  const distanceKm = haversineKm(referencePoint.lat, referencePoint.lng, listing.lat, listing.lng);
  const isAvailableNow = listing.status === 'approved' && listing.availableSlots > 0;
  const pricing = computeBookingPrice({
    listing,
    rateType,
    date,
    startTime,
    endTime,
    commissionPercent: settings.commissionPercent,
    gstPercent: settings.gstPercent,
  });

  const handleProceedToBooking = () => {
    if (!user) {
      onRequireAuth();
      return;
    }
    setError('');
    setStep('book');
  };

  const handleCheckAndProceedPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (rateType === 'hourly' && startTime >= endTime) {
      setError('End time must be after start time.');
      return;
    }
    if (vehicleNumber.trim().length < 4) {
      setError('Please enter a valid vehicle registration number.');
      return;
    }

    setBusy(true);
    try {
      const check = await checkSlotAvailability({
        listingId: listing.id,
        capacity: listing.capacity,
        date,
        startTime,
        endTime,
      });
      setSlotStatus({ checked: true, available: check.available, count: check.overlappingCount });
      if (!check.available) {
        setError('All bays at this space are already booked for that time window. Please pick another time.');
        return;
      }
      setStep('payment');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to verify slot availability.');
    } finally {
      setBusy(false);
    }
  };

  const handleExecutePayment = async (simulateFailure: boolean) => {
    if (!user) {
      onRequireAuth();
      return;
    }
    setBusy(true);
    setError('');

    try {
      const tempCode = `PM-BLR-${Math.floor(100000 + Math.random() * 900000)}`;
      const orderRes = await fetch('/api/payments/create-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amountInr: pricing.totalAmount,
          bookingCode: tempCode,
          listingId: listing.id,
        }),
      });
      const orderData = (await orderRes.json()) as {
        orderId?: string;
        mode?: string;
        error?: string;
      };
      if (!orderRes.ok || !orderData.orderId) {
        throw new Error(orderData.error || 'Could not initiate Razorpay test order.');
      }

      const verifyRes = await fetch('/api/payments/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId: orderData.orderId,
          method: paymentMethod,
          amountInr: pricing.totalAmount,
          simulateFailure,
          mode: orderData.mode,
        }),
      });
      const verifyData = (await verifyRes.json()) as {
        verified?: boolean;
        paymentId?: string;
        error?: string;
      };
      if (!verifyRes.ok || !verifyData.verified || !verifyData.paymentId) {
        throw new Error(verifyData.error || 'Payment verification failed in test mode.');
      }

      const booking = await createConfirmedBookingAtomic({
        listing,
        customerId: user.uid,
        customerName: user.displayName,
        customerPhone: privateInfo?.phone || '',
        vehicleType,
        vehicleNumber,
        date,
        startTime,
        endTime,
        durationHours: pricing.durationHours,
        rateType,
        baseAmount: pricing.baseAmount,
        platformFee: pricing.platformFee,
        totalAmount: pricing.totalAmount,
        paymentMethod,
        paymentId: verifyData.paymentId,
        razorpayOrderId: orderData.orderId,
        commissionPercent: settings.commissionPercent,
      });

      // Mirror reservation to external Supabase backend when configured
      try {
        await fetch('/api/supabase/bookings', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(booking),
        });
      } catch {
        // Non-blocking sync: Firestore confirmation remains authoritative
      }

      setConfirmedBooking(booking);
      setStep('confirmed');
      onBookingComplete(booking);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Payment failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#102D3A]/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5">
      <div className="bg-white border border-[#D9EAE4] rounded-2xl max-w-3xl w-full max-h-[92vh] overflow-y-auto shadow-[0_24px_64px_rgba(16,45,58,0.2)]">
        {/* Header */}
        <div className="sticky top-0 z-10 bg-white/95 backdrop-blur-sm px-6 py-4 border-b border-[#E8F2EE] flex items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs text-[#4B636E]">
              {listing.area} · {listing.propertyType} · {listing.isDemo ? 'Demo listing' : 'Verified Host'}
            </p>
            <h2 className="font-display text-lg font-bold text-[#102D3A] truncate">{listing.title}</h2>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onToggleFavorite(listing.id)}
              aria-label={isFavorite ? 'Remove from favourites' : 'Save to favourites'}
              className={`w-9 h-9 rounded-xl border flex items-center justify-center transition-colors ${
                isFavorite
                  ? 'border-rose-200 bg-rose-50 text-rose-600'
                  : 'border-[#D9EAE4] text-[#4B636E] hover:text-[#102D3A]'
              }`}
            >
              <Heart className={`w-4 h-4 ${isFavorite ? 'fill-current' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close parking details"
              className="w-9 h-9 rounded-xl border border-[#D9EAE4] flex items-center justify-center text-[#4B636E] hover:bg-[#F2FBF8]"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="p-6 space-y-6">
          {error && (
            <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* STEP 1: DETAILS */}
          {step === 'details' && (
            <>
              <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
                <div className="md:col-span-3 space-y-2">
                  <div className="aspect-[4/3] rounded-xl overflow-hidden border border-[#E2EEE9]">
                    <ResilientImage
                      src={listing.photos[activePhotoIdx] || listing.entrancePhoto}
                      alt={listing.title}
                      className="w-full h-full object-cover"
                      fallbackLabel={listing.title}
                    />
                  </div>
                  {listing.photos.length > 1 && (
                    <div className="flex gap-2">
                      {listing.photos.map((photo, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setActivePhotoIdx(idx)}
                          className={`w-16 h-12 rounded-lg overflow-hidden border-2 ${
                            activePhotoIdx === idx ? 'border-[#079B76]' : 'border-transparent opacity-70'
                          }`}
                        >
                          <ResilientImage src={photo} alt="" className="w-full h-full object-cover" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="md:col-span-2 flex flex-col justify-between bg-[#F7FCFA] border border-[#D9EAE4] rounded-xl p-4 space-y-4">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-[#4B636E]">Status</span>
                      <span
                        className={`text-xs font-semibold ${
                          isAvailableNow ? 'text-[#079B76]' : 'text-slate-600'
                        }`}
                      >
                        {isAvailableNow ? `${listing.availableSlots} of ${listing.capacity} bays open` : 'Currently Full'}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[#E2EEE9]">
                      <div>
                        <p className="text-[11px] text-[#4B636E]">Hourly</p>
                        <p className="font-mono text-sm font-bold text-[#102D3A] tabular-nums">₹{listing.hourlyRate}</p>
                      </div>
                      <div>
                        <p className="text-[11px] text-[#4B636E]">Daily</p>
                        <p className="font-mono text-sm font-bold text-[#102D3A] tabular-nums">₹{listing.dailyRate}</p>
                      </div>
                      <div>
                        <p className="text-[11px] text-[#4B636E]">Monthly</p>
                        <p className="font-mono text-sm font-bold text-[#102D3A] tabular-nums">₹{listing.monthlyRate}</p>
                      </div>
                    </div>

                    <div className="text-xs text-[#395561] space-y-1.5 pt-2 border-t border-[#E2EEE9]">
                      <p className="flex items-start gap-2">
                        <MapPin className="w-4 h-4 text-[#079B76] shrink-0 mt-0.5" />
                        <span>{listing.address}</span>
                      </p>
                      <p className="flex items-center gap-2 font-mono tabular-nums">
                        <Navigation className="w-4 h-4 text-[#079B76] shrink-0" />
                        <span>{distanceKm} km from {referencePoint.label}</span>
                      </p>
                      <p className="flex items-center gap-2">
                        <Clock className="w-4 h-4 text-[#079B76] shrink-0" />
                        <span>
                          {listing.openTime} – {listing.closeTime} · {listing.availableDays.join(', ')}
                        </span>
                      </p>
                      <p className="flex items-center gap-2">
                        <ShieldCheck className="w-4 h-4 text-[#079B76] shrink-0" />
                        <span>Host: {listing.ownerName} · {listing.vehicleTypes}</span>
                      </p>
                    </div>
                  </div>

                  <div className="space-y-2 pt-2">
                    <button
                      type="button"
                      disabled={!isAvailableNow}
                      onClick={handleProceedToBooking}
                      className="w-full py-2.5 px-4 rounded-xl bg-[#079B76] hover:bg-[#068263] text-white text-sm font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {isAvailableNow ? 'Reserve This Space' : 'No Slots Available'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onShowDirections(listing);
                        onClose();
                      }}
                      className="w-full py-2 px-4 rounded-xl border border-[#CFE3DC] bg-white hover:bg-[#F2FBF8] text-[#102D3A] text-xs font-semibold flex items-center justify-center gap-1.5"
                    >
                      <Navigation className="w-3.5 h-3.5 text-[#079B76]" />
                      Show Driving Route on Map
                    </button>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2 border-t border-[#E8F2EE]">
                <div>
                  <h3 className="text-sm font-semibold text-[#102D3A] mb-2">Security & Access Features</h3>
                  <p className="text-xs text-[#4B636E] leading-relaxed">
                    {listing.securityFeatures.join(' · ')}
                  </p>
                  <p className="text-xs text-[#4B636E] mt-2">
                    Weekend pricing multiplier: <span className="font-mono font-semibold text-[#102D3A]">{listing.weekendMultiplier}x</span> on Sat & Sun.
                  </p>
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-[#102D3A] mb-2 flex items-center gap-1.5">
                    <Star className="w-4 h-4 text-amber-500 fill-amber-500" />
                    <span className="font-mono tabular-nums">{listing.ratingAvg.toFixed(1)}</span>
                    <span className="text-xs font-normal text-[#4B636E]">
                      ({listingReviews.length || listing.reviewCount} reviews)
                    </span>
                  </h3>
                  {listingReviews.length === 0 ? (
                    <p className="text-xs text-[#4B636E]">Verified parking bay ready for your first review after checkout.</p>
                  ) : (
                    <div className="space-y-2.5">
                      {listingReviews.slice(0, 3).map((rev) => (
                        <div key={rev.id} className="text-xs border-b border-[#EEF6F3] pb-2">
                          <p className="font-medium text-[#102D3A]">
                            {rev.customerName} · <span className="font-mono text-amber-600">{rev.rating}/5</span>
                          </p>
                          <p className="text-[#4B636E] mt-0.5">{rev.comment}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </>
          )}

          {/* STEP 2: SELECT DATE, TIME & SUMMARY */}
          {step === 'book' && (
            <form onSubmit={handleCheckAndProceedPayment} className="space-y-5">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-bold text-[#102D3A]">Configure Your Reservation</h3>
                <button
                  type="button"
                  onClick={() => setStep('details')}
                  className="text-xs font-medium text-[#079B76] hover:underline"
                >
                  Back to details
                </button>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#395561] mb-1.5">Pricing Plan</label>
                <div className="grid grid-cols-3 gap-2 p-1 bg-[#F2FBF8] rounded-xl border border-[#D9EAE4]">
                  {(['hourly', 'daily', 'monthly'] as RateType[]).map((rt) => (
                    <button
                      key={rt}
                      type="button"
                      onClick={() => setRateType(rt)}
                      className={`py-2 px-3 rounded-lg text-xs font-semibold capitalize transition-colors ${
                        rateType === rt ? 'bg-white text-[#102D3A] shadow-xs' : 'text-[#4B636E]'
                      }`}
                    >
                      {rt} (₹{rt === 'hourly' ? listing.hourlyRate : rt === 'daily' ? listing.dailyRate : listing.monthlyRate})
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#395561] mb-1">Arrival Date</label>
                  <input
                    type="date"
                    required
                    min={new Date().toISOString().slice(0, 10)}
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#CFE3DC] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#395561] mb-1">Start Time</label>
                  <input
                    type="time"
                    required
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#CFE3DC] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#395561] mb-1">End Time</label>
                  <input
                    type="time"
                    required
                    disabled={rateType !== 'hourly'}
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#CFE3DC] text-sm disabled:bg-[#F7FCFA]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#395561] mb-1">Vehicle Type</label>
                  <select
                    value={vehicleType}
                    onChange={(e) => setVehicleType(e.target.value as SingleVehicleType)}
                    className="w-full px-3 py-2 rounded-xl border border-[#CFE3DC] text-sm bg-white"
                  >
                    {(listing.vehicleTypes === 'Car' || listing.vehicleTypes === 'Both') && (
                      <option value="Car">Car</option>
                    )}
                    {(listing.vehicleTypes === 'Bike' || listing.vehicleTypes === 'Both') && (
                      <option value="Bike">Two-Wheeler</option>
                    )}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#395561] mb-1">Vehicle Registration Plate</label>
                  <input
                    type="text"
                    required
                    value={vehicleNumber}
                    onChange={(e) => setVehicleNumber(e.target.value)}
                    placeholder="KA-01-MJ-4821"
                    className="w-full px-3 py-2 rounded-xl border border-[#CFE3DC] text-sm font-mono uppercase"
                  />
                </div>
              </div>

              <div className="p-4 rounded-xl bg-[#F7FCFA] border border-[#D9EAE4] space-y-2 text-xs">
                <div className="flex justify-between text-[#395561]">
                  <span>
                    Parking Fare ({rateType === 'hourly' ? `${pricing.durationHours} hrs` : rateType}
                    {pricing.isWeekendApplied ? ' · Weekend rate' : ''})
                  </span>
                  <span className="font-mono tabular-nums">₹{pricing.baseAmount}</span>
                </div>
                <div className="flex justify-between text-[#395561]">
                  <span>Platform Fee & GST ({settings.commissionPercent}% + {settings.gstPercent}% GST)</span>
                  <span className="font-mono tabular-nums">₹{pricing.platformFee}</span>
                </div>
                <div className="flex justify-between pt-2 border-t border-[#D9EAE4] text-sm font-bold text-[#102D3A]">
                  <span>Total Payable</span>
                  <span className="font-mono tabular-nums text-[#079B76]">₹{pricing.totalAmount}</span>
                </div>
                <p className="text-[11px] text-[#4B636E]">
                  Free cancellation up to {settings.cancellationWindowHours} hours before arrival time.
                </p>
              </div>

              {slotStatus.checked && slotStatus.available && (
                <p className="text-xs text-[#079B76]">Slot window verified open.</p>
              )}

              <button
                type="submit"
                disabled={busy}
                className="w-full py-3 px-5 rounded-xl bg-[#079B76] hover:bg-[#068263] text-white text-sm font-semibold transition-colors disabled:opacity-60"
              >
                {busy ? 'Checking Bay Availability...' : `Proceed to Razorpay Test Checkout (₹${pricing.totalAmount})`}
              </button>
            </form>
          )}

          {/* STEP 3: RAZORPAY TEST MODE CHECKOUT */}
          {step === 'payment' && (
            <div className="space-y-5">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-display text-base font-bold text-[#102D3A]">Razorpay Test Mode Checkout</h3>
                  <p className="text-xs text-[#4B636E]">
                    {razorpaySandboxMode
                      ? 'Demo Test Sandbox active (no real money charged; card numbers never stored).'
                      : 'Razorpay Test API Mode active (no real money charged; card numbers never stored).'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setStep('book')}
                  className="text-xs font-medium text-[#079B76] hover:underline"
                >
                  Edit slot
                </button>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: 'UPI' as const, label: 'UPI / QR', icon: Smartphone },
                  { id: 'Card' as const, label: 'Test Card', icon: CreditCard },
                  { id: 'NetBanking' as const, label: 'NetBanking', icon: Building2 },
                ].map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setPaymentMethod(m.id)}
                    className={`p-3 rounded-xl border text-left transition-colors ${
                      paymentMethod === m.id
                        ? 'border-[#079B76] bg-[#ECFDF8] text-[#102D3A]'
                        : 'border-[#D9EAE4] text-[#4B636E]'
                    }`}
                  >
                    <m.icon className="w-4 h-4 text-[#079B76] mb-1" />
                    <span className="text-xs font-semibold block">{m.label}</span>
                  </button>
                ))}
              </div>

              {paymentMethod === 'UPI' && (
                <div className="p-4 rounded-xl bg-[#F7FCFA] border border-[#D9EAE4] space-y-2">
                  <label className="block text-xs font-medium text-[#395561]">UPI ID (Test Mode)</label>
                  <input
                    type="text"
                    value={upiId}
                    onChange={(e) => setUpiId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#CFE3DC] bg-white text-sm font-mono"
                  />
                </div>
              )}

              {paymentMethod === 'Card' && (
                <div className="p-4 rounded-xl bg-[#F7FCFA] border border-[#D9EAE4] text-xs text-[#395561] space-y-1">
                  <p className="font-semibold text-[#102D3A]">Tokenized Test Card Selected</p>
                  <p>Using Razorpay test card token (ending 1111). PARKMATE never collects or persists raw card PAN/CVV data.</p>
                </div>
              )}

              {paymentMethod === 'NetBanking' && (
                <div className="p-4 rounded-xl bg-[#F7FCFA] border border-[#D9EAE4] text-xs text-[#395561]">
                  Simulated Razorpay Test NetBanking (HDFC / ICICI / SBI Sandbox).
                </div>
              )}

              <div className="flex flex-col sm:flex-row gap-3 pt-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleExecutePayment(false)}
                  className="flex-1 py-3 px-5 rounded-xl bg-[#079B76] hover:bg-[#068263] text-white text-sm font-semibold transition-colors disabled:opacity-60"
                >
                  {busy ? 'Verifying on Server...' : `Complete Test Payment · ₹${pricing.totalAmount}`}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleExecutePayment(true)}
                  className="py-3 px-4 rounded-xl border border-red-200 text-red-700 hover:bg-red-50 text-xs font-semibold transition-colors"
                >
                  Simulate Payment Failure
                </button>
              </div>
            </div>
          )}

          {/* STEP 4: BOOKING CONFIRMED WITH QR PASS */}
          {step === 'confirmed' && confirmedBooking && (
            <div className="space-y-5">
              <div className="p-4 rounded-xl bg-[#ECFDF8] border border-[#B7EBDC] flex items-center gap-3">
                <CheckCircle2 className="w-6 h-6 text-[#079B76] shrink-0" />
                <div>
                  <h3 className="font-display text-base font-bold text-[#102D3A]">
                    Booking Confirmed · {confirmedBooking.bookingCode}
                  </h3>
                  <p className="text-xs text-[#066B52]">
                    Payment verified via {confirmedBooking.paymentMethod} (Test Mode) · ID: {confirmedBooking.paymentId}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 items-center bg-[#F7FCFA] border border-[#D9EAE4] rounded-2xl p-5">
                <div className="flex flex-col items-center justify-center bg-white p-4 rounded-xl border border-[#E2EEE9]">
                  <QRCodeSVG value={confirmedBooking.qrPayload} size={152} fgColor="#102D3A" />
                  <p className="mt-2.5 text-xs font-mono font-semibold text-[#102D3A] flex items-center gap-1.5">
                    <QrCode className="w-3.5 h-3.5 text-[#079B76]" />
                    {confirmedBooking.bookingCode}
                  </p>
                </div>

                <div className="space-y-2.5 text-xs text-[#395561]">
                  <div>
                    <span className="text-[#4B636E] block">Parking Space</span>
                    <span className="font-semibold text-sm text-[#102D3A]">{confirmedBooking.listingTitle}</span>
                  </div>
                  <div>
                    <span className="text-[#4B636E] block">Address</span>
                    <span>{confirmedBooking.listingAddress}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <div>
                      <span className="text-[#4B636E] block">Date & Window</span>
                      <span className="font-mono font-semibold text-[#102D3A]">
                        {confirmedBooking.date} · {confirmedBooking.startTime}–{confirmedBooking.endTime}
                      </span>
                    </div>
                    <div>
                      <span className="text-[#4B636E] block">Vehicle</span>
                      <span className="font-mono font-semibold text-[#102D3A]">
                        {confirmedBooking.vehicleType} · {confirmedBooking.vehicleNumber}
                      </span>
                    </div>
                  </div>
                  <div className="pt-1">
                    <span className="text-[#4B636E] block">Amount Paid</span>
                    <span className="font-mono text-sm font-bold text-[#079B76]">
                      ₹{confirmedBooking.totalAmount} (Paid · Test Mode)
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap justify-end gap-3">
                <button
                  type="button"
                  onClick={() => {
                    onShowDirections(listing);
                    onClose();
                  }}
                  className="px-4 py-2.5 rounded-xl border border-[#CFE3DC] text-xs font-semibold text-[#102D3A] hover:bg-[#F2FBF8]"
                >
                  Navigate on Map
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-5 py-2.5 rounded-xl bg-[#102D3A] text-white text-xs font-semibold hover:bg-[#0B202A]"
                >
                  Done
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
