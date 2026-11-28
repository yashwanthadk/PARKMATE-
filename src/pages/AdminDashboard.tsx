import React, { useState, useEffect, useMemo } from 'react';
import {
  ShieldCheck,
  Check,
  X,
  Users,
  MapPin,
  CreditCard,
  MessageSquareWarning,
  Settings,
  Database,
  Search,
} from 'lucide-react';
import {
  subscribeAllUsersAdmin,
  subscribeAllListingsAdmin,
  subscribeAllBookingsAdmin,
  subscribeAllPaymentsAdmin,
  subscribeAllVerificationsAdmin,
  subscribeAllComplaintsAdmin,
  adminUpdateListingStatus,
  adminReviewVerification,
  adminResolveComplaint,
  adminSavePlatformSettings,
  adminSeedDemoListings,
  adminSettlePayout,
} from '../lib/store';
import { ADMIN_EMAIL } from '../lib/firebase';
import type {
  UserProfile,
  ParkingListing,
  Booking,
  PaymentRecord,
  OwnerVerification,
  Complaint,
  PlatformSettings,
} from '../types/parkmate';

interface AdminDashboardProps {
  user: UserProfile | null;
  isAdminUser: boolean;
  settings: PlatformSettings;
  onSettingsSaved: (next: PlatformSettings) => void;
  onRequireAuth: () => void;
}

type AdminTab = 'approvals' | 'users' | 'bookings' | 'complaints' | 'settings';

