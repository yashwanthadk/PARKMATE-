import React, { useState } from 'react';
import { Car } from 'lucide-react';

export function BrandLogo({ size = 34 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0"
    >
      <path
        d="M20 2.5C11.99 2.5 5.5 8.99 5.5 17C5.5 27.25 18.2 36.8 19.32 37.62C19.72 37.91 20.28 37.91 20.68 37.62C21.8 36.8 34.5 27.25 34.5 17C34.5 8.99 28.01 2.5 20 2.5Z"
        fill="#079B76"
      />
      <circle cx="20" cy="16.5" r="10.2" fill="#102D3A" />
      <path
        d="M16.2 22.5V10.8H21.1C23.58 10.8 25.1 12.16 25.1 14.34C25.1 16.54 23.58 17.92 21.1 17.92H18.55V22.5H16.2ZM18.55 15.86H20.82C22.02 15.86 22.72 15.28 22.72 14.34C22.72 13.4 22.02 12.84 20.82 12.84H18.55V15.86Z"
        fill="#FFFFFF"
      />
    </svg>
  );
}

export function ResilientImage({
  src,
  alt,
  className = '',
  fallbackLabel = 'PARKMATE Parking Bay',
}: {
  src?: string;
  alt: string;
  className?: string;
  fallbackLabel?: string;
}) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#ECFDF8] via-[#E2F5EE] to-[#D4ECE4] text-[#102D3A] ${className}`}
        role="img"
        aria-label={alt}
      >
        <div className="w-11 h-11 rounded-xl bg-white/90 border border-[#C6E4D9] flex items-center justify-center mb-2 text-[#079B76]">
          <Car className="w-5 h-5" />
        </div>
        <span className="text-xs font-medium text-[#102D3A]/80 px-3 text-center">{fallbackLabel}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
