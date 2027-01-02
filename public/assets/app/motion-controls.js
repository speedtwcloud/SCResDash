// What controls do when they are used: buttons, icons, fields, switches, menus and anything that opens or appears.
// One set of listeners serves every page, so markup drawn later, by a theme or a plugin too, behaves the same.

import {
  kit, playing, finePointer, isAdmin, press, settle, settleAll, from, fromTo, draw, ring, borrow, track,
} from './motion-kit.js';
import { gesture, gestures, morphFrom, confirmCopy } from './motion-icons.js';

const CONTROLS = 'button, .button, summary, a.nav-button, a.admin-tab, .admin-route-link, .discord-login';
const HOVERED = `${CONTROLS}, .metric-card, .resource-buy-card, .club-login-notes > *, .server-detail-field`;
const FIELDS = 'input:not([type="checkbox"], [type="radio"], [type="range"], [type="file"], [type="color"]), select, textarea';
const usable = (el) => el && !el.matches(':disabled, [aria-disabled="true"]') && !el.closest('[inert]');

// Buttons ----------------------------------------------------------------------------------------------------------

/** @type {HTMLElement | null} */
let held = null;
/** Where the held control was before it was squeezed. @type {DOMRect | null} */
let heldBox = null;
/** The control used last and when, so a dialog can grow out of it. */
export const lastUsed = { el: /** @type {Element | null} */ (null), at: 0 };

function remember(el) {
  lastUsed.el = el;
  lastUsed.at = performance.now();
}

function letGo() {
  if (!held) return;
  const control = held;
  held = null;
  if (kit.gsap && control.isConnected) press(control, 1);
}

// A squeezed control is smaller than it was. A mouse let go on the edge it just gave up still meant the control, so the
// click that the browser sends to what is behind it goes to the control instead.
function onPointerUp(event) {
  const control = held;
  const box = heldBox;
  letGo();
  if (!control?.isConnected || event.pointerType !== 'mouse' || control.contains(event.target)) return;
  if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) return;
  const redirect = (click) => {
    if (control.contains(click.target)) return;
    click.preventDefault();
    click.stopImmediatePropagation();
    control.click();
  };
  window.addEventListener('click', redirect, { capture: true, once: true });
  setTimeout(() => window.removeEventListener('click', redirect, true));
}

function onPointerDown(event) {
  letGo();
  const control = event.target.closest?.(CONTROLS);
  if (!usable(control)) return;
  remember(control);
  if (!playing() || event.button) return;
  held = control;
  heldBox = control.getBoundingClientRect();
  press(control, control.offsetWidth > 320 ? .985 : isAdmin() ? .96 : .93);
  if (event.pointerType !== 'mouse') gestures(control);
}

function onPointerOver(event) {
  if (!finePointer?.matches || event.pointerType !== 'mouse' || !playing()) return;
  const target = event.target.closest?.(HOVERED);
  if (!usable(target) || target.contains(event.relatedTarget)) return;
  gestures(target);
}

function onClick(event) {
  const control = event.target.closest?.(CONTROLS);
  if (!usable(control)) return;
  remember(control);
  // A page that is about to be towed away is copied as it looks now, so nothing may be half way in.
  if (control.closest('[data-nav]')) settle(document.querySelector('.main') || document.body);
  if (!playing()) return;
  if (event.detail === 0) {
    press(control, .95);
    kit.gsap.delayedCall(.09, () => { if (control.isConnected) press(control, 1); });
    gestures(control);
  }
  if (!isAdmin() && control.matches('.primary, .discord-login')) ring(control, { grow: 9 });
  if (control.matches('[data-egg-option], [data-node-option]')) pickOption(control);
}

// The name that was picked drops into the closed picker.
function pickOption(option) {
  const picker = option.closest('.egg-picker, .node-picker');
  requestAnimationFrame(() => {
    if (!picker?.isConnected || !playing()) return;
    from(picker.querySelector('[data-egg-picker-label], [data-node-picker-label]'), { y: 14, opacity: 0, duration: .4, ease: 'back.out(2)' });
  });
}

// Fields -----------------------------------------------------------------------------------------------------------

