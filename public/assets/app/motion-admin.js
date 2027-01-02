// How each part of the admin console comes in. Quick and exact: short distances, no bounce on data, and nothing that
// keeps an administrator waiting to read a row or press a button.
//
// Every entry is [selector, play], as in motion-member.js.

import { kit, add as onTimeline, all, borrow, draw, from, fromTo, roll, track } from './motion-kit.js';
import { gesture } from './motion-icons.js';

const QUICK = 'power3.out';
const ROWS = 24;

/** Rows come in from the top. Long tables only animate what fits on a screen, so size never changes the time it takes. */
export function tableRows(table, at = 0, x = 0) {
  const rows = all(table, 'tbody > tr').slice(0, ROWS);
  // Turning a page keeps the rows readable from the first frame; only the direction shows.
  if (x) { from(rows, { x, opacity: .4, duration: .18, stagger: { amount: Math.min(.05, rows.length * .005) }, ease: QUICK }, at); return; }
  const stagger = { amount: Math.min(.16, rows.length * .016) };
  from(rows, { y: 9, opacity: 0, duration: .24, stagger, ease: QUICK }, at);
  from(all(table, 'tbody .admin-status').slice(0, ROWS), { scale: .6, duration: .32, stagger, ease: 'back.out(2.2)' }, at + .1);
  from(all(table, 'tbody .table-server-icon, tbody .plugin-package-icon').slice(0, ROWS), { scale: .4, duration: .32, stagger, ease: 'back.out(2)' }, at + .06);
}

/** Text settles out of random characters. Used for versions and codes, never for sentences. */
export function scramble(el, at = 0, duration = .6) {
  if (!el?.getClientRects().length || el.childElementCount) return;
  const text = el.textContent;
  const restore = borrow([el], ['min-width', 'display']);
  track(el, onTimeline(kit.gsap.to(el, { scrambleText: { text, chars: '0123456789ABCDEF', speed: .6 }, duration, ease: 'none' }), at),
    () => { el.textContent = text; restore(); });
}

