import React, { useState } from 'react';
import { Menu, X } from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import type { AppView, UserProfile } from '../types/parkmate';

interface NavbarProps {
  currentView: AppView;
  onNavigate: (view: AppView) => void;
  user: UserProfile | null;
  isAdminUser: boolean;
  onOpenAuth: () => void;
}

export function Navbar({ currentView, onNavigate, user, isAdminUser, onOpenAuth }: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems: Array<{ id: AppView; label: string }> = [
    { id: 'explore', label: 'Find Parking' },
    { id: 'host', label: 'Host a Space' },
    { id: 'driver', label: 'Driver Hub' },
    ...(isAdminUser ? [{ id: 'admin' as AppView, label: 'Admin' }] : []),
  ];

  const handleNav = (id: AppView) => {
    onNavigate(id);
    setMobileOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-[#E2EEE9]">
      <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Brand wordmark only */}
        <button
          type="button"
          onClick={() => handleNav('home')}
          className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#079B76] rounded-lg"
        >
          <BrandLogo size={32} />
          <span className="font-display text-xl font-bold tracking-tight text-[#102D3A]">
            PARKMATE
          </span>
        </button>

        {/* Zone 2: 3-4 concise single-line nav links */}
        <nav className="hidden md:flex items-center gap-7" aria-label="Primary Navigation">
          <button
            type="button"
            onClick={() => handleNav('home')}
            className={`text-sm font-medium transition-colors whitespace-nowrap shrink-0 pb-0.5 ${
              currentView === 'home'
                ? 'text-[#079B76] border-b-2 border-[#079B76]'
                : 'text-[#395561] hover:text-[#102D3A]'
            }`}
          >
            Home
          </button>
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNav(item.id)}
              className={`text-sm font-medium transition-colors whitespace-nowrap shrink-0 pb-0.5 ${
                currentView === item.id
                  ? 'text-[#079B76] border-b-2 border-[#079B76]'
                  : 'text-[#395561] hover:text-[#102D3A]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onOpenAuth}
            className="hidden sm:inline-flex items-center justify-center px-4 py-2 rounded-xl text-sm font-semibold whitespace-nowrap shrink-0 transition-colors bg-[#102D3A] text-white hover:bg-[#0B202A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#079B76]"
          >
            {user ? user.displayName.split(' ')[0] : 'Sign In'}
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="md:hidden inline-flex items-center justify-center w-10 h-10 rounded-xl border border-[#D9EAE4] text-[#102D3A]"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div className="md:hidden border-t border-[#E2EEE9] bg-white px-4 py-3 space-y-1">
          <button
            type="button"
            onClick={() => handleNav('home')}
            className={`w-full text-left px-3 py-2.5 rounded-xl text-sm font-medium ${
              currentView === 'home' ? 'bg-[#ECFDF8] text-[#079B76]' : 'text-[#102D3A]'
            }`}
          >
            Home
          </button>
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNav(item.id)}
              className={`w-full text-left px-3 py-2.5 rounded-xl text-sm font-medium ${
                currentView === item.id ? 'bg-[#ECFDF8] text-[#079B76]' : 'text-[#102D3A]'
              }`}
            >
              {item.label}
            </button>
          ))}
          <div className="pt-2 border-t border-[#E2EEE9]">
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                onOpenAuth();
              }}
              className="w-full py-2.5 px-4 rounded-xl bg-[#102D3A] text-white text-sm font-semibold"
            >
              {user ? `Account · ${user.displayName}` : 'Sign In with Google'}
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
