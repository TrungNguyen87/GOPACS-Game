import type { ComponentChildren } from 'preact';
import { useId, useMemo } from 'preact/hooks';
import { LOOK } from '../areas';
import './city.css';

/**
 * The city: four districts of 480 units wide behind one quay, each with its own
 * substation. Light always comes from the left. Colours that change with the weather
 * are CSS variables (city.css), so one drawing serves dusk, sun and storm.
 *
 * Every district is drawn twice: `Base` (walls, lit by the sky) and `Lights` (windows
 * and lamps, drawn over the evening tint). Lights go out when a district loses power.
 */

export const DISTRICT_WIDTH = 480;
export const PICTURE = { width: DISTRICT_WIDTH * 4, height: 540 };
const QUAY = 420;
/** Height of the tallest roof, with some air above it. */
const SKYLINE = 330;

type Shape = ComponentChildren;

/** A box with a lit top edge and a shaded right side. */
function Box({ x, w, h, fill, y = QUAY, side = 0.16 }: { x: number; w: number; h: number; fill: string; y?: number; side?: number }) {
  const s = Math.min(26, w * side);
  return (
    <g>
      <rect x={x} y={y - h} width={w} height={h} fill={fill} />
      <rect x={x + w - s} y={y - h} width={s} height={h} class="shade" />
      <rect x={x} y={y - h} width={w} height="4" class="edge" />
    </g>
  );
}

/** Rows of windows. The pattern of lit windows is fixed per `seed`, so nothing flickers between renders. */
function Windows({ x, y, cols, rows, w, h, dx, dy, seed = 1 }: { x: number; y: number; cols: number; rows: number; w: number; h: number; dx: number; dy: number; seed?: number }) {
  const cells = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const lit = (seed * 7 + r * 5 + c * 11 + r * c * 3) % 5 !== 0;
      cells.push(<rect key={`${r}-${c}`} x={x + c * dx} y={y + r * dy} width={w} height={h} class={lit ? 'win lit' : 'win'} />);
    }
  }
  return <g>{cells}</g>;
}

function Tree({ x, s = 1 }: { x: number; s?: number }) {
  return (
    <g transform={`translate(${x} ${QUAY}) scale(${s})`}>
      <rect x="-3" y="-26" width="6" height="26" fill="#5b4436" />
      <circle cx="0" cy="-44" r="23" class="leaf" />
      <circle cx="-13" cy="-34" r="15" class="leaf" />
      <circle cx="14" cy="-33" r="15" class="leaf" />
      <path d="M6 -66a23 23 0 0 1 8 45a15 15 0 0 0 15 -12a15 15 0 0 0 -8 -14a23 23 0 0 0 -15 -19z" class="shade" />
    </g>
  );
}

export function Turbine({ x, y, s, pace }: { x: number; y: number; s: number; pace: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M-4 0L-2 -190H2L5 0z" class="mast" />
      <g transform="translate(0 -190)">
        <g class="rotor" style={{ animationDuration: `${pace}s` }}>
          {[0, 120, 240].map((a) => (
            <path key={a} transform={`rotate(${a})`} d="M-3 0C-8 -26 -4 -70 0 -104C3 -70 5 -26 3 0z" class="mast" />
          ))}
        </g>
        <circle r="6" class="mast" />
      </g>
    </g>
  );
}

// ---------------------------------------------------------------- districts

