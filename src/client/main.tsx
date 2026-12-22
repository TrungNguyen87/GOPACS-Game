import { render } from 'preact';
import { useState } from 'preact/hooks';
import { renderSVG } from 'uqr';
function App() { const [n, set] = useState(0); return <button onClick={() => set(n + 1)}>probe {n} {renderSVG('hi').length}</button>; }
render(<App />, document.getElementById('app')!);
