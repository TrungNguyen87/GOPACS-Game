import { render } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { normaliseRoomCode } from '../core/ids';
import type { HostView } from '../core/view';
import { Demo } from './demo';
import { HostScreen } from './host/host';
import { Landing } from './landing';
import { openSocket } from './link';
import { PhoneApp } from './phone/phone';
import { useSession } from './session';
import { recall } from './storage';
import { isLang, startLang, TextContext, TEXTS, usePageLang } from './text/lang';
import { Connecting } from './ui/connecting';
import { countLongPresses } from './ui/press';
import './ui/base.css';

/** The central screen of an existing room. Only the computer that opened it knows the key. */
function HostApp({ code }: { code: string }) {
  const session = useSession<HostView>(
    (handlers) => openSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws/${code}`, handlers),
    () => ({ t: 'host', token: recall(`host:${code}`) ?? '-' }),
  );
  const [joinOrigin, setJoinOrigin] = useState(location.origin);
  const lang = isLang(session.view?.lang) ? session.view.lang : startLang();
  usePageLang(lang);
  const t = TEXTS[lang];
  useEffect(() => {
    // On a laptop the page may be open on localhost, but phones need its address on the Wi-Fi.
    fetch('/api/info').then(async (r) => r.ok && setJoinOrigin(((await r.json()) as { joinOrigin: string }).joinOrigin)).catch(() => undefined);
  }, []);
  let screen = <Connecting lost={session.status === 'lost'} />;
  if (session.refused === 'token' || session.refused === 'no-room') {
    screen = <div class="join-form"><h1>{session.refused === 'token' ? t.wrongHost : t.noRoom}</h1><a class="btn quiet" href="/">{t.home}</a></div>;
  } else if (session.view) screen = <HostScreen session={session} joinOrigin={joinOrigin} online />;
  return <TextContext.Provider value={t}><div class="full-page">{screen}</div></TextContext.Provider>;
}

function App() {
  const [path, setPath] = useState(location.pathname);
  useEffect(() => {
    const back = () => setPath(location.pathname);
    window.addEventListener('popstate', back);
    return () => window.removeEventListener('popstate', back);
  }, []);
  const go = (to: string) => {
    history.pushState(null, '', to);
    setPath(to);
    window.scrollTo(0, 0);
  };
  const [first = '', second = ''] = path.split('/').filter(Boolean);
  if (first === 'demo') return <Demo />;
  if (first === 'host') {
    const code = normaliseRoomCode(second);
    if (code) return <HostApp key={code} code={code} />;
  }
  const code = normaliseRoomCode(first);
  return code ? <PhoneApp key={code} code={code} /> : <Landing go={go} />;
}

countLongPresses();
render(<App />, document.getElementById('app')!);
