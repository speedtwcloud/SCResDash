// What each icon does when its button, link or card is pointed at, pressed or opened. Every icon moves the way the
// thing it shows would: the gift rattles, the coin flips, the bin tips, the arrow leaves and comes back.

import { kit, borrow, track, draw, settle } from './motion-kit.js';

const spin = (degrees, duration = .6, ease = 'back.out(1.6)') => (tl, svg) => tl.to(svg, { rotation: degrees, duration, ease });
const rattle = (degrees = 16, duration = .55) => (tl, svg) => tl.to(svg, { rotation: degrees, duration, ease: 'dash-shake' });
const flip = (axis = 'rotationY', duration = .7) => (tl, svg) => tl.fromTo(svg, { transformPerspective: 160 }, { [axis]: 360, duration, ease: 'power3.out' });
// Leaves on one side and comes back from the other.
const pass = (x, y) => (tl, svg) => tl.to(svg, { x, y, opacity: 0, duration: .15, ease: 'power2.in' })
  .set(svg, { x: -x, y: -y })
  .to(svg, { x: 0, y: 0, opacity: 1, duration: .28, ease: 'back.out(2.2)' });
const hop = (y = -5) => (tl, svg) => tl.to(svg, { y, scaleY: 1.08, duration: .16, ease: 'power2.out' }).to(svg, { y: 0, scaleY: 1, duration: .5, ease: 'bounce.out' });
const squash = (tl, svg) => tl.to(svg, { scaleX: 1.14, scaleY: .78, duration: .12, ease: 'power2.out' }).to(svg, { scaleX: 1, scaleY: 1, duration: .6, ease: 'elastic.out(1.1, .45)' });
const shapes = (svg, selector) => svg.querySelectorAll(selector);

const GESTURES = {
  arrowRight: pass(9, 0),
  arrowUp: pass(0, -9),
  download: pass(0, 9),
  external: pass(7, -7),
  plus: spin(180),
  close: spin(90, .4),
  ban: spin(180, .5),
  refresh: spin(360, .75, 'power3.out'),
  history: spin(-360, .8, 'power3.out'),
  settings: spin(120, 1, 'elastic.out(1, .6)'),
  sun: spin(90, .8),
  moon: rattle(22, .9),
  cpu: (tl, svg) => tl.to(svg, { scale: .8, duration: .1 }).to(svg, { scale: 1, duration: .55, ease: 'elastic.out(1.2, .4)' }).to(svg, { rotation: 90, duration: .5, ease: 'back.out(1.5)' }, 0),
  ram: (tl, svg) => tl.to(svg, { y: 4, duration: .12, ease: 'power2.in' }).to(svg, { y: 0, duration: .45, ease: 'back.out(4)' }),
  disk: flip('rotationY', .8),
  database: squash,
  backup: hop(-4),
  port: (tl, svg) => tl.to(svg, { y: -5, duration: .16, ease: 'power2.out' }).to(svg, { y: 2, duration: .1, ease: 'power3.in' }).to(svg, { y: 0, duration: .4, ease: 'elastic.out(1.2, .5)' }),
  server: (tl, svg) => tl.to(svg, { scaleY: .82, duration: .1, ease: 'power2.in' }).to(svg, { scaleY: 1, duration: .5, ease: 'elastic.out(1.2, .4)' }).to(svg, { opacity: .35, duration: .07, repeat: 3, yoyo: true }, 0),
  coin: flip('rotationY', .8),
  globe: flip('rotationY', .9),
  gift: (tl, svg) => tl.to(svg, { y: -4, duration: .14, ease: 'power2.out' }).to(svg, { y: 0, duration: .4, ease: 'bounce.out' }).to(svg, { rotation: 15, duration: .6, ease: 'dash-shake' }, 0),
  trash: (tl, svg) => tl.to(svg, { rotation: -16, y: -2, transformOrigin: '20% 90%', duration: .16, ease: 'power2.out' }).to(svg, { rotation: 0, y: 0, duration: .5, ease: 'bounce.out' }),
  pencil: (tl, svg) => tl.to(svg, { keyframes: { x: [0, -3, 1, -2, 2, 0], y: [0, 2, 1, 3, 2, 0], rotation: [0, -8, 4, -6, 3, 0] }, duration: .7, ease: 'none' }),
  copy: (tl, svg) => tl.to(shapes(svg, 'path'), { x: -2.5, y: -2.5, duration: .16, ease: 'power2.out' }).to(shapes(svg, 'path'), { x: 0, y: 0, duration: .5, ease: 'elastic.out(1, .5)' }),
  save: squash,
  // A small circle, like someone moving a magnifying glass.
  search: (tl, svg) => tl.to(svg, { motionPath: { path: 'M0,0 C3,-4 7,0 4,3 C1,6 -4,3 0,0', alignOrigin: [.5, .5] }, duration: .75, ease: 'power1.inOut' }),
  home: hop(-4),
  user: hop(-3),
  discord: rattle(12, .6),
  link: (tl, svg) => tl.to(svg, { scaleX: 1.18, scaleY: .9, rotation: 6, duration: .15, ease: 'power2.out' }).to(svg, { scaleX: 1, scaleY: 1, rotation: 0, duration: .6, ease: 'elastic.out(1.2, .4)' }),
  lock: rattle(12, .5),
  shield: (tl, svg) => tl.to(svg, { scale: 1.16, duration: .14, ease: 'power2.out' }).to(svg, { scale: 1, duration: .55, ease: 'elastic.out(1, .45)' }),
  alert: rattle(18, .6),
  info: hop(-3),
  offline: rattle(10, .6),
  inbox: squash,
  play: (tl, svg) => tl.to(svg, { x: 4, duration: .13, ease: 'power2.out' }).to(svg, { x: 0, duration: .5, ease: 'elastic.out(1.2, .4)' }),
  pause: (tl, svg) => tl.to(svg, { scaleX: .6, duration: .12, ease: 'power2.out' }).to(svg, { scaleX: 1, duration: .55, ease: 'elastic.out(1.3, .4)' }),
  menu: (tl, svg) => tl.to(svg, { scaleX: .6, duration: .14 }).to(svg, { scaleX: 1, duration: .5, ease: 'elastic.out(1.1, .5)' }),
  more: (tl, svg) => tl.to(shapes(svg, 'circle'), { y: -4, duration: .15, stagger: .06, ease: 'power2.out' }).to(shapes(svg, 'circle'), { y: 0, duration: .4, stagger: .06, ease: 'bounce.out' }, .15),
};

