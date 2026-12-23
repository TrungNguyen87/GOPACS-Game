import type { ComponentChildren } from 'preact';
import type { CustomerKind } from '../../core/customers';
import type { Area } from '../../core/scenario';
import { LOOK } from '../areas';

/**
 * One glyph per company, 48 x 48, in the text colour of its tile. `cut` shapes show the
 * tile colour through, so a glyph needs no colours of its own and works on every tile.
 */
/** Companies that nobody in the room looks after also bid. */
export type GlyphName = CustomerKind | 'charger' | 'shipyard';

const GLYPHS = {
  coldstore: (
    <g fill="none" stroke="currentColor" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round">
      {[0, 60, 120].map((a) => (
        <path key={a} transform={`rotate(${a} 24 24)`} d="M24 4V44M17.5 9.5L24 16L30.5 9.5M17.5 38.5L24 32L30.5 38.5" />
      ))}
    </g>
  ),
  terminal: (
    <g fill="currentColor">
      <path d="M3 5h42v5H3zM6 10h4.500v34H6zM37.500 10H42v34h-4.500zM18 10h2.400v7H18zM27.600 10H30v7h-2.400z" />
      <path d="M13.500 17h21v11h-21zM13.500 33h21v11h-21z" />
      <path class="cut" d="M17.500 20h2v5h-2zM23 20h2v5h-2zM28.500 20h2v5h-2zM17.500 36h2v5h-2zM23 36h2v5h-2zM28.500 36h2v5h-2z" />
    </g>
  ),
  cocoa: (
    <g transform="rotate(-38 24 24)">
      <ellipse cx="24" cy="24" rx="20" ry="12.500" fill="currentColor" />
      <path class="cut-line" d="M5 25C13 17 18 30 25 24S36 19 43 23" fill="none" stroke-width="3" />
    </g>
  ),
  battery: (
    <g fill="currentColor">
      <path d="M8 11h32a4 4 0 0 1 4 4v22a4 4 0 0 1 -4 4H8a4 4 0 0 1 -4 -4V15a4 4 0 0 1 4 -4zM10 5h8v4h-8zM30 5h8v4h-8z" />
      <path class="cut" d="M27 15L15 28.500H23L20.500 38L33 24H25z" />
    </g>
  ),
  ferry: (
    <g fill="currentColor">
      <path d="M3 25H45L40 36H8zM12 15H36V23H12zM20 7H28V13H20z" />
      <path class="cut" d="M15.500 17.500h4v3.500h-4zM22 17.500h4v3.500h-4zM28.500 17.500h4v3.500h-4z" />
      <path d="M4 41q5 -4.500 10 0t10 0t10 0t10 0" fill="none" stroke="currentColor" stroke-width="3.200" stroke-linecap="round" />
    </g>
  ),
  buses: (
    <g fill="currentColor">
      <path d="M11 5h26a4 4 0 0 1 4 4v28H7V9a4 4 0 0 1 4 -4zM10 38h7v5h-7zM31 38h7v5h-7zM3 15h3v9H3zM42 15h3v9h-3z" />
      <path class="cut" d="M11 13h26v13H11zM16 7.500h16v3H16z" />
      <circle class="cut" cx="14" cy="32" r="2.400" />
      <circle class="cut" cx="34" cy="32" r="2.400" />
    </g>
  ),
  brewery: (
    <g fill="currentColor">
      <path d="M8 18h25v23a3 3 0 0 1 -3 3H11a3 3 0 0 1 -3 -3zM33 21h5a5 5 0 0 1 5 5v8a5 5 0 0 1 -5 5h-5v-4h4a2 2 0 0 0 2 -2v-6a2 2 0 0 0 -2 -2h-4z" />
      <path d="M6 15a6 6 0 0 1 6 -8a9 9 0 0 1 15 -1a6 6 0 0 1 8 9z" />
      <path class="cut" d="M14 23h3v15h-3zM19.500 23h3v15h-3zM25 23h3v15h-3z" />
    </g>
  ),
  hotel: (
    <g fill="currentColor">
      <path d="M3 9h5v19h37v12h-5v-5H8v5H3z" />
      <circle cx="16" cy="20" r="5" />
      <path d="M23 15h15a7 7 0 0 1 7 7v4H23z" />
    </g>
  ),
  bakery: (
    <g fill="currentColor">
      <path d="M9 11h30a7 7 0 0 1 3 13.300V38a3 3 0 0 1 -3 3H9a3 3 0 0 1 -3 -3V24.300A7 7 0 0 1 9 11z" />
      <path class="cut-line" d="M16 19l-3 6M25.500 19l-3 6M35 19l-3 6" fill="none" stroke-width="3" stroke-linecap="round" />
    </g>
  ),
  office: (
    <g fill="currentColor">
      <path d="M9 4h20v40H9zM31 17h9v27h-9z" />
      <path class="cut" d="M13 9h4v5h-4zM21 9h4v5h-4zM13 18h4v5h-4zM21 18h4v5h-4zM13 27h4v5h-4zM21 27h4v5h-4zM16.500 36h5v8h-5zM34 22h3v4h-3zM34 30h3v4h-3z" />
    </g>
  ),
  zoo: (
    <g fill="currentColor">
      <ellipse cx="9" cy="22" rx="4.600" ry="6" transform="rotate(-24 9 22)" />
      <ellipse cx="18.500" cy="12" rx="4.800" ry="6.800" transform="rotate(-8 18.500 12)" />
      <ellipse cx="29.500" cy="12" rx="4.800" ry="6.800" transform="rotate(8 29.500 12)" />
      <ellipse cx="39" cy="22" rx="4.600" ry="6" transform="rotate(24 39 22)" />
      <path d="M24 22c6 0 8 5 11 9s3 11 -3 12c-3 .5 -5 -1.500 -8 -1.500s-5 2 -8 1.500c-6 -1 -6 -8 -3 -12s5 -9 11 -9z" />
    </g>
  ),
  pumps: (
    <g fill="currentColor">
      <path d="M24 3c7 9 11 14 11 20a11 11 0 0 1 -22 0c0 -6 4 -11 11 -20z" />
      <path class="cut" d="M24 29l-6.500 -7h4.200v-6h4.600v6h4.200z" transform="rotate(180 24 22.500)" />
      <path d="M4 39.500q5 -4.500 10 0t10 0t10 0t10 0" fill="none" stroke="currentColor" stroke-width="3.400" stroke-linecap="round" />
    </g>
  ),
  datacentre: (
    <g fill="currentColor">
      <path d="M8 5h32a2.500 2.500 0 0 1 2.500 2.500v7a2.500 2.500 0 0 1 -2.500 2.500H8a2.500 2.500 0 0 1 -2.500 -2.500v-7A2.500 2.500 0 0 1 8 5zM8 19h32a2.500 2.500 0 0 1 2.500 2.500v7A2.500 2.500 0 0 1 40 31H8a2.500 2.500 0 0 1 -2.500 -2.500v-7A2.500 2.500 0 0 1 8 19zM8 33h32a2.500 2.500 0 0 1 2.500 2.500v5A2.500 2.500 0 0 1 40 43H8a2.500 2.500 0 0 1 -2.500 -2.500v-5A2.500 2.500 0 0 1 8 33z" />
      <path class="cut" d="M10 9.500h3v3h-3zM16 9.500h3v3h-3zM25 9.500h13v3H25zM10 23.500h3v3h-3zM16 23.500h3v3h-3zM25 23.500h13v3H25zM10 36.500h3v3h-3zM16 36.500h3v3h-3zM25 36.500h13v3H25z" />
    </g>
  ),
  icerink: (
    <g fill="currentColor">
      <path d="M13 5h12l1.500 13c4 3 10 3.500 13.500 5.500c2.500 1.500 3 4 3 7.500H10c-1 -9 1.500 -16 3 -26z" />
      <path class="cut-line" d="M20 11h5M20.500 16h5" fill="none" stroke-width="2.600" />
      <path d="M15 31v7M36 31v7M5 38h37a4 4 0 0 0 4 -4" fill="none" stroke="currentColor" stroke-width="3.400" stroke-linecap="round" />
    </g>
  ),
  greenhouse: (
    <g fill="currentColor">
      <path d="M12 6l6 6l6 -8l6 8l6 -6v11a12 12 0 0 1 -24 0z" />
      <path d="M22.300 28h3.400v16h-3.400z" />
      <path d="M22.500 42C12 42 8 35 7 28c8 0 14 5 15.500 14zM25.500 42C36 42 40 35 41 28c-8 0 -14 5 -15.500 14z" />
    </g>
  ),
  pool: (
    <g fill="currentColor">
      <circle cx="35" cy="14" r="5" />
      <path d="M7 26L20 13a3 3 0 0 1 4.200 0L34 24.500l-5 2.500q-4 -3 -8 0t-8 0z" />
      <path d="M4 33q5 -4.500 10 0t10 0t10 0t10 0M4 41.500q5 -4.500 10 0t10 0t10 0t10 0" fill="none" stroke="currentColor" stroke-width="3.400" stroke-linecap="round" />
    </g>
  ),
  charger: (
    <g fill="currentColor">
      <path d="M9 4h18a3 3 0 0 1 3 3v33h3v4H3v-4h3V7a3 3 0 0 1 3 -3z" />
      <path class="cut" d="M20 9L10.500 23H17L15 33L25.500 18.500H19z" />
      <path d="M30 21h4a4 4 0 0 1 4 4v8a3.500 3.500 0 0 0 7 0V18l-6 -7" fill="none" stroke="currentColor" stroke-width="3.400" stroke-linecap="round" stroke-linejoin="round" />
    </g>
  ),
  shipyard: (
    <g fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round">
      <circle cx="24" cy="9" r="4.500" />
      <path d="M24 14V43M15 21H33M6 29C7 38 14 43 24 43S41 38 42 29M6 29l-2 6M6 29l6 3.500M42 29l2 6M42 29l-6 3.500" />
    </g>
  ),
} satisfies Record<GlyphName, ComponentChildren>;