function onFocus(event) {
  const el = event.target;
  if (!playing() || !el.matches?.(':focus-visible') || el.matches('h1, h2, main, [role="dialog"]')) return;
  const { outlineStyle, outlineWidth } = getComputedStyle(el);
  // The focus outline closes in on its control, which shows where focus went.
  if (outlineStyle !== 'none' && parseFloat(outlineWidth)) from(el, { outlineOffset: isAdmin() ? 8 : 12, duration: isAdmin() ? .2 : .32, ease: 'power3.out' });
  else if (el.matches(FIELDS)) ring(el, { grow: 5, duration: .4 });
}

function onChange(event) {
  const el = event.target;
  if (!playing() || !el.matches) return;
  if (el.matches('.admin-switch input')) slideSwitch(el);
  else if (el.matches('input[type="checkbox"], input[type="radio"]')) {
    from(el, { scale: .5, rotation: el.checked ? -25 : 0, duration: .5, ease: 'elastic.out(1.2, .45)' });
    if (el.checked) ring(el, { grow: 6, duration: .4 });
  } else if (el.matches('input[type="color"]')) ring(el, { color: el.value, grow: 16, duration: .6 });
  else if (el.matches('select')) ring(el, { grow: 4, duration: .35 });
  else if (el.matches('input[type="range"]')) from(el.parentElement.querySelector('input[type="number"]'), { scale: 1.08, duration: .5, ease: 'elastic.out(1.1, .5)' });
}

// The knob stretches as it slides, like a drop. The stylesheet reads both values and has the resting ones.
function slideSwitch(input) {
  const restore = borrow([input], ['--knob', '--knob-width']);
  const [start, end] = input.checked ? [3, 19] : [19, 3];
  const timeline = kit.gsap.timeline()
    .fromTo(input, { '--knob': `${start}px` }, { '--knob': `${end}px`, duration: .34, ease: 'back.out(1.6)' })
    .fromTo(input, { '--knob-width': '16px' }, { keyframes: { '--knob-width': ['16px', '21px', '16px'] }, duration: .3, ease: 'power2.inOut' }, 0);
  track(input, timeline, restore);
  if (input.checked) ring(input, { color: 'var(--admin-primary, var(--primary))', grow: 6, duration: .45 });
}

/** A field or message that needs another look shakes its head. */
export function shake(el, distance = 7) {
  if (!playing() || !el) return;
  fromTo(el, { x: 0 }, { x: distance, duration: .5, ease: 'dash-shake' });
}

let shaken = 0;
function onInvalid(event) {
  const el = event.target;
  // The browser reports every invalid field of a form at once; it takes the visitor to the first.
  if (!playing() || performance.now() - shaken < 250) return;
  shaken = performance.now();
  const field = el.type === 'hidden' || !el.getClientRects().length ? el.closest('label, .create-picker-field') : el;
  if (!field) return;
  shake(field);
  ring(field, { color: 'var(--danger, var(--rose))', grow: 6, duration: .6 });
}

// Disclosures ------------------------------------------------------------------------------------------------------

const FOLDS = 'details:not(.admin-more)';

function onToggle(event) {
  const details = event.target;
  if (!details.open || !playing() || !details.matches?.('details')) return;
  if (details.matches('.admin-more')) { openMenu(details.querySelector('.admin-more-actions'), 'button, a', '100% 0%'); return; }
  const summary = details.querySelector(':scope > summary');
  const content = [...details.children].filter((child) => child !== summary);
  from(details, { height: summary?.offsetHeight || 0, overflow: 'hidden', duration: isAdmin() ? .26 : .42, ease: isAdmin() ? 'power3.out' : 'dash-soft' });
  const parts = content.length === 1 && content[0].childElementCount ? [...content[0].children] : content;
  from(parts.slice(0, 14), { y: -8, opacity: 0, duration: .3, stagger: .03, ease: 'power3.out' }, .05);
}

// Closing folds the content away first. A second press closes it at once.
const folding = new WeakSet();
function onFold(event) {
  const summary = event.target.closest?.('summary');
  const details = summary?.parentElement;
  if (!details?.open || !details.matches(FOLDS) || event.target.closest('a, button, input') || !playing() || event.defaultPrevented) return;
  if (folding.has(details)) { settle(details); event.preventDefault(); return; }
  event.preventDefault();
  settle(details);
  const restore = borrow([details], ['height', 'overflow']);
  details.style.overflow = 'hidden';
  folding.add(details);
  track(details, kit.gsap.fromTo(details, { height: details.offsetHeight }, { height: summary.offsetHeight, duration: isAdmin() ? .18 : .28, ease: 'power3.inOut' }),
    () => { folding.delete(details); details.open = false; restore(); });
}

