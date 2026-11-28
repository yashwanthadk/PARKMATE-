import React, { useState, useEffect } from 'react';
import {
  QrCode,
  Calendar,
  CreditCard,
  Heart,
  Bell,
  MessageSquareWarning,
  Star,
  User,
  Navigation,
  X,
  CheckCircle2,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import {
  subscribeCustomerBookings,
  subscribeUserPayments,
  subscribeNotifications,
  subscribeUserComplaints,
  cancelBookingAtomic,
  markNotificationRead,
  submitReview,
  submitComplaint,
} from '../lib/store';
import type {
  UserProfile,
  UserPrivateInfo,
  ParkingListing,
  Booking,
  PaymentRecord,
  NotificationItem,
  Complaint,
  PlatformSettings,
} from '../types/parkmate';

interface DriverDashboardProps {
  user: UserProfile | null;
  privateInfo: UserPrivateInfo | null;
  listings: ParkingListing[];
  favoriteIds: Set<string>;
  settings: PlatformSettings;
  onRequireAuth: () => void;
  onOpenListing: (listing: ParkingListing) => void;
  onToggleFavorite: (listingId: string) => void;
  onShowDirections: (listing: ParkingListing) => void;
  onOpenProfileModal: () => void;
}

type DriverTab = 'upcoming' | 'history' | 'payments' | 'favorites' | 'notifications' | 'support';

export function DriverDashboard({
  user,
  privateInfo,
  listings,
  favoriteIds,
  settings,
  onRequireAuth,
  onOpenListing,
  onToggleFavorite,
  onShowDirections,
  onOpenProfileModal,
}: DriverDashboardProps) {
  const [tab, setTab] = useState<DriverTab>('upcoming');
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [qrModalBooking, setQrModalBooking] = useState<Booking | null>(null);
  const [reviewTarget, setReviewTarget] = useState<Booking | null>(null);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [ticketBookingId, setTicketBookingId] = useState('');
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketDesc, setTicketDesc] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (!user) return;
    const u1 = subscribeCustomerBookings(user.uid, setBookings);
    const u2 = subscribeUserPayments('customerId', user.uid, setPayments);
    const u3 = subscribeNotifications(user.uid, setNotifications);
    const u4 = subscribeUserComplaints(user.uid, setComplaints);
    return () => {
      u1();
      u2();
      u3();
      u4();
    };
  }, [user]);

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
        <div className="p-8 rounded-2xl border border-[#D9EAE4] bg-[#F7FCFA] space-y-4">
          <h1 className="font-display text-2xl font-bold text-[#102D3A]">Driver Dashboard</h1>
          <p className="text-sm text-[#4B636E]">
            Sign in with Google to view your reserved Bengaluru parking passes, QR entry codes, payments, and saved spaces.
          </p>
          <button
            type="button"
            onClick={onRequireAuth}
            className="px-6 py-3 rounded-xl bg-[#079B76] hover:bg-[#068263] text-white text-sm font-semibold"
          >
            Sign In to Continue
          </button>
        </div>
      </div>
    );
  }

  const upcomingBookings = bookings.filter((b) => b.status === 'confirmed' || b.status === 'active');
  const historyBookings = bookings.filter((b) => b.status === 'completed' || b.status === 'cancelled');
  const favoriteListings = listings.filter((l) => favoriteIds.has(l.id));
  const unreadCount = notifications.filter((n) => !n.read).length;

  const handleCancelBooking = async (booking: Booking) => {
    setFeedback(null);
    try {
      const payment = payments.find((p) => p.bookingId === booking.id);
      if (booking.paymentId) {
        await fetch('/api/payments/refund', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ paymentId: booking.paymentId, amountInr: booking.totalAmount }),
        });
      }
      await cancelBookingAtomic(booking, 'Cancelled by driver within policy window', payment?.id);
      try {
        await fetch(`/api/supabase/bookings/${encodeURIComponent(booking.bookingCode)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            status: 'cancelled',
            paymentStatus: booking.paymentStatus === 'paid' ? 'refunded' : booking.paymentStatus,
            cancellationReason: 'Cancelled by driver within policy window',
          }),
        });
      } catch {
        // Non-blocking sync
      }
      setFeedback({ type: 'ok', text: `Booking ${booking.bookingCode} cancelled and test refund initiated.` });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Unable to cancel booking.' });
    }
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewTarget) return;
    setFeedback(null);
    try {
      await submitReview({
        listingId: reviewTarget.listingId,
        bookingId: reviewTarget.id,
        customerId: user.uid,
        customerName: user.displayName,
        rating,
        comment,
      });
      setFeedback({ type: 'ok', text: 'Review published. Thank you for helping Bengaluru drivers!' });
      setReviewTarget(null);
      setComment('');
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Failed to submit review.' });
    }
  };

  const handleSupportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await submitComplaint({
        userId: user.uid,
        userName: user.displayName,
        bookingId: ticketBookingId,
        listingId: '',
        subject: ticketSubject,
        description: ticketDesc,
      });
      setTicketSubject('');
      setTicketDesc('');
      setTicketBookingId('');
      setFeedback({ type: 'ok', text: 'Support ticket submitted. Our Bengaluru team will review it shortly.' });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Failed to submit ticket.' });
    }
  };

  return (
    <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Header Summary */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[#F7FCFA] border border-[#D9EAE4] rounded-2xl p-6">
        <div>
          <p className="text-xs font-semibold text-[#079B76]">Driver Workspace</p>
          <h1 className="font-display text-2xl font-bold text-[#102D3A]">Welcome, {user.displayName}</h1>
          <p className="text-xs text-[#4B636E] mt-1">
            {privateInfo?.email} · Vehicle: {privateInfo?.vehicleType || 'Car'}{' '}
            {privateInfo?.vehicleNumber ? `(${privateInfo.vehicleNumber})` : '(Plate not set)'}
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenProfileModal}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[#CFE3DC] bg-white hover:bg-[#F2FBF8] text-xs font-semibold text-[#102D3A] self-start sm:self-auto"
        >
          <User className="w-4 h-4 text-[#079B76]" />
          Manage Profile & Vehicle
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

      {/* Tabs */}
      <div className="flex flex-wrap gap-1.5 p-1 bg-[#F2FBF8] border border-[#D9EAE4] rounded-xl">
        {[
          { id: 'upcoming' as const, label: `Upcoming (${upcomingBookings.length})`, icon: Calendar },
          { id: 'history' as const, label: `History (${historyBookings.length})`, icon: QrCode },
          { id: 'payments' as const, label: `Payments (${payments.length})`, icon: CreditCard },
          { id: 'favorites' as const, label: `Favourites (${favoriteListings.length})`, icon: Heart },
          { id: 'notifications' as const, label: `Alerts (${unreadCount})`, icon: Bell },
          { id: 'support' as const, label: 'Support', icon: MessageSquareWarning },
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

      {/* UPCOMING BOOKINGS */}
      {tab === 'upcoming' && (
        <div className="space-y-3">
          {upcomingBookings.length === 0 ? (
            <div className="p-10 rounded-2xl border border-[#DFECE7] bg-white text-center space-y-2">
              <p className="text-sm font-semibold text-[#102D3A]">No upcoming reservations</p>
              <p className="text-xs text-[#4B636E]">
                Search Bengaluru corridors to book an hourly, daily, or monthly parking bay.
              </p>
            </div>
          ) : (
            upcomingBookings.map((b) => {
              const spot = listings.find((l) => l.id === b.listingId);
              return (
                <div
                  key={b.id}
                  className="p-5 rounded-2xl border border-[#DFECE7] bg-white flex flex-col md:flex-row md:items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <p className="text-xs font-mono text-[#079B76] font-semibold">
                      {b.bookingCode} · {b.status.toUpperCase()} · {b.paymentStatus.toUpperCase()}
                    </p>
                    <h3 className="font-display text-base font-bold text-[#102D3A]">{b.listingTitle}</h3>
                    <p className="text-xs text-[#4B636E]">{b.listingAddress}</p>
                    <p className="text-xs font-mono text-[#102D3A] pt-1 tabular-nums">
                      {b.date} · {b.startTime}–{b.endTime} · {b.vehicleType} ({b.vehicleNumber}) · ₹{b.totalAmount}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setQrModalBooking(b)}
                      className="px-3.5 py-2 rounded-xl bg-[#079B76] hover:bg-[#068263] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <QrCode className="w-3.5 h-3.5" />
                      Show QR Pass
                    </button>
                    {spot && (
                      <button
                        type="button"
                        onClick={() => onShowDirections(spot)}
                        className="px-3.5 py-2 rounded-xl border border-[#CFE3DC] text-[#102D3A] hover:bg-[#F2FBF8] text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <Navigation className="w-3.5 h-3.5 text-[#079B76]" />
                        Directions
                      </button>
                    )}
                    {b.status === 'confirmed' && (
                      <button
                        type="button"
                        onClick={() => void handleCancelBooking(b)}
                        className="px-3.5 py-2 rounded-xl border border-red-200 text-red-700 hover:bg-red-50 text-xs font-semibold"
                      >
                        Cancel ({settings.cancellationWindowHours}h policy)
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* HISTORY & CANCELLED */}
      {tab === 'history' && (
        <div className="space-y-3">
          {historyBookings.length === 0 ? (
            <div className="p-10 rounded-2xl border border-[#DFECE7] bg-white text-center text-xs text-[#4B636E]">
              Completed and cancelled bookings will appear here.
            </div>
          ) : (
            historyBookings.map((b) => (
              <div
                key={b.id}
                className="p-5 rounded-2xl border border-[#DFECE7] bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <p className="text-xs font-mono text-[#4B636E]">
                    {b.bookingCode} · {b.status} · {b.paymentStatus}
                  </p>
                  <h3 className="font-display text-base font-bold text-[#102D3A]">{b.listingTitle}</h3>
                  <p className="text-xs font-mono text-[#4B636E] tabular-nums">
                    {b.date} · {b.startTime}–{b.endTime} · ₹{b.totalAmount}
                  </p>
                </div>
                {b.status === 'completed' && (
                  <button
                    type="button"
                    onClick={() => setReviewTarget(b)}
                    className="px-4 py-2 rounded-xl bg-[#102D3A] text-white text-xs font-semibold inline-flex items-center gap-1.5 self-start sm:self-auto"
                  >
                    <Star className="w-3.5 h-3.5" />
                    Rate Parking Space
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* PAYMENT HISTORY */}
      {tab === 'payments' && (
        <div className="bg-white border border-[#DFECE7] rounded-2xl overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#E2EEE9] bg-[#F7FCFA] text-[#4B636E]">
                <th className="py-3 px-4 font-semibold">Booking</th>
                <th className="py-3 px-4 font-semibold">Payment ID</th>
                <th className="py-3 px-4 font-semibold">Method</th>
                <th className="py-3 px-4 font-semibold">Status</th>
                <th className="py-3 px-4 font-semibold text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF6F3]">
              {payments.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-[#4B636E]">
                    No transactions recorded yet.
                  </td>
                </tr>
              ) : (
                payments.map((p) => (
                  <tr key={p.id} className="hover:bg-[#F9FDFB]">
                    <td className="py-3 px-4 font-mono font-semibold text-[#102D3A]">{p.bookingCode}</td>
                    <td className="py-3 px-4 font-mono text-[#4B636E]">{p.razorpayPaymentId}</td>
                    <td className="py-3 px-4">{p.method} (Test)</td>
                    <td className="py-3 px-4 font-semibold capitalize">{p.status}</td>
                    <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums">₹{p.amount}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* FAVOURITES */}
      {tab === 'favorites' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {favoriteListings.length === 0 ? (
            <div className="md:col-span-3 p-10 rounded-2xl border border-[#DFECE7] bg-white text-center text-xs text-[#4B636E]">
              Tap the heart icon on any Bengaluru parking listing to save it here.
            </div>
          ) : (
            favoriteListings.map((spot) => (
              <div key={spot.id} className="p-5 rounded-2xl border border-[#DFECE7] bg-white space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs text-[#4B636E]">{spot.area} · {spot.vehicleTypes}</p>
                    <h3 className="font-display text-base font-bold text-[#102D3A]">{spot.title}</h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => onToggleFavorite(spot.id)}
                    className="text-rose-600"
                    aria-label="Remove favourite"
                  >
                    <Heart className="w-4 h-4 fill-current" />
                  </button>
                </div>
                <p className="text-xs text-[#4B636E] line-clamp-2">{spot.address}</p>
                <div className="flex items-center justify-between pt-2 border-t border-[#EEF6F3]">
                  <span className="font-mono text-sm font-bold text-[#079B76] tabular-nums">₹{spot.hourlyRate}/hr</span>
                  <button
                    type="button"
                    onClick={() => onOpenListing(spot)}
                    className="px-3.5 py-1.5 rounded-xl bg-[#102D3A] text-white text-xs font-semibold"
                  >
                    Book Now
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* NOTIFICATIONS */}
      {tab === 'notifications' && (
        <div className="space-y-2.5">
          {notifications.length === 0 ? (
            <div className="p-10 rounded-2xl border border-[#DFECE7] bg-white text-center text-xs text-[#4B636E]">
              You are all caught up.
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

      {/* SUPPORT & COMPLAINTS */}
      {tab === 'support' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleSupportSubmit}
            className="lg:col-span-5 p-6 rounded-2xl border border-[#D9EAE4] bg-[#F7FCFA] space-y-3"
          >
            <h2 className="font-display text-lg font-bold text-[#102D3A]">Raise a Support Ticket</h2>
            <p className="text-xs text-[#4B636E]">
              Report gate access issues, billing questions, or request a refund review.
            </p>
            <div>
              <label className="block text-xs font-medium text-[#395561] mb-1">Related Booking (Optional)</label>
              <select
                value={ticketBookingId}
                onChange={(e) => setTicketBookingId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#CFE3DC] bg-white text-sm"
              >
                <option value="">General Inquiry</option>
                {bookings.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.bookingCode} — {b.listingTitle}
                  </option>
                ))}
              </select>
            </div>
            <input
              type="text"
              required
              value={ticketSubject}
              onChange={(e) => setTicketSubject(e.target.value)}
              placeholder="Subject"
              className="w-full px-3 py-2 rounded-xl border border-[#CFE3DC] bg-white text-sm"
            />
            <textarea
              rows={4}
              required
              value={ticketDesc}
              onChange={(e) => setTicketDesc(e.target.value)}
              placeholder="Describe the issue..."
              className="w-full px-3 py-2 rounded-xl border border-[#CFE3DC] bg-white text-sm"
            />
            <button
              type="submit"
              className="w-full py-2.5 px-4 rounded-xl bg-[#079B76] hover:bg-[#068263] text-white text-sm font-semibold"
            >
              Submit Support Ticket
            </button>
          </form>

          <div className="lg:col-span-7 space-y-3">
            <h2 className="font-display text-lg font-bold text-[#102D3A]">Your Support Tickets</h2>
            {complaints.length === 0 ? (
              <div className="p-8 rounded-2xl border border-[#DFECE7] bg-white text-center text-xs text-[#4B636E]">
                No support tickets submitted.
              </div>
            ) : (
              complaints.map((c) => (
                <div key={c.id} className="p-4 rounded-xl border border-[#DFECE7] bg-white space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#102D3A]">{c.subject}</span>
                    <span className="font-mono uppercase text-[#079B76]">{c.status}</span>
                  </div>
                  <p className="text-xs text-[#4B636E]">{c.description}</p>
                  {c.adminNotes && (
                    <p className="text-xs text-[#102D3A] pt-1 border-t border-[#EEF6F3]">
                      Admin response: {c.adminNotes} {c.refundApproved ? '· Refund approved' : ''}
                    </p>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* QR PASS MODAL */}
      {qrModalBooking && (
        <div className="fixed inset-0 z-50 bg-[#102D3A]/45 flex items-center justify-center p-4">
          <div className="bg-white border border-[#D9EAE4] rounded-2xl max-w-sm w-full p-6 text-center space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base text-[#102D3A]">Entry QR Pass</h3>
              <button type="button" onClick={() => setQrModalBooking(null)} className="text-[#4B636E]">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 rounded-xl bg-[#F7FCFA] border border-[#D9EAE4] inline-block">
              <QRCodeSVG value={qrModalBooking.qrPayload} size={180} fgColor="#102D3A" />
            </div>
            <div className="text-xs space-y-1">
              <p className="font-mono font-bold text-sm text-[#079B76]">{qrModalBooking.bookingCode}</p>
              <p className="font-semibold text-[#102D3A]">{qrModalBooking.listingTitle}</p>
              <p className="text-[#4B636E] font-mono">
                {qrModalBooking.date} · {qrModalBooking.startTime}–{qrModalBooking.endTime}
              </p>
              <p className="text-[#4B636E] font-mono">{qrModalBooking.vehicleNumber}</p>
            </div>
          </div>
        </div>
      )}

      {/* REVIEW MODAL */}
      {reviewTarget && (
        <div className="fixed inset-0 z-50 bg-[#102D3A]/45 flex items-center justify-center p-4">
          <form
            onSubmit={handleReviewSubmit}
            className="bg-white border border-[#D9EAE4] rounded-2xl max-w-md w-full p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base text-[#102D3A]">Rate {reviewTarget.listingTitle}</h3>
              <button type="button" onClick={() => setReviewTarget(null)} className="text-[#4B636E]">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#395561] mb-1">Rating (1–5)</label>
              <select
                value={rating}
                onChange={(e) => setRating(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl border border-[#CFE3DC] text-sm bg-white"
              >
                {[5, 4, 3, 2, 1].map((n) => (
                  <option key={n} value={n}>
                    {n} Stars
                  </option>
                ))}
              </select>
            </div>
            <textarea
              rows={3}
              required
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Share entry ease, lighting, and security..."
              className="w-full px-3 py-2 rounded-xl border border-[#CFE3DC] text-sm"
            />
            <button
              type="submit"
              className="w-full py-2.5 px-4 rounded-xl bg-[#079B76] text-white text-sm font-semibold"
            >
              Publish Review
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
