import React, { useState, useEffect } from 'react';
import { X, LogOut, ShieldCheck, UserCheck, Car } from 'lucide-react';
import { signInWithPopup, signOut } from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase';
import { updateCustomerProfile } from '../lib/store';
import type { UserProfile, UserPrivateInfo, AccountType, VehicleType } from '../types/parkmate';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  user: UserProfile | null;
  privateInfo: UserPrivateInfo | null;
  isAdminUser: boolean;
  onProfileUpdated: (profile: UserProfile, priv: UserPrivateInfo) => void;
}

export function AuthModal({
  open,
  onClose,
  user,
  privateInfo,
  isAdminUser,
  onProfileUpdated,
}: AuthModalProps) {
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [vehicleType, setVehicleType] = useState<VehicleType>('Car');
  const [role, setRole] = useState<'driver' | 'host'>('driver');
  const [hostAccountType, setHostAccountType] = useState<AccountType>('individual');
  const [businessName, setBusinessName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [savedNotice, setSavedNotice] = useState('');

  useEffect(() => {
    if (user && privateInfo) {
      setDisplayName(user.displayName || '');
      setRole(user.role === 'host' ? 'host' : 'driver');
      setHostAccountType(user.hostAccountType || 'individual');
      setEmail(privateInfo.email || '');
      setPhone(privateInfo.phone || '');
      setVehicleNumber(privateInfo.vehicleNumber || '');
      setVehicleType(privateInfo.vehicleType || 'Car');
      setBusinessName(privateInfo.businessName || '');
    }
  }, [user, privateInfo, open]);

  if (!open) return null;

  const handleGoogleSignIn = async () => {
    setBusy(true);
    setError('');
    try {
      await signInWithPopup(auth, googleAuthProvider);
      setSavedNotice('Signed in with Google. Review your profile details below.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google Sign-In failed. Please allow popups and retry.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !privateInfo) return;
    if (displayName.trim().length < 2) {
      setError('Please enter your full name.');
      return;
    }
    if (phone.trim() && !/^[0-9+\-\s]{8,18}$/.test(phone.trim())) {
      setError('Enter a valid 10-digit Indian mobile number.');
      return;
    }
    setBusy(true);
    setError('');
    setSavedNotice('');
    try {
      await updateCustomerProfile(user.uid, {
        displayName,
        role,
        hostAccountType,
        email,
        phone,
        vehicleNumber,
        vehicleType,
        businessName,
      });
      onProfileUpdated(
        {
          ...user,
          displayName: displayName.trim(),
          role,
          hostAccountType,
        },
        {
          ...privateInfo,
          email: email.trim(),
          phone: phone.trim(),
          vehicleNumber: vehicleNumber.trim().toUpperCase(),
          vehicleType,
          businessName: businessName.trim(),
        }
      );
      setSavedNotice('Profile saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save profile.');
    } finally {
      setBusy(false);
    }
  };

  const handleSignOut = async () => {
    setBusy(true);
    try {
      await signOut(auth);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#102D3A]/45 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white border border-[#D9EAE4] rounded-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto shadow-[0_24px_64px_rgba(16,45,58,0.18)]">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E8F2EE]">
          <div>
            <h2 className="font-display text-lg font-bold text-[#102D3A]">
              {user ? 'Your PARKMATE Account' : 'Sign In to PARKMATE'}
            </h2>
            <p className="text-xs text-[#4B636E]">
              {user ? 'Manage profile, vehicle & role preferences' : 'Use Google Sign-In for Drivers, Property Owners & Admins'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="w-9 h-9 rounded-lg flex items-center justify-center text-[#4B636E] hover:bg-[#F2FBF8]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {error && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800">
              {error}
            </div>
          )}
          {savedNotice && (
            <div className="p-3 rounded-xl bg-[#ECFDF8] border border-[#B7EBDC] text-xs text-[#066B52]">
              {savedNotice}
            </div>
          )}

          {!user ? (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-[#F7FCFA] border border-[#D9EAE4] space-y-2">
                <p className="text-sm font-medium text-[#102D3A]">Fast, verified Bengaluru onboarding</p>
                <p className="text-xs text-[#4B636E] leading-relaxed">
                  Sign in with Google to reserve verified parking spaces, generate QR entry passes, list your property, or access Admin controls.
                </p>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={handleGoogleSignIn}
                className="w-full py-3 px-4 rounded-xl bg-[#079B76] hover:bg-[#068263] text-white font-semibold text-sm flex items-center justify-center gap-2.5 transition-colors disabled:opacity-60"
              >
                <UserCheck className="w-4 h-4" />
                {busy ? 'Signing in...' : 'Continue with Google'}
              </button>
            </div>
          ) : (
            <form onSubmit={handleSaveProfile} className="space-y-4">
              {isAdminUser && (
                <div className="flex items-center gap-2 p-3 rounded-xl bg-[#102D3A] text-white text-xs">
                  <ShieldCheck className="w-4 h-4 text-[#079B76] shrink-0" />
                  <span>Admin privileges active for {privateInfo?.email}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#395561] mb-1">Full Name</label>
                  <input
                    type="text"
                    required
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="e.g. Karthik Nair"
                    className="w-full px-3 py-2 rounded-xl border border-[#CFE3DC] text-sm focus:outline-none focus:ring-2 focus:ring-[#079B76]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#395561] mb-1">Mobile Number</label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98450 12345"
                    className="w-full px-3 py-2 rounded-xl border border-[#CFE3DC] text-sm focus:outline-none focus:ring-2 focus:ring-[#079B76]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#395561] mb-1">Verified Email</label>
                <input
                  type="email"
                  value={email}
                  readOnly
                  className="w-full px-3 py-2 rounded-xl border border-[#E2EEE9] bg-[#F7FCFA] text-sm text-[#4B636E]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#395561] mb-1.5">Primary Workspace Mode</label>
                <div className="grid grid-cols-2 gap-2 p-1 bg-[#F2FBF8] rounded-xl border border-[#D9EAE4]">
                  <button
                    type="button"
                    onClick={() => setRole('driver')}
                    className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors ${
                      role === 'driver' ? 'bg-white text-[#102D3A] shadow-xs' : 'text-[#4B636E]'
                    }`}
                  >
                    Driver / Customer
                  </button>
                  <button
                    type="button"
                    onClick={() => setRole('host')}
                    className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors ${
                      role === 'host' ? 'bg-white text-[#102D3A] shadow-xs' : 'text-[#4B636E]'
                    }`}
                  >
                    Property Owner / Host
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#395561] mb-1">Default Vehicle</label>
                  <div className="relative">
                    <Car className="w-4 h-4 text-[#4B636E] absolute left-3 top-2.5" />
                    <select
                      value={vehicleType}
                      onChange={(e) => setVehicleType(e.target.value as VehicleType)}
                      className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#CFE3DC] text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#079B76]"
                    >
                      <option value="Car">Car</option>
                      <option value="Bike">Two-Wheeler</option>
                      <option value="Both">Car & Bike</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#395561] mb-1">Registration Plate</label>
                  <input
                    type="text"
                    value={vehicleNumber}
                    onChange={(e) => setVehicleNumber(e.target.value)}
                    placeholder="KA-01-MJ-4821"
                    className="w-full px-3 py-2 rounded-xl border border-[#CFE3DC] text-sm font-mono uppercase focus:outline-none focus:ring-2 focus:ring-[#079B76]"
                  />
                </div>
              </div>

              {role === 'host' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="block text-xs font-medium text-[#395561] mb-1">Host Account Type</label>
                    <select
                      value={hostAccountType}
                      onChange={(e) => setHostAccountType(e.target.value as AccountType)}
                      className="w-full px-3 py-2 rounded-xl border border-[#CFE3DC] text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#079B76]"
                    >
                      <option value="individual">Individual Owner</option>
                      <option value="business">Business / Commercial</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#395561] mb-1">Business / Society Name</label>
                    <input
                      type="text"
                      value={businessName}
                      onChange={(e) => setBusinessName(e.target.value)}
                      placeholder="Optional"
                      className="w-full px-3 py-2 rounded-xl border border-[#CFE3DC] text-sm focus:outline-none focus:ring-2 focus:ring-[#079B76]"
                    />
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between gap-3 pt-3 border-t border-[#E8F2EE]">
                <button
                  type="button"
                  onClick={handleSignOut}
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-red-700 hover:bg-red-50 transition-colors"
                >
                  <LogOut className="w-4 h-4" />
                  Sign Out
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-5 py-2.5 rounded-xl bg-[#079B76] hover:bg-[#068263] text-white text-sm font-semibold transition-colors disabled:opacity-60"
                >
                  {busy ? 'Saving...' : 'Save Profile'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
