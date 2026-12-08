import { useId } from 'react';

/**
 * Designed avatar sigils.
 *
 * Profiles are photo-free, so identity comes from a drawn mark instead of a
 * picture: a warm gradient field, an optional banner texture and one of six
 * geometric shapes. The player picks shape / palette / banner in the profile
 * designer; when nothing is picked we derive a stable mark from the stored
 * avatar value so every existing profile already looks designed.
 */

export const SIGIL_PALETTES = [
  { id: 'clay', label: 'Clay', from: '#c8673c', to: '#8d3418' },
  { id: 'sand', label: 'Sand', from: '#d8b58c', to: '#a4794a' },
  { id: 'olive', label: 'Olive', from: '#879472', to: '#414d38' },
  { id: 'slate', label: 'Slate', from: '#8496a8', to: '#384657' },
  { id: 'plum', label: 'Plum', from: '#ab7d9d', to: '#573350' },
  { id: 'ink', label: 'Ink', from: '#544a41', to: '#171310' },
];

export const SIGIL_SHAPES = ['arch', 'orbit', 'bloom', 'prism', 'wave', 'lens'];
export const SIGIL_BANNERS = ['none', 'lines', 'dots', 'arcs', 'grid'];

function hashOf(value) {
  let h = 2166136261;
  const text = String(value ?? '');
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function Banner({ id, uid }) {
  if (id === 'lines') {
    return (
      <g stroke={`url(#g${uid})`} strokeWidth="0.6" opacity="0.5">
        {[18, 30, 42, 54, 66, 78].map((y) => (
          <line key={y} x1="0" y1={y} x2="100" y2={y} />
        ))}
      </g>
    );
  }
  if (id === 'dots') {
    return (
      <g fill="#fbf8f3" opacity="0.22">
        {[16, 36, 56, 76].map((y) =>
          [16, 36, 56, 76].map((x) => <circle key={`${x}-${y}`} cx={x} cy={y} r="2.1" />),
        )}
      </g>
    );
  }
  if (id === 'arcs') {
    return (
      <g fill="none" stroke="#fbf8f3" strokeWidth="0.9" opacity="0.22">
        {[22, 36, 50, 64].map((r) => (
          <circle key={r} cx="50" cy="86" r={r} />
        ))}
      </g>
    );
  }
  if (id === 'grid') {
    return (
      <g stroke="#fbf8f3" strokeWidth="0.5" opacity="0.16">
        {[20, 40, 60, 80].map((v) => (
          <line key={`v${v}`} x1={v} y1="0" x2={v} y2="100" />
        ))}
        {[20, 40, 60, 80].map((v) => (
          <line key={`h${v}`} x1="0" y1={v} x2="100" y2={v} />
        ))}
      </g>
    );
  }
  return null;
}

function Mark({ shape }) {
  const stroke = '#fbf8f3';
  const common = { fill: 'none', stroke, strokeWidth: 3.2, strokeLinecap: 'round', opacity: 0.95 };

  if (shape === 'orbit') {
    return (
      <g {...common}>
        <circle cx="50" cy="50" r="21" />
        <circle cx="50" cy="50" r="9" fill={stroke} stroke="none" />
        <circle cx="71" cy="50" r="3.4" fill={stroke} stroke="none" />
      </g>
    );
  }
  if (shape === 'bloom') {
    return (
      <g {...common}>
        {[0, 45, 90, 135].map((deg) => (
          <ellipse key={deg} cx="50" cy="36" rx="9" ry="17" transform={`rotate(${deg} 50 50)`} />
        ))}
      </g>
    );
  }
  if (shape === 'prism') {
    return (
      <g {...common}>
        <rect x="30" y="30" width="40" height="40" transform="rotate(45 50 50)" />
        <circle cx="50" cy="50" r="3" fill={stroke} stroke="none" />
      </g>
    );
  }
  if (shape === 'wave') {
    return (
      <g {...common}>
        <path d="M24 42c8-9 18-9 26 0s18 9 26 0" />
        <path d="M24 58c8-9 18-9 26 0s18 9 26 0" />
      </g>
    );
  }
  if (shape === 'lens') {
    return (
      <g {...common}>
        <circle cx="41" cy="50" r="16" />
        <circle cx="59" cy="50" r="16" />
      </g>
    );
  }
  return (
    <g {...common}>
      <path d="M28 66V46a22 22 0 0 1 44 0v20" />
      <line x1="20" y1="70" x2="80" y2="70" />
    </g>
  );
}

export default function Avatar({ value = '', look, size = 44, className = '', title }) {
  const uid = useId().replace(/[:]/g, '');
  const hash = hashOf(value);
  const shape = SIGIL_SHAPES.includes(look?.shape) ? look.shape : SIGIL_SHAPES[hash % SIGIL_SHAPES.length];
  const palette =
    SIGIL_PALETTES.find((p) => p.id === look?.palette) || SIGIL_PALETTES[hash % SIGIL_PALETTES.length];
  const banner = SIGIL_BANNERS.includes(look?.banner) ? look.banner : 'none';
  const gid = `sig${uid}`;

  return (
    <span
      className={`sigil ${className}`.trim()}
      style={{ width: size, height: size }}
      role={title ? 'img' : undefined}
      aria-label={title || undefined}
      aria-hidden={title ? undefined : 'true'}
    >
      <svg viewBox="0 0 100 100" width="100%" height="100%" focusable="false">
        <defs>
          <linearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={palette.from} />
            <stop offset="100%" stopColor={palette.to} />
          </linearGradient>
          <clipPath id={`c${uid}`}>
            <circle cx="50" cy="50" r="50" />
          </clipPath>
        </defs>
        <g clipPath={`url(#c${uid})`}>
          <rect width="100" height="100" fill={`url(#${gid})`} />
          <Banner id={banner} uid={uid} />
          <Mark shape={shape} />
        </g>
      </svg>
    </span>
  );
}
