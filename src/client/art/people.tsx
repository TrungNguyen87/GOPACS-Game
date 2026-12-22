/** Somebody seen from the side, looking to the right. Drawn 560 high, standing on the bottom edge. */
export function Figure({ body, skin, hair, talks }: { body: string; skin: string; hair: string; talks: boolean }) {
  return (
    <g class={talks ? 'talks' : ''}>
      <path d="M-150 560C-150 420 -90 360 0 360S150 420 150 560z" fill={body} />
      <path d="M-26 300h64v84a32 32 0 0 1 -64 0z" fill={skin} />
      <ellipse cx="8" cy="232" rx="86" ry="102" fill={skin} />
      <path d="M-88 246C-112 120 -30 92 30 104C96 112 104 164 92 190C60 196 6 180 -22 150C-34 190 -46 210 -58 214C-66 236 -70 250 -88 246z" fill={hair} />
      <path d="M86 220l32 42l-38 12z" fill={skin} />
      {talks
        ? <path class="mouth" d="M44 282q26 22 44 -6q-8 34 -30 30q-14 -4 -14 -24z" fill="#7c2f28" />
        : <path d="M46 286q20 12 38 -4" fill="none" stroke="#7c2f28" stroke-width="6" stroke-linecap="round" />}
      <circle cx="52" cy="222" r="8" fill="#15181d" />
    </g>
  );
}