/** Plays an icon's own movement once. An icon that is already moving, or turned by CSS such as an open arrow, is left alone. */
export function gesture(icon, at = 0) {
  const svg = icon?.querySelector?.(':scope > svg');
  const name = icon?.dataset?.icon;
  if (!svg || !svg.getClientRects().length || kit.gsap.isTweening(svg)) return;
  if (name === 'check') { draw(icon, at, { duration: .45 }); return; }
  const move = GESTURES[name];
  if (!move || getComputedStyle(svg).transform !== 'none') return;
  const parts = [svg, ...svg.querySelectorAll('*')];
  if (kit.gsap.isTweening(parts)) return;
  const restore = borrow([svg], ['transform', 'translate', 'rotate', 'scale', 'opacity', 'transform-origin']);
  const own = parts.slice(1).map((part) => ['style', 'transform', 'data-svg-origin'].map((attribute) => part.getAttribute(attribute)));
  const tl = kit.gsap.timeline({ delay: at });
  move(tl, svg);
  track(svg, tl, () => {
    restore();
    parts.slice(1).forEach((part, index) => {
      ['style', 'transform', 'data-svg-origin'].forEach((attribute, which) => {
        const value = own[index][which];
        if (value === null) part.removeAttribute(attribute); else part.setAttribute(attribute, value);
      });
      kit.gsap.core.getCache(part).uncache = 1;
    });
  });
}

export const gestures = (scope, at = 0) => [...scope.querySelectorAll('.icon')].slice(0, 3).forEach((icon) => gesture(icon, at));

// Shapes that turn into another one: the copy sheet becomes a check mark, pause becomes play.
const OUTLINES = {
  play: 'M7 4v16l13-8z',
  pause: 'M8 5v14M16 5v14',
  moon: 'M20.5 13A8.5 8.5 0 0 1 11 3.5 8.5 8.5 0 1 0 20.5 13Z',
  sun: 'M12 8a4 4 0 1 1 0 8 4 4 0 1 1 0-8Z',
  copy: 'M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2',
  check: 'm20 6-11 11-5-5',
};

/** Starts an icon as another icon's outline and lets it turn into itself. */
export function morphFrom(icon, previous) {
  const svg = icon?.querySelector(':scope > svg');
  const name = icon?.dataset.icon;
  if (!svg || !OUTLINES[previous] || !OUTLINES[name] || previous === name || !svg.getClientRects().length) return;
  settle(svg);
  // The sun is a circle with rays, so its disc is drawn as a path for the length of the change.
  const markup = svg.innerHTML;
  if (name === 'sun') svg.innerHTML = `<path d="${OUTLINES.sun}"/>${svg.querySelector('path').outerHTML}`;
  const shape = svg.querySelector('path');
  const restore = borrow([svg], ['transform', 'translate', 'rotate', 'scale', 'transform-origin']);
  const tl = kit.gsap.timeline()
    .from(shape, { morphSVG: OUTLINES[previous], duration: .55, ease: 'power3.inOut' })
    .from(svg, { rotation: name === 'moon' ? 60 : -60, duration: .7, ease: 'back.out(1.5)' }, 0);
  if (name === 'sun') tl.from(shape.nextElementSibling, { drawSVG: '0%', duration: .4, ease: 'power2.out' }, .35);
  track(svg, tl, () => { svg.innerHTML = markup; restore(); });
}

/** The copy icon answers a copy with a check mark, then goes back. */
export function confirmCopy(icon) {
  const svg = icon?.querySelector(':scope > svg');
  if (svg) settle(svg);
  const sheet = svg?.querySelector('path');
  const rect = svg?.querySelector('rect');
  if (!sheet || !rect) return;
  const markup = svg.innerHTML;
  const tl = kit.gsap.timeline()
    .to(rect, { opacity: 0, scale: .4, transformOrigin: '50% 50%', duration: .18 })
    .to(sheet, { morphSVG: OUTLINES.check, duration: .32, ease: 'back.out(1.6)' }, 0)
    .to(sheet, { morphSVG: OUTLINES.copy, duration: .32, ease: 'power2.inOut' }, 1.25)
    .to(rect, { opacity: 1, scale: 1, duration: .25, ease: 'back.out(2)' }, 1.35);
  track(svg, tl, () => { svg.innerHTML = markup; });
}