/** A company on a tile in the colour of its district. */
export function CompanyTile({ kind, area }: { kind: CustomerKind; area: Area }) {
  const { mark, ink } = LOOK[area];
  return (
    <svg class="tile" viewBox="-8 -8 64 64" style={{ color: ink, '--tile': mark }} aria-hidden="true">
      <rect x="-8" y="-8" width="64" height="64" rx="12" fill={mark} />
      {GLYPHS[kind]}
    </svg>
  );
}

/** The bare glyph inside another drawing. `tile` is the colour behind it. */
export function Glyph({ kind, x, y, size, color, tile }: { kind: GlyphName; x: number; y: number; size: number; color: string; tile: string }) {
  return (
    <svg x={x} y={y} width={size} height={size} viewBox="0 0 48 48" style={{ color, '--tile': tile }} aria-hidden="true">
      {GLYPHS[kind]}
    </svg>
  );
}

/** Marks that carry meaning wherever colour alone would not do. */
const SIGNS = {
  yes: 'M6 25L18 37L42 11',
  no: 'M10 10L38 38M38 10L10 38',
  phone: 'M14 5L20 5L24 16L18 20C20 26 23 29 29 31L33 25L43 29V36C43 40 40 43 36 43C20 42 6 28 5 12C5 8 8 5 12 5z',
  bolt: 'M27 4L11 27H22L19 44L37 20H25z',
  clock: 'M24 4a20 20 0 1 0 .01 0M24 13V25L32 30',
  people: 'M16 22a8 8 0 1 0 -.01 0M3 42c0 -9 6 -14 13 -14s13 5 13 14M33 21a7 7 0 1 0 -4 -12M34 28c6 0 11 5 11 13',
  arrow: 'M5 24H42M29 11L42 24L29 37',
  down: 'M24 5V42M11 29L24 42L37 29',
  up: 'M24 43V6M11 19L24 6L37 19',
  pause: 'M16 9V39M32 9V39',
  play: 'M14 8L38 24L14 40z',
  sound: 'M5 18H13L24 8V40L13 30H5zM31 17a10 10 0 0 1 0 14M36 11a19 19 0 0 1 0 26',
  mute: 'M5 18H13L24 8V40L13 30H5zM31 18L43 30M43 18L31 30',
  full: 'M6 17V6H17M31 6H42V17M42 31V42H31M17 42H6V31',
  skip: 'M8 9L27 24L8 39zM36 9V39',
  qr: 'M6 6H20V20H6zM28 6H42V20H28zM6 28H20V42H6zM28 28H34V34H28zM42 28V42H36',
  back: 'M43 24H6M19 11L6 24L19 37',
  plus: 'M24 8V40M8 24H40',
  pen: 'M8 40L11 29L33 7L41 15L19 37zM27 13L35 21',
  tag: 'M6 6H23L42 25L25 42L6 23zM15 15V15.100',
  hold: 'M18 28V10a4.500 4.500 0 0 1 9 0V23L37 26C40 27 41 29 40 32L37 43H20L9 32C7 28 12 24 15 26z',
  scales: 'M24 6V42M14 42H34M9 14H39M9 14L4 28H14zM39 14L34 28H44z',
  goal: 'M24 5a19 19 0 1 0 .01 0M24 14a10 10 0 1 0 .01 0M24 24V24.100',
  star: 'M24 5L30 18L44 19.500L33.500 29L36.500 43L24 36L11.500 43L14.500 29L4 19.500L18 18z',
  nostar: 'M24 5L30 18L44 19.500L33.500 29L36.500 43L24 36L11.500 43L14.500 29L4 19.500L18 18z',
  say: 'M6 8H42V33H25L14 42V33H6z',
  eye: 'M3 24C10 12 17 9 24 9S38 12 45 24C38 36 31 39 24 39S10 36 3 24zM24 17a7 7 0 1 0 .01 0',
  warn: 'M24 6L44 41H4zM24 19V28M24 34.500V34.600',
  screen: 'M4 8H44V34H4zM16 42H32M24 34V42',
  bell: 'M12 34V21a12 12 0 0 1 24 0V34L41 38H7zM21 43H27',
  cup: 'M7 16H34V30a9 9 0 0 1 -9 9H16a9 9 0 0 1 -9 -9zM34 19H37a5.500 5.500 0 0 1 0 11H34M15 5V9M25 5V9',
  list: 'M18 11H42M18 24H42M18 37H42M8 11V11.100M8 24V24.100M8 37V37.100',
  dots: 'M9 24V24.100M24 24V24.100M39 24V24.100',
} as const;
export type SignName = keyof typeof SIGNS;
const FILLED: readonly SignName[] = ['bolt', 'play', 'phone', 'star'];

export function Sign({ name, label }: { name: SignName; label?: string }) {
  const filled = FILLED.includes(name);
  return (
    <svg class="sign" viewBox="0 0 48 48" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : 'true'}>
      <path d={SIGNS[name]} fill={filled ? 'currentColor' : 'none'} stroke="currentColor" stroke-width={filled ? 2 : 5} stroke-linecap="round" stroke-linejoin="round" />
    </svg>
  );
}
