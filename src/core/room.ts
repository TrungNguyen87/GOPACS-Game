import {
  addHeld, closeAuction, closeOrders, holdLength, isComputer, openAuction, openOrders,
  placeContractBid, placeOrder, prepareDay, prepareSeason, readMeters, ring, ticketsOf, HOLD,
} from './engine';
import { cleanName } from './ids';
import { LENT_MS, type ClientMsg, type Lang, type Refusal, type Signal } from './protocol';
import { CHECKS, QUESTIONS, type CheckId } from './questions';
import { DAYS, helpingMove, MIN_COMPANIES, MOVES, SEASONS } from './scenario';
import { buildScript, jumpTo, LENGTHS, minutesOf, type Beat, type Jump, type Parts } from './script';
import { answerKey, guessKey, tapKey } from './score';
import { MARGIN, type Player, type State } from './state';
import {
  controlView, hasReview, hasRounds, playerView, screenView,
  type ControlView, type Live, type PlayerView, type ScreenStatus, type ScreenView,
} from './view';

/** Who is behind a connection: a control screen, a big screen, or a player by public id. */
export type Actor = string;
/** A big screen has no key and no rights. */
export const SCREEN: Actor = 'screen';
/** Control screens are called host:1, host:2 and so on. */
export const isHost = (actor: Actor | null): actor is Actor => actor?.startsWith('host:') ?? false;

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
  /** Something small changed for all phones, for example the last price; a moment later is soon enough. */
  crowd: boolean;
  /** Something changed that must survive a restart. */
  save: boolean;
}

