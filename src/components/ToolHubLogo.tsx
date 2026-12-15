import React, { useId } from 'react';

interface ToolHubLogoProps {
  size?: number;
  rounded?: 'squircle' | 'circle';
  className?: string;
}

/**
 * Bespoke ToolHub Brand Mark:
 * Deep midnight-sapphire to electric-cobalt glass squircle with a sculptural,
 * smooth-filleted "T" monogram and a luminous cyan 4-point hub spark.
 */
export const ToolHubLogo: React.FC<ToolHubLogoProps> = ({
  size = 36,
  rounded = 'squircle',
  className = ''
}) => {
  const uid = useId().replace(/:/g, '');
  const bgId = `th_bg_${uid}`;
  const auraId = `th_aura_${uid}`;
  const letterId = `th_letter_${uid}`;
  const sparkId = `th_spark_${uid}`;
  const radius = rounded === 'circle' ? 256 : 126;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 512 512"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={`shrink-0 block select-none ${className}`}
    >
      <defs>
        <linearGradient id={bgId} x1="32" y1="24" x2="480" y2="492" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0F172A" />
          <stop offset="46%" stopColor="#1D4ED8" />
          <stop offset="100%" stopColor="#0284C7" />
        </linearGradient>

        <radialGradient
          id={auraId}
          cx="0"
          cy="0"
          r="1"
          gradientUnits="userSpaceOnUse"
          gradientTransform="translate(364 352) rotate(-135) scale(340)"
        >
          <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.62" />
          <stop offset="48%" stopColor="#3B82F6" stopOpacity="0.14" />
          <stop offset="100%" stopColor="#0F172A" stopOpacity="0" />
        </radialGradient>

        <linearGradient id={letterId} x1="256" y1="120" x2="256" y2="396" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#DCEBFF" />
        </linearGradient>

        <linearGradient id={sparkId} x1="308" y1="274" x2="404" y2="378" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#E0F2FE" />
          <stop offset="45%" stopColor="#7DD3FC" />
          <stop offset="100%" stopColor="#38BDF8" />
        </linearGradient>
      </defs>

      {/* Deep Cobalt-Sapphire Squircle Canvas */}
      <rect width="512" height="512" rx={radius} fill={`url(#${bgId})`} />
      <rect width="512" height="512" rx={radius} fill={`url(#${auraId})`} />

      {/* Subtle Crisp Glass Rim */}
      <rect
        x="4"
        y="4"
        width="504"
        height="504"
        rx={Math.max(0, radius - 4)}
        stroke="#FFFFFF"
        strokeOpacity="0.22"
        strokeWidth="6"
      />

      {/* Sculptural Smooth-Filleted "T" Monogram */}
      <path
        d="M148 126H364C386.091 126 404 143.909 404 166C404 188.091 386.091 206 364 206H328C309.222 206 294 221.222 294 240V350C294 373.196 275.196 392 252 392H248C224.804 392 206 373.196 206 350V240C206 221.222 190.778 206 172 206H148C125.909 206 108 188.091 108 166C108 143.909 125.909 126 148 126Z"
        fill={`url(#${letterId})`}
      />

      {/* Luminous 4-Point Precision Hub Spark in Lower-Right Negative Space */}
      <path
        d="M358 264C361.5 294 375 307.5 405 311C375 314.5 361.5 328 358 358C354.5 328 341 314.5 311 311C341 307.5 354.5 294 358 264Z"
        fill={`url(#${sparkId})`}
      />

      {/* Subtle Secondary Precision Dot Accent */}
      <circle cx="152" cy="272" r="14" fill="#7DD3FC" fillOpacity="0.48" />
    </svg>
  );
};
