import React, { useState, useEffect, useMemo } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth } from './lib/firebase';
import {
  syncSignedInUser,
  subscribeApprovedListings,
  subscribeReviews,
  subscribeFavorites,
  toggleFavorite,
  fetchPlatformSettings,
  isAdminEmail,
} from './lib/store';
import {
  BENGALURU_CENTER,
  DEFAULT_PLATFORM_SETTINGS,
  DEMO_LISTINGS,
  TARGET_AREAS,
} from './data/bengaluruData';
import { Navbar } from './components/Navbar';
import { AuthModal } from './components/AuthModal';
import { ParkingDetailsBookingModal } from './components/ParkingDetailsBookingModal';
import { LandingPage } from './pages/LandingPage';
import { ExplorePage } from './pages/ExplorePage';
import { DriverDashboard } from './pages/DriverDashboard';
import { HostDashboard } from './pages/HostDashboard';
import { AdminDashboard } from './pages/AdminDashboard';
import type {
  AppView,
  Favorite,
  ParkingListing,
  PlatformSettings,
  Review,
  SearchCriteria,
  UserPrivateInfo,
  UserProfile,
} from './types/parkmate';

const INITIAL_SEARCH: SearchCriteria = {
  query: '',
  area: 'All',
  date: new Date().toISOString().slice(0, 10),
  arrivalTime: '10:00',
  vehicleType: 'All',
  rateType: 'hourly',
};