/** Hemweg: harbour. Power station, tanks, container crane, cold store. */
const Hemweg = {
  Base: (): Shape => (
    <g>
      <path d="M196 420L202 176H226L232 420z" fill="#c9c2b6" />
      <path d="M216 420L217 176H226L232 420z" class="shade" />
      <path d="M200 252H228L229 278H199zM201 200H227L228 226H200z" fill="#c8402f" />
      <Box x={128} w={128} h={132} fill="#a7a59b" />
      <Box x={148} w={64} h={168} fill="#bdbab0" y={420} />
      <g>
        <path d="M30 420V332Q72 312 114 332V420z" fill="#dcd8cd" />
        <path d="M94 420V325Q106 327 114 332V420z" class="shade" />
        <path d="M30 332Q72 312 114 332" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="4" />
        <path d="M30 356H114M30 386H114" stroke="#000" stroke-opacity=".1" stroke-width="3" />
      </g>
      <Box x={268} w={150} h={70} fill="#e9e6dc" />
      <path d="M268 378H418" stroke="#e0a01f" stroke-width="7" />
      {[0, 1, 2, 3].map((i) => (
        <rect key={i} x={280 + i * 33} y="394" width="20" height="26" fill="#6b706f" />
      ))}
      {/* container crane */}
      <g stroke="#e0a01f" stroke-width="7" fill="none" stroke-linecap="square">
        <path d="M330 420V214M392 420V214M330 300H392M330 256L392 300" />
        <path d="M276 226H470M361 180V226M361 180L286 226M361 180L462 226" stroke-width="5" />
      </g>
      <path d="M448 229V268" stroke="#333" stroke-width="2" />
      <Container x={426} y={284} fill="#2c6e91" />
      <Container x={424} y={420} fill="#b5432f" />
      <Container x={424} y={403} fill="#2f8577" />
    </g>
  ),
  Lights: (): Shape => (
    <g>
      <Windows x={160} y={270} cols={3} rows={5} w={10} h={14} dx={15} dy={26} seed={3} />
      <Windows x={222} y={304} cols={2} rows={4} w={9} h={11} dx={14} dy={25} seed={5} />
      <circle cx="207" cy="173" r="4" class="beacon" />
      <circle cx="361" cy="177" r="4" class="beacon" />
    </g>
  ),
};

function Container({ x, y, fill }: { x: number; y: number; fill: string }) {
  return (
    <g>
      <rect x={x} y={y - 16} width="46" height="16" fill={fill} />
      <path d={`M${x + 8} ${y - 14}v12m8 -12v12m8 -12v12m8 -12v12`} stroke="#000" stroke-opacity=".18" stroke-width="3" />
    </g>
  );
}

/** Noord Papaverweg: old shipyard, tower, workers' houses, bus depot. */
const Noord = {
  Base: (): Shape => (
    <g>
      {/* tower with the turned crown */}
      <Box x={196} w={58} h={226} fill="#e6e3dc" />
      <path d="M188 196L250 178L264 200L200 216z" fill="#f4f1ea" />
      <path d="M200 216L264 200V214L202 230z" class="shade" />
      {/* shipyard hall with saw-tooth roof */}
      <path d="M18 420V330L56 296V330L94 296V330L132 296V330L170 296V420z" fill="#9c4a37" />
      <path d="M56 296V330L18 330z M94 296V330L56 330z M132 296V330L94 330z M170 296V330L132 330z" fill="#c9dce0" fill-opacity=".85" />
      <path d="M150 420V314L170 296V420z" class="shade" />
      <rect x="66" y="356" width="56" height="64" fill="#3c4a50" />
      <path d="M94 356V420M66 378H122M66 400H122" stroke="#fff" stroke-opacity=".16" stroke-width="2" />
      {/* houses */}
      {[0, 1, 2].map((i) => (
        <g key={i} transform={`translate(${270 + i * 44} 0)`}>
          <path d="M0 420V356L21 328L42 356V420z" fill={['#b9603f', '#d8b183', '#a94f3a'][i]} />
          <path d="M34 420V346L42 356V420z" class="shade" />
          <path d="M-3 358L21 325L45 358" fill="none" stroke="#5a3428" stroke-width="5" stroke-linejoin="round" />
        </g>
      ))}
      {/* depot with solar roof */}
      <Box x={408} w={66} h={54} fill="#dfe4e2" />
      <path d="M408 366L416 352H474V366z" fill="#28527a" />
      <path d="M430 352L424 366M446 352L441 366M462 352L458 366" stroke="#fff" stroke-opacity=".35" stroke-width="1.5" />
      <Tree x={182} s={0.72} />
    </g>
  ),
  Lights: (): Shape => (
    <g>
      <Windows x={204} y={240} cols={3} rows={8} w={9} h={11} dx={14} dy={20} seed={2} />
      {[0, 1, 2].map((i) => (
        <Windows key={i} x={278 + i * 44} y={370} cols={2} rows={2} w={9} h={13} dx={16} dy={23} seed={i + 1} />
      ))}
      <Windows x={416} y={382} cols={4} rows={1} w={9} h={22} dx={14} dy={0} seed={4} />
    </g>
  ),
};