// Menus ------------------------------------------------------------------------------------------------------------

/** A menu unfolds from the control that opened it, then its items follow. */
function openMenu(menu, item, origin = '50% 0%') {
  if (!menu) return;
  const quick = isAdmin();
  from(menu, { scaleY: .5, scaleX: .9, opacity: 0, transformOrigin: origin, duration: quick ? .2 : .36, ease: quick ? 'power3.out' : 'back.out(1.5)' });
  from([...menu.querySelectorAll(item)].slice(0, 14), { y: -8, opacity: 0, duration: quick ? .2 : .32, stagger: .025, ease: 'power3.out' }, .04);
}

const OPENED = [
  ['.egg-picker.open, .node-picker.open', (picker) => openMenu(picker.querySelector('.create-picker-menu'), '.create-picker-option, .create-picker-group-title')],
  ['.language-control.open', (control) => from(control.querySelectorAll('.language-popover button'), { x: 14, opacity: 0, duration: .34, stagger: .05, ease: 'back.out(1.8)' }, .06)],
  // The satellites fly out on their own; their icons wake up as they arrive.
  ['.sidebar-user-area.expanded', (area) => [...area.querySelectorAll('.dock-actions .icon')].forEach((icon, index) => gesture(icon, .2 + index * .06))],
  ['.orbit-menu.open', (menu) => {
    from(menu.querySelector('.orbit-spark'), { scale: 2.2, rotation: -180, duration: .7, ease: 'elastic.out(1, .5)' });
    [...menu.querySelectorAll('.nav-button .icon')].slice(0, 9).forEach((icon, index) => gesture(icon, .16 + index * .05));
  }],
];

// Things that appear -----------------------------------------------------------------------------------------------

const APPEARED = [
  ['[data-admin-tab-panel]', () => {}],
  ['[role="alert"]', (el) => {
    from(el, { y: -8, opacity: 0, duration: .26, ease: 'power3.out' });
    gesture(el.querySelector('.icon'), .2);
    kit.gsap.delayedCall(.28, () => { if (el.isConnected) shake(el); });
  }],
  // The bar with unsaved changes rises from the edge it sticks to.
  ['.admin-settings-save', (bar) => {
    from(bar, { y: 34, opacity: 0, duration: .36, ease: 'back.out(1.4)' });
    from(bar.querySelectorAll('button'), { scale: .8, duration: .4, stagger: .05, ease: 'back.out(2.4)' }, .1);
  }],
  ['[data-node-dirty]', (note) => from(note, { scale: .4, opacity: 0, duration: .4, ease: 'back.out(2.6)' })],
  ['*', (el) => from(el, { y: -10, opacity: 0, duration: .3, ease: 'power3.out' })],
];

const TONED = [
  ['[data-image-preview]', (preview) => {
    // A picture develops. A missing one rattles its warning sign.
    if (preview.dataset.state === 'ready') from(preview.querySelector('img'), { opacity: 0, scale: 1.14, filter: 'blur(9px)', duration: .6, ease: 'power2.out' });
    else if (preview.dataset.state === 'error') gesture(preview.querySelector('.icon'));
  }],
  ['[data-dirty="true"]', (tab) => from(tab, { y: -4, duration: .5, ease: 'bounce.out' })],
  ['[data-tone]', (el) => {
    from(el, { x: -10, opacity: 0, duration: .3, ease: 'power3.out' });
    if (el.dataset.tone === 'danger') kit.gsap.delayedCall(.3, () => { if (el.isConnected) shake(el, 5); });
  }],
];