export const MAX_PLAYERS = 120;
const LIFETIME_MS = 24 * 3600_000;
/** Once everybody is done the clock runs out this soon: enough to see your own choice. */
const GRACE_MS = 1800;
/** But never before the room has had a chance to read the question. */
const OPEN_MS = 10_000;
/** After the switch to automatic, a step that was waiting goes on after this time. */
const SOON_MS = 10_000;
const LONGER_MS = 20_000;
/** A phone keeps ringing at least this long, so that the room sees and hears it. */
const RING_MS = 6000;
/** Talking is pointless when nearly everybody already has it right. */
const AGREED = 0.85;
export const MAX_CONTROLS = 5;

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
  private screens: ScreenStatus = { n: 0, at: null, visible: false, full: false, sound: false };
  private controls = 0;
  private signal: { what: Signal; n: number } = { what: 'bell', n: 0 };
  private changedAll = false;
  private changedCrowd = false;
  private changedWho = new Set<Actor>();
  private mustSave = false;

  private constructor(private readonly s: State) {
    this.script = buildScript(s.parts);
  }

  static create(options: NewRoom): Room {
    return new Room({
      v: 2,
      code: options.code,
      keys: [{ id: 'host:1', token: options.hostToken }],
      lent: null,
      lang: options.lang,
      parts: { ...LENGTHS[45] },
      auto: false,
      sound: true,
      cover: null,
      look: null,
      openedAt: options.now,
      beat: 0,
      stage: 0,
      startedAt: options.now,
      endsAt: null,
      pausedLeft: null,
      over: false,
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
    return state.v === 2 ? new Room(state) : null;
  }

  serialise(): string {
    return JSON.stringify(this.s);
  }

  // ---------------------------------------------------------------- who is who

  publicInfo(): { lang: Lang; full: boolean } {
    return { lang: this.s.lang, full: this.s.players.length >= MAX_PLAYERS };
  }

  /** A known device comes back with its own token; a new one also brings the key that it was lent. */
  helloHost(msg: { token: string; key?: string }, now: number): { actor: Actor } | { error: Refusal } {
    const { s } = this;
    const known = s.keys.find((k) => k.token === msg.token);
    if (known) return { actor: known.id };
    if (!s.lent || s.lent.key !== msg.key || now > s.lent.until || s.keys.length >= MAX_CONTROLS) return { error: 'token' };
    s.lent = null;
    const id = `host:${Math.max(...s.keys.map((k) => Number(k.id.slice(5)))) + 1}`;
    s.keys.push({ id, token: msg.token });
    this.touchAll();
    return { actor: id };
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
    const open = this.stage.seconds !== undefined && !s.over && (s.endsAt === null || s.endsAt - now > 5000);
    const player: Player = { id: `p${++s.count}`, token, name: unique, seat, since: s.beat === 0 || open ? s.beat : s.beat + 1, tookOver };
    s.seats[seat] = player.id;
    s.players.push(player);
    if (open) {
      // While there is time to bid, a latecomer decides, and not the computer that sat here.
      const { kind, season, day } = this.beat;
      if (kind === 'auction') delete s.seasons[season!]!.bids[seat];
      else if (kind === 'order') delete s.days[day!]!.orders[seat];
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

  /** May this connection stay? Not after a player was removed, or when the control was taken back. */
  knows(actor: Actor): boolean {
    return actor === SCREEN || (isHost(actor) ? this.s.keys.some((k) => k.id === actor) : this.s.players.some((p) => p.id === actor));
  }

  /** All connections were lost at once, so whoever is back first is not the only one. */
  expectAll(): void {
    for (const p of this.s.players) this.expected.add(p.id);
  }

  setOnline(id: Actor, online: boolean, now: number): void {
    this.expected.delete(id);
    if (!this.s.players.some((p) => p.id === id) || this.online.has(id) === online) return;
    if (online) this.online.add(id);
    else {
      this.release(id, now);
      this.online.delete(id);
    }
    this.changedWho.add(id);
    if (!online) this.hurry(now);
  }

  /** What the big screens really show, and how many control screens there are. */
  setScreens(screens: ScreenStatus, controls: number): void {
    if (JSON.stringify([this.screens, this.controls]) === JSON.stringify([screens, controls])) return;
    this.screens = screens;
    this.controls = controls;
    this.touch(SCREEN);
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
    if (!this.changedAll && !this.changedCrowd && this.changedWho.size === 0) return null;
    const changes = { all: this.changedAll, crowd: this.changedCrowd, who: this.changedWho, save: this.mustSave };
    this.changedAll = this.changedCrowd = this.mustSave = false;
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

  /** One step at most: after a long sleep of the server the game picks up where it was, and does not race to catch up. */
  tick(now: number): void {
    if (this.s.endsAt !== null && now >= this.s.endsAt) this.timeIsUp(now);
  }

  private timeIsUp(now: number): void {
    const { s } = this;
    if (this.stage.follows) {
      this.advance(now);
      return;
    }
    if (s.auto) {
      // Nobody there at all, for example because the laptop went to sleep: wait for the game master.
      if (this.online.size === 0 && this.controls === 0) this.hold();
      else this.advance(now);
      return;
    }
    s.endsAt = null;
    s.over = true;
    this.touchAll();
  }

  /** By hand or automatic, at any moment. */
  private switchMode(auto: boolean, now: number): void {
    const { s } = this;
    if (s.auto === auto) return;
    s.auto = auto;
    const { seconds, read } = this.stage;
    // The time for the players goes on as it was. Time to read only counts when somebody waits for it to pass.
    if (seconds !== undefined && !s.over) return;
    s.pausedLeft = null;
    s.endsAt = auto && (s.over || read !== undefined) ? now + Math.max(SOON_MS, (read ?? 0) * 1000) : null;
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

  /** Delivering is real time: no pause, no extra seconds, no cutting short. */
  private get delivering(): boolean {
    return this.beat.kind === 'hold' && this.stage.id === 'run';
  }

  private advance(now: number): void {
    this.leave(now);
    const next = this.following();
    if (next) this.enter(next[0], next[1], now);
    else {
      this.s.endsAt = null;
      this.touchAll();
    }
  }

  /** Position in the script after this one; null at the very end. */
  private following(): [beat: number, stage: number] | null {
    const { s, beat } = this;
    let stage = s.stage + 1;
    if (beat.kind === 'debate' && this.stage.id === 'open' && this.agreed()) stage = beat.stages.length - 1;
    return stage < beat.stages.length ? [s.beat, stage] : this.landing(s.beat + 1);
  }

  /** The first position from this beat on that has something to show, because a lot may have been cut short. */
  private landing(index: number): [beat: number, stage: number] | null {
    const beat = this.script[index];
    if (!beat) return null;
    if (beat.kind === 'done' && !hasRounds(this.s, beat.section)) return this.landing(index + 1);
    return [index, beat.kind === 'final' && !hasReview(this.s) ? 1 : 0];
  }

  private enter(beat: number, stage: number, now: number): void {
    const { s } = this;
    this.expected.clear();
    s.beat = beat;
    s.stage = stage;
    s.startedAt = now;
    s.pausedLeft = null;
    s.over = false;
    s.cover = null;
    s.look = null;
    const { season, day, kind } = this.beat;
    if (season && !s.seasons[season]) prepareSeason(s, season);
    if (day && !s.days[day]) prepareDay(s, day);
    const { id, seconds, read } = this.stage;
    const lasts = seconds ?? (s.auto ? read : undefined);
    s.endsAt = lasts === undefined ? null : now + lasts * 1000;
    if (kind === 'call' && seconds !== undefined) ring(s, s.days[day!]!);
    else if (kind === 'auction' && id === 'open') openAuction(s, season!);
    else if (kind === 'order' && id === 'open') openOrders(s, day!);
    else if (this.delivering) {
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
    } else if (this.delivering) {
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

  /**
   * Do not make people wait for a clock when everybody is done. Except when trading: there the
   * standing changes with every order, so everybody may use all the time to answer the others.
   */
  private hurry(now: number): void {
    const { s } = this;
    const { kind } = this.beat;
    if (s.endsAt === null || this.stage.seconds === undefined || s.over || kind === 'order') return;
    const asked = this.asked();
    if (!asked || asked.waiting.length > 0) return;
    const ringing = kind === 'call';
    // With an empty room there is nobody to be fast for; the clock then runs as shown.
    if (asked.ready.length === 0 && !ringing) return;
    const end = Math.max(now + GRACE_MS, s.startedAt + (ringing ? RING_MS : OPEN_MS));
    if (s.endsAt <= end) return;
    s.endsAt = end;
    this.touchAll();
  }

  // ---------------------------------------------------------------- messages

  handle(actor: Actor, msg: ClientMsg, now: number): void {
    if (isHost(actor)) this.handleHost(actor, msg, now);
    else {
      // Nobody has the id of a big screen, so that can say what it likes.
      const player = this.s.players.find((p) => p.id === actor);
      if (player) this.handlePlayer(player, msg, now);
    }
  }

  private handleHost(actor: Actor, msg: ClientMsg, now: number): void {
    const { s, delivering } = this;
    switch (msg.t) {
      case 'setup':
        if (msg.lang) s.lang = msg.lang;
        if (msg.sound !== undefined) s.sound = msg.sound;
        if (msg.parts) this.choose({ ...s.parts, ...msg.parts });
        if (msg.auto !== undefined) this.switchMode(msg.auto, now);
        this.touchAll();
        break;
      case 'next':
        // The line has to be held to the end; everything else the game master may cut short.
        if (msg.at === this.here && !delivering) this.advance(now);
        break;
      case 'jump':
        if (msg.at === this.here && !delivering) this.jump(msg.over, now);
        break;
      case 'pause':
        this.pause(now);
        break;
      case 'resume':
        if (s.pausedLeft === null) break;
        s.endsAt = now + s.pausedLeft;
        s.pausedLeft = null;
        this.touchAll();
        this.hurry(now);
        break;
      case 'longer':
        if (delivering || this.stage.seconds === undefined) break;
        if (s.pausedLeft !== null) s.pausedLeft += LONGER_MS;
        else s.endsAt = (s.endsAt ?? now) + LONGER_MS;
        s.over = false;
        this.touchAll();
        break;
      case 'look': {
        const index = msg.beat === null ? -1 : this.script.findIndex((b) => b.id === msg.beat);
        if (delivering || index >= s.beat) break;
        // Nobody can do two things at once: the clock waits until the room is back in the game.
        if (index >= 0) this.pause(now);
        s.look = index < 0 ? null : index;
        s.cover = null;
        this.touchAll();
        break;
      }
      case 'cover':
        if (msg.what === 'break') this.pause(now);
        s.cover = msg.what;
        this.touchAll();
        break;
      case 'signal':
        this.signal = { what: msg.what, n: this.signal.n + 1 };
        this.touch(SCREEN);
        break;
      case 'lend':
        s.lent = { key: msg.key, until: now + LENT_MS };
        this.touchAll();
        break;
      case 'reclaim':
        s.keys = s.keys.filter((k) => k.id === actor);
        s.lent = null;
        this.touchAll();
        break;
      case 'remove':
        this.removePlayer(msg.id);
        this.hurry(now);
        break;
    }
  }

  /** Paused at the last moment, with enough time to pick it up again. */
  private hold(): void {
    const { s } = this;
    s.endsAt = null;
    s.pausedLeft = SOON_MS;
    this.touchAll();
  }

  private pause(now: number): void {
    const { s } = this;
    if (s.endsAt === null || s.endsAt <= now || this.delivering) return;
    s.pausedLeft = Math.max(1000, s.endsAt - now);
    s.endsAt = null;
    this.touchAll();
  }

  /** What is still to come can be changed; what has been played cannot. */
  private choose(parts: Parts): void {
    const { s } = this;
    const script = buildScript(parts);
    const same = (b: Beat, i: number) => script[i]?.id === b.id && (i < s.beat || script[i]!.stages.length === b.stages.length);
    if (!this.script.slice(0, s.beat + 1).every(same)) return;
    s.parts = parts;
    this.script = script;
  }

  /** Over the rest of this round or this level. There is no way back, so the control screen asks twice. */
  private jump(over: Jump, now: number): void {
    const { s, beat } = this;
    const to = jumpTo(this.script, s.beat, over);
    const next = to === null ? null : this.landing(to);
    if (!next) return;
    // A question that was cut off has no answer, for nobody.
    if (beat.q && s.stage < beat.stages.length - 1) delete s.answers[answerKey(beat)];
    this.down.clear();
    this.enter(next[0], next[1], now);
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
    if (!('at' in msg) || msg.at !== this.here || s.over) return;
    const { kind, season, day } = this.beat;
    const { id } = this.stage;
    if (msg.t === 'answer') this.answer(player, msg.pick, msg.q);
    else if (msg.t === 'accept' && kind === 'call' && this.stage.seconds !== undefined) {
      const state = s.days[day!]!;
      if (state.called.some((c) => c.seat === player.seat) && !state.accepted.includes(player.seat)) state.accepted.push(player.seat);
    } else if (msg.t === 'guess' && kind === 'hold' && id === 'ready') {
      // Who has something to deliver knows more than the others, and decides about it.
      if (ticketsOf(s, day!, player.seat).length > 0) return;
      (s.answers[guessKey(day!)] ??= {})[player.id] = msg.holds ? 0 : 1;
    } else if (msg.t === 'bid' && id === 'open' && msg.margin <= MARGIN.max && msg.margin % MARGIN.step === 0) {
      if (kind === 'auction') {
        // Final means final: that is how the real auction works too.
        if (s.seasons[season!]!.bids[player.seat]?.final || msg.action !== SEASONS[season!].action) return;
        placeContractBid(s, season!, player.seat, msg.margin, msg.final);
      } else if (kind === 'order') {
        placeOrder(s, day!, player.seat, msg.action, msg.margin, msg.final);
        this.changedCrowd = true;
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
      this.changedCrowd = true;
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
    return kind === 'lobby' || (kind === 'warmup' && ['cook', 'letgo'].includes(this.stage.id)) || this.delivering;
  }

  private press(player: Player, down: boolean, now: number): void {
    if (down === this.down.has(player.id)) return;
    if (!down) this.release(player.id, now);
    else if (this.buttonWorks()) this.down.set(player.id, now);
    else return;
    this.touch(SCREEN);
  }

  private release(id: string, now: number): void {
    const since = this.down.get(id);
    if (since === undefined) return;
    this.down.delete(id);
    const player = this.s.players.find((p) => p.id === id);
    if (this.delivering && player) addHeld(this.s, this.beat.day!, player.seat, since, now);
  }

  // ---------------------------------------------------------------- views

  view(actor: Actor): ControlView | ScreenView | PlayerView {
    const live: Live = { script: this.script, online: this.online, down: this.down };
    if (!isHost(actor) && actor !== SCREEN) return playerView(this.s, live, this.s.players.find((p) => p.id === actor)!);
    const asked = this.asked();
    const extra = {
      done: asked && { n: asked.ready.length, of: asked.ready.length + asked.waiting.length },
      ready: new Set(asked?.ready.map((p) => p.id)),
      minutes: minutesOf(this.script.slice(this.s.beat)),
      signal: this.signal,
    };
    if (actor === SCREEN) {
      const view = screenView(this.s, live, extra);
      return ['lobby', 'warmup'].includes(view.kind) ? view : { ...view, people: [] };
    }
    const place = (to: [beat: number, stage: number]) => `${this.script[to[0]]!.id}/${this.script[to[0]]!.stages[to[1]]!.id}`;
    const jump = (over: Jump) => {
      const to = jumpTo(this.script, this.s.beat, over);
      const lands = to === null ? null : this.landing(to);
      return lands && { at: place(lands), minutes: minutesOf(this.script.slice(this.s.beat, lands[0])) };
    };
    const next = this.following();
    return controlView(this.s, live, extra, {
      me: actor,
      waiting: asked?.waiting.map((p) => p.name) ?? [],
      next: next && place(next),
      jumps: { round: jump('round'), level: jump('level') },
      screens: this.screens,
      controls: this.controls,
    });
  }
}