/** Hoogte Kadijk: canal houses and the windmill. */
const HOUSES = [
  { x: 14, w: 46, h: 176, fill: '#7a3b2e', gable: 'step' },
  { x: 62, w: 42, h: 196, fill: '#d9b48a', gable: 'bell' },
  { x: 106, w: 48, h: 164, fill: '#4e5b62', gable: 'spout' },
  { x: 156, w: 44, h: 206, fill: '#a34a36', gable: 'neck' },
  { x: 202, w: 46, h: 172, fill: '#e4d6bd', gable: 'step' },
  { x: 250, w: 42, h: 188, fill: '#8d4a3a', gable: 'bell' },
] as const;

function gablePath(x: number, w: number, top: number, kind: (typeof HOUSES)[number]['gable']): string {
  const r = x + w;
  const m = x + w / 2;
  switch (kind) {
    case 'step':
      return `M${x} ${QUAY}V${top}h${w * 0.14}v-11h${w * 0.14}v-11h${w * 0.14}v-11h${w * 0.16}v11h${w * 0.14}v11h${w * 0.14}v11H${r}V${QUAY}z`;
    case 'bell':
      return `M${x} ${QUAY}V${top}C${x + 3} ${top - 22} ${m - 12} ${top - 12} ${m - 8} ${top - 34}H${m + 8}C${m + 12} ${top - 12} ${r - 3} ${top - 22} ${r} ${top}V${QUAY}z`;
    case 'neck':
      return `M${x} ${QUAY}V${top}C${x + 9} ${top} ${m - 10} ${top - 8} ${m - 10} ${top - 32}L${m} ${top - 42}L${m + 10} ${top - 32}C${m + 10} ${top - 8} ${r - 9} ${top} ${r} ${top}V${QUAY}z`;
    default:
      return `M${x} ${QUAY}V${top}L${m - 5} ${top - 30}v-7h10v7L${r} ${top}V${QUAY}z`;
  }
}

const Kadijk = {
  Base: (): Shape => (
    <g>
      {HOUSES.map((h) => {
        const path = gablePath(h.x, h.w, QUAY - h.h, h.gable);
        return (
          <g key={h.x}>
            <path d={path} fill={h.fill} />
            <rect x={h.x + h.w - 8} y={QUAY - h.h} width="8" height={h.h} class="shade" />
            <path d={path} fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="2.5" clip-path={`inset(0 0 ${h.h}px 0)`} />
            <rect x={h.x + h.w / 2 - 6} y={QUAY - 25} width="12" height="25" fill="#2b2320" />
          </g>
        );
      })}
      {/* windmill */}
      <g transform="translate(388 0)">
        <path d="M-40 420L-34 330H34L40 420z" fill="#a4553d" />
        <path d="M18 420L15 330H34L40 420z" class="shade" />
        <path d="M-34 330L-20 206H20L34 330z" fill="#6d5641" />
        <path d="M6 330L4 206H20L34 330z" class="shade" />
        <path d="M-20 206C-20 186 20 186 20 206z" fill="#4a3a2d" />
        <path d="M-56 332H56M-56 318H56M-56 332V318M-28 332V318M0 332V318M28 332V318M56 332V318" stroke="#f1ece0" stroke-width="3.5" />
        <path d="M-50 334L-36 352M50 334L36 352" stroke="#f1ece0" stroke-width="3.5" />
        <rect x="-8" y="392" width="16" height="28" fill="#2f6b4f" />
      </g>
      <Tree x={318} s={0.8} />
      <Tree x={462} s={0.74} />
    </g>
  ),
  /** Drawn last so the sails pass in front. */
  Lights: (): Shape => (
    <g>
      {HOUSES.map((h, i) => (
        <Windows key={h.x} x={h.x + 7} y={QUAY - h.h + 14} cols={2} rows={Math.floor((h.h - 48) / 31)} w={12} h={19} dx={h.w - 26} dy={31} seed={i + 2} />
      ))}
      <rect x="382" y="356" width="12" height="16" class="win lit" />
      <rect x="383" y="270" width="10" height="13" class="win lit" />
      <g transform="translate(388 214)">
        <g class="rotor sails">
          {[0, 90, 180, 270].map((a) => (
            <g key={a} transform={`rotate(${a})`}>
              <path d="M0 0V-112" stroke="#3a2d23" stroke-width="5" />
              <path d="M3 -24H22V-110H3M3 -45H22M3 -67H22M3 -89H22" fill="#f4eee0" fill-opacity=".85" stroke="#3a2d23" stroke-width="2" />
            </g>
          ))}
          <circle r="7" fill="#c8402f" />
        </g>
      </g>
    </g>
  ),
};

