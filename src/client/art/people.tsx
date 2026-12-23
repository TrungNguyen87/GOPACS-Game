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

/** Two neighbours. `both` when there is no turn: then they talk at the same time, as people do. */
export function Talkers({ who }: { who: 'left' | 'right' | 'both' | null }) {
  const person = (x: number, flip: boolean, body: string, skin: string, hair: string, talks: boolean) => (
    <g transform={`translate(${x} 0)${flip ? ' scale(-1 1)' : ''}`}><Figure body={body} skin={skin} hair={hair} talks={talks} /></g>
  );
  const bubble = (x: number, y: number, flip: boolean) => (
    <g transform={`translate(${x} ${y})${flip ? ' scale(-1 1)' : ''}`}>
      <g class="bubble">
        <path d="M-150 40H170a34 34 0 0 1 34 34V174a34 34 0 0 1 -34 34H-60L-132 262L-116 208H-150a34 34 0 0 1 -34 -34V74a34 34 0 0 1 34 -34z" fill="#fff" stroke="#c3cdd5" stroke-width="4" />
        <path d="M-130 86H150M-130 124H120M-130 162H60" stroke="#c3cdd5" stroke-width="14" stroke-linecap="round" />
      </g>
    </g>
  );
  const left = who === 'left' || who === 'both';
  const right = who === 'right' || who === 'both';
  return (
    <svg class="talkers" viewBox="0 0 1200 560" aria-hidden="true">
      {person(250, false, '#145ec1', '#e8b48e', '#4a2c1a', left)}
      {person(950, true, '#c43c0a', '#a86f4c', '#1d1a1a', right)}
      {left && bubble(590, who === 'both' ? -34 : 0, false)}
      {right && bubble(610, who === 'both' ? 190 : 0, true)}
    </svg>
  );
}
