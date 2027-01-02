// GSAP in Dash. This is the only animation module the rest of the app calls: it loads GSAP, and decides what moves
// when a page opens, when part of one is drawn again and when a tab changes.
//
// Nothing here is needed to use Dash. Until GSAP has loaded, and always when it cannot load, when the visitor asks for
// less motion or when the theme turns it off, these functions only do the drawing they are given and the CSS
// animations stay in charge. The class `motion-on` on <html> marks the pages where GSAP has taken over from them.

import { root, state } from './core.js';
import { theme } from './theme.js';
import {
  kit, playing, lessMotion, isAdmin, settle, onStage, whenSeen, forgetWaiting, all, borrow, track, from, fromTo, roll,
  readNumber, sprite, fly, coins, COIN_LANDS, landing, progressOf,
} from './motion-kit.js';
import { memberEntrances } from './motion-member.js';
import { adminEntrances, tableRows } from './motion-admin.js';
import { installControls } from './motion-controls.js';
import { gesture } from './motion-icons.js';

const PLUGINS = ['CustomEase', 'CustomWiggle', 'DrawSVGPlugin', 'MorphSVGPlugin', 'MotionPathPlugin', 'Physics2DPlugin', 'ScrambleTextPlugin', 'SplitText'];

// Loading ----------------------------------------------------------------------------------------------------------

/** @type {Promise<void> | null} */
let loading = null;

const script = (src) => new Promise((resolve, reject) => {
  const element = Object.assign(document.createElement('script'), { src, async: false });
  element.addEventListener('load', resolve, { once: true });
  element.addEventListener('error', reject, { once: true });
  document.head.append(element);
});

function setUp() {
  const { gsap } = window;
  gsap.registerPlugin(...PLUGINS.map((name) => window[name]));
  gsap.config({ nullTargetWarn: false });
  window.CustomEase.create('dash-soft', 'M0,0 C0.16,0.9 0.3,1.03 0.56,1.01 0.76,0.995 0.86,1 1,1');
  window.CustomWiggle.create('dash-shake', { wiggles: 5, type: 'easeOut' });
  kit.SplitText = window.SplitText;
  kit.gsap = gsap;
  installControls();
}

/** Starts loading GSAP. Resolves when it is ready or will not come; it never fails. */
export function loadMotion() {
  if (kit.gsap || lessMotion?.matches || navigator.connection?.saveData) return Promise.resolve();
  const assets = document.getElementById('dash-motion-assets')?.content;
  const sources = [...(assets?.querySelectorAll('script') || [])].map((element) => element.getAttribute('src'));
  if (!sources.length) return Promise.resolve();
  loading ??= Promise.all(sources.map(script)).then(setUp).catch(() => { /* The page keeps its CSS animations. */ });
  return loading;
}

lessMotion?.addEventListener?.('change', () => {
  settle();
  forgetWaiting();
  markReady();
  loadMotion();
});

function markReady() {
  document.documentElement.classList.toggle('motion-on', Boolean(kit.gsap) && !lessMotion?.matches && theme.motion !== false);
}

// What was on screen before -----------------------------------------------------------------------------------------

const entrances = () => (isAdmin() ? adminEntrances : memberEntrances);

const FIGURES = ['.metric-value strong', '.metric-top strong', '.admin-metric strong', '.coin-value', '.page-head .tag',
  '.resource-total-line strong', '.resource-balance-line strong', '[data-cost-note] strong'];
const ITEMS = 'tbody > tr, .mobile-server-card';
const STATUS = '.admin-status, .status-badge';
const MAX_ITEMS = 60;

const figure = (el) => readNumber(el.textContent)?.value;
const meterWidth = (card) => parseFloat(card.querySelector('.meter span')?.style.width) || 0;

// A row is the same row when its name is. Names may repeat, so the second one with a name gets its own key.
function items(scope) {
  const seen = new Map();
  return [...scope.querySelectorAll(ITEMS)].slice(0, MAX_ITEMS).map((el) => {
    const name = (el.querySelector('strong, code, h3') || el.firstElementChild)?.textContent.trim() || '';
    const count = (seen.get(name) || 0) + 1;
    seen.set(name, count);
    return { el, key: `${name}\n${count}`, top: el.getBoundingClientRect().top, status: el.querySelector(STATUS)?.textContent.trim() || '' };
  });
}