export default function App() {
  const [currentView, setCurrentView] = useState<AppView>('home');
  const [quotaExceeded, setQuotaExceeded] = useState(false);

  // Auth & User State
  const [user, setUser] = useState<UserProfile | null>(null);
  const [privateInfo, setPrivateInfo] = useState<UserPrivateInfo | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);

  // Marketplace Data
  const [firestoreListings, setFirestoreListings] = useState<ParkingListing[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [favorites, setFavorites] = useState<Favorite[]>([]);
  const [settings, setSettings] = useState<PlatformSettings>(DEFAULT_PLATFORM_SETTINGS);

  // Runtime Server Config (Maps Key & Razorpay Sandbox indicator)
  const [serverMapsKey, setServerMapsKey] = useState('');
  const [razorpaySandboxMode, setRazorpaySandboxMode] = useState(true);

  // Explore & Modal State
  const [searchCriteria, setSearchCriteria] = useState<SearchCriteria>(INITIAL_SEARCH);
  const [searchVersion, setSearchVersion] = useState(0);
  const [activeListing, setActiveListing] = useState<ParkingListing | null>(null);
  const [routeTarget, setRouteTarget] = useState<ParkingListing | null>(null);

  const mapsApiKey =
    (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) || serverMapsKey || '';

  const isAdminUser = useMemo(
    () => isAdminEmail(privateInfo?.email || auth.currentUser?.email),
    [privateInfo?.email]
  );

  // Listen for Google Maps Platform quota exhaustion across the app
  useEffect(() => {
    const onQuota = () => setQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  // Load public runtime config & platform settings
  useEffect(() => {
    let active = true;
    fetch('/api/config/public')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { mapsApiKey?: string; razorpaySandboxMode?: boolean } | null) => {
        if (!active || !data) return;
        if (data.mapsApiKey) setServerMapsKey(data.mapsApiKey);
        if (typeof data.razorpaySandboxMode === 'boolean') {
          setRazorpaySandboxMode(data.razorpaySandboxMode);
        }
      })
      .catch(() => {
        // Keep safe defaults
      });

    fetchPlatformSettings()
      .then((s) => {
        if (active) setSettings(s);
      })
      .catch(() => {
        // Keep default platform settings
      });

    return () => {
      active = false;
    };
  }, []);

  // Firebase Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) {
        setUser(null);
        setPrivateInfo(null);
        setFavorites([]);
        return;
      }
      try {
        const synced = await syncSignedInUser({
          uid: fbUser.uid,
          displayName: fbUser.displayName,
          email: fbUser.email,
        });
        setUser(synced.profile);
        setPrivateInfo(synced.privateInfo);
      } catch (err) {
        console.error('Failed to sync signed-in user:', err);
      }
    });
    return () => unsub();
  }, []);

  // Approved listings & reviews subscriptions
  useEffect(() => {
    const unsubListings = subscribeApprovedListings(
      (rows) => setFirestoreListings(rows),
      () => {
        // Fallback smoothly to demo listings if offline/permission transient
        setFirestoreListings([]);
      }
    );
    const unsubReviews = subscribeReviews(setReviews);
    return () => {
      unsubListings();
      unsubReviews();
    };
  }, []);

  // Favorites subscription when signed in
  useEffect(() => {
    if (!user) {
      setFavorites([]);
      return;
    }
    const unsubFavs = subscribeFavorites(user.uid, setFavorites);
    return () => unsubFavs();
  }, [user]);

  // Merge live Firestore approved listings with sample demo listings (deduplicated by id)
  const marketplaceListings = useMemo(() => {
    const byId = new Map<string, ParkingListing>();
    for (const demo of DEMO_LISTINGS) {
      byId.set(demo.id, demo);
    }
    for (const live of firestoreListings) {
      byId.set(live.id, live);
    }
    return Array.from(byId.values());
  }, [firestoreListings]);

  const favoriteIds = useMemo(() => new Set(favorites.map((f) => f.listingId)), [favorites]);

  const referencePoint = useMemo(() => {
    const matched = TARGET_AREAS.find((a) => a.name === searchCriteria.area);
    return matched
      ? { lat: matched.lat, lng: matched.lng, label: matched.name }
      : { ...BENGALURU_CENTER, label: 'MG Road / Bengaluru Center' };
  }, [searchCriteria.area]);

  const navigateTo = (view: AppView) => {
    setCurrentView(view);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSearchSubmit = (criteria: SearchCriteria) => {
    setSearchCriteria(criteria);
    setSearchVersion((v) => v + 1);
    navigateTo('explore');
  };

  const handleSelectArea = (areaName: string) => {
    setSearchCriteria((prev) => ({ ...prev, area: areaName, query: '' }));
    setSearchVersion((v) => v + 1);
    navigateTo('explore');
  };

  const handleToggleFavorite = async (listingId: string) => {
    if (!user) {
      setAuthModalOpen(true);
      return;
    }
    const existing = favorites.find((f) => f.listingId === listingId);
    await toggleFavorite(user.uid, listingId, existing);
  };

  const handleShowDirections = (listing: ParkingListing) => {
    setRouteTarget(listing);
    navigateTo('explore');
  };

  return (
    <div className="min-h-screen bg-white text-[#102D3A] flex flex-col">
      {quotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      <Navbar
        currentView={currentView}
        onNavigate={navigateTo}
        user={user}
        isAdminUser={isAdminUser}
        onOpenAuth={() => setAuthModalOpen(true)}
      />

      <main className="flex-1">
        {currentView === 'home' && (
          <LandingPage
            listings={marketplaceListings}
            onSearchSubmit={handleSearchSubmit}
            onSelectArea={handleSelectArea}
            onSelectListing={(listing) => setActiveListing(listing)}
            onNavigate={navigateTo}
          />
        )}

        {currentView === 'explore' && (
          <ExplorePage
            key={`${searchCriteria.area}-${searchCriteria.query}-${searchVersion}`}
            mapsApiKey={mapsApiKey}
            listings={marketplaceListings}
            initialCriteria={searchCriteria}
            favoriteIds={favoriteIds}
            onToggleFavorite={handleToggleFavorite}
            onOpenListing={(listing) => setActiveListing(listing)}
            routeTarget={routeTarget}
            onSetRouteTarget={setRouteTarget}
          />
        )}

        {currentView === 'driver' && (
          <DriverDashboard
            user={user}
            privateInfo={privateInfo}
            listings={marketplaceListings}
            favoriteIds={favoriteIds}
            settings={settings}
            onRequireAuth={() => setAuthModalOpen(true)}
            onOpenListing={(listing) => setActiveListing(listing)}
            onToggleFavorite={handleToggleFavorite}
            onShowDirections={handleShowDirections}
            onOpenProfileModal={() => setAuthModalOpen(true)}
          />
        )}

        {currentView === 'host' && (
          <HostDashboard
            mapsApiKey={mapsApiKey}
            user={user}
            privateInfo={privateInfo}
            isAdminUser={isAdminUser}
            onRequireAuth={() => setAuthModalOpen(true)}
          />
        )}

        {currentView === 'admin' && (
          <AdminDashboard
            user={user}
            isAdminUser={isAdminUser}
            settings={settings}
            onSettingsSaved={setSettings}
            onRequireAuth={() => setAuthModalOpen(true)}
          />
        )}
      </main>

      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        user={user}
        privateInfo={privateInfo}
        isAdminUser={isAdminUser}
        onProfileUpdated={(nextProfile, nextPriv) => {
          setUser(nextProfile);
          setPrivateInfo(nextPriv);
        }}
      />

      <ParkingDetailsBookingModal
        listing={activeListing}
        onClose={() => setActiveListing(null)}
        user={user}
        privateInfo={privateInfo}
        reviews={reviews}
        isFavorite={activeListing ? favoriteIds.has(activeListing.id) : false}
        onToggleFavorite={handleToggleFavorite}
        referencePoint={referencePoint}
        settings={settings}
        razorpaySandboxMode={razorpaySandboxMode}
        onRequireAuth={() => setAuthModalOpen(true)}
        onShowDirections={handleShowDirections}
        onBookingComplete={() => {
          // Live Firestore subscriptions update Driver & Host dashboards automatically
        }}
      />
    </div>
  );
}