/** Watergraafsmeer: data centres, ice rink, greenhouse, trees. */
const Watergraafsmeer = {
  Base: (): Shape => (
    <g>
      <Box x={150} w={88} h={222} fill="#39424e" />
      <Box x={222} w={60} h={164} fill="#59636f" />
      <path d="M160 198V190H176V198M184 198V186H204V198M212 198V191H226V198" fill="#8c949d" />
      {/* ice rink */}
      <path d="M8 420V372Q74 306 140 372V420z" fill="#e8eef0" />
      <path d="M112 420V350Q128 360 140 372V420z" class="shade" />
      <path d="M8 372Q74 306 140 372" fill="none" stroke="#8d2157" stroke-width="7" />
      <rect x="54" y="384" width="40" height="36" fill="#43505a" />
      {/* greenhouse */}
      <path d="M296 420V372L319 350L342 372L365 350L388 372L411 350L434 372V420z" class="glass" />
      <path d="M296 420V372L319 350L342 372L365 350L388 372L411 350L434 372V420zM342 372V420M388 372V420M319 350V420M365 350V420M411 350V420M296 394H434" fill="none" stroke="#fff" stroke-width="2.5" />
      <path d="M300 420v-12q6 -9 11 0q6 -9 11 0q6 -9 11 0q6 -9 11 0q6 -9 11 0q6 -9 11 0q6 -9 11 0q6 -9 11 0q6 -9 11 0q6 -9 11 0q6 -9 11 0q6 -9 9 0v12z" class="leaf" />
      <Tree x={452} s={0.95} />
      <Tree x={286} s={0.6} />
    </g>
  ),
  Lights: (): Shape => (
    <g>
      {Array.from({ length: 9 }, (_, i) => (
        <rect key={i} x="162" y={216 + i * 21} width={i % 3 === 1 ? 40 : 52} height="5" class="led" />
      ))}
      {Array.from({ length: 6 }, (_, i) => (
        <rect key={i} x="233" y={272 + i * 21} width={i % 2 ? 22 : 32} height="5" class="led" />
      ))}
      <path d="M62 392H86V412H62z" class="win lit" />
      <path d="M299 392V374L319 355L339 374V392zM345 392V374L365 355L385 374V392zM391 392V374L411 355L431 374V392z" class="grow" />
    </g>
  ),
};

/** In the order of the picture, from the harbour in the west to the east. */
const DISTRICTS = [Hemweg, Noord, Kadijk, Watergraafsmeer];

/** Cables hang between the pylons: a dip in every span, for the upper and the lower arms. */
const WIRES = [-190, -152]
  .flatMap((arm) => [0, 1, 2, 3].map((i) => {
    const y = QUAY + arm;
    return `M${i * 480} ${y}Q${i * 480 + 240} ${y + 74} ${(i + 1) * 480} ${y}`;
  }))
  .join('');

function Pylon({ x }: { x: number }) {
  return (
    <g transform={`translate(${x} ${QUAY})`} class="pylon">
      <path d="M-18 0L-5 -150L0 -238L5 -150L18 0M-13 -56L10 -90M13 -56L-10 -90M-9 -100L7 -128M9 -100L-7 -128M-34 -190H34L0 -206zM-44 -152H44L0 -168z" />
    </g>
  );
}

/** The transformer yard on the quay. `mark` is the colour of the district. */
function Substation({ x, mark }: { x: number; mark: string }) {
  return (
    <g transform={`translate(${x} ${QUAY})`} class="substation">
      <circle cx="36" cy="-26" r="78" class="heat" />
      <rect x="-14" y="-6" width="102" height="8" fill="#6d7276" />
      <rect x="0" y="-44" width="44" height="38" fill="#8d979d" />
      <rect x="34" y="-44" width="10" height="38" class="shade" />
      <path d="M6 -38V-12M13 -38V-12M20 -38V-12M27 -38V-12" stroke="#5d666c" stroke-width="3" />
      <path d="M9 -44V-62M22 -44V-62M35 -44V-62" stroke="#d9dcdd" stroke-width="5" stroke-linecap="round" stroke-dasharray="3 3.5" />
      <rect x="52" y="-58" width="30" height="52" fill={mark} />
      <rect x="75" y="-58" width="7" height="52" class="shade" />
      <path d="M69 -50L59 -31H66L62 -14L75 -36H67z" fill="#fff" />
    </g>
  );
}