/** @type {Array<[string, (el: any, at: number) => void]>} */
export const adminEntrances = [
  ['.page-head', (head, at) => {
    from(all(head, '.admin-breadcrumb > *'), { x: -8, opacity: 0, duration: .24, stagger: .04, ease: QUICK }, at);
    // The title is uncovered from its first letter on.
    fromTo(head.querySelector('.page-title'), { clipPath: 'inset(0% 100% 0% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: .28, ease: 'power2.out' }, at);
    from(head.querySelector('.page-subtitle'), { x: -10, opacity: 0, duration: .3, ease: QUICK }, at + .12);
    from(all(head, '.admin-actions > *, :scope > .button').slice(0, 4), { x: 12, opacity: 0, duration: .28, stagger: .05, ease: QUICK }, at + .1);
  }],
  // Figures count up to today's value.
  ['.admin-metric', (metric, at) => {
    from(metric.children, { y: 10, opacity: 0, duration: .3, stagger: .05, ease: QUICK }, at);
    roll(metric.querySelector('strong'), 0, at, .36);
    roll(metric.querySelector('small'), 0, at, .36);
  }],
  // A directory: icons click into place, then the arrows point the way.
  ['.admin-route-group', (group, at) => {
    from(group.querySelector('h2'), { x: -8, opacity: 0, duration: .26, ease: QUICK }, at);
    all(group, '.admin-route-link').forEach((link, index) => {
      const start = at + .04 + index * .045;
      const [icon, arrow] = [link.querySelector(':scope > .icon'), link.querySelector(':scope > .icon:last-child')];
      from(icon, { scale: .3, rotation: -45, duration: .38, ease: 'back.out(2)' }, start);
      from(link.querySelector(':scope > span:not(.icon)'), { x: -10, opacity: 0, duration: .3, ease: QUICK }, start + .04);
      draw(arrow, start + .12, { duration: .34 });
    });
  }],
  ['.admin-update-notice', (notice, at) => {
    from(notice, { y: -12, opacity: 0, duration: .32, ease: QUICK }, at);
    gesture(notice.querySelector('.icon'), at + .3);
  }],
  // Current version → new version.
  ['.admin-update-versions', (versions, at) => {
    all(versions, '.admin-update-version').forEach((version, index) => {
      from(version, { y: 10, opacity: 0, duration: .3, ease: QUICK }, at + index * .18);
      scramble(version.querySelector('strong'), at + index * .18, .5);
    });
    const arrow = versions.querySelector('.admin-update-arrow');
    from(arrow, { x: -18, opacity: 0, duration: .34, ease: 'back.out(2)' }, at + .12);
    gesture(arrow?.querySelector('.icon'), at + .7);
  }],
  ['.admin-update-progress', (progress, at) => {
    draw(progress.querySelector('.admin-section-title .icon'), at + .05);
    const bar = progress.querySelector('.admin-update-bar');
    if (bar) from(bar, { scaleX: 0, transformOrigin: 'left center', duration: .6, ease: QUICK }, at + .1);
  }],
  ['.admin-update-notes', (notes, at) => from([...notes.children].slice(0, 10), { y: 8, opacity: 0, duration: .26, stagger: .03, ease: QUICK }, at + .08)],

  ['.plugin-categories', (tabs, at) => from(tabs.children, { y: -8, opacity: 0, duration: .26, stagger: .035, ease: QUICK }, at)],
  // The search field opens up, the filters line up behind it.
  ['.plugin-toolbar', (toolbar, at) => {
    const search = toolbar.querySelector('.plugin-search');
    from(search, { scaleX: .86, transformOrigin: 'left center', opacity: 0, duration: .34, ease: QUICK }, at);
    from([...toolbar.children].filter((part) => part !== search), { y: -8, opacity: 0, duration: .26, stagger: .035, ease: QUICK }, at + .06);
    gesture(search?.querySelector('.icon'), at + .3);
  }],
  ['.admin-data-table', (table, at) => {
    from(table.querySelector('thead tr'), { opacity: 0, duration: .24 }, at);
    tableRows(table, at + .04);
  }],
  ['.plugin-pagination', (pagination, at) => from(pagination.children, { y: 8, opacity: 0, duration: .26, stagger: .05, ease: QUICK }, at + .16)],

  ['.admin-section-title', (title, at) => {
    from(title, { x: -8, opacity: 0, duration: .28, ease: QUICK }, at);
    draw(title.querySelector('.icon'), at + .06, { duration: .42 });
  }],
  ['.admin-key-values', (list, at) => from([...list.children].slice(0, 12), { y: 8, opacity: 0, duration: .26, stagger: .035, ease: QUICK }, at + .06)],
  ['.admin-switch', (row, at) => {
    from(row.querySelector('.admin-switch-text'), { x: -8, opacity: 0, duration: .28, ease: QUICK }, at);
    from(row.querySelector('input'), { scale: .5, duration: .4, ease: 'back.out(2.2)' }, at + .08);
  }],
  ['.admin-notice, .admin-update-blocked', (notice, at) => {
    from(notice, { x: -10, opacity: 0, duration: .3, ease: QUICK }, at);
    gesture(notice.querySelector('.icon'), at + .28);
  }],
  ['.form-grid', (grid, at) => from([...grid.children].slice(0, 16), { y: 10, opacity: 0, duration: .28, stagger: .022, ease: QUICK }, at + .04)],
  ['.admin-help', (help, at) => from(help, { opacity: 0, x: -8, duration: .26, ease: QUICK }, at + .08)],

  // Status-toned feedback: the icon is drawn, then reacts the way its meaning asks for.
  ['.admin-feedback', (feedback, at) => {
    const icon = feedback.querySelector('.admin-feedback-icon');
    from(icon, { scale: .4, opacity: 0, duration: .36, ease: 'back.out(2.2)' }, at);
    from(feedback.querySelector('.admin-feedback-copy'), { y: 8, opacity: 0, duration: .28, ease: QUICK }, at + .08);
    gesture(icon?.querySelector('.icon'), at + .36);
  }],
  ['.admin-section.panel, .admin-table-panel', (panel, at) => from(panel, { y: 10, duration: .32, ease: QUICK }, at)],
];