export function AdminDashboard({
  user,
  isAdminUser,
  settings,
  onSettingsSaved,
  onRequireAuth,
}: AdminDashboardProps) {
  const [tab, setTab] = useState<AdminTab>('approvals');
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [listings, setListings] = useState<ParkingListing[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [verifications, setVerifications] = useState<OwnerVerification[]>([]);
  const [complaints, setComplaints] = useState<Complaint[]>([]);

  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [page, setPage] = useState(1);
  const pageSize = 8;

  // Settings local form
  const [commissionPercent, setCommissionPercent] = useState(settings.commissionPercent);
  const [gstPercent, setGstPercent] = useState(settings.gstPercent);
  const [cancellationWindowHours, setCancellationWindowHours] = useState(settings.cancellationWindowHours);
  const [supportPhone, setSupportPhone] = useState(settings.supportPhone);
  const [supportEmail, setSupportEmail] = useState(settings.supportEmail);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (!user || !isAdminUser) return;
    const u1 = subscribeAllUsersAdmin(setUsers);
    const u2 = subscribeAllListingsAdmin(setListings);
    const u3 = subscribeAllBookingsAdmin(setBookings);
    const u4 = subscribeAllPaymentsAdmin(setPayments);
    const u5 = subscribeAllVerificationsAdmin(setVerifications);
    const u6 = subscribeAllComplaintsAdmin(setComplaints);
    return () => {
      u1();
      u2();
      u3();
      u4();
      u5();
      u6();
    };
  }, [user, isAdminUser]);

  const filteredBookings = useMemo(() => {
    return bookings.filter((b) => {
      if (statusFilter !== 'all' && b.status !== statusFilter) return false;
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        return (
          b.bookingCode.toLowerCase().includes(q) ||
          b.listingTitle.toLowerCase().includes(q) ||
          b.customerName.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [bookings, statusFilter, searchTerm]);

  const filteredUsers = useMemo(() => {
    return users.filter((u) => {
      if (!searchTerm.trim()) return true;
      const q = searchTerm.toLowerCase();
      return u.displayName.toLowerCase().includes(q) || u.role.toLowerCase().includes(q);
    });
  }, [users, searchTerm]);

  if (!user || !isAdminUser) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center">
        <div className="p-8 rounded-2xl border border-[#D9EAE4] bg-[#F7FCFA] space-y-4">
          <ShieldCheck className="w-10 h-10 text-[#079B76] mx-auto" />
          <h1 className="font-display text-2xl font-bold text-[#102D3A]">Admin Access Required</h1>
          <p className="text-sm text-[#4B636E]">
            Sign in with the authorized administrator Google account ({ADMIN_EMAIL}) to access platform approvals, disputes, and financial controls.
          </p>
          {!user && (
            <button
              type="button"
              onClick={onRequireAuth}
              className="px-6 py-3 rounded-xl bg-[#102D3A] text-white text-sm font-semibold"
            >
              Sign In with Google
            </button>
          )}
        </div>
      </div>
    );
  }

  const totalCustomers = users.filter((u) => u.role === 'driver').length;
  const totalOwners = users.filter((u) => u.role === 'host').length;
  const activeBookings = bookings.filter((b) => b.status === 'confirmed' || b.status === 'active').length;
  const completedBookings = bookings.filter((b) => b.status === 'completed').length;
  const capturedPayments = payments.filter((p) => p.status === 'captured');
  const totalRevenue = capturedPayments.reduce((s, p) => s + p.amount, 0);
  const platformCommission = capturedPayments.reduce((s, p) => s + p.platformCommission, 0);
  const pendingVerifs = verifications.filter((v) => v.status === 'pending');
  const pendingListings = listings.filter((l) => l.status === 'pending');

  const handleSeedDemo = async () => {
    const count = await adminSeedDemoListings();
    setNotice(`Seeded ${count} clearly labelled Bengaluru demo listings and default platform settings into Firestore.`);
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    const next: PlatformSettings = {
      id: 'platform',
      commissionPercent: Number(commissionPercent),
      gstPercent: Number(gstPercent),
      cancellationWindowHours: Number(cancellationWindowHours),
      supportPhone,
      supportEmail,
    };
    await adminSavePlatformSettings(next);
    onSettingsSaved(next);
    setNotice('Platform settings saved to Firestore.');
  };

  const pagedBookings = filteredBookings.slice((page - 1) * pageSize, page * pageSize);
  const totalPages = Math.max(1, Math.ceil(filteredBookings.length / pageSize));

  return (
    <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[#102D3A] text-white rounded-2xl p-6">
        <div>
          <p className="text-xs font-semibold text-[#4FD8B4]">PARKMATE Operations Console</p>
          <h1 className="font-display text-2xl font-bold">Admin Control Panel</h1>
        </div>
        <button
          type="button"
          onClick={() => void handleSeedDemo()}
          className="px-4 py-2.5 rounded-xl bg-[#079B76] hover:bg-[#068263] text-white text-xs font-semibold inline-flex items-center gap-2 self-start sm:self-auto"
        >
          <Database className="w-4 h-4" />
          Seed Sample Demo Listings
        </button>
      </div>

      {notice && (
        <div className="p-3.5 rounded-xl bg-[#ECFDF8] border border-[#B7EBDC] text-xs text-[#066B52]">
          {notice}
        </div>
      )}

      {/* 9 KPI STAT CARDS */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {[
          { label: 'Customers', val: totalCustomers },
          { label: 'Property Owners', val: totalOwners },
          { label: 'Total Listings', val: listings.length },
          { label: 'Total Bookings', val: bookings.length },
          { label: 'Active Bookings', val: activeBookings },
          { label: 'Completed Bookings', val: completedBookings },
          { label: 'Total Revenue', val: `₹${totalRevenue.toLocaleString('en-IN')}` },
          { label: 'Platform Commission', val: `₹${platformCommission.toLocaleString('en-IN')}` },
          { label: 'Pending Reviews', val: pendingVerifs.length + pendingListings.length },
        ].map((kpi) => (
          <div key={kpi.label} className="p-4 rounded-xl border border-[#DFECE7] bg-white">
            <p className="text-[11px] text-[#4B636E]">{kpi.label}</p>
            <p className="font-mono text-xl font-bold text-[#102D3A] mt-1 tabular-nums">{kpi.val}</p>
          </div>
        ))}
      </div>

      {/* ADMIN TABS */}
      <div className="flex flex-wrap gap-1.5 p-1 bg-[#F2FBF8] border border-[#D9EAE4] rounded-xl">
        {[
          {
            id: 'approvals' as const,
            label: `Approvals (${pendingVerifs.length + pendingListings.length})`,
            icon: MapPin,
          },
          { id: 'users' as const, label: `Users & Hosts (${users.length})`, icon: Users },
          { id: 'bookings' as const, label: `Bookings & Payments (${bookings.length})`, icon: CreditCard },
          { id: 'complaints' as const, label: `Complaints (${complaints.length})`, icon: MessageSquareWarning },
          { id: 'settings' as const, label: 'Platform Settings', icon: Settings },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              setTab(t.id);
              setPage(1);
            }}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap ${
              tab === t.id ? 'bg-white text-[#102D3A] shadow-xs' : 'text-[#4B636E]'
            }`}
          >
            <t.icon className="w-3.5 h-3.5 text-[#079B76]" />
            {t.label}
          </button>
        ))}
      </div>

      {/* APPROVALS */}
      {tab === 'approvals' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="space-y-3">
            <h2 className="font-display text-base font-bold text-[#102D3A]">Owner KYC Verifications</h2>
            {verifications.length === 0 ? (
              <div className="p-6 rounded-2xl border border-[#DFECE7] bg-white text-xs text-[#4B636E]">
                No owner verifications submitted yet.
              </div>
            ) : (
              verifications.map((v) => (
                <div key={v.id} className="p-4 rounded-xl border border-[#DFECE7] bg-white space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#102D3A]">
                      {v.ownerName} · {v.accountType}
                    </span>
                    <span className="font-mono uppercase text-[#079B76]">{v.status}</span>
                  </div>
                  <p className="text-xs text-[#4B636E]">
                    {v.idType} (••••{v.idNumberLast4}) · {v.propertyDocTitle}
                  </p>
                  <p className="text-xs text-[#395561]">{v.documentSummary}</p>
                  {v.status === 'pending' && (
                    <div className="flex gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => void adminReviewVerification(v, 'approved', 'Documents verified by Admin')}
                        className="px-3 py-1.5 rounded-lg bg-[#079B76] text-white text-xs font-semibold inline-flex items-center gap-1"
                      >
                        <Check className="w-3.5 h-3.5" /> Approve Host
                      </button>
                      <button
                        type="button"
                        onClick={() => void adminReviewVerification(v, 'rejected', 'Incomplete ownership proof')}
                        className="px-3 py-1.5 rounded-lg border border-red-200 text-red-700 text-xs font-semibold inline-flex items-center gap-1"
                      >
                        <X className="w-3.5 h-3.5" /> Reject
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>

          <div className="space-y-3">
            <h2 className="font-display text-base font-bold text-[#102D3A]">Parking Listing Moderation</h2>
            {listings.length === 0 ? (
              <div className="p-6 rounded-2xl border border-[#DFECE7] bg-white text-xs text-[#4B636E]">
                No Firestore listings yet. Click "Seed Sample Demo Listings" or wait for host submissions.
              </div>
            ) : (
              listings.map((l) => (
                <div key={l.id} className="p-4 rounded-xl border border-[#DFECE7] bg-white space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#102D3A]">
                      {l.title} ({l.area})
                    </span>
                    <span className="font-mono uppercase text-[#079B76]">{l.status}</span>
                  </div>
                  <p className="text-xs text-[#4B636E]">
                    Host: {l.ownerName} · {l.propertyType} · ₹{l.hourlyRate}/hr · {l.capacity} bays
                  </p>
                  {l.status === 'pending' && (
                    <div className="flex gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => void adminUpdateListingStatus(l.id, l.ownerId, l.title, 'approved')}
                        className="px-3 py-1.5 rounded-lg bg-[#079B76] text-white text-xs font-semibold inline-flex items-center gap-1"
                      >
                        <Check className="w-3.5 h-3.5" /> Approve Listing
                      </button>
                      <button
                        type="button"
                        onClick={() => void adminUpdateListingStatus(l.id, l.ownerId, l.title, 'rejected')}
                        className="px-3 py-1.5 rounded-lg border border-red-200 text-red-700 text-xs font-semibold inline-flex items-center gap-1"
                      >
                        <X className="w-3.5 h-3.5" /> Reject
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* USERS TABLE */}
      {tab === 'users' && (
        <div className="bg-white border border-[#DFECE7] rounded-2xl overflow-hidden">
          <div className="p-4 border-b border-[#E2EEE9] flex items-center gap-3">
            <Search className="w-4 h-4 text-[#4B636E]" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search registered users by name or role..."
              className="flex-1 text-sm focus:outline-none"
            />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-[#F7FCFA] border-b border-[#E2EEE9] text-[#4B636E]">
                  <th className="py-3 px-4">User Name</th>
                  <th className="py-3 px-4">Role</th>
                  <th className="py-3 px-4">Host Type</th>
                  <th className="py-3 px-4">Host KYC</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF6F3]">
                {filteredUsers.map((u) => (
                  <tr key={u.uid}>
                    <td className="py-3 px-4 font-semibold text-[#102D3A]">{u.displayName}</td>
                    <td className="py-3 px-4 capitalize">{u.role}</td>
                    <td className="py-3 px-4 capitalize">{u.hostAccountType}</td>
                    <td className="py-3 px-4">{u.hostVerified ? 'Verified' : 'Unverified'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* BOOKINGS & PAYMENTS TABLE WITH FILTERING + PAGINATION */}
      {tab === 'bookings' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3 bg-white border border-[#DFECE7] rounded-2xl p-4">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-[#4B636E] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  setPage(1);
                }}
                placeholder="Search booking code, space, or customer..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#CFE3DC] text-xs"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="px-3 py-2 rounded-xl border border-[#CFE3DC] bg-white text-xs"
            >
              <option value="all">All Statuses</option>
              <option value="confirmed">Confirmed</option>
              <option value="active">Active</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </div>

          <div className="bg-white border border-[#DFECE7] rounded-2xl overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-[#F7FCFA] border-b border-[#E2EEE9] text-[#4B636E]">
                  <th className="py-3 px-4">Code</th>
                  <th className="py-3 px-4">Customer</th>
                  <th className="py-3 px-4">Space</th>
                  <th className="py-3 px-4">Date & Window</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-4 text-right">Payout</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF6F3]">
                {pagedBookings.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-[#4B636E]">
                      No bookings match the current filter.
                    </td>
                  </tr>
                ) : (
                  pagedBookings.map((b) => {
                    const pay = payments.find((p) => p.bookingId === b.id);
                    return (
                      <tr key={b.id}>
                        <td className="py-3 px-4 font-mono font-semibold text-[#102D3A]">{b.bookingCode}</td>
                        <td className="py-3 px-4">{b.customerName}</td>
                        <td className="py-3 px-4">{b.listingTitle}</td>
                        <td className="py-3 px-4 font-mono">
                          {b.date} · {b.startTime}–{b.endTime}
                        </td>
                        <td className="py-3 px-4 capitalize">{b.status}</td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums">₹{b.totalAmount}</td>
                        <td className="py-3 px-4 text-right">
                          {pay && pay.payoutStatus === 'pending' && pay.status === 'captured' ? (
                            <button
                              type="button"
                              onClick={() => void adminSettlePayout(pay.id)}
                              className="px-2.5 py-1 rounded-lg bg-[#079B76] text-white text-[11px] font-semibold"
                            >
                              Settle ₹{pay.ownerPayout}
                            </button>
                          ) : (
                            <span className="text-[#4B636E] capitalize">{pay?.payoutStatus || '—'}</span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>

            {totalPages > 1 && (
              <div className="px-4 py-3 border-t border-[#EEF6F3] flex items-center justify-between text-xs">
                <span className="text-[#4B636E]">
                  Page {page} of {totalPages}
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={page === 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="px-3 py-1 rounded-lg border border-[#CFE3DC] disabled:opacity-40"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={page === totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="px-3 py-1 rounded-lg border border-[#CFE3DC] disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* COMPLAINTS */}
      {tab === 'complaints' && (
        <div className="space-y-3">
          {complaints.length === 0 ? (
            <div className="p-8 rounded-2xl border border-[#DFECE7] bg-white text-center text-xs text-[#4B636E]">
              No customer or host complaints filed.
            </div>
          ) : (
            complaints.map((c) => (
              <div key={c.id} className="p-5 rounded-2xl border border-[#DFECE7] bg-white space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#102D3A]">
                    {c.subject} · by {c.userName}
                  </span>
                  <span className="font-mono uppercase text-[#079B76]">{c.status}</span>
                </div>
                <p className="text-xs text-[#4B636E]">{c.description}</p>
                {c.status !== 'resolved' && (
                  <div className="flex gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() =>
                        void adminResolveComplaint(c.id, 'resolved', 'Resolved by PARKMATE Operations', true)
                      }
                      className="px-3 py-1.5 rounded-lg bg-[#079B76] text-white text-xs font-semibold"
                    >
                      Resolve & Approve Refund
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void adminResolveComplaint(c.id, 'resolved', 'Reviewed and closed without refund', false)
                      }
                      className="px-3 py-1.5 rounded-lg border border-[#CFE3DC] text-[#102D3A] text-xs font-semibold"
                    >
                      Close Ticket
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* SETTINGS */}
      {tab === 'settings' && (
        <form
          onSubmit={handleSaveSettings}
          className="max-w-xl bg-white border border-[#DFECE7] rounded-2xl p-6 space-y-4"
        >
          <h2 className="font-display text-lg font-bold text-[#102D3A]">Marketplace Fee & Policy Settings</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#395561] mb-1">Commission (%)</label>
              <input
                type="number"
                min={0}
                max={40}
                value={commissionPercent}
                onChange={(e) => setCommissionPercent(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl border border-[#CFE3DC] text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#395561] mb-1">GST on Fee (%)</label>
              <input
                type="number"
                min={0}
                max={28}
                value={gstPercent}
                onChange={(e) => setGstPercent(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl border border-[#CFE3DC] text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#395561] mb-1">Cancel Window (hrs)</label>
              <input
                type="number"
                min={0}
                max={72}
                value={cancellationWindowHours}
                onChange={(e) => setCancellationWindowHours(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl border border-[#CFE3DC] text-sm font-mono"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#395561] mb-1">Support Phone</label>
              <input
                type="text"
                value={supportPhone}
                onChange={(e) => setSupportPhone(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#CFE3DC] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#395561] mb-1">Support Email</label>
              <input
                type="email"
                value={supportEmail}
                onChange={(e) => setSupportEmail(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#CFE3DC] text-sm"
              />
            </div>
          </div>
          <button
            type="submit"
            className="px-5 py-2.5 rounded-xl bg-[#079B76] hover:bg-[#068263] text-white text-sm font-semibold"
          >
            Save Platform Settings
          </button>
        </form>
      )}
    </div>
  );
}
