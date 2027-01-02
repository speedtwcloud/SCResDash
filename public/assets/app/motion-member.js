// How each part of the member area and the sign-in page comes in. Soft and springy, like the cloud club it belongs to.
//
// Every entry is [selector, play]: `play(element, at)` builds the part's own entrance, `at` seconds into the page's.

import { all, confetti, draw, from, fromTo, landing, letters, roll } from './motion-kit.js';
import { gesture } from './motion-icons.js';

const SOFT = 'dash-soft';
const many = (scope, selector, limit = 12) => all(scope, selector).slice(0, limit);

function metricCard(card, at) {
  from(card, { y: 26, scale: .94, opacity: 0, duration: .55, ease: SOFT }, at);
  from(card.querySelector('.metric-icon'), { scale: 0, rotation: -70, duration: .6, ease: 'back.out(2)' }, at + .12);
  card.querySelectorAll('.metric-top strong, .metric-value strong').forEach((value) => roll(value, 0, at + .15));
  // The meter fills like a tank: a little too far, then back to its level.
  from(card.querySelector('.meter span'), { scaleX: 0, transformOrigin: 'left center', duration: 1, ease: 'elastic.out(1, .75)' }, at + .2);
}

function pageHead(head, at) {
  from(head.querySelector('.page-context'), { x: -14, opacity: 0, duration: .35, ease: SOFT }, at);
  letters(head.querySelector('.page-title'), { y: 20, rotation: 9, opacity: 0, duration: .5, ease: 'back.out(2)' }, at + .04);
  from(head.querySelector('.page-subtitle'), { y: 10, opacity: 0, duration: .45, ease: SOFT }, at + .2);
  from([...head.children].slice(1), { x: 18, opacity: 0, duration: .45, ease: SOFT }, at + .16);
  roll(head.querySelector('.tag'), 0, at + .2);
}

function serverRows(body, at) {
  const rows = [...body.children].slice(0, 20);
  from(rows, { x: -22, opacity: 0, duration: .45, stagger: .05, ease: SOFT }, at);
  // Each machine starts up: its icon pops and its lights blink.
  rows.forEach((row, index) => {
    const icon = row.querySelector('.table-server-icon');
    from(icon, { scale: .3, rotation: -25, duration: .5, ease: 'back.out(2.4)' }, at + .1 + index * .05);
    if (index < 6) gesture(icon?.querySelector('.icon'), at + .5 + index * .09);
  });
  from(all(body, '.status-badge').slice(0, 20), { scale: .5, opacity: 0, duration: .4, stagger: .05, ease: 'back.out(2.4)' }, at + .22);
}

function costTotals(summary, at) {
  from(summary, { y: 18, opacity: 0, duration: .5, ease: SOFT }, at);
  summary.querySelectorAll('.resource-total-line strong, .resource-balance-line strong').forEach((total) => roll(total, 0, at + .15));
}

