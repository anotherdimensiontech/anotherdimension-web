// Simple line icons for social profiles, drawn to match the site's thin strokes.
const P = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round' };

const ICONS = {
  instagram: (
    <>
      <rect x="3.5" y="3.5" width="17" height="17" rx="5" {...P} />
      <circle cx="12" cy="12" r="4" {...P} />
      <circle cx="17.2" cy="6.8" r="1" fill="currentColor" />
    </>
  ),
  facebook: <path d="M14.5 21v-7.5h2.6l.4-3h-3V8.7c0-.9.3-1.5 1.6-1.5h1.6V4.5c-.3 0-1.2-.1-2.3-.1-2.3 0-3.9 1.4-3.9 4v2.1H9v3h2.5V21" {...P} />,
  youtube: (
    <>
      <rect x="2.5" y="5.5" width="19" height="13" rx="4" {...P} />
      <path d="M10.2 9.3v5.4l4.6-2.7z" fill="currentColor" />
    </>
  ),
  x: <path d="M4 4l6.6 8.8L4.3 20M20 4l-6.4 7.2M9.5 4H4l10.5 16H20z" {...P} />,
  linkedin: (
    <>
      <rect x="3.5" y="3.5" width="17" height="17" rx="3" {...P} />
      <path d="M8 10.5V16.5M12 16.5v-3.4c0-1.6 1-2.6 2.3-2.6s2.2.9 2.2 2.6v3.4M12 10.5v6" {...P} />
      <circle cx="8" cy="7.7" r="1" fill="currentColor" />
    </>
  ),
};

export function Icon({ name, className = 'icon' }) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">
      {ICONS[name]}
    </svg>
  );
}
