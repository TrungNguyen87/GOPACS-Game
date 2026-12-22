import {
  addHeld, canOrder, closeAuction, closeOrders, freeOrder, holdLength, isComputer, openAuction, openOrders,
  placeContractBid, placeOrder, prepareDay, prepareSeason, readMeters, ring, HOLD,
} from './engine';
import { cleanName } from './ids';
import type { ClientMsg, Lang, Refusal } from './protocol';
import { CHECKS, QUESTIONS, type CheckId } from './questions';
import { HOST, type Actor } from './runner';
import { DAYS, helpingMove, MIN_COMPANIES, MOVES, SEASONS } from './scenario';
import { ALL_PARTS, buildScript, type Beat, type Parts } from './script';
import { answerKey, tapKey } from './score';
import { MARGIN, type Player, type State } from './state';
import { firstOrder, hasReview, hostView, playerView, type HostView, type Live, type PlayerView } from './view';

export interface NewRoom {
  code: string;
  hostToken: string;
  lang: Lang;
  now: number;
}

export interface Changes {
  /** Everybody needs a new view. */
  all: boolean;
  /** Only these players do. */
  who: ReadonlySet<Actor>;
  /** Something changed that must survive a restart. */
  save: boolean;
}

export const MAX_PLAYERS = 120;
const LIFETIME_MS = 24 * 3600_000;
/** Once everybody is done the clock runs out this soon: enough to see your own choice. */
const GRACE_MS = 1800;
const LONGER_MS = 20_000;
/** A phone keeps ringing at least this long, so that the room sees and hears it. */
const RING_MS = 6000;
/** Talking is pointless when nearly everybody already has it right. */
const AGREED = 0.85;

/**
 * One game. Messages and the clock go in, views come out; there is no input or output
 * in here, so a complete game can be played in a unit test within milliseconds.
 */
export class Room {
  private script: Beat[];
  private readonly online = new Set<string>();
  /** On their way back after a crash; until the next step the clock waits for them. */
  private readonly expected = new Set<string>();
  private readonly down = new Map<string, number>();
  private changedAll = false;
  private changedWho = new Set<Actor>();
  private mustSave = false;

  private constructor(private readonly s: State) {
    this.script = buildScript(s.parts);
  }

  static create(options: NewRoom): Room {
    return new Room({
      v: 1,
      code: options.code,
      hostToken: options.hostToken,
      lang: options.lang,
      parts: { ...ALL_PARTS },
      openedAt: options.now,
      beat: 0,
      stage: 0,
      startedAt: options.now,
      endsAt: null,
      pausedLeft: null,
      seats: [],
      players: [],
      banned: [],
      count: 0,
      seq: 0,
      seasons: {},
      days: {},
      answers: {},
      heard: {},
    });
  }

  /** Null when the saved game is from an incompatible version. */
  static restore(saved: string): Room | null {
    const state = JSON.parse(saved) as State;
    return state.v === 1 ? new Room(state) : null;
  }

  serialise(): string {
    return JSON.stringify(this.s);
  }

  // ---------------------------------------------------------------- who is who

  publicInfo(): { lang: Lang; full: boolean } {
    return { lang: this.s.lang, full: this.s.players.length >= MAX_PLAYERS };
  }

  helloHost(token: string): { actor: Actor } | { error: Refusal } {
    return token === this.s.hostToken ? { actor: HOST } : { error: 'token' };
  }

  helloPlayer(msg: { token: string; name?: string }, now: number): { actor: Actor } | { error: Refusal } {
    const known = this.s.players.find((p) => p.token === msg.token);
    if (known) return { actor: known.id };
    if (this.s.banned.includes(msg.token)) return { error: 'removed' };
    const name = cleanName(msg.name);
    if (name === null) return { error: 'name' };
    if (this.s.players.length >= MAX_PLAYERS) return { error: 'full' };
    return { actor: this.addPlayer(msg.token, name, now).id };
  }