const SUBSTATION_X = [16, 24, 306, 330];

function Clouds() {
  const cloud = 'M0 0a26 26 0 0 1 26 -26a40 40 0 0 1 74 -10a32 32 0 0 1 52 16a22 22 0 0 1 26 20z';
  return (
    <g class="clouds">
      <path transform="translate(150 118) scale(1.1)" d={cloud} />
      <path transform="translate(700 80) scale(.8)" d={cloud} />
      <path transform="translate(1130 132) scale(1.25)" d={cloud} />
      <path transform="translate(1600 92)" d={cloud} />
    </g>
  );
}

function Eagles() {
  const bird = 'M0 0C-10 -12 -26 -16 -44 -12C-32 -8 -22 -2 -14 8C-8 8 -4 10 0 14C4 10 8 8 14 8C22 -2 32 -8 44 -12C26 -16 10 -12 0 0z';
  return (
    <g class="birds">
      {[[0, 0, 1], [-70, 38, 0.8], [64, 46, 0.85], [-134, 84, 0.66], [130, 96, 0.7]].map(([x, y, s]) => (
        <path key={x} transform={`translate(${x} ${y}) scale(${s})`} d={bird} />
      ))}
    </g>
  );
}

/** Falls in three depths; how far a flake has fallen when the picture opens is fixed, like the stars. */
function Snow({ sky }: { sky: number }) {
  return (
    <g class="snow">
      {[0, 1, 2].map((depth) => (
        <g key={depth} style={{ animationDuration: `${16 - depth * 4}s`, '--fall': `${sky + PICTURE.height}px` }}>
          {[-sky - (sky + PICTURE.height), -sky].map((from) => Array.from({ length: 34 }, (_, i) => (
            <circle key={`${from} ${i}`} cx={(i * 577 + depth * 211) % PICTURE.width} cy={from + ((i * 389 + depth * 97) % (sky + PICTURE.height))} r={2.4 + depth * 1.6} />
          )))}
        </g>
      ))}
    </g>
  );
}

export type Scene = 'dusk' | 'night' | 'sun' | 'storm';

export interface CityState {
  scene: Scene;
  /** Substations that are overloaded, by district index. */
  hot?: readonly number[];
  /** Districts without power. */
  dark?: readonly number[];
  /** What was not in the forecast: eagles stop the wind turbines, it snows, or the clouds drift away. */
  surprise?: 'eagles' | 'frost' | 'clouds';
}

const MARKS = Object.values(LOOK).sort((a, b) => a.index - b.index).map((l) => l.mark);

interface CityProps extends CityState {
  /** One district instead of the whole picture. */
  only?: number;
  /** Room above the roofs for a headline. */
  sky?: number;
}

/** A large drawing, and some screens around it change many times per second: it is only made again when it looks different. */
export function City(props: CityProps) {
  return useMemo(() => <Drawing {...props} />, [JSON.stringify(props)]);
}

