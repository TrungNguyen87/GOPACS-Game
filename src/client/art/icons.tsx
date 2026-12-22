import type { ComponentChildren } from 'preact';

/**
 * One glyph per company, 48 x 48, in the text colour of its tile. `cut` shapes show the
 * tile colour through, so a glyph needs no colours of its own and works on every tile.
 */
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
      <path d="M4 30h19v12H4zM25 30h19v12H25zM14.5 16h19v12h-19z" />
      <path class="cut" d="M8 33h2v6H8zM12.500 33h2v6h-2zM17 33h2v6h-2zM29 33h2v6h-2zM33.500 33h2v6h-2zM38 33h2v6h-2zM18.500 19h2v6h-2zM23 19h2v6h-2zM27.500 19h2v6h-2z" />
      <path d="M22.500 4h3v6l6 5h-15l6 -5z" />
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
} satisfies Record<string, ComponentChildren>;

export type GlyphName = keyof typeof GLYPHS;

/** A company on a tile in the colour of its district. */
export function CompanyTile({ kind, mark, ink, size }: { kind: GlyphName; mark: string; ink: string; size?: string }) {
  return (
    <svg class="tile" viewBox="-8 -8 64 64" style={{ color: ink, '--tile': mark, ...(size ? { width: size, height: size } : {}) }} aria-hidden="true">
      <rect x="-8" y="-8" width="64" height="64" rx="12" fill={mark} />
      {GLYPHS[kind]}
    </svg>
  );
}