  private addPlayer(token: string, name: string, now: number): Player {
    const { s } = this;
    const taken = new Set(s.players.map((p) => p.name.toLowerCase()));
    let unique = name;
    for (let n = 2; taken.has(unique.toLowerCase()); n++) unique = `${name} ${n}`;
    // Computer companies make room for people; a latecomer takes over one of them, contract and all.
    let seat = s.seats.indexOf(null);
    const tookOver = seat >= 0;
    if (!tookOver) seat = s.seats.push(null) - 1;
    const open = this.stage.seconds !== undefined && (s.endsAt === null || s.endsAt - now > 5000);
    const player: Player = { id: `p${++s.count}`, token, name: unique, seat, since: s.beat === 0 || open ? s.beat : s.beat + 1, tookOver };
    s.seats[seat] = player.id;
    s.players.push(player);
    if (open) {
      // While there is time to bid, a latecomer decides, and not the computer that sat here.
      const { kind, season, day } = this.beat;
      if (kind === 'auction') delete s.seasons[season!]!.bids[seat];
      else if (kind === 'order') freeOrder(s, day!, seat);
    }
    this.touchAll();
    return player;
  }

  private removePlayer(id: string): void {
    const { s } = this;
    const player = s.players.find((p) => p.id === id);
    if (!player) return;
    s.players = s.players.filter((p) => p !== player);
    s.seats[player.seat] = null;
    s.banned.push(player.token);
    for (const picks of Object.values(s.answers)) delete picks[id];
    delete s.heard[id];
    this.online.delete(id);
    this.down.delete(id);
    this.touchAll();
  }

  hasPlayer(id: Actor): boolean {
    return this.s.players.some((p) => p.id === id);
  }

  /** All connections were lost at once, so whoever is back first is not the only one. */
  expectAll(): void {
    for (const p of this.s.players) this.expected.add(p.id);
  }

  setOnline(id: Actor, online: boolean, now: number): void {
    this.expected.delete(id);
    if (!this.hasPlayer(id) || this.online.has(id) === online) return;
    if (online) this.online.add(id);
    else {
      this.release(id, now);
      this.online.delete(id);
    }
    this.changedWho.add(id);
    if (!online) this.hurry(now);
  }

  // ---------------------------------------------------------------- what changed

  touch(actor: Actor): void {
    this.changedWho.add(actor);
  }

  private touchAll(): void {
    this.changedAll = true;
    this.mustSave = true;
  }

  takeChanges(): Changes | null {
    if (!this.changedAll && this.changedWho.size === 0) return null;
    const changes = { all: this.changedAll, who: this.changedWho, save: this.mustSave };
    this.changedAll = this.mustSave = false;
    this.changedWho = new Set();
    return changes;
  }

  // ---------------------------------------------------------------- clock

  expired(now: number): boolean {
    return now >= this.s.openedAt + LIFETIME_MS;
  }

  nextWakeAt(): number {
    return this.s.endsAt ?? this.s.openedAt + LIFETIME_MS;
  }

  tick(now: number): void {
    // After a long sleep several stages may be over; each starts when the one before it ended.
    for (let end = this.s.endsAt; end !== null && now >= end; end = this.s.endsAt) this.advance(end);
  }

  // ---------------------------------------------------------------- flow

  private get beat(): Beat {
    return this.script[this.s.beat]!;
  }

  private get stage() {
    return this.beat.stages[this.s.stage]!;
  }

  private get here(): string {
    return `${this.beat.id}/${this.stage.id}`;
  }

  private advance(now: number): void {
    this.leave(now);
    const { s, beat } = this;
    let stage = s.stage + 1;
    if (beat.kind === 'debate' && this.stage.id === 'open' && this.agreed()) stage = beat.stages.length - 1;
    if (stage < beat.stages.length) this.enter(s.beat, stage, now);
    else if (s.beat + 1 < this.script.length) this.enter(s.beat + 1, 0, now);
  }

