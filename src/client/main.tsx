import { render } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { normaliseRoomCode } from '../core/ids';
import { Landing } from './landing';
import { PhoneApp } from './phone/phone';
import { later } from './ui/later';
import { countLongPresses } from './ui/press';
import './ui/base.css';

const Demo = later(() => import('./demo').then((m) => m.Demo));
/** For the game master only: it knows the answers. */
const ControlApp = later<{ code: string }>(() => import('./control/control').then((m) => m.ControlApp));
/** For everybody: it needs no key. */
const WallApp = later<{ code: string }>(() => import('./wall/wall').then((m) => m.WallApp));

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
  const of = normaliseRoomCode(second);
  if (first === 'host' && of) return <ControlApp key={path} code={of} />;
  if (first === 'screen' && of) return <WallApp key={path} code={of} />;
  // A room code has no vowels, so no other page can look like one.
  const code = normaliseRoomCode(first);
  return code ? <PhoneApp key={code} code={code} /> : <Landing go={go} />;
}

countLongPresses();
render(<App />, document.getElementById('app')!);
