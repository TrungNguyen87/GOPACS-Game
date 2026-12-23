/**
 * Runs in the page. Finds text that a person cannot read well on this screen:
 *
 *   CUT      cut off                         COVERED  something is on top of it
 *   OVER     on top of other text            GLUED    no air between two texts on one line
 *   SMALL    letters that are too small      EDGE     too close to the edge
 *   WIDE     wider than the screen           SCROLL   only by scrolling, and which buttons that hides
 *   CARD     the text for the game master needs scrolling
 */
window.fit = (selector) => {
  const root = document.querySelector(selector);
  if (!root) return ['NO ' + selector];
  const out = new Set();
  const boxes = [];
  const say = (s) => out.add(s.replace(/\s+/g, ' ').slice(0, 170));
  const nameOf = (e) => `${e.tagName.toLowerCase()}${typeof e.className === 'string' && e.className ? '.' + e.className.trim().split(/\s+/).join('.') : ''}`;
  const unit = root.getBoundingClientRect().width / root.offsetWidth || 1; // the stage is scaled
  const slack = 2 * unit;
  const blocks = new Map();
  const blockOf = (e) => { if (!blocks.has(e)) { let b = e; while (b && b !== root && getComputedStyle(b).display === 'inline') b = b.parentElement; blocks.set(e, b); } return blocks.get(e); };
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n; (n = walker.nextNode()); ) {
    const text = n.data.trim();
    const el = n.parentElement;
    if (!text || el.closest('.hide, option, style, .this-round ol')) continue; // that list scrolls by itself
    if (selector !== '.stage' && el.closest('.picture-copy')) continue; // the big screen is checked on its own
    if (el.closest('.names.many') && el.getBoundingClientRect().bottom > el.closest('.names').getBoundingClientRect().bottom - 50 * (root.getBoundingClientRect().width / root.offsetWidth || 1)) continue;
    if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    let rects;
    if (el instanceof SVGElement) rects = [el.getBoundingClientRect()];
    else { const range = document.createRange(); range.selectNodeContents(n); rects = [...range.getClientRects()]; }
    const size = parseFloat(getComputedStyle(el).fontSize);
    if (size && !(el instanceof SVGElement) && size < (selector === '.stage' ? 24 : 13)) say(`SMALL ${size.toFixed(1)} "${text}"`);
    for (const r of rects) {
      if (r.width < 1 || r.height < 1) continue;
      // The letters themselves are in the middle of the line box.
      const top = r.top + r.height * 0.2, bottom = r.bottom - r.height * 0.2;
      let inside = true;
      for (let a = el; a; a = a.parentElement) {
        const s = getComputedStyle(a);
        const clips = s.overflowX !== 'visible' || s.overflowY !== 'visible' || a === root;
        if (clips && !(a instanceof SVGElement)) {
          const b = a.getBoundingClientRect();
          const scrolls = /auto|scroll/.test(s.overflowY) && a.scrollHeight > a.clientHeight + 1;
          if (r.left < b.left - slack || r.right > b.right + slack) say(`CUT sideways "${text}" in ${nameOf(a)}`);
          if (top < b.top - slack || bottom > b.bottom + slack) { inside = false; if (scrolls) break; say(`CUT "${text}" in ${nameOf(a)}`); }
        }
        if (a === root) break;
      }
      if (!inside) continue;
      for (const x of [r.left + 2, (r.left + r.right) / 2, r.right - 2]) {
        const y = (r.top + r.bottom) / 2;
        const hit = document.elementFromPoint(x, y);
        if (hit && root.contains(hit) && hit !== el && !el.contains(hit) && !hit.contains(el)) say(`COVERED "${text}" by ${nameOf(hit)}`);
      }
      boxes.push({ text, el, l: r.left, r: r.right, t: top, b: bottom });
    }
  }
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
    const a = boxes[i], b = boxes[j];
    if (a.el === b.el) continue;
    if (Math.min(a.r, b.r) - Math.max(a.l, b.l) > 2 * unit && Math.min(a.b, b.b) - Math.max(a.t, b.t) > 2 * unit) say(`OVER "${a.text}" x "${b.text}"`);
    // Two separate texts on one line need some air between them.
    else if (blockOf(a.el) !== blockOf(b.el) && !(a.el instanceof SVGElement && b.el instanceof SVGElement)) {
      const shared = Math.min(a.b, b.b) - Math.max(a.t, b.t), gap = Math.max(a.l, b.l) - Math.min(a.r, b.r);
      if (shared > 0.5 * Math.min(a.b - a.t, b.b - b.t) && gap < (selector === '.stage' ? 16 : 6) * unit) say(`GLUED "${a.text}" | "${b.text}"`);
    }
  }
  const edge = root.getBoundingClientRect(), margin = (selector === '.stage' ? 38 : 9) * unit;
  for (const x of boxes) if (!x.el.closest('.foot, .strip, .edge-ok') && (x.l < edge.left + margin || x.r > edge.right - margin)) say(`EDGE "${x.text}" ${Math.round(Math.min(x.l - edge.left, edge.right - x.r) / unit)}`);
  if (root.scrollWidth > root.clientWidth + 1) say(`WIDE ${root.scrollWidth} > ${root.clientWidth}`);
  const main = root.querySelector('main');
  if (main && selector !== '.stage' && main.scrollHeight > main.clientHeight + 1) {
    const hidden = [...main.querySelectorAll('button, .choice label')].filter((b) => b.getBoundingClientRect().bottom > main.getBoundingClientRect().bottom + 1).map((b) => b.textContent.trim().slice(0, 24));
    say(`SCROLL ${main.scrollHeight - main.clientHeight}px${hidden.length ? ', below: ' + hidden.join(' | ') : ''}`);
  }
  const card = root.querySelector('.cue-text');
  if (card && card.scrollHeight > card.clientHeight + 1) say(`CARD needs ${card.scrollHeight - card.clientHeight}px more, sees ${card.clientHeight}`);
  return [...out];
};