  private enter(beat: number, stage: number, now: number): void {
    const { s } = this;
    // "What this room did" would be empty when everything was skipped.
    if (this.script[beat]!.kind === 'final' && stage === 0 && !hasReview(s)) stage = 1;
    this.expected.clear();
    s.beat = beat;
    s.stage = stage;
    s.startedAt = now;
    s.pausedLeft = null;
    const { season, day, kind } = this.beat;
    if (season && !s.seasons[season]) prepareSeason(s, season);
    if (day && !s.days[day]) prepareDay(s, day);
    const { id, seconds } = this.stage;
    s.endsAt = seconds === undefined ? null : now + seconds * 1000;
    if (kind === 'call' && seconds !== undefined) ring(s, s.days[day!]!);
    else if (kind === 'auction' && id === 'open') openAuction(s, season!);
    else if (kind === 'order' && id === 'open') openOrders(s, day!, (seat) => firstOrder(this.script, s.beat, s.players.find((p) => p.seat === seat)));
    else if (kind === 'hold' && id === 'run') {
      s.days[day!]!.startsAt = now + HOLD.countdown;
      s.endsAt = now + holdLength(DAYS[day!].hours.length);
    }
    this.touchAll();
    // Nobody to wait for, for example when no phone has a call.
    this.hurry(now);
  }

  private leave(now: number): void {
    const { s } = this;
    const { kind, season, day } = this.beat;
    const { id } = this.stage;
    const absent = (seat: number) => isComputer(s, seat) || !this.online.has(s.seats[seat]!);
    if (kind === 'lobby') while (s.seats.length < MIN_COMPANIES) s.seats.push(null);
    else if (kind === 'auction' && id === 'open') closeAuction(s, season!, absent);
    else if (kind === 'order' && id === 'open') closeOrders(s, day!, absent);
    else if (kind === 'debate' && id === 'open') s.answers.late1 = { ...s.answers.late };
    else if (kind === 'call' && this.stage.seconds !== undefined) {
      // A contract cannot be refused, so silence is acceptance.
      s.days[day!]!.accepted = s.days[day!]!.called.map((c) => c.seat);
    } else if (kind === 'hold' && id === 'run') {
      for (const player of [...this.down.keys()]) this.release(player, now);
      readMeters(s, day!, absent);
    }
    // From cooking to letting go the finger may stay where it is; the big screen has to see it lift.
    if (!(kind === 'warmup' && id === 'cook')) this.down.clear();
  }

  private agreed(): boolean {
    const picks = Object.values(this.s.answers.late ?? {});
    return picks.length === 0 || picks.filter((p) => p === QUESTIONS.late.right).length / picks.length >= AGREED;
  }

  // ---------------------------------------------------------------- waiting for people

  /** Players who still have something to do in this stage; null when nobody is asked anything. */
  private asked(): { waiting: Player[]; ready: Player[] } | null {
    const { s } = this;
    const { kind, season, day } = this.beat;
    const { id } = this.stage;
    let done: (p: Player) => boolean;
    let who = s.players;
    if (kind === 'lobby' && s.parts.check) {
      done = (p) => CHECKS.every((q) => s.answers[q]?.[p.id] !== undefined);
    } else if (kind === 'question' || kind === 'again' || kind === 'debate') {
      if (id !== 'open' && id !== 'again') return null;
      const picks = s.answers[id === 'again' ? 'lateAgain' : answerKey(this.beat)] ?? {};
      done = (p) => picks[p.id] !== undefined;
    } else if (kind === 'who' && id === 'open') {
      done = (p) => s.answers.whoNow?.[p.id] === helpingMove(season!);
    } else if (kind === 'auction' && id === 'open') {
      const { bids, out } = s.seasons[season!]!;
      done = (p) => bids[p.seat]?.final || out.includes(p.seat);
    } else if (kind === 'order' && id === 'open') {
      const { orders, out } = s.days[day!]!;
      done = (p) => orders[p.seat]?.final || out.includes(p.seat);
    } else if (kind === 'call' && this.stage.seconds !== undefined) {
      const state = s.days[day!]!;
      who = who.filter((p) => state.called.some((c) => c.seat === p.seat));
      done = (p) => state.accepted.includes(p.seat);
    } else return null;
    const ready = who.filter(done);
    return { ready, waiting: who.filter((p) => !done(p) && (this.online.has(p.id) || this.expected.has(p.id))) };
  }

