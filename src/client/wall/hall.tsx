import { useT } from '../text/lang';

/** The door of the day-ahead market as a symbol: before or after twelve. */
export function Door({ open }: { open: boolean }) {
  return (
    <svg class="door" viewBox="0 0 48 48" aria-hidden="true">
      <path d="M5 45V5H43V45z" fill={open ? '#ffd98a' : '#1f5a4c'} />
      {open
        ? <path d="M5 5L16 11V41L5 45zM43 5L32 11V41L43 45z" fill="#1f5a4c" />
        : <path d="M24 5V45M18 24V27M30 24V27" stroke="#fff" stroke-width="3.5" stroke-linecap="round" />}
      <path d="M5 45V5H43V45" fill="none" stroke="#15181d" stroke-width="5" stroke-linejoin="round" />
    </svg>
  );
}

/** Seconds after which the doors hit each other. The sound waits for it. */
export const SLAM_S = 1.35;

const STALLS = [
  { x: 262, y: 452, people: ['#145ec1', '#8a4330'] },
  { x: 418, y: 436, people: ['#20304a'] },
  { x: 574, y: 456, people: ['#1f5a4c', '#8d2157'] },
  { x: 730, y: 438, people: ['#145ec1'] },
] as const;

/** The hall of the day-ahead market: who has to sell or buy power for tomorrow, can do that here until twelve. */
export function MarketHall({ state }: { state: 'open' | 'closing' | 'closed' }) {
  const { sign, open, closed } = useT().wall.gate;
  const plate = (text: string, class_: string) => (
    <g class={`plate ${class_}`}>
      <path d="M390 356L460 316M710 356L640 316" stroke="#f0e7da" stroke-width="5" />
      <rect x="290" y="354" width="520" height="88" rx="12" />
      <text x="550" y="416" text-anchor="middle">{text}</text>
    </g>
  );
  return (
    <svg class={`hall ${state}`} viewBox="0 0 1100 620" role="img" aria-label={`${sign}: ${state === 'open' ? open : closed}`}>
      <path d="M40 620V170L550 24L1060 170V620z" fill="#a4533c" />
      <path d="M550 24L1060 170V206L550 60L40 206V170z" fill="#f0e7da" />
      <path d="M40 620V206L90 192V620zM1010 620V192L1060 206V620z" fill="#8a4330" />
      <rect x="150" y="186" width="800" height="92" rx="10" fill="#15181d" />
      <text x="550" y="250" text-anchor="middle" class="hall-sign">{sign}</text>
      <rect x="220" y="306" width="660" height="314" fill="#ffd98a" />
      {STALLS.map(({ x, y, people }) => (
        <g key={x}>
          {people.map((colour, i) => (
            <g key={i} fill={colour}><circle cx={x + 34 + i * 52} cy={y + 58} r="17" /><path d={`M${x + 8 + i * 52} 620v-72a26 26 0 0 1 52 0v72z`} /></g>
          ))}
          <path d={`M${x} ${y + 92}h118v${528 - y}h-118z`} fill="#c98a3c" />
          <path d={`M${x - 8} ${y + 26}h134l-15 -36H${x + 7}z`} fill="#c43c0a" />
          <path d={`M${x + 2} ${y + 26}v70M${x + 116} ${y + 26}v70`} stroke="#7a4a26" stroke-width="6" />
        </g>
      ))}
      {state === 'open' && plate(open, 'open')}
      {state !== 'open' && (
        <>
          <svg x="220" y="306" width="660" height="314" viewBox="220 306 660 314">
            <g class="leaf left"><rect x="220" y="306" width="330" height="314" fill="#1f5a4c" /><path d="M250 336h270v110H250zM250 470h270v122H250z" fill="none" stroke="#17443a" stroke-width="8" /><circle cx="526" cy="466" r="11" fill="#eaa82b" /></g>
            <g class="leaf right"><rect x="550" y="306" width="330" height="314" fill="#1f5a4c" /><path d="M580 336h270v110H580zM580 470h270v122H580z" fill="none" stroke="#17443a" stroke-width="8" /><circle cx="574" cy="466" r="11" fill="#eaa82b" /></g>
          </svg>
          {state === 'closing' && plate(open, 'open')}
          {plate(closed, 'closed')}
        </>
      )}
    </svg>
  );
}
