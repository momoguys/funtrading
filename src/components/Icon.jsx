import React from 'react';

/* ── Inline SVG icons (Heroicons-style, 24px viewbox) ── */

const p = (d, extra) => ({ d, extra: extra || '' });
const f = (d) => ({ d, filled: true });

const defs = {
  search:  { paths: [p('M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16ZM21 21l-4.35-4.35')] },
  refresh: { paths: [p('M1 4v6h6M23 20v-6h-6'), p('M20.49 9A9 9 0 0 0 5.64 5.64L1 10m22 4l-4.64 4.36A9 9 0 0 1 3.51 15')] },
  close:   { paths: [p('M18 6 6 18M6 6l12 12')] },
  edit:    { paths: [p('M17 3a2.85 2.85 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z')] },
  plus:    { paths: [p('M12 5v14M5 12h14')] },
  check:   { paths: [p('M20 6 9 17l-5-5')] },
  heart:   { paths: [f('M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z')] },
  heartL:  { paths: [p('M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z')] },
  warn:    { paths: [p('M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z'), p('M12 9v4'), p('M12 17h.01')] },
  box:     { paths: [p('M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z'), p('M3.29 7 12 12l8.71-5M12 22V12')] },
  empty:   { paths: [p('M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z'), p('M3.29 7 12 12l8.71-5M12 22V12M8 4l8 4.5')] },
  pin:     { paths: [p('M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0Z'), p('M12 10m-3 0a3 3 0 1 0 6 0a3 3 0 1 0 -6 0')] },
  dollar:  { paths: [p('M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6')] },
  clock:   { paths: [p('M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20ZM12 6v6l4 2')] },
  camera:  { paths: [p('M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2Z'), p('M12 13m-4 0a4 4 0 1 0 8 0a4 4 0 1 0 -8 0')] },
  lock:    { paths: [p('M7 11V7a5 5 0 0 1 10 0v4'), p('M5 11h14a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2Z')] },
  sparkle: { paths: [p('M12 2l1.5 4.5L18 8l-4.5 1.5L12 14l-1.5-4.5L6 8l4.5-1.5Z')] },
  text:    { paths: [p('M17 3H7l-4 8 9 9 9-9-4-8Z'), p('M7 3v4h10V3')] },
  star_f:  { paths: [f('M12 2l3.09 6.26L22 9.27l-5 4.87L18.18 22 12 18.56 5.82 22 7 14.14 2 9.27l6.91-1.01Z')] },
  star_e:  { paths: [p('M12 2l3.09 6.26L22 9.27l-5 4.87L18.18 22 12 18.56 5.82 22 7 14.14 2 9.27l6.91-1.01Z', 'sw=1.5')] },
};

export default function Icon({ name, size = 24, color, style }) {
  const icon = defs[name];
  if (!icon) return null;
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none"
      style={{ flexShrink: 0, color: color || 'currentColor', ...style }}>
      {icon.paths.map((pt, i) => (
        <path key={i} d={pt.d}
          fill={pt.filled ? 'currentColor' : 'none'}
          stroke={pt.filled ? 'none' : 'currentColor'}
          strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"
        />
      ))}
    </svg>
  );
}