  /** Do not make people wait for a clock when everybody is done. */
  private hurry(now: number): void {
    const { s } = this;
    if (s.endsAt === null) return;
    const asked = this.asked();
    if (!asked || asked.waiting.length > 0) return;
    const ringing = this.beat.kind === 'call';
    // With an empty room there is nobody to be fast for; the clock then runs as shown.
    if (asked.ready.length === 0 && !ringing) return;
    const end = Math.max(now + GRACE_MS, ringing ? s.startedAt + RING_MS : 0);
    if (s.endsAt <= end) return;
    s.endsAt = end;
    this.touchAll();
  }

  // ---------------------------------------------------------------- messages

  handle(actor: Actor, msg: ClientMsg, now: number): void {
    if (actor === HOST) this.handleHost(msg, now);
    else {
      const player = this.s.players.find((p) => p.id === actor);
      if (player) this.handlePlayer(player, msg, now);
    }
  }

  private handleHost(msg: ClientMsg, now: number): void {
    const { s } = this;
    switch (msg.t) {
      case 'setup':
        if (msg.lang) s.lang = msg.lang;
        if (msg.parts && this.beat.kind === 'lobby') {
          s.parts = { ...s.parts, ...msg.parts } satisfies Parts;
          this.script = buildScript(s.parts);
        }
        this.touchAll();
        break;
      case 'next':
        // The line has to be held to the end; everything else the facilitator may cut short.
        if (msg.at === this.here && !(this.beat.kind === 'hold' && this.stage.id === 'run')) this.advance(now);
        break;
      case 'skip':
        if (msg.at === this.here) this.skipChapter(now);
        break;
      case 'pause':
        if (s.endsAt !== null && this.beat.kind !== 'hold') {
          s.pausedLeft = Math.max(1000, s.endsAt - now);
          s.endsAt = null;
          this.touchAll();
        }
        break;
      case 'resume':
        if (s.pausedLeft !== null) {
          s.endsAt = now + s.pausedLeft;
          s.pausedLeft = null;
          this.touchAll();
          this.hurry(now);
        }
        break;
      case 'longer':
        if (s.endsAt !== null && this.beat.kind !== 'hold') s.endsAt += LONGER_MS;
        else if (s.pausedLeft !== null) s.pausedLeft += LONGER_MS;
        else break;
        this.touchAll();
        break;
      case 'remove':
        this.removePlayer(msg.id);
        this.hurry(now);
        break;
    }
  }

  /**
   * Jumps to the next chapter; in the last one to the next kind of step, because time runs
   * out there. The auction cannot be left out: everything builds on it.
   */
  private skipChapter(now: number): void {
    const { s, beat } = this;
    if (beat.chapter === 'winter' || beat.kind === 'lobby') return;
    const next = this.script.findIndex((b, i) => i > s.beat && (beat.chapter === 'end' ? b.kind !== beat.kind : b.chapter !== beat.chapter));
    if (next < 0) return;
    // A question that was cut off has no answer, for nobody.
    if (beat.q && s.stage < beat.stages.length - 1) delete s.answers[answerKey(beat)];
    this.down.clear();
    this.enter(next, 0, now);
  }

  private handlePlayer(player: Player, msg: ClientMsg, now: number): void {
    const { s } = this;
    if (msg.t === 'hold') {
      this.press(player, msg.down, now);
      return;
    }
    if (msg.t === 'heard') {
      if (this.beat.kind !== 'explain') return;
      s.heard[player.id] = msg.items;
      this.changed(player);
      return;
    }
    // Everything else belongs to one moment; a tap that arrives late is ignored.
    if (!('at' in msg) || msg.at !== this.here) return;
    const { kind, season, day } = this.beat;
    const { id } = this.stage;
    if (msg.t === 'answer') this.answer(player, msg.pick, msg.q);
    else if (msg.t === 'accept' && kind === 'call' && this.stage.seconds !== undefined) {
      const state = s.days[day!]!;
      if (state.called.some((c) => c.seat === player.seat) && !state.accepted.includes(player.seat)) state.accepted.push(player.seat);
    } else if (msg.t === 'bid' && id === 'open' && msg.margin <= MARGIN.max && msg.margin % MARGIN.step === 0) {
      if (kind === 'auction') {
        // Final means final: that is how the real auction works too.
        if (s.seasons[season!]!.bids[player.seat]?.final || msg.action !== SEASONS[season!].action) return;
        placeContractBid(s, season!, player.seat, msg.margin, msg.final);
      } else if (kind === 'order') {
        if (!canOrder(s, day!, player.seat, msg.action)) return;
        placeOrder(s, day!, player.seat, msg.action, msg.margin, msg.final);
      }
    } else if (msg.t === 'out' && id === 'open' && kind === 'auction') {
      const state = s.seasons[season!]!;
      if (state.bids[player.seat]?.final) return;
      delete state.bids[player.seat];
      if (!state.out.includes(player.seat)) state.out.push(player.seat);
    } else if (msg.t === 'out' && id === 'open' && kind === 'order') {
      const state = s.days[day!]!;
      delete state.orders[player.seat];
      if (!state.out.includes(player.seat)) state.out.push(player.seat);
    } else return;
    this.changed(player);
    this.hurry(now);
  }