// Content that code fills in later.
const FILLED = [
  ['[data-admin-dialog-content]', (host) => from([...host.children].slice(0, 12), { y: 10, opacity: 0, duration: .3, stagger: .04, ease: 'power3.out' })],
  ['[data-discord-check-items]', (host) => [...host.children].forEach((line, index) => {
    from(line, { x: -12, opacity: 0, duration: .28, ease: 'power3.out' }, index * .06);
    const icon = line.querySelector('.icon');
    if (icon?.dataset.icon === 'check') draw(icon, index * .06 + .1); else gesture(icon, index * .06 + .2);
  })],
  ['[data-cost-note]', (note) => from(note, { y: 8, opacity: 0, duration: .26, ease: 'power3.out' })],
  ['.toast-host', (host) => from(host.lastElementChild, { x: 60, opacity: 0, duration: .45, ease: 'back.out(1.5)' })],
  ['[data-panel-review-copy]', (button) => { const icon = button.querySelector('.icon'); if (icon?.dataset.icon === 'check') draw(icon, 0, { duration: .35 }); }],
  ['[data-admin-edit-status], [data-login-rules-status], [data-panel-password-status], #api-key-copy-status', (status) => { if (status.textContent.trim()) from(status, { x: -8, opacity: 0, duration: .28, ease: 'power3.out' }); }],
];

const run = (table, el) => { const entry = table.find(([selector]) => el.matches(selector)); entry?.[1](el); };

function onMutations(records) {
  if (!playing()) return;
  const done = new Set();
  const once = (table, el) => { if (!done.has(el) && el.isConnected) { done.add(el); run(table, el); } };
  for (const { type, target, attributeName, oldValue, addedNodes } of records) {
    if (target.closest?.('.motion-layer')) continue;
    if (type === 'childList') {
      if (addedNodes.length && target.matches) once(FILLED, target);
    } else if (attributeName === 'hidden') {
      if (oldValue !== null && !target.hidden) once(APPEARED, target);
    } else if (attributeName === 'class') {
      const entry = OPENED.find(([selector]) => target.matches(selector));
      const name = entry && ['open', 'expanded'].find((state) => target.classList.contains(state));
      if (name && !` ${oldValue} `.includes(` ${name} `)) once(OPENED, target);
    } else if (attributeName === 'disabled') {
      // The submit button is ready again.
      if (oldValue !== null && target.matches('.admin-settings-save button[type="submit"]:enabled, form button.primary:enabled')) {
        from(target, { scale: .92, duration: .5, ease: 'elastic.out(1.1, .5)' });
      }
    } else if (target.getAttribute(attributeName) !== oldValue) once(TONED, target);
  }
}

// Small answers ----------------------------------------------------------------------------------------------------

/** The sun turns into the moon, or back, after a theme button was drawn again. */
export function turnIcon(button, previous) {
  if (playing()) morphFrom(button.querySelector('.icon'), previous);
}

/** A copy button confirms with a check mark. */
export function showCopied(button) {
  if (playing()) confirmCopy(button.querySelector('.icon[data-icon="copy"]'));
}

/** A random code settles into its field. The value itself is never touched, so it can be sent at any moment. */
export function showRolled(input) {
  if (!playing()) return;
  from(input, { letterSpacing: '.6em', opacity: .2, duration: .55, ease: 'power4.out' });
  ring(input, { grow: 6, duration: .5 });
}

export function installControls() {
  const capture = { capture: true, passive: true };
  document.addEventListener('pointerdown', onPointerDown, capture);
  document.addEventListener('pointerup', onPointerUp, capture);
  for (const name of ['pointercancel', 'dragstart']) document.addEventListener(name, letGo, capture);
  window.addEventListener('blur', letGo);
  document.addEventListener('pointerover', onPointerOver, capture);
  document.addEventListener('click', onClick, true);
  document.addEventListener('click', onFold);
  document.addEventListener('focusin', onFocus);
  document.addEventListener('change', onChange);
  document.addEventListener('invalid', onInvalid, true);
  document.addEventListener('toggle', onToggle, true);
  // Nothing may stay half way in on a page that is printed or not being looked at.
  document.addEventListener('visibilitychange', () => { if (document.hidden) settleAll(); });
  window.addEventListener('beforeprint', settleAll);
  new MutationObserver(onMutations).observe(document.body, {
    subtree: true, childList: true, attributes: true, attributeOldValue: true,
    attributeFilter: ['hidden', 'class', 'disabled', 'data-state', 'data-tone', 'data-dirty'],
  });
}