function remember(scope) {
  const figures = new Map();
  for (const selector of FIGURES) scope.querySelectorAll(selector).forEach((el, index) => figures.set(selector + index, figure(el)));
  return {
    figures,
    items: new Map(items(scope).map(({ key, top, status }) => [key, { top, status }])),
    cards: [...scope.querySelectorAll('.metric-card')].map((card) => ({ text: card.textContent, meter: meterWidth(card) })),
    parts: new Set(entrances().map(([selector]) => selector).filter((selector) => all(scope, selector).length)),
    tab: scope.querySelector('.plugin-categories a[aria-current="page"]')?.getBoundingClientRect(),
    loader: rememberLoader(scope),
  };
}

// The same page drawn again: nothing enters twice. Figures count from the old value, rows slide to their new place.
function compare(scope, before) {
  const grown = [...scope.querySelectorAll('.metric-card')].filter((card, index) => before.cards[index] && before.cards[index].text !== card.textContent);
  const coin = scope.querySelector('.page-head .tag');
  const paid = grown.length > 0 && coin && figure(coin) < before.figures.get('.page-head .tag0');
  // Coins that were just spent fly to what they bought, and its figures change as they land.
  const lands = (el) => (paid ? COIN_LANDS[grown.findIndex((card) => card.contains(el))] || 0 : 0);
  for (const selector of FIGURES) {
    scope.querySelectorAll(selector).forEach((el, index) => {
      const old = before.figures.get(selector + index);
      const now = figure(el);
      if (old === undefined || now === undefined || old === now) return;
      roll(el, old, lands(el), .6) || from(el, { y: now > old ? 10 : -10, opacity: 0, duration: .3, ease: 'power3.out' }, lands(el));
    });
  }
  scope.querySelectorAll('.metric-card').forEach((card, index) => {
    const [old, now] = [before.cards[index]?.meter, meterWidth(card)];
    if (old && now && old !== now) from(card.querySelector('.meter span'), { scaleX: old / now, transformOrigin: 'left center', duration: .8, ease: 'power3.out' }, lands(card));
  });
  if (paid) {
    const box = coin.getBoundingClientRect();
    coins({ x: box.left + box.width / 2, y: box.top + box.height / 2 }, grown, pulse);
  } else grown.forEach(pulse);

  if (before.items.size) {
    const added = [];
    for (const { el, key, top, status } of items(scope)) {
      const old = before.items.get(key);
      if (!old) added.push(el);
      else {
        if (Math.abs(old.top - top) > 1) from(el, { y: old.top - top, duration: .42, ease: 'power3.inOut' });
        if (old.status !== status) from(el.querySelector(STATUS), { scale: .5, opacity: 0, duration: .5, ease: 'back.out(2.6)' });
      }
    }
    from(added, { y: 12, opacity: 0, duration: .32, stagger: { amount: Math.min(.2, added.length * .02) }, ease: 'power3.out' }, .06);
  }
  const tab = scope.querySelector('.plugin-categories a[aria-current="page"]');
  if (before.tab && tab) slideMarker(before.tab, tab);
}

function pulse(card) {
  fromTo(card, { scale: 1 }, { keyframes: { scale: [1, 1.035, 1] }, duration: .45, ease: 'power2.out' });
  gesture(card.querySelector('.metric-icon .icon'));
}

// The loader leaves ------------------------------------------------------------------------------------------------
// The cloud that flew in place while the page loaded flies to where it lives on the page, or off when the page has no
// place for it. The admin progress line runs to its end.

const onPage = (loader) => !loader.closest('[data-dashboard-servers]');

function rememberLoader(scope) {
  const loader = scope.querySelector('.loading-state');
  const art = loader?.querySelector('.cloud-loader, .loading-progress');
  if (!art || document.body.classList.contains('cloud-route-moving')) return null;
  const box = (art.matches('.loading-progress') ? loader.closest('.admin-table-panel') || art : art).getBoundingClientRect();
  return box.width ? { box, html: art.outerHTML, line: art.matches('.loading-progress') } : null;
}

// Where the picture itself is drawn: a brand picture is fitted into its box.
function drawnSize(img, box) {
  const fit = Math.min(box.width / (img.naturalWidth || box.width), box.height / (img.naturalHeight || box.height));
  return { x: box.left + box.width / 2, y: box.top + box.height / 2, fit };
}

