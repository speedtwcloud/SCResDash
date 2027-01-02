// @ts-check
// Shared page state, the app root, icons and HTML escaping.

import { escapeHtml, raw } from './html.js';

export { escapeHtml };

export const root = /** @type {HTMLElement} */ (document.getElementById('app'));

/**
 * State shared by every module. Server data keeps its JSON shape, and modules may add their own keys.
 * @type {{ bootstrap: any, locale: Record<string, string>, lang: string, theme: string, sidebarOpen: boolean,
 *   userDockOpen: boolean, languageMenuOpen: boolean, catalog: any, lastAuthDialogKey: string,
 *   localePrefetchDone: boolean, renderId: number, [key: string]: any }}
 */
export const state = {
  bootstrap: null,
  locale: {},
  lang: localStorage.getItem('dash.language') || 'zh-TW',
  theme: localStorage.getItem('dash.theme') || 'light',
  sidebarOpen: false,
  userDockOpen: false,
  languageMenuOpen: false,
  catalog: null,
  lastAuthDialogKey: '',
  localePrefetchDone: false,
  /** @type {{ code: string, prizes: Record<string, number> } | null} The redemption the redeem page shows a receipt for. */
  redeemed: null,
  renderId: 0,
};

/** @type {Record<string, string>} */
const icons = {
  globe: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/></svg>',
  close: '<svg viewBox="0 0 24 24"><path d="m6 6 12 12M6 18 18 6"/></svg>',
  sun: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/></svg>',
  moon: '<svg viewBox="0 0 24 24"><path d="M20.5 13A8.5 8.5 0 0 1 11 3.5 8.5 8.5 0 1 0 20.5 13Z"/></svg>',
  arrowRight: '<svg viewBox="0 0 24 24"><path d="M5 12h14m-5-5 5 5-5 5"/></svg>',
  discord: '<svg viewBox="0 0 24 24"><path d="M8 5 5 6C3 9 2 12 2 16l4 2 1-2m9-11 3 1c2 3 3 6 3 10l-4 2-1-2M7 6c3-1 7-1 10 0M7 16c3 1 7 1 10 0"/><path d="M8.5 11v2m7-2v2"/></svg>',
  home: '<svg viewBox="0 0 24 24"><path d="M3 10.7 12 3l9 7.7v8.8a1.5 1.5 0 0 1-1.5 1.5h-5v-6h-5v6h-5A1.5 1.5 0 0 1 3 19.5z"/></svg>',
  plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
  search: '<svg viewBox="0 0 24 24"><circle cx="10.5" cy="10.5" r="5.5"/><path d="m15 15 5 5"/></svg>',
  more: '<svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/></svg>',
  pencil: '<svg viewBox="0 0 24 24"><path d="m14 6 4 4M4 20l4.5-1L20 7.5a2.8 2.8 0 0 0-4-4L4.5 15z"/></svg>',
  copy: '<svg viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg>',
  arrowUp: '<svg viewBox="0 0 24 24"><path d="M12 20V4m0 0-6 6m6-6 6 6"/></svg>',
  info: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-9v.5"/></svg>',
  save: '<svg viewBox="0 0 24 24"><path d="M5 4h11l3 3v13H5zM8 4v5h7V4M8 20v-6h8v6"/></svg>',
  gift: '<svg viewBox="0 0 24 24"><path d="M20 12v8H4v-8m16 0H4m16 0v-2a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v2m8-4v12M12 8H8.5A2.5 2.5 0 1 1 11 5.5zm0 0h3.5A2.5 2.5 0 1 0 13 5.5z"/></svg>',
  history: '<svg viewBox="0 0 24 24"><path d="M3 12a9 9 0 1 0 3-6.7M3 4v6h6m3-2v5l4 2"/></svg>',
  server: '<svg viewBox="0 0 24 24"><path d="M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v2A2.5 2.5 0 0 1 17.5 11h-11A2.5 2.5 0 0 1 4 8.5zm0 9A2.5 2.5 0 0 1 6.5 13h11a2.5 2.5 0 0 1 2.5 2.5v2a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 17.5zM8 7.5h.01M8 16.5h.01"/></svg>',
  settings: '<svg viewBox="0 0 24 24"><path d="M12 15.5A3.5 3.5 0 1 0 12 8a3.5 3.5 0 0 0 0 7.5Z"/><path d="m19.4 15 .1 2.3-2 1.2-2-1a7 7 0 0 1-1.7 1l-.3 2.2h-3l-.3-2.2a7 7 0 0 1-1.7-1l-2 1-2-1.2.1-2.3a7 7 0 0 1-.8-1.8L2 12l1.9-1.2A7 7 0 0 1 4.7 9l-.1-2.3 2-1.2 2 1a7 7 0 0 1 1.7-1l.3-2.2h3l.3 2.2a7 7 0 0 1 1.7 1l2-1 2 1.2-.1 2.3c.4.6.7 1.2.8 1.8L22 12l-1.9 1.2a7 7 0 0 1-.7 1.8Z"/></svg>',
  user: '<svg viewBox="0 0 24 24"><path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm8 8a8 8 0 0 0-16 0"/></svg>',
  cpu: '<svg viewBox="0 0 24 24"><path d="M8 3v3m4-3v3m4-3v3M8 18v3m4-3v3m4-3v3M3 8h3m-3 4h3m-3 4h3m12-8h3m-3 4h3m-3 4h3M7 7h10v10H7zM10 10h4v4h-4z"/></svg>',
  ram: '<svg viewBox="0 0 24 24"><path d="M4 8h16v8H4zM7 8V5m10 3V5M7 19v-3m5 3v-3m5 3v-3M8 12h.01M12 12h.01M16 12h.01"/></svg>',
  disk: '<svg viewBox="0 0 24 24"><path d="M5 5h14v14H5zM8 15h8M8 9h8m-1 6v1"/></svg>',
  database: '<svg viewBox="0 0 24 24"><path d="M12 4c4.4 0 8 1.3 8 3s-3.6 3-8 3-8-1.3-8-3 3.6-3 8-3Zm-8 3v10c0 1.7 3.6 3 8 3s8-1.3 8-3V7m-16 5c0 1.7 3.6 3 8 3s8-1.3 8-3"/></svg>',
  backup: '<svg viewBox="0 0 24 24"><path d="M6 7h12l-1 13H7zm3-3h6l1 3H8zm3 6v6m-3-3h6"/></svg>',
  port: '<svg viewBox="0 0 24 24"><path d="M8 4v7m8-7v7M6 11h12v3a6 6 0 0 1-12 0zm6 9v-3"/></svg>',
  link: '<svg viewBox="0 0 24 24"><path d="M10 13a5 5 0 0 0 7.1 0l2-2a5 5 0 0 0-7.1-7.1l-1.2 1.2M14 11a5 5 0 0 0-7.1 0l-2 2A5 5 0 0 0 12 20.1l1.2-1.2"/></svg>',
  coin: '<svg viewBox="0 0 24 24"><path d="M12 6c4.4 0 8 1.3 8 3s-3.6 3-8 3-8-1.3-8-3 3.6-3 8-3Zm-8 3v6c0 1.7 3.6 3 8 3s8-1.3 8-3V9m-16 3c0 1.7 3.6 3 8 3s8-1.3 8-3"/></svg>',
  external: '<svg viewBox="0 0 24 24"><path d="M14 4h6v6m0-6-9 9M20 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h4"/></svg>',
  refresh: '<svg viewBox="0 0 24 24"><path d="M20 12a8 8 0 0 1-13.7 5.7M4 12A8 8 0 0 1 17.7 6.3M18 3v4h-4M6 21v-4h4"/></svg>',
  trash: '<svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3m-8 0 1 13h8l1-13m-6 4v5m4-5v5"/></svg>',
  play: '<svg viewBox="0 0 24 24"><path d="M7 4v16l13-8z"/></svg>',
  pause: '<svg viewBox="0 0 24 24"><path d="M8 5v14M16 5v14"/></svg>',
  ban: '<svg viewBox="0 0 24 24"><path d="M6.3 6.3a8 8 0 1 0 11.4 11.4A8 8 0 0 0 6.3 6.3Zm0 0 11.4 11.4"/></svg>',
  check: '<svg viewBox="0 0 24 24"><path d="m20 6-11 11-5-5"/></svg>',
  chevron: '<svg viewBox="0 0 24 24"><path d="m6 15 6-6 6 6"/></svg>',
  menu: '<svg viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h16"/></svg>',
  alert: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5m0 3.5h.01"/></svg>',
  offline: '<svg viewBox="0 0 24 24"><path d="M3 3l18 18M8.5 16.5a5 5 0 0 1 7 0M5 13a10 10 0 0 1 5.2-2.8M19 13a10 10 0 0 0-2.3-1.7M2 9.5a15 15 0 0 1 4.6-3M22 9.5A15 15 0 0 0 11 5.1M12 20h.01"/></svg>',
  lock: '<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3m-4 4v2"/></svg>',
  download: '<svg viewBox="0 0 24 24"><path d="M12 4v11m-5-5 5 5 5-5M5 20h14"/></svg>',
  shield: '<svg viewBox="0 0 24 24"><path d="M12 3 5 6v6c0 4.2 2.9 7.6 7 9 4.1-1.4 7-4.8 7-9V6Z"/><path d="m9 12 2 2 4-4"/></svg>',
  inbox: '<svg viewBox="0 0 24 24"><path d="M4 13l2.5-7.5A2 2 0 0 1 8.4 4h7.2a2 2 0 0 1 1.9 1.5L20 13v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zm0 0h4.5l1.5 3h4l1.5-3H20"/></svg>',
};

export const navItems = [
  { path: '/dashboard', labelKey: 'nav.dashboard', icon: 'home' },
  { path: '/servers/create', labelKey: 'nav.create', icon: 'plus' },
  { path: '/resources', labelKey: 'nav.resources', icon: 'arrowUp' },
  { path: '/redeem', labelKey: 'nav.redeem', icon: 'gift' },
  { path: '/logs', labelKey: 'nav.logs', icon: 'history' },
];

/** @param {string} name @returns {import('./html.js').SafeHtml} */
export function icon(name) {
  return raw(`<span class="icon" data-icon="${icons[name] ? name : ''}" aria-hidden="true">${icons[name] || ''}</span>`);
}
