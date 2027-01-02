// Dialogs grow out of the button that opened them and go back into it. Toasts slide in from the edge.
//
// SweetAlert2 opens and closes as before: it moves focus at once, and removes the dialog when the short CSS animation
// `motion-leave` ends. GSAP only moves the box meanwhile, so a dialog can never be left behind.

import { kit, playing, isAdmin, settle, from, fromTo, track, borrow } from './motion-kit.js';
import { lastUsed, shake } from './motion-controls.js';

const RECENT = 15000;

/** Where a dialog comes from, seen from its own centre. */
function origin(popup) {
  const { el, at } = lastUsed;
  const box = el?.isConnected && performance.now() - at < RECENT ? el.getBoundingClientRect() : null;
  if (!box?.width || box.bottom < 0 || box.top > innerHeight) return null;
  const own = popup.getBoundingClientRect();
  return { x: box.left + box.width / 2 - own.left - own.width / 2, y: box.top + box.height / 2 - own.top - own.height / 2 };
}

// Each kind of message has its own gesture.
function showIcon(icon, at) {
  if (!icon?.getClientRects().length) return;
  const has = (name) => icon.classList.contains(`swal2-${name}`);
  if (has('success')) {
    from(icon.querySelector('.swal2-success-ring'), { scale: .4, opacity: 0, duration: .45, ease: 'back.out(2)' }, at);
    from(icon.querySelector('.swal2-success-line-tip'), { scaleX: 0, transformOrigin: '0% 50%', duration: .14, ease: 'power2.in' }, at + .2);
    from(icon.querySelector('.swal2-success-line-long'), { scaleX: 0, transformOrigin: '0% 50%', duration: .28, ease: 'power3.out' }, at + .34);
    return;
  }
  from(icon, { scale: .3, opacity: 0, duration: .5, ease: 'back.out(2)' }, at);
  if (has('error')) {
    from(icon.querySelector('.swal2-x-mark-line-left'), { scaleX: 0, duration: .22, ease: 'power3.out' }, at + .18);
    from(icon.querySelector('.swal2-x-mark-line-right'), { scaleX: 0, duration: .22, ease: 'power3.out' }, at + .3);
    return;
  }
  const mark = icon.querySelector('.swal2-icon-content');
  // A warning rings like a bell, a question tilts its head, information hops.
  if (has('warning')) fromTo(mark, { rotation: 0, transformOrigin: '50% 0%' }, { rotation: 24, transformOrigin: '50% 0%', duration: .8, ease: 'dash-shake' }, at + .25);
  else if (has('question')) from(mark, { rotation: -60, y: 6, duration: .6, ease: 'back.out(3)' }, at + .15);
  else from(mark, { y: -18, duration: .6, ease: 'bounce.out' }, at + .15);
}

function openDialog(popup) {
  const quick = isAdmin();
  // SweetAlert2 keeps the dialog see-through until its own animation would start.
  popup.style.removeProperty('opacity');
  const start = origin(popup);
  const reach = quick ? .18 : .55;
  fromTo(popup,
    { x: (start?.x || 0) * reach, y: start ? start.y * reach : 36, scale: quick ? .9 : .5, rotation: quick || !start ? 0 : Math.sign(start.x || 1) * 3, opacity: 0 },
    { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1, duration: quick ? .22 : .5, ease: quick ? 'power3.out' : 'back.out(1.25)' });
  const at = quick ? .03 : .18;
  showIcon(popup.querySelector('.swal2-icon'), at);
  const step = quick ? { y: 8, duration: .2, stagger: .012, ease: 'power3.out' } : { y: 16, duration: .42, stagger: .05, ease: 'dash-soft' };
  from(popup.querySelector('.swal2-title'), { ...step, opacity: 0 }, at);
  const content = popup.querySelector('.swal2-html-container');
  const grid = content?.querySelector('.swal-form-grid, .panel-review-steps, .admin-dialog-form');
  from(grid ? [...content.children].filter((el) => !el.contains(grid)).concat([...grid.children]).slice(0, 14) : content, { ...step, opacity: 0 }, at + (quick ? .02 : .05));
  from(popup.querySelectorAll('.swal2-actions button'), { ...step, scale: .85, opacity: 0 }, at + (quick ? .04 : .12));
  // A new key or password shows itself from the first character on.
  fromTo(popup.querySelector('#created-api-key, #initial-panel-password'), { clipPath: 'inset(0% 100% 0% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: .7, ease: 'power2.inOut' }, at + .2);

  const warning = popup.querySelector('.swal2-validation-message');
  if (warning) new MutationObserver(() => {
    if (!playing() || !warning.textContent || !warning.getClientRects().length) return;
    shake(popup, quick ? 6 : 10);
    from(warning, { y: -10, opacity: 0, duration: .28, ease: 'power3.out' });
  }).observe(warning, { childList: true, characterData: true, subtree: true });
}

function closeDialog(popup) {
  settle(popup);
  const end = origin(popup);
  const quick = isAdmin();
  const sent = lastUsed.el?.closest?.('.swal2-confirm, .swal2-deny');
  const reach = quick ? .15 : .5;
  const target = sent || !end
    ? { y: quick ? -14 : -44, scale: quick ? .97 : .9 }
    : { x: end.x * reach, y: end.y * reach, scale: quick ? .92 : .45 };
  const restore = borrow([popup], ['transform', 'translate', 'rotate', 'scale']);
  track(popup, kit.gsap.to(popup, { ...target, duration: quick ? .16 : .24, ease: 'power2.in' }), () => { if (popup.isConnected && !popup.classList.contains('motion-leave')) restore(); });
}

/** Adds the animations to a SweetAlert2 configuration. What the caller set itself still runs. */
export function animateDialog(config) {
  if (!playing()) return config;
  const trigger = lastUsed.el;
  const { didOpen, willClose } = config;
  return {
    ...config,
    showClass: { popup: '', backdrop: 'swal2-backdrop-show', icon: '' },
    hideClass: { popup: isAdmin() ? 'motion-leave quick' : 'motion-leave', backdrop: 'swal2-backdrop-hide', icon: '' },
    didOpen: (popup) => { if (playing()) openDialog(popup); didOpen?.(popup); },
    willClose: (popup) => {
      willClose?.(popup);
      // Cancelled dialogs go back to where they came from.
      if (lastUsed.el?.matches('.swal2-cancel, .swal2-close') || !popup.contains(lastUsed.el)) { lastUsed.el = trigger; lastUsed.at = performance.now(); }
      if (playing()) closeDialog(popup);
    },
  };
}

export function animateToast(config) {
  if (!playing()) return config;
  return {
    ...config,
    showClass: { popup: '', backdrop: 'swal2-backdrop-show', icon: '' },
    hideClass: { popup: 'motion-leave', backdrop: 'swal2-backdrop-hide', icon: '' },
    didOpen: (popup) => {
      if (!playing()) return;
      popup.style.removeProperty('opacity');
      fromTo(popup, { x: 90, rotation: 4, opacity: 0 }, { x: 0, rotation: 0, opacity: 1, duration: .6, ease: 'back.out(1.6)' });
      showIcon(popup.querySelector('.swal2-icon'), .14);
      from(popup.querySelector('.swal2-title'), { x: 18, opacity: 0, duration: .4, ease: 'dash-soft' }, .1);
      if (config.icon === 'error') kit.gsap.delayedCall(.5, () => { if (popup.isConnected) shake(popup, 8); });
    },
    willClose: (popup) => {
      if (!playing()) return;
      settle(popup);
      kit.gsap.to(popup, { x: 120, rotation: 3, duration: .24, ease: 'power2.in' });
    },
  };
}