function Drawing({ scene, hot = [], dark = [], surprise, only, sky = 0 }: CityProps) {
  // Two pictures on one page must not share their gradients.
  const id = useId();
  const shown = only === undefined ? [0, 1, 2, 3] : [only];
  const x0 = (only ?? 0) * DISTRICT_WIDTH;
  // One district is a small picture: its skyline and the quay, without the water.
  const box = only === undefined ? [0, -sky, PICTURE.width, PICTURE.height + sky] : [x0, QUAY - SKYLINE, DISTRICT_WIDTH, SKYLINE + 14];
  return (
    <svg
      class={`city ${scene}${surprise ? ` ${surprise}` : ''}`}
      viewBox={box.join(' ')}
      preserveAspectRatio="xMidYMax slice"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`${id}-sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" class="sky-top" />
          <stop offset="1" class="sky-low" />
        </linearGradient>
        <linearGradient id={`${id}-water`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" class="water-top" />
          <stop offset="1" class="water-low" />
        </linearGradient>
      </defs>
      <rect y={-sky} width={PICTURE.width} height={QUAY + 6 + sky} fill={`url(#${id}-sky)`} />
      {scene === 'night' && <Stars sky={sky} />}
      {/* sun and moon stay clear of the headline, below the clock */}
      {scene !== 'night' && <circle class="sun" cx={scene === 'dusk' ? 1236 : 1560} cy={scene === 'dusk' ? 330 : 96 - sky * 0.25} r={scene === 'dusk' ? 62 : 44} />}
      <Clouds />
      {/* far shore */}
      <path class="far" d="M0 420V352h60v-22h34v22h70v-40h22v40h120l24 -26l24 26h96v-34h40v34h90v-58h16v58h110l20 -20l20 20h100v-30h64v30h80v-48h28v48h130v-24h52v24h96l22 -28l22 28h110v-44h20v44h84v-26h60v26h92v-36h30v36h90V420z" />
      <Turbine x={52} y={404} s={0.94} pace={9} />
      <Turbine x={438} y={404} s={0.78} pace={7} />
      <Turbine x={548} y={404} s={0.86} pace={8} />
      <Turbine x={1838} y={404} s={0.84} pace={8.5} />
      <path class="wires" d={WIRES} />
      {[480, 960, 1440].map((x) => (
        <Pylon key={x} x={x} />
      ))}
      <g id={`${id}-land`}>
        {shown.map((i) => {
          const { Base } = DISTRICTS[i]!;
          return (
            <g key={i} transform={`translate(${i * DISTRICT_WIDTH} 0)`}>
              <Base />
            </g>
          );
        })}
      </g>
      {/* evening or storm light over everything drawn so far */}
      <rect y={-sky} width={PICTURE.width} height={PICTURE.height + sky} class="tint" />
      {scene === 'night' && <path class="moon" transform={`translate(1560 ${96 - sky * 0.25})`} d="M14 -44A46 46 0 1 0 44 18A38 38 0 0 1 14 -44z" />}
      <rect y={QUAY - 2} width={PICTURE.width} height="16" class="quay" />
      <rect y={QUAY + 14} width={PICTURE.width} height={PICTURE.height - QUAY} fill={`url(#${id}-water)`} />
      <use href={`#${id}-land`} class="mirror" transform={`matrix(1 0 0 -.42 0 ${QUAY * 1.42 + 14})`} />
      <path class="ripples" d="M40 456h150M260 474h210M90 498h120M560 462h180M640 492h240M980 452h140M1060 482h260M1380 466h170M1500 496h220M1700 456h160M330 514h180M1180 516h200M800 520h120" />
      {shown.map((i) => {
        const { Lights } = DISTRICTS[i]!;
        const state = `${hot.includes(i) ? ' hot' : ''}${dark.includes(i) ? ' dark' : ''}`;
        return (
          <g key={i} class={`district${state}`} transform={`translate(${i * DISTRICT_WIDTH} 0)`}>
            <Lights />
            <Substation x={SUBSTATION_X[i]!} mark={MARKS[i]!} />
          </g>
        );
      })}
      {only === undefined && <Ferry />}
      {surprise === 'eagles' && <Eagles />}
      {surprise === 'frost' && <Snow sky={sky} />}
    </svg>
  );
}

/** Fixed places, so that the sky looks the same on every visit. */
function Stars({ sky }: { sky: number }) {
  return (
    <g class="stars">
      {Array.from({ length: 46 }, (_, i) => (
        <circle key={i} cx={(i * 397 + 60) % PICTURE.width} cy={-sky + ((i * 211) % (sky + 230)) + 14} r={i % 5 === 0 ? 2.6 : 1.5} />
      ))}
    </g>
  );
}

function Ferry() {
  return (
    <g class="ferry">
      <path d="M0 470H132L120 492H12z" fill="#1f4e79" />
      <path d="M4 477H129" stroke="#fff" stroke-width="3" />
      <rect x="22" y="450" width="88" height="20" fill="#f2f4f5" />
      <rect x="94" y="450" width="16" height="20" class="shade" />
      <rect x="52" y="434" width="28" height="16" fill="#f2f4f5" />
      <path d="M28 455h12v8h-12zM46 455h12v8h-12zM64 455h12v8h-12zM82 455h9v8h-9zM56 438h20v7h-20z" class="win lit" />
      <path d="M-14 492H150" class="ripples" />
    </g>
  );
}