/** @type {Array<[string, (el: any, at: number) => void]>} */
export const memberEntrances = [
  // Sign-in ---------------------------------------------------------------------------------------------------------
  ['.login-nav', (nav, at) => {
    from(nav.querySelector('.community-brand'), { x: -24, opacity: 0, duration: .5, ease: SOFT }, at);
    from(nav.querySelectorAll('.login-links > *'), { y: -14, opacity: 0, duration: .4, stagger: .05, ease: SOFT }, at + .1);
  }],
  ['.login-showcase', (showcase, at) => {
    from(showcase, { y: 24, opacity: 0, duration: .6, ease: SOFT }, at);
    from(showcase.querySelector('.community-kicker'), { x: -18, opacity: 0, duration: .45, ease: SOFT }, at + .12);
    from(showcase.querySelector('.login-hero-title'), { y: 34, skewY: 3, opacity: 0, duration: .7, ease: 'back.out(1.5)' }, at + .16);
    from(showcase.querySelector('.login-hero-copy'), { y: 14, opacity: 0, duration: .5, ease: SOFT }, at + .32);
    from(showcase.querySelectorAll('.club-poster-meta > *, .club-poster-bottom > *'), { opacity: 0, duration: .5, stagger: .06 }, at + .3);
  }],
  // The scene builds itself: the sun rises, the ring is drawn round it, the cloud drifts in and the notes pop up.
  ['.cloud-scene', (scene, at) => {
    from(scene.querySelector('.club-scene-word'), { opacity: 0, y: 30, duration: .8, ease: SOFT }, at + .1);
    from(scene.querySelector('.club-scene-sun'), { scale: 0, duration: .8, ease: 'back.out(1.5)' }, at + .2);
    from(scene.querySelectorAll('.club-scene-ring, .cloud-scene-orbit'), { scale: .3, opacity: 0, duration: .9, stagger: .1, ease: SOFT }, at + .25);
    from(scene.querySelector('.cloud-scene-mascot'), { motionPath: { path: [{ x: -170, y: -70 }, { x: -60, y: 24 }, { x: 0, y: 0 }], curviness: 1.4 }, rotation: -14, opacity: 0, duration: 1.1, ease: 'power2.out' }, at + .2, { loops: true });
    from(scene.querySelectorAll('.cloud-scene-star'), { scale: 0, rotation: -180, duration: .7, stagger: .1, ease: 'back.out(3)' }, at + .7, { loops: true });
    from(scene.querySelectorAll('.cloud-scene-chip'), { scale: 0, opacity: 0, duration: .6, stagger: .14, ease: 'back.out(2)' }, at + .8, { loops: true });
  }],
  // The sign-in card is a ticket: it is handed over from the side and its stub is stamped.
  ['.community-login-card', (card, at) => {
    from(card, { x: 46, rotation: 2.5, opacity: 0, duration: .7, ease: 'back.out(1.3)' }, at + .12);
    from(card.querySelector('.club-ticket-label'), { y: -12, opacity: 0, duration: .4, ease: SOFT }, at + .35);
    from(card.querySelector('.login-avatar'), { scale: 1.9, rotation: -16, opacity: 0, duration: .45, ease: 'power4.in' }, at + .3);
    from(card.querySelector('.login-card-heading')?.children, { y: 14, opacity: 0, duration: .45, stagger: .06, ease: SOFT }, at + .42);
    from(card.querySelector('.discord-login'), { scale: .86, opacity: 0, duration: .6, ease: 'elastic.out(1, .6)' }, at + .6);
    card.querySelectorAll('.login-benefits li').forEach((line, index) => {
      from(line, { x: 16, opacity: 0, duration: .4, ease: SOFT }, at + .66 + index * .08);
      draw(line.querySelector('.icon'), at + .74 + index * .08, { duration: .4 });
    });
    gesture(card.querySelector('.discord-login .icon'), at + .95);
  }],
  ['.club-login-notes', (notes, at) => {
    [...notes.children].forEach((note, index) => {
      const start = at + .2 + index * .1;
      from(note, { y: 30, opacity: 0, duration: .55, ease: SOFT }, start);
      from(note.querySelector('.club-note-number'), { rotationX: -90, transformPerspective: 300, opacity: 0, duration: .5, ease: 'back.out(2)' }, start + .1);
      gesture(note.querySelector(':scope > .icon'), start + .35);
    });
  }],

  // Every page ------------------------------------------------------------------------------------------------------
  ['.page-head', pageHead],
  ['.metric-card', metricCard],

  // Dashboard -------------------------------------------------------------------------------------------------------
  ['.club-page-masthead', (masthead, at) => from(masthead.children, { y: -12, opacity: 0, duration: .4, stagger: .08, ease: SOFT }, at)],
  ['.dashboard-welcome', (welcome, at) => {
    from(welcome, { y: 20, opacity: 0, duration: .55, ease: SOFT }, at);
    from(welcome.querySelector('.community-kicker'), { x: -14, opacity: 0, duration: .4, ease: SOFT }, at + .1);
    letters(welcome.querySelector('h1'), { y: 24, rotation: 10, opacity: 0, duration: .55, ease: 'back.out(2)' }, at + .12);
    from(welcome.querySelector('p'), { y: 12, opacity: 0, duration: .45, ease: SOFT }, at + .28);
    from(welcome.querySelectorAll('.welcome-actions > *'), { y: 16, scale: .9, opacity: 0, duration: .5, stagger: .08, ease: 'back.out(1.8)' }, at + .36);
    // The cloud drifts in on a curve and its greeting is stuck on afterwards.
    const cloud = welcome.querySelector('.welcome-cloud');
    if (!landing.has(cloud)) from(cloud, { motionPath: { path: [{ x: 130, y: -50 }, { x: 46, y: 22 }, { x: 0, y: 0 }], curviness: 1.4 }, rotation: 16, opacity: 0, duration: 1, ease: 'power2.out' }, at + .1, { loops: true });
    from(welcome.querySelector('.club-welcome-sticker'), { scale: 2.1, rotation: 26, opacity: 0, duration: .32, ease: 'power3.in' }, at + .85);
  }],
  // A note pinned to the board keeps swinging for a moment.
  ['.club-notice', (note, at) => {
    fromTo(note, { rotation: -5, y: -14, opacity: 0, transformOrigin: '50% 0%' }, { rotation: 0, y: 0, opacity: 1, transformOrigin: '50% 0%', duration: 1.1, ease: 'elastic.out(1, .42)' }, at);
    gesture(note.querySelector('.community-panel-icon .icon'), at + .55);
  }],
  ['.server-table tbody', serverRows],
  ['.mobile-server-card', (card, at) => {
    from(card, { y: 26, rotation: -1.2, opacity: 0, duration: .5, ease: SOFT }, at);
    from(card.querySelector('.table-server-icon'), { scale: .3, duration: .5, ease: 'back.out(2.4)' }, at + .12);
    card.querySelectorAll('.mobile-server-resources dd').forEach((value) => roll(value, 0, at + .15));
  }],
  ['.account-panel', (panel, at) => {
    from(panel, { y: 22, opacity: 0, duration: .5, ease: SOFT }, at);
    from(panel.querySelectorAll('.info-list > div'), { x: -14, opacity: 0, duration: .4, stagger: .06, ease: SOFT }, at + .15);
    roll(panel.querySelector('.coin-value'), 0, at + .35);
    gesture(panel.querySelector('.coin-value .icon'), at + .4);
  }],
  ['.plugin-dashboard-card', (card, at) => from(card, { y: 24, rotation: 1, opacity: 0, duration: .5, ease: 'back.out(1.6)' }, at)],

  // Create and manage a server --------------------------------------------------------------------------------------
  ['.form-section-heading', (heading, at) => {
    from(heading.querySelector('.form-step'), { scale: 2, rotation: -24, opacity: 0, duration: .34, ease: 'power3.in' }, at);
    from(heading.lastElementChild, { x: -16, opacity: 0, duration: .45, ease: SOFT }, at + .14);
  }],
  ['.create-flow-form > label', (field, at) => from(field, { y: 16, opacity: 0, duration: .45, ease: SOFT }, at + .1)],
  ['[data-create-server-cost]', costTotals],
  ['.server-detail-hero', (hero, at) => {
    from(hero.firstElementChild, { x: -18, opacity: 0, duration: .5, ease: SOFT }, at);
    from(hero.querySelector('.server-detail-meta')?.children, { x: 18, opacity: 0, duration: .45, stagger: .07, ease: SOFT }, at + .1);
    gesture(hero.querySelector('.server-detail-meta .icon'), at + .4);
  }],
  ['.server-detail-grid', (grid, at) => from(many(grid, '.server-detail-field'), { y: 16, opacity: 0, duration: .45, stagger: .045, ease: SOFT }, at + .05)],
  ['.server-detail-actions', (actions, at) => from(actions.children, { y: 14, scale: .94, opacity: 0, duration: .45, stagger: .08, ease: 'back.out(1.8)' }, at + .1)],

  // Resource shop: cards are dealt onto the table ---------------------------------------------------------------------
  ['.resource-buy-card', (card, at) => {
    from(card, { rotationX: -38, y: 30, transformPerspective: 700, transformOrigin: '50% 100%', opacity: 0, duration: .6, ease: 'back.out(1.5)' }, at);
    from(card.querySelector('.resource-buy-icon'), { scale: .2, rotation: 60, duration: .55, ease: 'back.out(2.2)' }, at + .14);
  }],
  ['.resource-subtotal', costTotals],

  // Redeem ----------------------------------------------------------------------------------------------------------
  ['.redeem-illustration', (art, at) => {
    const cloud = art.querySelector('.redeem-cloud');
    if (!landing.has(cloud)) from(cloud, { motionPath: { path: [{ x: -110, y: -60 }, { x: -30, y: 18 }, { x: 0, y: 0 }], curviness: 1.4 }, rotation: -14, opacity: 0, duration: .95, ease: 'power2.out' }, at, { loops: true });
    // The gift is let go above the cloud.
    from(art.querySelector(':scope > span'), { y: -70, opacity: 0, duration: .7, ease: 'bounce.out' }, at + .4);
    gesture(art.querySelector(':scope > span .icon'), at + 1.1);
  }],
  ['.redeem-content', (content, at) => from(content.querySelector('[data-redeem-receipt]') ? null : content.children, { y: 16, opacity: 0, duration: .45, stagger: .07, ease: SOFT }, at + .1)],

  // The parcel opens: paper flies, then each reward is laid out.
  ['[data-redeem-receipt]', (receipt, at) => {
    from(receipt, { y: 34, scale: .92, opacity: 0, duration: .65, ease: 'back.out(1.6)' }, at);
    from(receipt.querySelector('h2 .icon'), { scale: 0, rotation: -140, duration: .7, ease: 'back.out(2)' }, at + .18);
    from(receipt.querySelectorAll('.reward-list li'), { x: -26, opacity: 0, duration: .45, stagger: .09, ease: 'back.out(1.5)' }, at + .3);
    receipt.querySelectorAll('.reward-list li strong').forEach((amount, index) => roll(amount, 0, at + .36 + index * .09, .9));
    const box = (document.querySelector('.redeem-illustration') || receipt).getBoundingClientRect();
    confetti(box.left + box.width / 2, box.top + box.height * .45);
  }],

  // Logs: each record drops onto the line under the one before it ------------------------------------------------------
  ['.log-list', (list, at) => {
    const rows = [...list.children].slice(0, 16);
    from(rows, { y: -16, opacity: 0, duration: .4, stagger: .035, ease: 'back.out(1.7)' }, at);
    from(rows.map((row) => row.querySelector('time')), { x: 14, opacity: 0, duration: .4, stagger: .035, ease: SOFT }, at + .08);
  }],
  ['#log-filter-form', (form, at) => from(form.children, { y: 12, opacity: 0, duration: .4, stagger: .05, ease: SOFT }, at)],

  // Nothing here, nothing found, or something went wrong --------------------------------------------------------------
  ['.friendly-empty', (empty, at) => {
    const kind = [...empty.classList].find((name) => name.startsWith('feedback-'));
    const art = empty.querySelector('.feedback-visual');
    if (kind === 'feedback-error' || kind === 'feedback-offline') {
      from(art, { y: -36, opacity: 0, duration: .7, ease: 'bounce.out' }, at);
      fromTo(empty.querySelector('strong'), { x: 0 }, { x: 7, duration: .5, ease: 'dash-shake' }, at + .5);
    } else {
      from(art, { motionPath: { path: [{ x: -90, y: -26 }, { x: -26, y: 14 }, { x: 0, y: 0 }], curviness: 1.4 }, rotation: -10, opacity: 0, duration: .85, ease: 'power2.out' }, at);
    }
    letters(empty.querySelector(':scope > strong'), { y: 14, opacity: 0, duration: .4, ease: 'back.out(2)' }, at + .2);
    from(empty.querySelector(':scope > p'), { y: 10, opacity: 0, duration: .4, ease: SOFT }, at + .32);
    from(empty.querySelector(':scope > button, :scope > .button'), { scale: .8, opacity: 0, duration: .5, ease: 'back.out(2.2)' }, at + .42);
  }],

  // The boxes around them only settle; what is inside has its own entrance ---------------------------------------------
  ['.main > .panel, .server-table-panel, .club-resource-board, .server-detail-panel', (panel, at) => {
    from(panel, { y: 22, duration: .6, ease: SOFT }, at);
    from(panel.querySelector(':scope > h2, :scope > .panel-title-row, :scope > .section-heading'), { x: -14, opacity: 0, duration: .45, ease: SOFT }, at + .08);
  }],
];
