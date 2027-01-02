// The tools every GSAP animation in Dash is built from.
//
// An animation here always plays towards how the element already looks. Each one is recorded with a `finish` that puts
// the element back exactly as it was, so stopping early, redrawing or leaving the page can never strand an element
// half hidden. Nothing in this file waits for GSAP: without it, `playing()` is false and nobody calls the rest.

import { state } from './core.js';
import { theme } from './theme.js';

/** GSAP and its plugins, filled in by motion.js once they have loaded. */
export const kit = { gsap: null, SplitText: null };

export const lessMotion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
export const finePointer = globalThis.matchMedia?.('(hover: hover) and (pointer: fine)');

/** True when animations may run now. A theme turns them off for its site by returning `motion: false`. */
export function playing() {
  return Boolean(kit.gsap) && !lessMotion?.matches && !document.hidden && theme.motion !== false;
}

export const isAdmin = () => /^\/admin(?:\/|$)/.test(location.pathname);

/** @type {Set<{ elements: Element[], tween: any, finish: () => void }>} */
const running = new Set();

/** Records a tween so it can be ended early. `tidy` runs once, when the tween ends or is stopped. */
export function track(targets, tween, tidy) {
  const entry = { elements: listOf(targets), tween, finish: () => { if (running.delete(entry)) { tween.kill(); tidy?.(); } } };
  running.add(entry);
  tween.eventCallback('onComplete', entry.finish);
  return tween;
}

// An entrance reads the styles of many elements. Changing one in between makes the browser work out the whole page again,
// so changes wait until the current task is done; nothing is painted before that.
const changes = [];
function change(write) {
  if (!changes.length) queueMicrotask(writeChanges);
  changes.push(write);
}

function writeChanges() {
  for (const write of changes.splice(0)) write();
}

// GSAP also holds the first frame of new tweens back until the end of its tick, even of tweens that were stopped since.
// Anything that stops a tween has to let those writes happen first, or they would undo the tidying up.
function stop(entries) {
  if (!entries.length) return;
  writeChanges();
  kit.gsap.updateRoot(kit.gsap.ticker.time);
  for (const entry of entries) entry.finish();
}

/** Ends every animation inside an element at once and leaves each part in its final state. */
export function settle(scope) {
  stop([...running].filter(({ elements }) => !scope || elements.some((el) => scope.contains(el) || !el.isConnected)));
}

/** For a page that is hidden or printed: everything is where it belongs, now. */
export function settleAll() {
  settle();
  for (const el of [...presses.keys()]) release(el);
}

/** How far the element's own animation has come, from 0 to 1. An element at rest is at 1. */
export function progressOf(el) {
  return Math.min(1, ...[...running].filter(({ elements }) => elements.includes(el)).map(({ tween }) => tween.progress()));
}

// An entrance is one timeline, so it can wait for the cloud that tows the old page away.
let stage = null;
export function onStage(timeline, build) {
  const outer = stage;
  stage = timeline;
  try { build(); } finally { stage = outer; }
}

/** Places a tween in the entrance being built, or delays it when it plays on its own. */
export const add = (tween, at) => { if (stage) stage.add(tween, at); else if (at) tween.delay(at); return tween; };

const FLOAT = /^community\w*Float$/;
/** Visible, and not already moved by an animation of the site's theme. `loops` also allows the floating of SpeedCloud's own artwork. */
export function free(el, loops = false) {
  if (!el.getClientRects().length) return false;
  const { animationName } = getComputedStyle(el);
  return animationName === 'none' || (loops && FLOAT.test(animationName));
}

const PROPERTIES = {
  x: 'transform', y: 'transform', xPercent: 'transform', yPercent: 'transform', scale: 'transform', scaleX: 'transform',
  scaleY: 'transform', rotation: 'transform', rotationX: 'transform', rotationY: 'transform', skewX: 'transform', skewY: 'transform',
  transformPerspective: 'transform', motionPath: 'transform', transformOrigin: 'transform-origin', clipPath: 'clip-path',
};
const IGNORED = new Set(['duration', 'delay', 'ease', 'stagger', 'repeat', 'yoyo', 'overwrite', 'keyframes', 'immediateRender', 'drawSVG', 'morphSVG', 'physics2D', 'onUpdate']);