/** Flies the loader's cloud onto the same picture of the page. Returns false when there is none in sight. */
function land(cloud, page) {
  const own = cloud.querySelector('img');
  const home = root.querySelector('.welcome-cloud, .redeem-cloud');
  const box = home?.getBoundingClientRect();
  if (!own || !box?.width || box.top < 0 || box.bottom > innerHeight || own.getAttribute('src') !== home.getAttribute('src')) return false;
  const progress = page.contains(home) ? 0 : progressOf(home);
  if (progress < .12) {
    // Nobody has seen the page's cloud yet, so the loader's cloud becomes it.
    if (!from(home, { opacity: 0, duration: .1, ease: 'none' }, .56, { loops: true })) return false;
    landing.add(home);
  } else if (progress < 1) {
    // The page's cloud is on its way in. A second flight would compete with it.
    fly(cloud, kit.gsap.timeline().to(cloud, { y: -14, scale: .5, opacity: 0, duration: .24, ease: 'power2.in' }));
    return true;
  } else from(root.querySelector('.club-welcome-sticker'), { scale: 1.35, duration: .5, ease: 'back.out(2.4)' }, .56);
  const [start, end] = [drawnSize(own, own.getBoundingClientRect()), drawnSize(home, home.getBoundingClientRect())];
  const origin = cloud.getBoundingClientRect();
  // The panel around it may still be rising.
  const [x, y] = [end.x - start.x, end.y - start.y - new DOMMatrix(getComputedStyle(home.parentElement).transform).m42];
  const rest = [...cloud.querySelectorAll('.cloud-loader > :not(img)')];
  // Its own floating would carry it past the spot.
  for (const part of [own, ...rest]) part.style.animation = 'none';
  cloud.style.transformOrigin = `${start.x - origin.left}px ${start.y - origin.top}px`;
  const timeline = kit.gsap.timeline()
    .to(cloud, { x: -12, rotation: -6, duration: .1, ease: 'power2.out' })
    .to(cloud, { motionPath: { path: [{ x: -12, y: 0 }, { x: x * .5, y: Math.min(0, y) - 46 }, { x, y }], curviness: 1.2 }, duration: .46, ease: 'power2.inOut' })
    .to(cloud, { scale: end.fit / start.fit, rotation: 0, duration: .46, ease: 'power2.inOut' }, .1)
    .to(cloud, { opacity: 0, duration: .1 }, .6);
  if (rest.length) timeline.to(rest, { opacity: 0, duration: .2 }, .3);
  fly(cloud, timeline);
  return true;
}

function sendOff({ box, html, line }, page) {
  if (line) {
    const bar = sprite('motion-line', { left: box.left, top: box.top, width: box.width, height: 2 });
    fly(bar, kit.gsap.timeline()
      .fromTo(bar, { scaleX: .35 }, { scaleX: 1, duration: .26, ease: 'power2.out' })
      .to(bar, { opacity: 0, duration: .2 }));
    return;
  }
  // A page and the list inside it may finish loading together. One cloud is enough.
  if (document.querySelector('.motion-layer > .motion-cloud')) return;
  const cloud = sprite('motion-cloud', box, html);
  if (land(cloud, page)) return;
  fly(cloud, kit.gsap.timeline()
    .to(cloud, { x: -16, rotation: -5, duration: .14, ease: 'power2.out' })
    .to(cloud, { motionPath: { path: [{ x: -16, y: 0 }, { x: box.width, y: -30 }, { x: box.width * 2.6, y: -170 }], curviness: 1.2 }, rotation: 12, scale: .7, duration: .55, ease: 'power2.in' })
    .to(cloud, { opacity: 0, duration: .18 }, '-=.18'));
}

// Entrances --------------------------------------------------------------------------------------------------------

/** @type {typeof memberEntrances} */
const SHELL = [
  ['.orbit-trigger', (trigger, at) => {
    from(trigger, { scale: 0, rotation: -120, duration: .7, ease: 'back.out(1.7)' }, at + .1);
    from(trigger.querySelector('.orbit-spark'), { scale: 0, rotation: 180, duration: .5, ease: 'back.out(3)' }, at + .55);
  }],
  ['.orbit-caption', (caption, at) => from(caption, { y: -8, opacity: 0, duration: .4, ease: 'dash-soft' }, at + .45)],
  ['.orbit-user .user-main', (user, at) => from(user, { scale: 0, rotation: 90, duration: .65, ease: 'back.out(1.7)' }, at + .2)],
  ['.mobile-topbar', (bar, at) => from(bar.children, { y: -22, opacity: 0, duration: .45, stagger: .06, ease: 'dash-soft' }, at)],
];

// A cloud tows the old page away over the new one, so the new page waits until the sheet starts to move.
function holdForCloud(timeline) {
  const { classList } = document.body;
  const covered = () => classList.contains('cloud-route-moving') && !classList.contains('cloud-route-revealing');
  if (!covered()) return;
  timeline.pause();
  const since = performance.now();
  const check = () => {
    if (covered() && performance.now() - since < 4000) return;
    kit.gsap.ticker.remove(check);
    timeline.play();
  };
  kit.gsap.ticker.add(check);
}

