import { useEffect, useState } from 'preact/hooks';
import type { ClientMsg } from '../../core/protocol';
import type { ControlView, ScreenView } from '../../core/view';
import { Sign } from '../art/icons';
import { later } from '../ui/later';
import { Safe } from '../ui/safe';
import { useFor } from './bar';
import { isDelivering } from './next';
import { useWords } from './words';

/** The scenes of the big screen are only fetched where somebody wants to see the small copy. */
const WallPicture = later<{ view: ScreenView; joinOrigin: string; serverNow: () => number; online: boolean }>(() => import('../wall/wall').then((m) => m.WallPicture));

/** A window of its own, so that it can be dragged to the projector. False when the browser refuses. */
export const openWall = (code: string): boolean => window.open(`/screen/${code}`, `gopacs-${code}`, 'popup,width=1280,height=720') !== null;

/** What the room really sees and hears, told by the big screen itself. Red flags first. */
export function WallStatus({ view, send, nameOf }: { view: ControlView; send: (msg: ClientMsg) => void; nameOf: (at: string) => string }) {
  const w = useWords();
  const W = w.wall;
  const { screens } = view;
  const behind = screens.n > 0 && screens.at !== view.shows;
  const stuck = useFor(behind, 2500);
  const line = (kind: 'ok' | 'bad' | 'note', text: string, key?: { text: string; press: () => void }) => (
    <p class={`wall-status ${kind}`} role={kind === 'bad' ? 'alert' : undefined}>
      <Sign name={kind === 'ok' ? 'yes' : kind === 'bad' ? 'warn' : 'eye'} />
      <span>{text}</span>
      {key && <button type="button" onClick={key.press}>{key.text}</button>}
    </p>
  );
  const cover = view.cover && line('note', W.cover[view.cover], { text: W.back, press: () => send({ t: 'cover', what: null }) });
  if (screens.n === 0) return line('bad', W.none, { text: W.open, press: () => void openWall(view.code) });
  if (view.past) return line('note', W.look(nameOf(view.shows)), { text: W.back, press: () => send({ t: 'look', beat: null }) });
  if (stuck && screens.at) return line('bad', W.old(nameOf(screens.at)));
  if (behind) return line('note', W.way);
  if (cover) return cover;
  if (!screens.visible) return line('bad', W.hidden);
  if (view.sound && !screens.sound) return line('bad', W.silent);
  if (!screens.full) return line('note', W.small);
  return line('ok', `${W.ok} · ${view.sound ? W.sound : W.mute}`);
}

/** A small live copy of the big screen, for whoever stands with their back to it. */
export function Picture({ view, joinOrigin, serverNow }: { view: ControlView; joinOrigin: string; serverNow: () => number }) {
  const w = useWords();
  const [large, setLarge] = useState(false);
  useEffect(() => {
    if (!large) return;
    // Before the keys of the page: Escape closes what lies on top.
    const close = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      setLarge(false);
    };
    window.addEventListener('keydown', close, true);
    return () => window.removeEventListener('keydown', close, true);
  }, [large]);
  return (
    <button type="button" class={`picture-copy${large ? ' large' : ''}`} onClick={() => setLarge(!large)} aria-label={`${w.wall.picture}. ${large ? w.wall.smaller : w.wall.larger}`} title={large ? w.wall.smaller : w.wall.larger}>
      <span inert={!isDelivering(view)}>
        <Safe at={`${view.shows} ${view.cover}`}><WallPicture view={view.again ?? view} joinOrigin={joinOrigin} serverNow={serverNow} online /></Safe>
      </span>
      {large && <b class="smaller" aria-hidden="true"><Sign name="no" /> {w.wall.smaller}</b>}
    </button>
  );
}