function inlineProperties(...vars) {
  const names = new Set();
  for (const name of vars.flatMap((values) => Object.keys(values))) {
    if (IGNORED.has(name)) continue;
    const property = PROPERTIES[name] || (name.startsWith('--') ? name : name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`));
    names.add(property);
    if (property === 'transform') for (const extra of ['translate', 'rotate', 'scale']) names.add(extra);
  }
  return [...names];
}

// A press squeezes a control through the CSS `scale` property, which adds to its hover transform instead of replacing it.
/** @type {Map<HTMLElement, { now: number }>} */
const presses = new Map();
/** Squeezes a control to `to`, or lets it spring back when `to` is 1. */
export function press(el, to) {
  settleOwn([el]);
  if (!free(el) || (!presses.has(el) && el.style.scale)) return;
  const state = presses.get(el) || { now: 1 };
  presses.set(el, state);
  kit.gsap.to(state, {
    now: to, overwrite: true, duration: to === 1 ? .5 : .09, ease: to === 1 ? 'elastic.out(1.1, .45)' : 'power2.out',
    onUpdate: () => { el.style.scale = String(state.now); }, onComplete: () => { if (to === 1) release(el); },
  });
}

function release(el) {
  const state = presses.get(el);
  if (!state) return;
  kit.gsap.killTweensOf(state);
  presses.delete(el);
  el.style.removeProperty('scale');
}

// Inline styles that animations are using, with the value each element had before the first of them began. Animations may
// overlap, such as a figure that counts while its card rises, so a value goes back when the last one has ended.
/** @type {WeakMap<Element, Map<string, { value: string, priority: string, users: number }>>} */
const loans = new WeakMap();

function giveBack(el, names) {
  const loan = loans.get(el);
  for (const name of names) {
    const entry = loan?.get(name);
    if (!entry || (entry.users -= 1)) continue;
    loan.delete(name);
    if (entry.value) el.style.setProperty(name, entry.value, entry.priority); else el.style.removeProperty(name);
  }
}

/** Takes over inline styles for an animation. Returns the function that puts them back. */
export function borrow(elements, properties, { loops = false } = {}) {
  const names = [...properties, ...(loops ? ['animation'] : [])];
  for (const el of elements) {
    release(el);
    const loan = loans.get(el) || new Map();
    loans.set(el, loan);
    for (const name of [...names, 'transition']) {
      const entry = loan.get(name);
      if (entry) entry.users += 1;
      else loan.set(name, { value: el.style.getPropertyValue(name), priority: el.style.getPropertyPriority(name), users: 1 });
    }
    // GSAP has to measure a floating picture at rest.
    if (loops) el.style.setProperty('animation', 'none');
  }
  // A CSS transition on the same property would trail behind every frame.
  change(() => { for (const el of elements) if (loans.get(el).has('transition')) el.style.setProperty('transition', 'none'); });
  return () => {
    for (const el of elements) giveBack(el, names);
    // Transitions come back after the styles above have settled, or they would fade to their own value.
    if (elements[0].isConnected) void elements[0].getBoundingClientRect();
    for (const el of elements) {
      giveBack(el, ['transition']);
      if (!el.getAttribute('style')) el.removeAttribute('style');
      kit.gsap.core.getCache(el).uncache = 1;
    }
  };
}

function listOf(targets) {
  return !targets ? [] : targets instanceof Element ? [targets] : [...targets].filter(Boolean);
}

/**
 * Plays elements in from `vars` to how they look now.
 * `loops: true` is for artwork that floats in CSS: the loop waits and takes over where the entrance ends.
 */
export function from(targets, vars, at = 0, { loops = false } = {}) {
  const list = listOf(targets).filter((el) => free(el, loops));
  if (!list.length) return null;
  settleOwn(list);
  const restore = borrow(list, inlineProperties(vars), { loops });
  return add(track(list, kit.gsap.from(list, vars), restore), at);
}

/** Like from(), with both ends given. */
export function fromTo(targets, start, end, at = 0, { loops = false } = {}) {
  const list = listOf(targets).filter((el) => free(el, loops));
  if (!list.length) return null;
  settleOwn(list);
  const restore = borrow(list, inlineProperties(start, end), { loops });
  return add(track(list, kit.gsap.fromTo(list, start, end), restore), at);
}

// A second animation on the same element starts from rest, never from the middle of the first one.
function settleOwn(list) {
  stop([...running].filter(({ elements }) => elements.some((el) => list.includes(el))));
}

/** Title letters rise one after another. Falls back to the whole line when splitting would move a line break. */
export function letters(el, vars, at = 0) {
  if (!el || !free(el)) return null;
  const { stagger, ...rest } = vars;
  const text = el.textContent.trim();
  // Splitting writes the title's markup again afterwards, so a title that holds more than words moves as a whole.
  if (!text || text.length > 48 || !kit.SplitText || el.querySelector(':not(br, span, em, strong, b, i, small)')) return from(el, rest, at);
  const { offsetHeight, offsetWidth } = el;
  const split = kit.SplitText.create(el, { type: 'words,chars', tag: 'span' });
  if (el.offsetHeight !== offsetHeight || Math.abs(el.offsetWidth - offsetWidth) > 2) {
    split.revert();
    return from(el, rest, at);
  }
  return add(track(el, kit.gsap.from(split.chars, { ...rest, stagger: { amount: Math.min(.32, split.chars.length * (stagger || .022)) } }),
    () => split.revert()), at);
}

const STROKES = 'path, circle, ellipse, rect';
/** Draws the strokes of an icon. */
export function draw(icon, at = 0, vars = {}) {
  const shapes = icon?.getClientRects().length ? [...icon.querySelectorAll(STROKES)] : [];
  if (!shapes.length) return null;
  const restore = () => shapes.forEach((shape) => {
    for (const name of ['stroke-dasharray', 'stroke-dashoffset', 'stroke-miterlimit']) shape.style.removeProperty(name);
    if (!shape.getAttribute('style')) shape.removeAttribute('style');
  });
  return add(track(icon, kit.gsap.from(shapes, { drawSVG: '0%', duration: .5, ease: 'power2.inOut', stagger: .06, ...vars }), restore), at);
}

// Numbers ----------------------------------------------------------------------------------------------------------

const DIGITS = /\d(?:[\d.,\u00a0\u202f\u2019' ]*\d)?/;

function numberNode(el) {
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) if (DIGITS.test(walker.currentNode.data)) return walker.currentNode;
  return null;
}

/** The first number written in a text, as the page's language writes it. */
export function readNumber(text) {
  const match = DIGITS.exec(text || '');
  if (!match) return null;
  const parts = new Intl.NumberFormat(state.lang).formatToParts(12345.6);
  const group = parts.find(({ type }) => type === 'group')?.value || ',';
  const decimal = parts.find(({ type }) => type === 'decimal')?.value || '.';
  const plain = match[0].replaceAll(group, '').replace(decimal, '.');
  const value = Number(plain);
  return Number.isFinite(value) ? { value, decimals: plain.split('.')[1]?.length || 0, start: match.index, length: match[0].length } : null;
}

/** Counts the number in an element from an old value to the one it shows. Screen readers never hear the steps. */
export function roll(el, old = 0, at = 0, duration = .8) {
  if (!el?.getClientRects().length || el.closest('[aria-live], [role="status"]')) return null;
  const node = numberNode(el);
  const target = node && readNumber(node.data);
  if (!target || target.value === old) return null;
  const text = node.data;
  const [before, after] = [text.slice(0, target.start), text.slice(target.start + target.length)];
  const format = new Intl.NumberFormat(state.lang, { minimumFractionDigits: target.decimals, maximumFractionDigits: target.decimals });
  const value = { now: old };
  const write = () => { node.data = before + format.format(value.now) + after; };
  const restore = borrow([el], ['font-variant-numeric']);
  change(() => { el.style.fontVariantNumeric = 'tabular-nums'; write(); });
  return add(track(el, kit.gsap.to(value, { now: target.value, duration, ease: 'power3.out', onUpdate: write }), () => { node.data = text; restore(); }), at);
}

// Overlay ----------------------------------------------------------------------------------------------------------
// Rings, coins and confetti are drawn above the page in a layer nothing can click, so no component changes its markup.

function layer() {
  let host = document.querySelector('body > .motion-layer');
  if (!host) {
    host = document.createElement('div');
    host.className = 'motion-layer';
    host.setAttribute('aria-hidden', 'true');
    host.inert = true;
  }
  // Above an open dialog too.
  if (document.body.lastElementChild !== host) document.body.append(host);
  return host;
}

export function sprite(className, { left, top, width = 0, height = 0 }, content = '') {
  const el = document.createElement('span');
  el.className = className;
  el.innerHTML = content;
  Object.assign(el.style, { left: `${left}px`, top: `${top}px`, width: width ? `${width}px` : '', height: height ? `${height}px` : '' });
  layer().append(el);
  return el;
}

/** Runs a tween on a sprite and removes the sprite afterwards. */
export function fly(el, tween) {
  return track(el, tween, () => {
    el.remove();
    const host = document.querySelector('body > .motion-layer');
    if (host && !host.childElementCount) host.remove();
  });
}

/** An outline that leaves the edge of a control. */
export function ring(el, { color = 'var(--primary)', grow = 10, duration = .5 } = {}) {
  const box = el.getBoundingClientRect();
  if (!box.width) return;
  const halo = sprite('motion-ring', box);
  halo.style.borderRadius = getComputedStyle(el).borderRadius;
  halo.style.color = color;
  fly(halo, kit.gsap.fromTo(halo, { opacity: .7 }, {
    opacity: 0, scaleX: (box.width + grow * 2) / box.width, scaleY: (box.height + grow * 2) / box.height, duration, ease: 'power2.out',
  }));
}

const CONFETTI = ['--primary', '--amber', '--ok', '--rose', '--purple', '--cyan'];
/** Paper and stars thrown from a point. */
export function confetti(x, y, count = 26) {
  const random = kit.gsap.utils.random;
  for (let index = 0; index < count; index += 1) {
    const star = index % 5 === 0;
    const piece = sprite(star ? 'motion-star' : 'motion-confetti', { left: x, top: y }, star ? '✦' : '');
    piece.style.color = `var(${CONFETTI[index % CONFETTI.length]}, var(--primary))`;
    fly(piece, kit.gsap.timeline()
      .to(piece, { duration: 1.5, physics2D: { velocity: random(240, 560), angle: random(-155, -25), gravity: 760 }, rotation: random(-540, 540), rotationX: random(0, 720), ease: 'none' })
      .to(piece, { opacity: 0, duration: .4 }, 1.1));
  }
}

/** When the coin for each element arrives, in seconds. */
export const COIN_LANDS = [.5, .55, .6, .65, .7];
/** Coins travel in an arc from one point to the elements, at least one each, and `land(element)` runs as its first coin arrives. */
export function coins(start, targets, land) {
  const source = document.querySelector('.icon[data-icon="coin"]')?.innerHTML || '';
  const list = targets.slice(0, COIN_LANDS.length);
  targets.slice(COIN_LANDS.length).forEach((el) => kit.gsap.delayedCall(COIN_LANDS.at(-1), () => { if (el.isConnected) land(el); }));
  COIN_LANDS.forEach((time, index) => {
    const el = list[index % list.length];
    const box = el.getBoundingClientRect();
    const first = index < list.length;
    if (!box.width || box.bottom < 0 || box.top > innerHeight) { if (first) land(el); return; }
    const end = { x: box.left + box.width / 2 - start.x, y: box.top + box.height / 2 - start.y };
    const coin = sprite('motion-coin', { left: start.x, top: start.y }, source);
    const tween = kit.gsap.timeline({ delay: time - .5 })
      .fromTo(coin, { scale: .3, opacity: 0 }, { scale: 1, opacity: 1, duration: .12 })
      .to(coin, { duration: .5, ease: 'power1.in', rotationY: 540, motionPath: { path: [{ x: 0, y: 0 }, { x: end.x * .45, y: Math.min(-60, end.y / 2 - 70) - index * 9 }, { x: end.x, y: end.y }], curviness: 1.3 } }, 0)
      .to(coin, { scale: .2, opacity: 0, duration: .12 });
    if (first) tween.call(() => { if (el.isConnected) land(el); }, null, .5);
    fly(coin, tween);
  });
}

/** @type {Map<IntersectionObserver, Set<Element>>} */
const waiting = new Map();

function stopWaiting(observer, elements, el) {
  observer.unobserve(el);
  elements.delete(el);
  if (elements.size) return;
  observer.disconnect();
  waiting.delete(observer);
}

/**
 * Calls `play(element, true)` now for what is on screen, in order, and `play(element, false)` for the rest when it
 * scrolls into view. Nothing is hidden while it waits.
 */
export function whenSeen(elements, play) {
  const later = [];
  const now = [];
  for (const el of elements) {
    const box = el.getBoundingClientRect();
    if (!box.width && !box.height) continue;
    (box.top < innerHeight && box.bottom > 0 ? now : later).push(el);
  }
  if (later.length && 'IntersectionObserver' in window) {
    const left = new Set(later);
    const observer = new IntersectionObserver((entries) => {
      for (const { isIntersecting, target } of entries) {
        if (!isIntersecting) continue;
        stopWaiting(observer, left, target);
        if (playing()) play(target, false);
      }
    });
    later.forEach((el) => observer.observe(el));
    waiting.set(observer, left);
  }
  for (const el of now) play(el, true);
}

export function forgetWaiting(scope) {
  for (const [observer, elements] of [...waiting]) {
    for (const el of [...elements]) if (!scope || scope.contains(el) || !el.isConnected) stopWaiting(observer, elements, el);
  }
}

/** Artwork that the loader is flying to. It has no entrance of its own. @type {WeakSet<Element>} */
export const landing = new WeakSet();

export const all = (scope, selector) => [...(scope.matches?.(selector) ? [scope] : []), ...scope.querySelectorAll(selector)];