function enter(scope, list, skip = new Set()) {
  const parts = new Map();
  for (const [selector, play] of list) {
    if (skip.has(selector)) continue;
    for (const el of all(scope, selector)) parts.set(el, [...(parts.get(el) || []), play]);
  }
  if (!parts.size) return;
  const elements = [...parts.keys()].sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
  const [step, longest] = isAdmin() ? [.03, .24] : [.055, .45];
  const timeline = kit.gsap.timeline();
  let at = -step;
  let last = null;
  whenSeen(elements, (el, onScreen) => {
    // Cards of one row follow each other closely, so a long row does not keep what is below it waiting.
    if (onScreen) at = Math.min(at + (last?.parentElement === el.parentElement ? step * .6 : step), longest);
    last = el;
    onStage(onScreen ? timeline : null, () => parts.get(el).forEach((play) => play(el, onScreen ? at : 0)));
  });
  holdForCloud(timeline);
}

let shownPage = '';
/** Draws a page. `draw` puts the new markup in place; `find` returns the element that holds the page afterwards. */
export function drawPage(draw, find) {
  const old = find();
  // The menu around the page may still be coming in; only the page itself is replaced.
  settle(old || root);
  forgetWaiting();
  markReady();
  const key = `${location.pathname}|${state.lang}`;
  const again = key === shownPage;
  const hadShell = Boolean(root.querySelector('.app-shell'));
  const before = playing() && old ? remember(old) : null;
  draw();
  shownPage = key;
  const page = find();
  if (!page || !playing()) return;
  const loader = page.querySelector('.loading-state');
  if (before?.loader && !(loader && onPage(loader))) sendOff(before.loader, page);
  if (!hadShell && root.querySelector('.app-shell')) enter(root, SHELL);
  if (again && before) compare(page, before);
  enter(page, entrances(), again ? before?.parts : undefined);
}

/**
 * Draws part of a page again: a list after a filter, a total after a price changed, content after its loader.
 * @param {Element} scope @param {() => void} draw @param {number} [direction] 1 for the next page of a list, -1 for the one before
 */
export function redraw(scope, draw, direction = 0) {
  if (!playing()) { draw(); return; }
  settle(scope);
  forgetWaiting(scope);
  const before = remember(scope);
  draw();
  if (before.loader && !scope.querySelector('.loading-state')) sendOff(before.loader, scope);
  if (direction) scope.querySelectorAll('.admin-data-table').forEach((table) => tableRows(table, 0, direction * 16));
  else compare(scope, before);
  enter(scope, entrances(), before.parts);
}

// Tabs -------------------------------------------------------------------------------------------------------------

// The line under the open tab stretches towards the next one and lets go of the last.
function slideMarker(start, tab) {
  const end = tab.getBoundingClientRect();
  if (!end.width || Math.abs(start.left - end.left) < 2) return;
  const color = getComputedStyle(tab).borderBottomColor;
  const marker = sprite('motion-line', { left: start.left, top: end.bottom - 2, width: start.width, height: 2 });
  marker.style.background = color;
  const restore = borrow([tab], ['border-bottom-color']);
  tab.style.borderBottomColor = 'transparent';
  const left = Math.min(start.left, end.left);
  const timeline = kit.gsap.timeline()
    .to(marker, { left, width: Math.max(start.right, end.right) - left, duration: .15, ease: 'power2.in' })
    .to(marker, { left: end.left, width: end.width, duration: .24, ease: 'power3.out' });
  track(tab, kit.gsap.to({}, { duration: .39 }), restore);
  fly(marker, timeline);
}

/** Opens a tab. `select` changes the markup; the panel comes in from the side its tab is on. */
export function turnTab(tabs, button, select) {
  const list = [...tabs.querySelectorAll('[data-admin-tab]')];
  const old = list.find((tab) => tab.getAttribute('aria-selected') === 'true');
  const start = old?.getBoundingClientRect();
  if (playing()) settle(tabs);
  select();
  if (!playing() || !old || old === button) return;
  slideMarker(start, button);
  const panel = tabs.querySelector('[data-admin-tab-panel]:not([hidden])');
  const side = list.indexOf(button) > list.indexOf(old) ? 1 : -1;
  const blocks = panel?.childElementCount === 1 ? panel.firstElementChild.children : panel?.children;
  from([...(blocks || [])].slice(0, 12), { x: side * 24, opacity: 0, duration: .3, stagger: .03, ease: 'power3.out' });
}
