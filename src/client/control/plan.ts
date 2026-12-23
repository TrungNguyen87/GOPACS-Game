import { DAYS, type DayId, type Level } from '../../core/scenario';
import { buildScript, cardOf, minutesOf, type Beat, type PartKey, type Parts, type Section } from '../../core/script';
import type { ControlView } from '../../core/view';

/**
 * The game as the game master sees it: parts, the rounds in them, and the steps in a round.
 * Rounds that are left out stay visible, because they can still be put back.
 */
export interface Block {
  id: BlockId;
  section: Section;
  /** For a round of a level. */
  day: DayId | null;
  /** The number of this round; null when it is left out. */
  nth: number | null;
  /** Can be left out with this switch. */
  part: PartKey | null;
  out: boolean;
  beats: readonly Beat[];
  minutes: number;
}

export type BlockId = 'join' | 'opening' | 'gate' | `round:${DayId}` | `done:${Level}` | 'check' | 'explain' | 'final' | 'talk' | 'reality';

const EVERYTHING: Parts = { tennet: true, sunday: true, frost: true, clouds: true, check: true, talk: true };
/** `talk` only adds cards: the conversation itself is always there. */
const SWITCHES: Partial<Record<BlockId, PartKey>> = { 'round:tennet': 'tennet', 'round:sunday': 'sunday', 'round:frost': 'frost', 'round:clouds': 'clouds', check: 'check' };

function blockOf({ kind, section, round }: Beat): BlockId {
  if (section === 'start') return 'join';
  if (kind === 'done') return `done:${section as Level}`;
  if (round) return `round:${round}`;
  if (section === 'ahead') return 'opening';
  if (section === 'intra') return 'gate';
  return kind === 'again' ? 'check' : kind === 'debrief' ? 'talk' : (kind as 'explain' | 'final' | 'reality');
}

/** Everything in the order of the game. */
export function planOf(parts: Parts): Block[] {
  const played = buildScript(parts);
  const ids = [...new Set(buildScript(EVERYTHING).map(blockOf))];
  const count: Partial<Record<Section, number>> = {};
  return ids.map((id) => {
    const part = SWITCHES[id] ?? null;
    const out = part !== null && !parts[part];
    const beats = (out ? buildScript(EVERYTHING) : played).filter((b) => blockOf(b) === id);
    const { section, round } = beats[0]!;
    const nth = id.startsWith('round:') && !out ? (count[section] = (count[section] ?? 0) + 1) : null;
    return { id, section, day: id.startsWith('round:') ? round : null, nth, part, out, beats, minutes: minutesOf(beats) };
  });
}

/** Where the game is now. */
export const blockAt = (plan: readonly Block[], beat: string): number => plan.findIndex((b) => !b.out && b.beats.some((x) => x.id === beat));

/** The hour that a round is about, for the run sheet. */
export const hourOf = (day: DayId): number => DAYS[day].hours.at(-1)!.hour;

/** By hand, everything that is said around a step takes about as long again as this part of it. */
const TALKING = 0.65;
/** The conversation at the end has no clock. The last card is only a list to look at. */
const minutesFor = (card: string): number => (card === 'left' ? 1 : 2);

/** Minutes until the end, with the talking: `minutes` is only what the clocks and the texts take. */
export function expected({ parts, beat, stage, minutes, auto }: Pick<ControlView, 'parts' | 'beat' | 'stage' | 'minutes' | 'auto'>): number {
  const talk = buildScript(parts).find((b) => b.kind === 'debrief')!;
  const passed = beat === talk.id ? talk.stages.findIndex((s) => s.id === stage) : beat === 'reality' ? talk.stages.length : 0;
  const cards = talk.stages.slice(passed).filter((s) => !cardOf(s.id).answered);
  return Math.round(minutes * (auto ? 1 : 1 + TALKING) + cards.reduce((sum, s) => sum + minutesFor(s.id), 0));
}

/** Position of a step within its block, counted in steps that the game master sees. */
export function stepIn(block: Block, at: string): { n: number; of: number } {
  const all = block.beats.flatMap((b) => b.stages.map((s) => `${b.id}/${s.id}`));
  return { n: all.indexOf(at) + 1, of: all.length };
}