  private changed(player: Player): void {
    this.changedWho.add(player.id);
    this.mustSave = true;
  }

  private answer(player: Player, pick: number, q?: string): void {
    const { s, beat } = this;
    const { id } = this.stage;
    const put = (key: string) => {
      (s.answers[key] ??= {})[player.id] = pick;
    };
    if (beat.kind === 'lobby') {
      if (s.parts.check && CHECKS.some((c) => c === q) && QUESTIONS[q as CheckId].first.some((o) => o === pick)) put(q!);
    } else if (beat.kind === 'who' || beat.kind === 'auction' || beat.kind === 'order') {
      // Which of the four buttons was pressed first tells what somebody understood.
      if (id !== 'open' || !MOVES[pick]) return;
      const key = tapKey(beat.id);
      if (s.answers[key]?.[player.id] === undefined) put(key);
      if (beat.kind === 'who') put('whoNow');
    } else if (beat.q && (id === 'open' || (id === 'again' && beat.kind === 'debate')) && QUESTIONS[beat.q].first.some((o) => o === pick)) {
      put(answerKey(beat));
      if (id === 'again') put('lateAgain');
    }
  }

  // ---------------------------------------------------------------- the button

  private buttonWorks(): boolean {
    const { kind } = this.beat;
    return kind === 'lobby' || (kind === 'warmup' && this.stage.seconds !== undefined) || (kind === 'hold' && this.stage.id === 'run');
  }

  private press(player: Player, down: boolean, now: number): void {
    if (down === this.down.has(player.id)) return;
    if (!down) this.release(player.id, now);
    else if (this.buttonWorks()) this.down.set(player.id, now);
    else return;
    this.changedWho.add(HOST);
  }

  private release(id: string, now: number): void {
    const since = this.down.get(id);
    if (since === undefined) return;
    this.down.delete(id);
    const { kind, day } = this.beat;
    const player = this.s.players.find((p) => p.id === id);
    if (kind === 'hold' && this.stage.id === 'run' && player) addHeld(this.s, day!, player.seat, since, now);
  }

  // ---------------------------------------------------------------- views

  view(actor: Actor): HostView | PlayerView {
    const live: Live = { script: this.script, online: this.online, down: this.down };
    if (actor !== HOST) return playerView(this.s, live, this.s.players.find((p) => p.id === actor)!);
    const asked = this.asked();
    return hostView(this.s, live, {
      done: asked && { n: asked.ready.length, of: asked.ready.length + asked.waiting.length },
      ready: new Set(asked?.ready.map((p) => p.id)),
      minutes: minutesOf(this.script.slice(this.s.beat)),
    });
  }
}

/** Expected length: the clocks, plus half a minute of talk for every reveal. */
export function minutesOf(script: readonly Beat[]): number {
  let seconds = 0;
  for (const beat of script) {
    if (beat.kind === 'debrief') seconds += 300;
    else if (beat.kind === 'hold') seconds += 45;
    else for (const stage of beat.stages) seconds += stage.seconds === undefined ? 20 : stage.seconds * 0.7;
  }
  return Math.round(seconds / 60);
}
