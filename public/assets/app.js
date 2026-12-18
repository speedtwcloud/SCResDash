const root = document.getElementById('app');
let theme;

const state = {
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
  renderId: 0,
};

const appAssetVersion = (() => {
  try {
    return new URL(document.currentScript?.src || '', location.href).searchParams.get('v') || '';
  } catch {
    return '';
  }
})();
const localeBundleCache = new Map();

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
  download: '<svg viewBox="0 0 24 24"><path d="M12 4v11m0 0-5-5m5 5 5-5M5 20h14"/></svg>',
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

const navItems = [
  { path: '/dashboard', labelKey: 'nav.dashboard', icon: 'home' },
  { path: '/servers/create', labelKey: 'nav.create', icon: 'plus' },
  { path: '/resources', labelKey: 'nav.resources', icon: 'arrowUp' },
  { path: '/redeem', labelKey: 'nav.redeem', icon: 'gift' },
  { path: '/logs', labelKey: 'nav.logs', icon: 'history' },
];

function icon(name) {
  return `<span class="icon" aria-hidden="true">${icons[name] || ''}</span>`;
}

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function t(key, vars = {}) {
  const themeMessages = theme?.messages;
  const themeFallback = themeMessages?.['en-US']?.[key];
  const localized = state.localeExtension
    ? state.localeOverrides?.[key] ?? themeMessages?.[state.lang]?.[key] ?? themeFallback
    : themeMessages?.[state.lang]?.[key];
  const value = localized ?? state.locale[key] ?? themeFallback ?? key;
  return value.replace(/\{([A-Za-z0-9_]+)\}/g, (token, name) =>
    Object.prototype.hasOwnProperty.call(vars, name) ? String(vars[name] ?? '') : token
  );
}

function hasLocaleKey(key) {
  return Object.hasOwn(state.locale, key) || Object.hasOwn(theme?.messages?.[state.lang] || {}, key) ||
    Object.hasOwn(theme?.messages?.['en-US'] || {}, key);
}

function translated(key, fallback, vars = {}) {
  return hasLocaleKey(key) ? t(key, vars) : fallback;
}

const resourceLocaleKeys = {
  cpu: 'upgrade.resource.cpu',
  ram: 'upgrade.resource.ram',
  memory: 'upgrade.resource.ram',
  disk: 'upgrade.resource.disk',
  max_server: 'upgrade.resource.max_server',
  server: 'upgrade.resource.max_server',
  servers: 'upgrade.resource.max_server',
  additional_port: 'upgrade.resource.additional_port',
  port: 'upgrade.resource.additional_port',
  ports: 'upgrade.resource.additional_port',
  backup: 'upgrade.resource.backup',
  backups: 'upgrade.resource.backup',
  databases: 'upgrade.resource.databases',
  database: 'upgrade.resource.databases',
  coin: 'common.coin',
  coins: 'common.coin',
  '代幣': 'common.coin',
  '記憶體': 'upgrade.resource.ram',
  RAM: 'upgrade.resource.ram',
  '硬碟': 'upgrade.resource.disk',
  DISK: 'upgrade.resource.disk',
  '伺服器': 'upgrade.resource.max_server',
  '伺服器數量': 'upgrade.resource.max_server',
  '端口': 'upgrade.resource.additional_port',
  '備份': 'upgrade.resource.backup',
  '資料庫': 'upgrade.resource.databases',
};

function stripResourceUnit(label) {
  return String(label || '').replace(/\s*\([^)]+\)\s*$/u, '');
}

function resourceLabel(resource, withUnit = true) {
  const raw = String(resource || '').trim();
  const key = resourceLocaleKeys[raw] || resourceLocaleKeys[raw.toLowerCase()];
  const label = key ? t(key) : raw;
  return withUnit ? label : stripResourceUnit(label);
}

// Browser API error codes and the messages that show them.
const apiErrorKeys = {
  NOT_ENOUGH_COINS: 'errors.resources.notEnoughCoins',
  RESOURCES_NOTHING_SELECTED: 'errors.resources.noSelection',
  REDEEM_CODE_REQUIRED: 'errors.redeem.required',
  REDEEM_CODE_NOT_FOUND: 'errors.redeem.notFound',
  REDEEM_CODE_NOT_STARTED: 'errors.redeem.notStarted',
  REDEEM_CODE_EXPIRED: 'errors.redeem.expired',
  REDEEM_CODE_EXHAUSTED: 'errors.redeem.exhausted',
  REDEEM_CODE_ALREADY_USED: 'errors.redeem.alreadyUsed',
  REDEEM_CODE_INVALID_FORMAT: 'errors.redeem.invalidFormat',
  DATE_INVALID: 'errors.validation.invalidDate',
  DATE_RANGE_INVALID: 'errors.validation.endBeforeStart',
  SERVER_NAME_LENGTH: 'errors.create.nameLength',
  SERVER_LIMIT_REACHED: 'errors.create.serverLimit',
  EGG_UNAVAILABLE: 'errors.create.noEgg',
  NODE_UNAVAILABLE: 'errors.create.noNode',
  SERVER_NOT_FOUND: 'errors.server.notFound',
  SERVER_ACTION_UNSUPPORTED: 'errors.server.unsupportedAction',
  SERVER_ALREADY_LINKED: 'errors.server.alreadyLinked',
  SERVER_CLAIM_REQUIRED: 'errors.server.claimFirst',
  SERVER_CLAIM_NOT_FOUND: 'errors.server.claimNotFound',
  SERVER_SAME_TYPE: 'errors.server.sameType',
  SERVER_RECREATE_CONFIRM_REQUIRED: 'errors.server.confirmRecreate',
  SERVER_BELOW_EGG_MINIMUM: 'errors.server.belowMinimum',
  SERVER_DELETE_PENDING: 'errors.server.deletePending',
  SERVER_ALLOCATION_MISSING: 'errors.server.allocationMissing',
  SERVER_NODE_MISSING: 'errors.server.nodeMissing',
  USER_NOT_FOUND: 'errors.admin.userNotFound',
  ADMIN_CANNOT_BAN_SELF: 'errors.admin.cannotBanSelf',
  ADMIN_CANNOT_DELETE_SELF: 'errors.admin.cannotDeleteSelf',
  SUSPEND_EXPIRY_PAST: 'errors.admin.expiryFuture',
  ADMIN_CODE_NOT_FOUND: 'errors.admin.codeNotFound',
  REDEEM_CODE_LIMIT_BELOW_USED: 'errors.admin.codeBelowUsed',
  NODE_NOT_FOUND: 'errors.admin.nodeNotFound',
  EGG_NOT_FOUND: 'errors.admin.eggNotFound',
  CLAIM_USER_NOT_FOUND: 'errors.admin.claimUserNotFound',
  LANGUAGE_NOT_FOUND: 'errors.language.notFound',
  UPGRADE_PLAN_NOT_FOUND: 'errors.resources.planNotFound',
  RESOURCE_UNSUPPORTED: 'errors.resources.unsupportedType',
  EGG_IN_USE: 'errors.admin.eggInUse',
  NODE_IN_USE: 'errors.admin.nodeInUse',
  PANEL_NOT_CONFIGURED: 'errors.panel.notConfigured',
  RESOURCE_NEGATIVE: 'errors.validation.nonNegative',
  QUOTA_INSUFFICIENT: 'errors.quota.insufficient',
  QUOTA_BELOW_USAGE: 'errors.quota.belowUsage',
  SERVER_TYPE_CHANGE_FAILED: 'errors.server.typeChangeFailed',
  SERVER_TYPE_RESTORE_FAILED: 'errors.server.typeRestoreFailed',
  SERVER_TYPE_ROLLED_BACK: 'errors.server.typeRollback',
  // Text that still arrives as words: request failures without a body, panel setup
  // errors raised outside the API, the password reset notice and panel lookups.
  'Request failed.': 'errors.generic',
  'Internal server error.': 'errors.generic',
  'Existing panel IDs belong to Pterodactyl. Migrate and verify them before selecting Pelican.': 'errors.panel.migrationRequired',
  'Panel provider or URL changed while linked panel IDs exist. Verify migration before reusing this database.': 'errors.panel.providerChanged',
  '密碼已重設，請立即到 panel 登入後更換。': 'dashboard.resetDoneTitle',
  '面板對照失敗': 'errors.panel.matchFailed',
  '面板 API 發生未知錯誤。': 'errors.panel.unknown',
};

const statusDetailKeys = {
  '正常': 'status.detail.normal',
  running: 'status.detail.normal',
  normal: 'status.detail.normal',
  installing: 'status.detail.installing',
  install: 'status.detail.installing',
  '伺服器目前在 Pterodactyl 上為暫停狀態': 'status.detail.suspended',
  '伺服器目前在面板上為暫停狀態': 'status.detail.suspended',
  '正在建立乾淨環境，請稍候。': 'status.detail.recreating',
  '正在建立乾淨環境': 'status.detail.recreating',
  '請聯繫管理員處理。': 'status.detail.contactAdmin',
  'Dash 有紀錄，但 Pterodactyl 上找不到這台伺服器。': 'status.detail.panelMissing',
  'Dash 有紀錄，但面板上找不到這台伺服器。': 'status.detail.panelMissing',
  '取得 Pterodactyl 狀態失敗，請聯繫管理員。': 'status.detail.panelCheckFailed',
  '取得面板狀態失敗，請聯繫管理員。': 'status.detail.panelCheckFailed',
  '尚未取得面板狀態': 'status.detail.panelUnchecked',
  '等待使用者確認繼承': 'status.detail.pendingClaim',
  '管理員已歸戶，等待使用者在儀表板確認繼承。': 'status.detail.pendingClaim',
  '未加入社群和同意條款': 'status.detail.missingGuildAndTerms',
  '未加入社群': 'status.detail.missingGuild',
  '未同意條款': 'status.detail.missingTerms',
};

function formatWait(seconds) {
  const minutes = seconds >= 60;
  const value = Math.max(1, Math.ceil(minutes ? seconds / 60 : seconds));
  try {
    return new Intl.NumberFormat(state.lang, { style: 'unit', unit: minutes ? 'minute' : 'second', unitDisplay: 'long' }).format(value);
  } catch {
    return `${value} ${minutes ? 'min' : 's'}`;
  }
}

function apiErrorVars(data) {
  const seconds = Number(data?.retry_after);
  const vars = data?.params && typeof data.params === 'object' ? { ...data.params } : {};
  return Number.isFinite(seconds) && seconds > 0 ? { ...vars, wait: formatWait(seconds) } : vars;
}

// Codes whose details are resource keys, shown with their translated names.
const apiErrorResourceVars = {
  RESOURCE_NEGATIVE: resource => ({ field: resourceLabel(resource) }),
  QUOTA_INSUFFICIENT: resource => ({ resource: resourceLabel(resource, false) }),
  QUOTA_BELOW_USAGE: resource => ({ resource: resourceLabel(resource, false) }),
};

function localizeApiMessage(message, vars = {}) {
  const text = String(message || '').trim();
  if (!text) return t('errors.generic');
  if (text === 'AUTH_REQUIRED') return text;
  if (apiErrorResourceVars[text]) vars = { ...vars, ...apiErrorResourceVars[text](vars.resource) };
  if (apiErrorKeys[text]) return t(apiErrorKeys[text], vars);
  if (hasLocaleKey(`errors.api.${text}`)) return t(`errors.api.${text}`, vars);
  return translated(statusDetailKeys[text], text);
}

function localizeStatusDetail(detail) {
  const text = String(detail || '').trim();
  if (!text) return '';
  const banMatch = text.match(/^停權至 (.+)，原因：(.+)$/u);
  if (banMatch) {
    return t('status.detail.bannedUntil', {
      expiry: banMatch[1] === 'never' ? t('status.permanent') : banMatch[1],
      reason: banMatch[2] === '未提供' ? t('status.noReason') : banMatch[2],
    });
  }
  return translated(statusDetailKeys[text], localizeApiMessage(text));
}

function statusName(key) {
  const normalized = String(key || '').toLowerCase();
  const aliases = {
    normal: 'normal',
    running: 'normal',
    good: 'normal',
    installing: 'installing',
    install: 'installing',
    suspended: 'suspended',
    pending_claim: 'pendingClaim',
    pendingclaim: 'pendingClaim',
    panel_missing: 'panelMissing',
    panelmissing: 'panelMissing',
    recreating: 'recreating',
    recreate_failed: 'recreateFailed',
    recreatefailed: 'recreateFailed',
    bad: 'error',
    error: 'error',
    unknown: 'unknown',
    banned: 'banned',
    incomplete: 'incomplete',
    pending: 'pending',
    expired: 'expired',
    exhausted: 'exhausted',
  };
  return aliases[normalized] || 'unknown';
}

function statusReasonText(reason) {
  const text = String(reason || '').trim();
  const normalized = text.toLowerCase();
  if (!text || ['無', '未提供', 'none', 'null', 'undefined', '-'].includes(normalized)) return t('status.noReason');
  return localizeStatusDetail(text);
}

function statusExpiryText(expiry) {
  const text = String(expiry || '').trim();
  const normalized = text.toLowerCase();
  if (!text || ['永久', 'never', 'permanent', 'none', 'null', 'undefined', '-'].includes(normalized)) return t('status.permanent');
  const date = new Date(text);
  if (Number.isNaN(date.getTime())) return text;
  return formatDate(text);
}

function normalizeStatusDetailText(value) {
  return String(value || '')
    .replace(/<[^>]*>/g, '')
    .replace(/[：:]\s*/g, ': ')
    .replace(/\s+/g, ' ')
    .trim();
}

function pushStatusDetail(details, value) {
  const normalized = normalizeStatusDetailText(value);
  if (!normalized) return;
  const duplicate = details.some((item) => {
    const existing = normalizeStatusDetailText(item);
    return existing === normalized || existing.endsWith(`: ${normalized}`) || normalized.endsWith(`: ${existing}`);
  });
  if (!duplicate) details.push(value);
}

function localizedStatusInfo(raw = {}, fallback = 'normal') {
  const source = typeof raw === 'string' ? { status: raw } : raw || {};
  const key = statusName(source.key || source.status || fallback);
  const label = translated(`status.${key}`, source.label || key);
  const details = [];
  if (key === 'suspended') {
    pushStatusDetail(details, `${t('status.reason')}: ${escapeHtml(statusReasonText(source.reason))}`);
    pushStatusDetail(details, `${t('status.expiry')}: ${escapeHtml(statusExpiryText(source.expiry))}`);
  } else if (source.reason) {
    pushStatusDetail(details, `${t('status.reason')}: ${escapeHtml(statusReasonText(source.reason))}`);
  }
  const detail = key === 'suspended' ? '' : localizeStatusDetail(source.detail || '');
  if (detail && !['normal', 'running'].includes(String(source.detail || '').toLowerCase())) pushStatusDetail(details, escapeHtml(detail));
  if (!details.length && key !== 'normal') {
    const fallbackDetail = translated(`status.detail.${key}`, '');
    if (fallbackDetail) pushStatusDetail(details, escapeHtml(fallbackDetail));
  }
  return { key, label, detailHtml: details.map((item) => `<small>${item}</small>`).join(''), detailText: details.join(' ') };
}

const logTypeKeys = {
  login: 'logs.type.login',
  redeem: 'logs.type.redeem',
  resource_upgrade: 'logs.type.resourceUpgrade',
  server_create: 'logs.type.serverCreate',
  server_rename: 'logs.type.serverRename',
  server_resources_update: 'logs.type.serverResourcesUpdate',
  server_egg_update: 'logs.type.serverTypeUpdate',
  server_egg_update_rollback: 'logs.type.serverTypeRollback',
  server_egg_update_failed: 'logs.type.serverTypeFailed',
  server_delete: 'logs.type.serverDelete',
  server_reinstall: 'logs.type.serverReinstall',
  server_suspend: 'logs.type.serverSuspend',
  server_unsuspend: 'logs.type.serverUnsuspend',
  server_inherit: 'logs.type.serverInherit',
  panel_password_reset: 'logs.type.passwordReset',
  admin_dashboard_settings_update: 'logs.type.adminDashboardSettings',
  admin_plugin_update: 'logs.type.adminPluginUpdate',
  admin_system_update: 'logs.type.adminSystemUpdate',
  admin_nodes_sync: 'logs.type.adminNodesSync',
  admin_eggs_sync: 'logs.type.adminEggsSync',
  admin_user_resources_update: 'logs.type.adminUserResources',
  admin_user_ban: 'logs.type.adminUserBan',
  admin_user_unban: 'logs.type.adminUserUnban',
  admin_user_delete: 'logs.type.adminUserDelete',
  admin_code_create: 'logs.type.adminCodeCreate',
  admin_code_enable: 'logs.type.adminCodeEnable',
  admin_code_disable: 'logs.type.adminCodeDisable',
  admin_code_update: 'logs.type.adminCodeUpdate',
  admin_code_delete: 'logs.type.adminCodeDelete',
  admin_server_suspend: 'logs.type.adminServerSuspend',
  admin_server_unsuspend: 'logs.type.adminServerUnsuspend',
  admin_server_delete: 'logs.type.adminServerDelete',
  admin_server_claim: 'logs.type.adminServerClaim',
  bot_coin_adjust: 'logs.type.apiCoinAdjust',
  bot_code_create: 'logs.type.apiCodeCreate',
  bot_event: 'logs.type.apiEvent',
  api_coin_adjust: 'logs.type.apiCoinAdjust',
  api_code_create: 'logs.type.apiCodeCreate',
  api_event: 'logs.type.apiEvent',
  api_key_create: 'logs.type.apiKeyCreate',
  api_key_revoke: 'logs.type.apiKeyRevoke',
};

function logTypeLabel(type) {
  const key = logTypeKeys[type];
  return key ? t(key) : String(type || '-');
}

function actionLabel(action) {
  const key = `logs.action.${String(action || '').toLowerCase()}`;
  return hasLocaleKey(key) ? t(key) : String(action || '-');
}

function resourceAmountLabel(resource, value) {
  const raw = String(resource || '').trim().toLowerCase();
  const cleaned = String(value || '').replace(/^\+/, '').trim();
  const numeric = Number(cleaned);
  const displayValue = Number.isFinite(numeric) ? number(numeric) : cleaned;
  if (raw === 'cpu') return `${displayValue}%`;
  if (raw === 'ram' || raw === 'memory' || raw === 'disk') return `${displayValue} MiB`;
  if (raw === 'max_server' || raw === 'server' || raw === 'servers') {
    return t('logs.resourceAmount.server', { value: displayValue });
  }
  if (raw === 'additional_port' || raw === 'port' || raw === 'ports' || raw === 'backup' || raw === 'backups' || raw === 'database' || raw === 'databases') {
    return t('logs.resourceAmount.count', { value: displayValue });
  }
  return displayValue;
}

function formatUpgradeLogDetail(detail) {
  return String(detail || '')
    .split('、')
    .map((part) => {
      const match = part.trim().match(/^([a-z_]+)\s+\+(.+)$/i);
      if (!match) return part.trim();
      return t('logs.detail.resourceIncrease', {
        resource: resourceLabel(match[1], false),
        amount: resourceAmountLabel(match[1], match[2]),
      });
    })
    .filter(Boolean)
    .join(', ');
}

function signedNumberLabel(value) {
  const raw = String(value || '').trim();
  const numeric = Number(raw.replace(/,/g, ''));
  if (!Number.isFinite(numeric)) return raw;
  return `${numeric > 0 ? '+' : ''}${number(numeric)}`;
}

// A detail that only repeats the type label adds nothing to the row.
function logDetailText(log) {
  const detail = formatLogDetail(log);
  return detail === logTypeLabel(log.operate_type) ? '' : detail;
}

function formatLogDetail(log) {
  const detail = String(log.detailed || '').trim();
  const type = String(log.operate_type || '');
  if (!detail) return '-';

  const exact = {
    '登入 Dash': 'logs.detail.login',
    '重設 Pterodactyl panel 密碼': 'logs.detail.passwordReset',
    '重設面板密碼': 'logs.detail.passwordReset',
    '更新 Dashboard 設定': 'logs.detail.adminDashboardSettings',
  };
  if (exact[detail]) return t(exact[detail]);

  let match = detail.match(/^建立伺服器 (.+)$/u);
  if (match) return t('logs.detail.serverCreate', { name: match[1] });

  match = detail.match(/^重新命名伺服器 (.+) -> (.+)$/u);
  if (match) return t('logs.detail.serverRename', { old: match[1], name: match[2] });

  match = detail.match(/^更新伺服器 (.+) 資源$/u);
  if (match) return t('logs.detail.serverResourcesUpdate', { name: match[1] });

  match = detail.match(/^更新伺服器 (.+) 類型為 (.+)$/u);
  if (match) return t('logs.detail.serverTypeUpdate', { name: match[1], type: match[2] });

  match = detail.match(/^對伺服器 (.+) 執行 (.+)$/u);
  if (match) return t('logs.detail.serverAction', { name: match[1], action: actionLabel(match[2]) });

  match = detail.match(/^繼承伺服器 (.+)$/u);
  if (match) return t('logs.detail.serverInherit', { name: match[1] });

  match = detail.match(/^更改 (.+) 類型失敗，已重建原類型。原因：(.+)$/u);
  if (match) return t('logs.detail.serverTypeRollback', { name: match[1], reason: match[2] });

  match = detail.match(/^更改 (.+) 類型失敗，恢復原類型也失敗。原因：(.+) \/ (.+)$/u);
  if (match) return t('logs.detail.serverTypeRestoreFailed', { name: match[1], reason: match[2], restore: match[3] });

  match = detail.match(/^更改 (.+) 類型失敗。原因：(.+)$/u);
  if (match) return t('logs.detail.serverTypeFailed', { name: match[1], reason: match[2] });

  match = detail.match(/^使用兌換碼 (.+)$/u);
  if (match) return t('logs.detail.redeem', { code: match[1] });

  match = detail.match(/^(?:Bot|API) 調整代幣 ([+-]?\d+)：(.+)$/u);
  if (match) return t('logs.detail.apiCoinAdjust', { amount: signedNumberLabel(match[1]), reason: match[2] });

  match = detail.match(/^(?:Bot|API) 建立兌換碼 (.+)$/u);
  if (match) return t('logs.detail.apiCodeCreate', { code: match[1] });

  match = detail.match(/^(?:Bot|API) 紀錄 ([a-z0-9_-]+): (.+)$/u);
  if (match) return t('logs.detail.apiEvent', { event: match[1], detail: match[2] });

  const updateDetails = [
    [/^開始更新 Dash v(.+) → v(.+)$/u, 'logs.detail.systemUpdateStart'],
    [/^已更新 Dash v(.+) → v(.+)$/u, 'logs.detail.systemUpdateDone'],
    [/^更新 Dash v(.+) → v(.+) 失敗，未變更任何檔案$/u, 'logs.detail.systemUpdateFailed'],
    [/^更新 Dash v(.+) → v(.+) 失敗，已還原 v.+$/u, 'logs.detail.systemUpdateRolledBack'],
    [/^更新 Dash v(.+) → v(.+) 失敗，無法自動還原$/u, 'logs.detail.systemUpdateRollbackFailed'],
    [/^更新 Dash v(.+) → v(.+) 中斷$/u, 'logs.detail.systemUpdateInterrupted'],
    [/^確認已處理 Dash v(.+) → v(.+) 的更新問題$/u, 'logs.detail.systemUpdateResolved'],
  ];
  for (const [pattern, key] of updateDetails) {
    match = detail.match(pattern);
    if (match) return t(key, { from: match[1], to: match[2] });
  }

  match = detail.match(/^花費 (\d+) 代幣擴充 (.+)$/u);
  if (match) return t('logs.detail.resourceUpgrade', { coins: number(match[1]), detail: formatUpgradeLogDetail(match[2]) });

  match = detail.match(/^從 (?:Pterodactyl|pterodactyl|pelican) 同步 (\d+) 個節點$/u);
  if (match) return t('logs.detail.adminNodesSync', { count: number(match[1]) });

  match = detail.match(/^從 (?:Pterodactyl|pterodactyl|pelican) 同步 (\d+) 個 Egg$/u);
  if (match) return t('logs.detail.adminEggsSync', { count: number(match[1]) });

  match = detail.match(/^更新 (.+) 的資源配額$/u);
  if (match) return t('logs.detail.adminUserResources', { name: match[1] });

  match = detail.match(/^(停權|解除停權) (.+)$/u);
  if (match) return match[1] === '停權' ? t('logs.detail.adminUserBan', { name: match[2] }) : t('logs.detail.adminUserUnban', { name: match[2] });

  match = detail.match(/^刪除 Dash 帳號 (.+) \((.+)\)$/u);
  if (match) return t('logs.detail.adminUserDelete', { name: match[1], id: match[2] });

  match = detail.match(/^建立兌換碼 (.+)$/u);
  if (match) return t('logs.detail.adminCodeCreate', { code: match[1] });

  match = detail.match(/^(啟用|停用)兌換碼 (.+)$/u);
  if (match) return match[1] === '啟用' ? t('logs.detail.adminCodeEnable', { code: match[2] }) : t('logs.detail.adminCodeDisable', { code: match[2] });

  match = detail.match(/^更新兌換碼 (.+)$/u);
  if (match) return t('logs.detail.adminCodeUpdate', { code: match[1] });

  match = detail.match(/^刪除兌換碼 (.+)$/u);
  if (match) return t('logs.detail.adminCodeDelete', { code: match[1] });

  match = detail.match(/^暫停伺服器 (.+)，原因：(.+)，到期：(.+)$/u);
  if (match) return t('logs.detail.adminServerSuspend', { name: match[1], reason: match[2], expiry: match[3] === '永久' ? t('status.permanent') : match[3] });

  match = detail.match(/^恢復伺服器 (.+)$/u);
  if (match) return t('logs.detail.adminServerUnsuspend', { name: match[1] });

  match = detail.match(/^刪除伺服器 (.+)$/u);
  if (match) return t('logs.detail.adminServerDelete', { name: match[1] });

  match = detail.match(/^將伺服器 (.+) 歸戶給 (.+)$/u);
  if (match) return t('logs.detail.adminServerClaim', { server: match[1], user: match[2] });

  return detail;
}

function getSwal() {
  if (window.Swal && typeof window.Swal.fire === 'function') return window.Swal;
  if (window.Sweetalert2 && typeof window.Sweetalert2.fire === 'function') return window.Sweetalert2;
  if (window.SweetAlert2 && typeof window.SweetAlert2.fire === 'function') return window.SweetAlert2;
  return null;
}

function swalOptions(options) {
  return {
    buttonsStyling: false,
    reverseButtons: true,
    confirmButtonText: t('common.confirm'),
    cancelButtonText: t('common.cancel'),
    ...options,
    customClass: {
      popup: 'speedcloud-modal',
      title: 'speedcloud-title',
      htmlContainer: 'speedcloud-html',
      confirmButton: 'speedcloud-confirm',
      cancelButton: 'speedcloud-cancel',
      denyButton: 'speedcloud-deny',
      ...(options.customClass || {}),
    },
  };
}

async function dialog(options) {
  const swal = getSwal();
  if (swal) {
    const config = swalOptions(options);
    if (/^\/admin(?:\/|$)/.test(location.pathname)) {
      config.customClass.popup += ' admin-modal';
      config.customClass.container = 'admin-modal-overlay';
      config.showCloseButton ??= true;
      config.closeButtonAriaLabel = t('admin.ui.close');
    }
    return swal.fire(config);
  }
  const text = options.text || String(options.html || '').replace(/<[^>]*>/g, ' ');
  const title = options.titleText || options.title || '';
  if (options.showCancelButton) return { isConfirmed: window.confirm(`${title}\n\n${text}`) };
  window.alert(`${title}\n\n${text}`);
  return { isConfirmed: true };
}

async function confirmDialog(title, text, confirmButtonText = t('common.confirm'), danger = false) {
  return dialog({
    icon: 'warning',
    titleText: title,
    text,
    showCancelButton: true,
    confirmButtonText,
    cancelButtonText: t('common.cancel'),
    ...(danger ? { customClass: { popup: 'speedcloud-modal admin-confirm-danger' } } : {}),
  });
}

async function showRootAdminProfileReview() {
  const userId = state.bootstrap?.user?.discord_id;
  const url = new URL(location.href);
  if (!userId || url.pathname !== '/dashboard' || url.searchParams.get('review-panel-profile') !== '1') return;

  url.searchParams.delete('review-panel-profile');
  history.replaceState(history.state, '', url);
  const { review } = await api('/api/panel/profile-review');
  if (!review || state.bootstrap?.user?.discord_id !== userId || location.pathname !== '/dashboard') return;

  // 依面板中的修改順序排列：外部 ID 須先於登入帳號更新。
  const fields = [
    review.externalId && {
      name: t('dashboard.rootAdminExternalIdName'),
      step: t('dashboard.rootAdminExternalIdStep'),
      hint: t('dashboard.rootAdminExternalIdHint'),
      value: String(review.externalId),
    },
    review.username && {
      name: t('dashboard.rootAdminUsernameName'),
      step: t('dashboard.rootAdminUsernameStep'),
      hint: review.externalId ? t('dashboard.rootAdminExternalIdFirst') : '',
      value: String(review.username),
    },
  ].filter(Boolean);
  const panelUrl = /^https?:\/\//i.test(review.panelUrl) ? review.panelUrl : '';
  const step = (title, hint, body) => `
    <li class="panel-review-step">
      <div class="panel-review-step-text"><strong>${escapeHtml(title)}</strong>${hint ? `<span>${escapeHtml(hint)}</span>` : ''}</div>
      ${body}
    </li>`;
  const copyLabel = (copied) => `${icon(copied ? 'check' : 'copy')}<span>${escapeHtml(t(copied ? 'dashboard.copied' : 'dashboard.copy'))}</span>`;
  await dialog({
    title: t('dashboard.rootAdminProfileTitle'),
    ...(getSwal() ? {
      html: `
        <p class="panel-review-lead"><span>${escapeHtml(t('dashboard.rootAdminProfileBody'))}</span> <span>${escapeHtml(t('dashboard.rootAdminProfileWhy'))}</span></p>
        <ol class="panel-review-steps">
          ${step(t('dashboard.rootAdminProfileOpenStep'), t('dashboard.rootAdminProfileOpenHint'), panelUrl
            ? `<a class="button primary panel-review-open" href="${escapeHtml(panelUrl)}" target="_blank" rel="noopener noreferrer" autofocus>${escapeHtml(t('dashboard.openPanel'))}${icon('external')}</a>`
            : '')}
          ${fields.map((field, index) => step(field.step, field.hint, `
            <div class="panel-review-value">
              <code>${escapeHtml(field.value)}</code>
              <button type="button" class="button ghost" data-panel-review-copy="${index}" aria-label="${escapeHtml(t('dashboard.copyValue', { label: field.name }))}">${copyLabel(false)}</button>
            </div>`)).join('')}
        </ol>
        <p class="panel-review-reminder">${escapeHtml(t('dashboard.rootAdminProfileReminder'))}</p>
        <p class="panel-review-status" role="status" data-panel-review-status></p>`,
      didOpen: (popup) => {
        const status = popup.querySelector('[data-panel-review-status]');
        const timers = new Map();
        popup.querySelectorAll('[data-panel-review-copy]').forEach((button) => {
          const field = fields[Number(button.dataset.panelReviewCopy)];
          button.addEventListener('click', async () => {
            clearTimeout(timers.get(button));
            try {
              await navigator.clipboard.writeText(field.value);
              button.classList.add('is-copied');
              button.innerHTML = copyLabel(true);
              status.classList.remove('is-visible');
              status.textContent = t('dashboard.valueCopied', { label: field.name });
              timers.set(button, setTimeout(() => {
                button.classList.remove('is-copied');
                button.innerHTML = copyLabel(false);
              }, 2000));
            } catch {
              const range = document.createRange();
              range.selectNodeContents(button.previousElementSibling);
              window.getSelection().removeAllRanges();
              window.getSelection().addRange(range);
              status.classList.add('is-visible');
              status.textContent = t('dashboard.valueCopyManually', { label: field.name });
            }
          });
        });
      },
      customClass: { popup: 'speedcloud-modal panel-review-modal', confirmButton: 'speedcloud-secondary' },
    } : {
      text: [
        t('dashboard.rootAdminProfileBody'),
        t('dashboard.rootAdminProfileWhy'),
        ...fields.map((field) => `${field.step}: ${field.value}`),
        panelUrl,
        t('dashboard.rootAdminProfileReminder'),
      ].filter(Boolean).join('\n'),
    }),
    confirmButtonText: t('dashboard.rootAdminProfileClose'),
  });
}

async function showInitialPanelCredentials() {
  if (!state.bootstrap?.user || location.pathname.startsWith('/auth/')) return;
  const { credentials } = await api('/api/panel/initial-credentials');
  if (!credentials) return;
  const swal = getSwal();
  const acknowledge = () => api('/api/panel/initial-credentials', {
    method: 'DELETE',
    body: JSON.stringify({ id: credentials.id }),
  });
  const result = await dialog({
    title: t('dashboard.initialPasswordTitle'),
    ...(swal ? {
      html: `
        <p>${t('dashboard.initialPasswordBody')}</p>
        <div class="swal-form-grid single panel-credentials-details">
          <div><strong>${t('dashboard.panelUsername')}</strong><span class="swal-password">${escapeHtml(credentials.username)}</span></div>
          <div><strong>${t('dashboard.email')}</strong><span class="swal-password">${escapeHtml(credentials.email)}</span></div>
          <label for="initial-panel-password">${t('dashboard.initialPasswordLabel')}
            <textarea id="initial-panel-password" rows="2" readonly autocomplete="off" spellcheck="false">${escapeHtml(credentials.password)}</textarea>
          </label>
          <button type="button" class="button ghost" data-copy-panel-password>${t('dashboard.copyPassword')}</button>
          <span role="status" data-panel-password-status></span>
        </div>
        <p>${t('dashboard.initialPasswordHint')}</p>`,
    } : {
      text: `${t('dashboard.initialPasswordBody')}\n${t('dashboard.panelUsername')}: ${credentials.username}\n${t('dashboard.email')}: ${credentials.email}\n${t('dashboard.initialPasswordLabel')}: ${credentials.password}\n\n${t('dashboard.initialPasswordHint')}`,
    }),
    confirmButtonText: t('dashboard.passwordSaved'),
    focusConfirm: false,
    allowOutsideClick: false,
    allowEscapeKey: false,
    showLoaderOnConfirm: true,
    didOpen: (popup) => {
      popup.querySelector('[data-copy-panel-password]').addEventListener('click', async () => {
        const status = popup.querySelector('[data-panel-password-status]');
        try {
          await navigator.clipboard.writeText(credentials.password);
          status.textContent = t('dashboard.passwordCopied');
        } catch {
          const field = popup.querySelector('#initial-panel-password');
          field.focus();
          field.select();
          status.textContent = t('dashboard.passwordCopyManually');
        }
      });
    },
    preConfirm: async () => {
      try {
        await acknowledge();
        return true;
      } catch {
        swal.showValidationMessage(t('dashboard.passwordSaveFailed'));
        return false;
      }
    },
  });
  if (result.isConfirmed && !swal) await acknowledge();
}

function fallbackToast(message, type = 'success') {
  const host = document.getElementById('toast-host');
  if (!host) return;
  const item = document.createElement('div');
  item.className = `toast ${type === 'error' ? 'error' : ''}`;
  item.textContent = message;
  host.appendChild(item);
  setTimeout(() => item.remove(), 4200);
}

function notify(message, type = 'success') {
  const swal = getSwal();
  if (swal) {
    swal.fire(
      swalOptions({
        toast: true,
        position: 'top-end',
        icon: type,
        titleText: message,
        showConfirmButton: false,
        timer: 2600,
        timerProgressBar: true,
      })
    );
    return;
  }
  fallbackToast(message, type);
}

function applyTheme() {
  document.body.dataset.theme = state.theme;
  if (state.bootstrap) applyDashboardConfig(state.bootstrap.config);
}

function isHexColor(value) {
  return /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(String(value || '').trim());
}

function clampPercent(value, fallback = 92) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(Math.max(Math.trunc(parsed), 0), 100);
}

function rgbaColor(rgb, alpha) {
  return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha})`;
}

function hexToRgb(value) {
  const hex = String(value || '').trim();
  if (!isHexColor(hex)) return null;
  const raw = hex.slice(1);
  const normalized = raw.length === 3 ? raw.split('').map((part) => part + part).join('') : raw;
  return [0, 2, 4].map((index) => Number.parseInt(normalized.slice(index, index + 2), 16));
}

function mixRgb(rgb, target, amount) {
  return rgb.map((channel, index) => Math.round(channel * (1 - amount) + target[index] * amount));
}

function cacheSafeAssetUrl(value) {
  const url = String(value || '').trim();
  if (!url) return '';
  if (/^(data:|blob:)/i.test(url)) return url;
  const separator = url.includes('?') ? '&' : '?';
  return `${url}${separator}v=${encodeURIComponent(state.bootstrap?.config?.updated_at || Date.now())}`;
}

function setFavicon(url) {
  if (!url) return;
  let link = document.querySelector('link[rel~="icon"]');
  if (!link) {
    link = document.createElement('link');
    link.rel = 'icon';
    document.head.appendChild(link);
  }
  link.href = cacheSafeAssetUrl(url);
  link.removeAttribute('type');
}

function brandSurface(surface = 'page') {
  const variable = { page: '--bg', panel: '--surface', sidebar: '--sidebar-bg' }[surface] || '--bg';
  const style = getComputedStyle(document.body);
  const background = style.getPropertyValue('--bg').trim() || (state.theme === 'light' ? '#f8fbff' : '#101d37');
  return window.SpeedCloudBrand.composite(style.getPropertyValue(variable).trim() || background, background);
}

function brandAssetUrl(value, role = 'icon', surface = 'page') {
  const resolved = window.SpeedCloudBrand.resolve(value, role, brandSurface(surface));
  return theme?.brandAsset?.(resolved, role, value) ?? resolved;
}

function brandImage(value, role, surface, className, alt = '') {
  return `<img class="${className}" data-brand-source="${escapeHtml(value || '')}" data-brand-role="${role}" data-brand-surface="${surface}" src="${escapeHtml(cacheSafeAssetUrl(brandAssetUrl(value, role, surface)))}" alt="${escapeHtml(alt)}" />`;
}

function refreshBrandImages() {
  root.querySelectorAll('img[data-brand-role]').forEach((img) => {
    const url = cacheSafeAssetUrl(brandAssetUrl(img.dataset.brandSource, img.dataset.brandRole, img.dataset.brandSurface));
    if (img.getAttribute('src') !== url) img.src = url;
  });
}

function communityLink(className = 'button ghost') {
  const url = state.bootstrap?.config?.links?.discord;
  if (!url || url === '#') return '';
  return `<a class="${className}" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${icon('discord')} ${t('community.join')} ${icon('external')}</a>`;
}

function applyDashboardConfig(config = {}) {
  if (!document.body || !config) return;
  document.title = config.name || 'SCResDash';
  setFavicon(brandAssetUrl(config.ico, 'favicon'));

  const lightColor = isHexColor(config.light_hex_color) ? config.light_hex_color.trim() : '';
  const darkColor = isHexColor(config.deep_hex_color) ? config.deep_hex_color.trim() : '';
  const activeBase = state.theme === 'light' ? lightColor : darkColor;
  if (activeBase) {
    document.body.style.setProperty('--bg', activeBase);
    document.body.style.setProperty(
      '--bg-2',
      state.theme === 'light'
        ? `color-mix(in srgb, ${activeBase} 76%, #dbeafe)`
        : `color-mix(in srgb, ${activeBase} 78%, #10284a)`
    );
  } else {
    document.body.style.removeProperty('--bg');
    document.body.style.removeProperty('--bg-2');
  }

  const panelAlpha = clampPercent(config.panel_opacity, 92) / 100;
  const menuAlpha = clampPercent(config.menu_opacity, 98) / 100;
  const palette =
    state.theme === 'light'
      ? {
          surface: [255, 255, 255],
          surfaceSolid: [255, 255, 255],
          surface2: [237, 243, 251],
          surface3: [220, 232, 247],
          sidebar: [10, 16, 32],
          sidebar2: [5, 10, 20],
          panelMix: [237, 243, 251],
          sidebarMix: [237, 233, 252],
        }
      : {
          surface: [12, 22, 40],
          surfaceSolid: [12, 22, 40],
          surface2: [18, 34, 61],
          surface3: [26, 45, 79],
          sidebar: [7, 13, 26],
          sidebar2: [5, 10, 20],
          panelMix: [64, 67, 102],
          sidebarMix: [40, 42, 72],
        };
  const panelColor =
    hexToRgb(state.theme === 'light' ? config.panel_light_hex_color : config.panel_deep_hex_color) || palette.surface;
  const sidebarColor =
    hexToRgb(state.theme === 'light' ? config.sidebar_light_hex_color : config.sidebar_deep_hex_color) || palette.sidebar;
  const userDockColor =
    hexToRgb(state.theme === 'light' ? config.user_dock_light_hex_color : config.user_dock_deep_hex_color) || [12, 36, 54];
  const userDockText =
    hexToRgb(state.theme === 'light' ? config.user_dock_light_text_hex_color : config.user_dock_deep_text_hex_color) ||
    [244, 248, 255];
  const backgroundBlurPercent = clampPercent(config.background_blur, 58);
  const panelBlur = Math.round(backgroundBlurPercent * 0.16);
  const backgroundBlur = Math.round(backgroundBlurPercent * 0.42);
  document.body.style.setProperty('--surface', rgbaColor(panelColor, panelAlpha));
  document.body.style.setProperty('--surface-solid', rgbaColor(panelColor, Math.min(panelAlpha + 0.04, 1)));
  document.body.style.setProperty('--surface-2', rgbaColor(mixRgb(panelColor, palette.panelMix, 0.28), panelAlpha));
  document.body.style.setProperty('--surface-3', rgbaColor(mixRgb(panelColor, palette.panelMix, 0.42), panelAlpha));
  document.body.style.setProperty('--menu-bg', rgbaColor(mixRgb(panelColor, palette.panelMix, 0.08), menuAlpha));
  document.body.style.setProperty('--menu-bg-2', rgbaColor(mixRgb(panelColor, palette.panelMix, 0.24), Math.min(menuAlpha + 0.02, 1)));
  document.body.style.setProperty('--sidebar-bg', rgbaColor(sidebarColor, Math.min(panelAlpha + 0.02, 1)));
  document.body.style.setProperty('--sidebar-bg-2', rgbaColor(mixRgb(sidebarColor, palette.sidebarMix, 0.42), Math.min(panelAlpha + 0.05, 1)));
  const lightSidebar = window.SpeedCloudBrand.isLight(brandSurface('sidebar'));
  document.body.style.setProperty('--sidebar-text', lightSidebar ? '#132544' : '#f8fbff');
  document.body.style.setProperty('--sidebar-muted', lightSidebar ? '#51637d' : '#a8b8d0');
  document.body.style.setProperty('--user-dock-bg', rgbaColor(userDockColor, Math.min(panelAlpha + 0.08, 1)));
  const dockMix = state.theme === 'light' ? [248, 247, 255] : [31, 33, 58];
  document.body.style.setProperty('--user-dock-bg-2', rgbaColor(mixRgb(userDockColor, dockMix, 0.24), Math.min(panelAlpha + 0.1, 1)));
  document.body.style.setProperty('--user-dock-control-bg', rgbaColor(mixRgb(userDockColor, dockMix, 0.16), Math.min(panelAlpha + 0.02, 1)));
  document.body.style.setProperty('--user-dock-popover-bg', rgbaColor(mixRgb(userDockColor, dockMix, 0.42), menuAlpha));
  document.body.style.setProperty('--user-dock-text', rgbaColor(userDockText, 1));
  document.body.style.setProperty('--user-dock-muted', rgbaColor(mixRgb(userDockText, userDockColor, 0.34), 1));
  document.body.style.setProperty('--user-dock-line', rgbaColor(mixRgb(userDockText, [104, 165, 255], 0.36), 0.38));
  document.body.style.setProperty('--panel-blur', `${panelBlur}px`);
  document.body.style.setProperty('--sidebar-blur', `${Math.min(panelBlur + 4, 28)}px`);
  document.body.style.setProperty('--dashboard-background-blur', `${backgroundBlur}px`);

  const background = String(config.background || '').trim();
  if (background) {
    const overlay =
      state.theme === 'light'
        ? ['rgba(239, 245, 251, 0.76)', 'rgba(239, 245, 251, 0.88)']
        : ['rgba(7, 17, 38, 0.72)', 'rgba(7, 17, 38, 0.82)'];
    document.body.style.setProperty('--dashboard-background-overlay', `linear-gradient(${overlay[0]}, ${overlay[1]})`);
    document.body.style.setProperty('--dashboard-background-image', `url(${JSON.stringify(background)})`);
    document.body.style.setProperty('--dashboard-background-opacity', '1');
  } else {
    document.body.style.removeProperty('--dashboard-background-overlay');
    document.body.style.removeProperty('--dashboard-background-image');
    document.body.style.removeProperty('--dashboard-background-opacity');
  }
  theme.applyConfig?.(config);
  refreshBrandImages();
}

async function loadLocale(lang) {
  const candidates = [...new Set([lang, 'zh-TW', 'en-US'])];
  for (const candidate of candidates) {
    const attempts = candidate === lang ? 2 : 1;
    for (let attempt = 0; attempt < attempts; attempt += 1) {
      const bundle = await loadLocaleBundle(candidate);
      if (!bundle.complete) continue;
      state.locale = bundle.data;
      state.lang = candidate;
      state.localeExtension = state.bootstrap?.languages?.find(item => item.code === candidate)?.extension;
      state.localeOverrides = bundle.overrides;
      document.documentElement.lang = bundle.manifest?.locale || candidate;
      document.documentElement.dir = bundle.manifest?.direction || 'ltr';
      localStorage.setItem('dash.language', candidate);
      return;
    }
  }
  // Keep an already loaded language usable if a later language switch fails.
  const error = new Error(translated('errors.localeUnavailable', state.lang === 'en-US' ? 'Interface text could not be loaded. Please try again.' : '暫時無法載入介面文字，請再試一次。'));
  error.code = 'LOCALE_UNAVAILABLE';
  throw error;
}

function versionedLocaleUrl(url) {
  if (!appAssetVersion) return url;
  const separator = url.includes('?') ? '&' : '?';
  return `${url}${separator}v=${encodeURIComponent(appAssetVersion)}`;
}

function localeFilePath(file) {
  const normalized = String(file || '').replaceAll('\\', '/').trim();
  if (!normalized || normalized.startsWith('/') || normalized.includes('..') || !normalized.endsWith('.json')) return '';
  return normalized
    .split('/')
    .filter(Boolean)
    .map((part) => encodeURIComponent(part))
    .join('/');
}

async function fetchJsonOrNull(url) {
  try {
    const response = await fetch(versionedLocaleUrl(url), { cache: 'no-store' });
    if (!response.ok) return null;
    const data = await response.json();
    return data && typeof data === 'object' && !Array.isArray(data) ? data : null;
  } catch {
    return null;
  }
}

async function loadLocaleBundle(lang, seen = new Set()) {
  if (seen.has(lang)) return { data: {}, manifest: null, complete: false };
  const extension = state.bootstrap?.languages?.find(item => item.code === lang)?.extension;
  if (extension) {
    const fallback = await loadLocaleBundle('en-US', new Set([...seen, lang]));
    const id = extension.split('/').map(encodeURIComponent).join('/');
    const bundle = await fetchJsonOrNull(`/_dash-language/${id}/${encodeURIComponent(lang)}.json`);
    if (!bundle?.messages || !fallback.complete) return { data: {}, manifest: null, complete: false };
    const messages = Object.fromEntries(Object.entries(bundle.messages).map(([key, value]) => [key, escapeHtml(value)]));
    return {
      data: { ...fallback.data, ...messages },
      overrides: messages,
      manifest: { locale: lang, direction: bundle.direction },
      complete: true,
    };
  }
  if (localeBundleCache.has(lang)) return localeBundleCache.get(lang);

  const loadPromise = (async () => {
    const nextSeen = new Set(seen);
    nextSeen.add(lang);
    const encoded = encodeURIComponent(lang);
    const manifest = await fetchJsonOrNull(`/locales/${encoded}/manifest.json`);
    if (!manifest || !Array.isArray(manifest.files) || !manifest.files.length) {
      const data = (await fetchJsonOrNull(`/locales/${encoded}.json`)) || {};
      return { data, manifest: null, complete: ['login.discord', 'nav.dashboard', 'dashboard.title'].every((key) => typeof data[key] === 'string') };
    }

    const fallbackPromise = manifest.fallback ? loadLocaleBundle(manifest.fallback, nextSeen) : Promise.resolve({ data: {} });
    // A cached pre-redesign manifest must not omit the new interface's translations.
    const requiredFiles = ['zh-TW', 'en-US'].includes(lang) ? [...new Set([...manifest.files, 'community.json', 'admin/settings/api.json', 'admin/settings/update.json'])] : manifest.files;
    const filePromises = requiredFiles.map(async (file) => {
      const safePath = localeFilePath(file);
      const data = safePath ? await fetchJsonOrNull(`/locales/${encoded}/${safePath}`) : null;
      return data && Object.values(data).every((value) => typeof value === 'string') ? data : null;
    });
    const [fallback, files] = await Promise.all([fallbackPromise, Promise.all(filePromises)]);
    const data = {
      ...fallback.data,
      'language.name': manifest.name || manifest.nativeName || manifest.code || lang,
      'language.nativeName': manifest.nativeName || manifest.name || manifest.code || lang,
      'language.direction': manifest.direction || 'ltr',
    };

    for (const fileData of files) if (fileData) Object.assign(data, fileData);
    const complete = files.every(Boolean) && ['login.discord', 'nav.dashboard', 'dashboard.title'].every((key) => typeof data[key] === 'string');
    return { data, manifest, complete };
  })();

  localeBundleCache.set(lang, loadPromise);
  try {
    const bundle = await loadPromise;
    if (!bundle.complete && localeBundleCache.get(lang) === loadPromise) localeBundleCache.delete(lang);
    return bundle;
  } catch {
    if (localeBundleCache.get(lang) === loadPromise) localeBundleCache.delete(lang);
    return { data: {}, manifest: null, complete: false };
  }
}

function prefetchAvailableLocales() {
  if (state.localePrefetchDone || !state.bootstrap?.languages?.length) return;
  state.localePrefetchDone = true;
  window.setTimeout(() => {
    for (const lang of state.bootstrap.languages) {
      if (lang.code && lang.code !== state.lang) loadLocaleBundle(lang.code).catch(() => {});
    }
  }, 0);
}

// Browsers word a dropped connection differently ("Failed to fetch", "Load failed"), so people get one translated message.
async function fetchOrOffline(url, options) {
  try {
    return await fetch(url, options);
  } catch (error) {
    // Before any language file loads, Chinese readers get Chinese and every other language English.
    const fallback = String(state.lang).startsWith('zh') ? '連不上伺服器，請檢查網路連線後再試一次。' : "Can't reach the server. Check your connection and try again.";
    throw Object.assign(new Error(translated('errors.network', fallback), { cause: error }), { kind: 'network' });
  }
}

async function refreshBootstrap() {
  const response = await fetchOrOffline('/api/bootstrap', { cache: 'no-store' });
  state.bootstrap = await response.json();
  const preferredLanguage =
    state.bootstrap.user?.language ||
    localStorage.getItem('dash.language') ||
    state.bootstrap.config.default_language ||
    'zh-TW';
  const available = state.bootstrap.languages;
  const selected = available.find(item => item.code === preferredLanguage) ||
    available.find(item => item.code === state.bootstrap.config.default_language) ||
    available.find(item => item.code === 'zh-TW');
  const language = selected?.code || 'zh-TW';
  if (language !== state.lang || !Object.keys(state.locale).length ||
      selected?.extension !== state.localeExtension) {
    await loadLocale(language);
  }
  prefetchAvailableLocales();
  applyDashboardConfig(state.bootstrap.config);
}

async function api(path, options = {}) {
  const headers = new Headers(options.headers || {});
  const method = options.method || 'GET';
  if (!headers.has('Content-Type') && options.body && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) headers.set('x-csrf-token', state.bootstrap?.csrfToken || '');
  const requestOptions = { ...options, method, headers };
  if (method === 'GET') requestOptions.cache = 'no-store';
  const response = await fetchOrOffline(path, requestOptions);
  const data = await response.json().catch(() => ({}));
  if (response.status === 401) {
    state.bootstrap.user = null;
    history.replaceState(null, '', '/auth/login');
    await render();
    throw new Error('AUTH_REQUIRED');
  }
  if (!response.ok) {
    throw Object.assign(new Error(localizeApiMessage(data.error || data.message || 'Request failed.', apiErrorVars(data))), {
      code: typeof data.error === 'string' ? data.error : undefined,
      field: typeof data.field === 'string' ? data.field : undefined,
    });
  }
  return data;
}

async function navigate(path) {
  const target = new URL(path, location.href);
  if (new URLSearchParams(location.search).get('theme') === 'default') target.searchParams.set('theme', 'default');
  const destination = target.pathname + target.search + target.hash;
  state.sidebarOpen = false;
  if (destination === location.pathname + location.search + location.hash) {
    syncShellState();
    return;
  }
  if (target.pathname !== location.pathname && !await confirmAdminEdits()) return;
  const openingAdminPage = target.pathname !== location.pathname && /^\/admin(?:\/|$)/.test(target.pathname);
  history.pushState(null, '', destination);
  await render();
  if (openingAdminPage && location.pathname === target.pathname) {
    window.scrollTo({ top: 0, behavior: 'instant' });
    root.querySelector('.main.admin-console')?.focus({ preventScroll: true });
  }
}

function greeting() {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 11) return t('greeting.morning');
  if (hour >= 11 && hour < 17) return t('greeting.afternoon');
  if (hour >= 17 && hour < 22) return t('greeting.evening');
  return t('greeting.night');
}

function formatDate(value) {
  if (!value) return '-';
  return new Intl.DateTimeFormat(state.lang, {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value));
}

function formatShortDate(value) {
  if (!value) return '-';
  return new Intl.DateTimeFormat(state.lang, {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(value));
}

function number(value) {
  return Number(value || 0).toLocaleString(state.lang);
}

function formatMib(value) {
  return `${number(value)} MiB`;
}

function percent(used, total) {
  if (!total) return 0;
  return Math.max(0, Math.min(100, Math.round((used / total) * 100)));
}

function inputDateTimeValue(value) {
  if (!value || value === 'never') return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
}

function clientRandomCode() {
  const bytes = new Uint8Array(5);
  crypto.getRandomValues(bytes);
  return `SC-${Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('').toUpperCase()}`;
}

function avatar(user) {
  if (user.avatar_url) return `<img class="avatar" src="${escapeHtml(user.avatar_url)}" alt="${escapeHtml(user.discord_name)}" />`;
  const initial = escapeHtml((user.discord_name || 'U').slice(0, 1).toUpperCase());
  return `<div class="avatar-fallback">${initial}</div>`;
}

async function showAuthDialogIfNeeded() {
  const params = new URLSearchParams(location.search);
  const error = params.get('auth_error');
  if (!error) return;
  const key = location.search;
  if (state.lastAuthDialogKey === key) return;
  state.lastAuthDialogKey = key;
  const links = state.bootstrap.config.links;

  if (error === 'banned') {
    await dialog({
      icon: 'error',
      title: t('login.error.banned.title'),
      html: `${t('login.error.banned.reason')}: ${escapeHtml(params.get('reason') || '-')}<br />${t('login.error.banned.expiry')}: ${escapeHtml(params.get('expiry') || 'never')}`,
      confirmButtonText: t('common.confirm'),
    });
    return;
  }

  if (error === 'not_in_discord' || error === 'discord_join_failed') {
    const hasInvite = links.discord && links.discord !== '#';
    const result = await dialog({
      icon: 'warning',
      title: t(`login.error.${error}.title`),
      text: t(`login.error.${error}.body`),
      showDenyButton: hasInvite,
      showCancelButton: true,
      confirmButtonText: t('login.join'),
      denyButtonText: t('login.inviteFallback'),
      cancelButtonText: t('common.later'),
    });
    if (result.isConfirmed) location.href = '/auth/discord';
    if (result.isDenied && hasInvite) location.href = links.discord;
    return;
  }

  if (error === 'terms') {
    const result = await dialog({
      icon: 'info',
      title: t('login.error.terms.title'),
      text: t('login.error.terms.body'),
      showDenyButton: true,
      showCancelButton: true,
      confirmButtonText: t('login.retry'),
      denyButtonText: t('login.openTermsChannel'),
      cancelButtonText: t('common.later'),
    });
    if (result.isConfirmed) location.href = '/auth/discord';
    if (result.isDenied && links.discordTermsChannel && links.discordTermsChannel !== '#') location.href = links.discordTermsChannel;
    return;
  }

  const title = t(`login.error.${error}.title`);
  const body = t(`login.error.${error}.body`);
  await dialog({
    icon: 'error',
    title: title.includes('login.error') ? t('login.error.generic.title') : title,
    text: body.includes('login.error') ? t('login.error.generic.body') : body,
    confirmButtonText: t('common.confirm'),
  });
}

function renderLogin() {
  theme.cancelNavigation?.();
  theme.closeNavigation?.();
  unmountTheme();
  state.sidebarOpen = false;
  state.userDockOpen = false;
  state.languageMenuOpen = false;
  sidebarWasModal = false;
  sidebarReturnFocus = null;
  document.body.classList.remove('menu-open');
  delete root.dataset.shellKey;
  root.innerHTML = renderThemeView("renderLogin");
  mountTheme();
  showAuthDialogIfNeeded();
}

function resourceDefinitions(resources) {
  const used = resources.used;
  const total = resources.total;
  return [
    { key: 'cpu', icon: 'cpu', label: t('resources.cpuUsage'), used: used.cpu, total: total.cpu, value: number(used.cpu), unit: `/ ${number(total.cpu)}%`, color: 'blue' },
    { key: 'ram', icon: 'ram', label: t('resources.ram'), used: used.ram, total: total.ram, value: number(used.ram), unit: `/ ${formatMib(total.ram)}`, color: 'green' },
    { key: 'disk', icon: 'disk', label: t('resources.disk'), used: used.disk, total: total.disk, value: number(used.disk), unit: `/ ${formatMib(total.disk)}`, color: 'purple' },
    { key: 'port', icon: 'port', label: t('resources.port'), used: used.additional_port, total: total.additional_port, value: number(used.additional_port), unit: `/ ${number(total.additional_port)}`, color: 'cyan' },
    { key: 'backup', icon: 'backup', label: t('resources.backup'), used: used.backup, total: total.backup, value: number(used.backup), unit: `/ ${number(total.backup)}`, color: 'rose' },
    { key: 'database', icon: 'database', label: t('resources.databases'), used: used.databases, total: total.databases, value: number(used.databases), unit: `/ ${number(total.databases)}`, color: 'teal' },
    { key: 'server', icon: 'server', label: t('resources.serverCount'), used: used.server_count, total: total.max_server, value: number(used.server_count), unit: `/ ${number(total.max_server)}`, color: 'amber' },
  ];
}

function resourceCard(item, index = 0) {
  const ratio = percent(item.used, item.total);
  return `
    <article class="metric-card metric-${item.color} ${index < 3 ? 'metric-primary' : 'metric-secondary'}" style="--value:${ratio}; --delay:${index * 70}ms">
      <div class="metric-icon">${icon(item.icon)}</div>
      <div class="metric-content">
        <div class="metric-top">
          <span>${escapeHtml(item.label)}</span>
          <strong>${ratio}%</strong>
        </div>
        <div class="metric-value">
          <strong>${escapeHtml(item.value)}</strong>
          <span>${escapeHtml(item.unit)}</span>
        </div>
        <div class="meter" aria-hidden="true"><span style="width:${ratio}%"></span></div>
      </div>
    </article>
  `;
}

function resourceStrip(resources = state.bootstrap.resources) {
  if (!resources) return '';
  return `<section class="resource-strip dashboard-metrics">${resourceDefinitions(resources).map(resourceCard).join('')}</section>`;
}

function shellKey() {
  const user = state.bootstrap?.user || {};
  const config = state.bootstrap?.config || {};
  return JSON.stringify({
    admin: Number(user.admin || 0),
    avatar: user.avatar_url || '',
    banner: config.banner || '',
    coin: Number(user.coin || 0),
    discordName: user.discord_name || '',
    ico: config.ico || '',
    language: state.lang,
    languages: state.bootstrap?.languages?.map(({ code, name }) => [code, name]),
    name: config.name || '',
    panel: config.links?.panel || '',
    sidebarBanner: config.sidebar_banner || '',
  });
}

function syncShellState() {
  const sidebarElement = root.querySelector('.sidebar');
  const scrim = root.querySelector('.sidebar-scrim');
  const dockArea = root.querySelector('.sidebar-user-area');
  const dock = root.querySelector('.user-dock');
  const userToggle = root.querySelector('[data-user-toggle]');

  if (sidebarElement) sidebarElement.classList.toggle('open', state.sidebarOpen);
  if (scrim) scrim.classList.toggle('show', state.sidebarOpen);
  if (dockArea) dockArea.classList.toggle('expanded', state.userDockOpen);
  if (dock) dock.classList.toggle('expanded', state.userDockOpen);
  if (userToggle) userToggle.setAttribute('aria-expanded', state.userDockOpen ? 'true' : 'false');
  const dockActions = root.querySelector('.dock-actions');
  if (dockActions) dockActions.inert = !state.userDockOpen;
  const languagePopover = root.querySelector('.language-popover');
  if (languagePopover) languagePopover.inert = !state.languageMenuOpen;
  root.querySelector('.language-control')?.classList.toggle('open', state.languageMenuOpen);
  root.querySelector('[data-language-menu]')?.setAttribute('aria-expanded', String(state.languageMenuOpen));

  root.querySelectorAll('.sidebar-nav [data-nav]').forEach((item) => {
    const path = item.dataset.nav;
    const active =
      path === '/admin'
        ? location.pathname.startsWith('/admin')
        : path === '/dashboard'
          ? location.pathname === '/dashboard' || location.pathname.startsWith('/dashboard/')
          : location.pathname === path;
    item.classList.toggle('active', active);
    if (active) item.setAttribute('aria-current', 'page');
    else item.removeAttribute('aria-current');
  });
  root.querySelectorAll("[data-sidebar-toggle]").forEach(button => button.setAttribute("aria-expanded", String(state.sidebarOpen)));
  theme.syncNavigation?.();
  syncSidebarAccessibility();
}

let sidebarWasModal = false;
let sidebarReturnFocus = null;

function syncSidebarAccessibility() {
  const sidebarElement = root.querySelector('.sidebar');
  const content = root.querySelector('.app-content');
  const trigger = root.querySelector('[data-sidebar-toggle]');
  if (!sidebarElement || !content) return;
  const mobile = window.matchMedia('(max-width: 980px)').matches;
  const open = mobile && state.sidebarOpen;
  sidebarElement.inert = false;
  content.inert = open;
  const account = root.querySelector('.sidebar-user-area');
  if (account) account.inert = open;
  document.body.classList.toggle('menu-open', open);
  if (open) {
    sidebarElement.setAttribute('role', 'dialog');
    sidebarElement.setAttribute('aria-modal', 'true');
    if (!sidebarWasModal || !sidebarElement.contains(document.activeElement)) {
      if (!sidebarWasModal) sidebarReturnFocus = document.activeElement;
      (sidebarElement.querySelector('.orbit-selected') || sidebarElement).focus({ preventScroll: true });
    }
  } else {
    sidebarElement.removeAttribute('role');
    sidebarElement.removeAttribute('aria-modal');
    if (sidebarWasModal) {
      const target = sidebarReturnFocus?.isConnected ? sidebarReturnFocus : trigger;
      target?.focus({ preventScroll: true });
      sidebarReturnFocus = null;
    }
  }
  sidebarWasModal = open;
}

function handleKeydown(event) {
  const tab = event.target.closest('[data-admin-tab]');
  if (tab && ['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) {
    event.preventDefault();
    const tabs = [...tab.parentElement.querySelectorAll('[data-admin-tab]')];
    const direction = (event.key === 'ArrowLeft' ? -1 : 1) * (document.dir === 'rtl' ? -1 : 1);
    const target = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : (tabs.indexOf(tab) + direction + tabs.length) % tabs.length;
    selectAdminTab(tabs[target], true);
    return;
  }
  if (event.key === 'Escape') {
    const actions = event.target.closest('.admin-more[open]');
    if (actions) {
      actions.open = false;
      actions.querySelector('summary')?.focus();
      return;
    }
  }
  if (theme.onKeydown?.(event)) return;
  if (event.key === 'Escape') {
    const openPicker = root.querySelector('[data-egg-picker].open, [data-node-picker].open');
    closeEggPickers();
    if (openPicker) {
      openPicker.querySelector('[data-egg-picker-toggle], [data-node-picker-toggle]')?.focus();
      return;
    }
    if (state.languageMenuOpen) {
      state.languageMenuOpen = false;
      root.querySelector('.language-control.open')?.classList.remove('open');
      root.querySelector('[data-language-menu]')?.setAttribute('aria-expanded', 'false');
      const popover = root.querySelector('.language-popover');
      if (popover) popover.inert = true;
      root.querySelector('[data-language-menu]')?.focus();
    } else if (state.userDockOpen) {
      state.userDockOpen = false;
      syncShellState();
      root.querySelector('[data-user-toggle]')?.focus({ preventScroll: true });
    } else if (state.sidebarOpen) {
      state.sidebarOpen = false;
      syncShellState();
      const selector = window.matchMedia('(max-width: 980px)').matches ? '.mobile-topbar [data-sidebar-toggle]' : '.sidebar [data-sidebar-toggle]';
      root.querySelector(selector)?.focus({ preventScroll: true });
    }
  }
  if (event.key !== 'Tab' || !sidebarWasModal) return;
  const sidebarElement = root.querySelector('.sidebar');
  if (!sidebarElement) return;
  const focusable = [...sidebarElement.querySelectorAll('a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), [tabindex="0"]')].filter((node) => !node.closest('[inert]') && node.tabIndex >= 0 && node.getClientRects().length && getComputedStyle(node).visibility !== 'hidden');
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (!first) { event.preventDefault(); sidebarElement.focus(); }
  else if (event.shiftKey && (document.activeElement === first || document.activeElement === sidebarElement)) { event.preventDefault(); last.focus(); }
  else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
}

function setShellContent(content, showResources) {
  if (theme.renderPage) content = renderThemeView('renderPage', location.pathname, content);
  const key = shellKey();
  const main = root.querySelector('.app-shell .main');
  const currentEdit = currentAdminEditForm();
  const originalPath = currentEdit?.dataset.path;
  const draft = currentEdit && originalPath === location.pathname + location.search ? adminFormEdits(currentEdit) : null;

  if (!main || root.dataset.shellKey !== key) {
    unmountTheme();
    root.innerHTML = renderThemeView('renderShell', content, showResources);
    root.dataset.shellKey = key;
  } else {
    unmountTheme(main);
    main.innerHTML = `${showResources ? resourceStrip() : ''}${content}`;
  }

  syncShellState();
  const page = root.querySelector('.main');
  const isAdminConsole = /^\/admin(?:\/|$)/.test(location.pathname);
  if (page) {
    page.classList.toggle('admin-console', isAdminConsole);
    if (isAdminConsole) page.dataset.adminPath = location.pathname;
    else delete page.dataset.adminPath;
  }
  if (location.pathname !== '/admin/settings/panel/nodes') adminNodeDrafts.clear();
  const nextEdit = currentAdminEditForm();
  if (draft && nextEdit?.dataset.path === originalPath) {
    for (const [name, value] of Object.entries(draft)) {
      const field = nextEdit.elements.namedItem(name);
      field.value = value;
      syncColorInput(field);
    }
    if (nextEdit.id === 'admin-user-resources-form') syncAdminResourceForm(nextEdit);
  }
  if (nextEdit?.id === 'admin-dashboard-settings-form') syncAdminDashboardForm(nextEdit);
  const activeCollections = new Set([...root.querySelectorAll('[data-admin-collection]')].map(el => el.dataset.adminCollection));
  for (const id of adminCollections.keys()) {
    if (!activeCollections.has(id)) adminCollections.delete(id);
  }
  mountTheme(page);
}

function pageHead(title, subtitle, actions = '', context = t(location.pathname.startsWith('/admin') ? 'community.adminSpace' : 'community.yourSpace')) {
  return `
    <header class="page-head">
      <div>
        <span class="page-context">${context}</span>
        <h1 class="page-title">${escapeHtml(title)}</h1>
        <p class="page-subtitle">${escapeHtml(subtitle)}</p>
      </div>
      ${actions}
    </header>
  `;
}

function serverCard(server) {
  const suspended = Number(server.suspended) === 1 || server.status === 'suspended';
  const pendingClaim = server.status === 'pending_claim';
  return `
    <article class="server-card">
      <div class="server-card-header">
        <div>
          <h3>${escapeHtml(server.name)}</h3>
          <div class="muted">${escapeHtml(server.identifier || server.uuid || '-')}</div>
        </div>
        <span class="tag">${escapeHtml(localizedStatusInfo(server.status_info || {}, server.status).label)}</span>
      </div>
      <div class="server-specs">
        <div class="spec"><span>${t('resources.cpu')}</span><strong>${server.cpu}%</strong></div>
        <div class="spec"><span>${t('resources.ram')}</span><strong>${formatMib(server.ram)}</strong></div>
        <div class="spec"><span>${t('resources.disk')}</span><strong>${formatMib(server.disk)}</strong></div>
        <div class="spec"><span>${t('manage.serverType')}</span><strong>${escapeHtml(server.egg_name || server.egg_id || '-')}</strong></div>
      </div>
      <div class="actions">
        ${
          pendingClaim
            ? `<button type="button" class="primary" data-server-action="inherit" data-server-id="${server.id}">${icon('check')} ${t('dashboard.inherit')}</button>`
            : `
              <button type="button" data-server-action="${suspended ? 'unsuspend' : 'suspend'}" data-server-id="${server.id}">
                ${suspended ? t('manage.unsuspend') : t('manage.suspend')}
              </button>
              <button type="button" data-server-action="reinstall" data-server-id="${server.id}">${t('manage.reinstall')}</button>
              <button type="button" class="danger" data-server-action="delete" data-server-id="${server.id}">${t('manage.delete')}</button>
            `
        }
      </div>
    </article>
  `;
}

function serverStatusBlock(server) {
  const status = localizedStatusInfo(server.status_info || {}, server.status || 'normal');
  return `<div class="server-status-stack"><span class="status-badge ${escapeHtml(status.key)}">${escapeHtml(status.label)}</span>${status.detailHtml}</div>`;
}

function dashboardServerTable(servers) {
  if (!servers.length) {
    return friendlyEmpty(t('dashboard.emptyTitle'), t('dashboard.noServers'), `<button type="button" class="primary" data-nav="/servers/create">${icon('plus')}${t('dashboard.firstServer')}</button>`);
  }
  const activeServers = servers.filter((server) => server.status !== 'pending_claim');
  const pendingServers = servers.filter((server) => server.status === 'pending_claim');
  const activeRows = activeServers
    .map(
      (server) => `
        <tr>
          <td>
            <div class="server-name-cell">
              <span class="table-server-icon">${icon('server')}</span>
              <div>
                <strong>${escapeHtml(server.name)}</strong>
                <small>${escapeHtml(server.egg_name || t('dashboard.unknownEgg'))}</small>
              </div>
            </div>
          </td>
          <td><strong class="table-blue">${server.cpu}%</strong></td>
          <td><strong class="table-green">${formatMib(server.ram)}</strong></td>
          <td><strong class="table-amber">${formatMib(server.disk)}</strong></td>
          <td>${serverStatusBlock(server)}</td>
          <td>
            <div class="table-actions">
              <button type="button" class="table-icon-button" data-nav="/dashboard/servers/${encodeURIComponent(server.identifier || server.uuid || server.id)}" title="${t('dashboard.manageServer')}">${icon('settings')}</button>
            </div>
          </td>
        </tr>
      `
    )
    .join('');
  const pendingRows = pendingServers
    .map(
      (server) => `
        <tr>
          <td>
            <div class="server-name-cell">
              <span class="table-server-icon">${icon('server')}</span>
              <div>
                <strong>${escapeHtml(server.name)}</strong>
                <small>${escapeHtml(server.identifier || server.uuid || t('dashboard.pendingClaim'))}</small>
              </div>
            </div>
          </td>
          <td><strong class="table-blue">${server.cpu}%</strong></td>
          <td><strong class="table-green">${formatMib(server.ram)}</strong></td>
          <td><strong class="table-amber">${formatMib(server.disk)}</strong></td>
          <td>
            <div class="table-actions">
              <button type="button" class="primary" data-server-action="inherit" data-server-id="${server.id}">${icon('check')} ${t('dashboard.inherit')}</button>
            </div>
          </td>
        </tr>
      `
    )
    .join('');
  const activeTable = activeServers.length
    ? `
      <div class="server-table-wrap">
        <table class="server-table">
          <thead>
            <tr>
              <th>${t('dashboard.serverName')}</th>
              <th>${t('resources.cpu')}</th>
              <th>${t('resources.ram')}</th>
              <th>${t('resources.disk')}</th>
              <th>${t('common.status')}</th>
              <th>${t('common.actions')}</th>
            </tr>
          </thead>
          <tbody>${activeRows}</tbody>
        </table>
      </div>
    `
    : '';
  const pendingTable = pendingServers.length
    ? `
      <section class="pending-claim-section">
        <h3>${t('dashboard.pendingClaimServers')}</h3>
        <div class="server-table-wrap">
          <table class="server-table pending-claim-table">
            <thead>
              <tr>
                <th>${t('dashboard.serverName')}</th>
                <th>${t('resources.cpu')}</th>
                <th>${t('resources.ram')}</th>
                <th>${t('resources.disk')}</th>
                <th>${t('common.actions')}</th>
              </tr>
            </thead>
            <tbody>${pendingRows}</tbody>
          </table>
        </div>
      </section>
    `
    : '';
  const mobileCard = (server, pending = false) => `
    <article class="mobile-server-card">
      <div class="mobile-server-header"><span class="table-server-icon">${icon('server')}</span><div><h3>${escapeHtml(server.name)}</h3><p>${escapeHtml(server.egg_name || t('dashboard.unknownEgg'))}</p></div></div>
      ${pending ? `<span class="tag">${t('dashboard.pendingClaim')}</span>` : serverStatusBlock(server)}
      <dl class="mobile-server-resources"><div><dt>${t('resources.cpu')}</dt><dd>${number(server.cpu)}%</dd></div><div><dt>${t('resources.ram')}</dt><dd>${formatMib(server.ram)}</dd></div><div><dt>${t('resources.disk')}</dt><dd>${formatMib(server.disk)}</dd></div></dl>
      ${pending
        ? `<button type="button" class="primary" data-server-action="inherit" data-server-id="${escapeHtml(server.id)}">${icon('check')}${t('dashboard.inherit')}</button>`
        : `<button type="button" class="ghost" data-nav="/dashboard/servers/${encodeURIComponent(server.identifier || server.uuid || server.id)}">${icon('settings')}${t('dashboard.manageServer')}${icon('arrowRight')}</button>`}
    </article>`;
  return `<div class="dashboard-server-desktop">${activeTable}${pendingTable}</div><div class="dashboard-server-mobile">${activeServers.map((server) => mobileCard(server)).join('')}${pendingServers.length ? `<h3 class="mobile-pending-title">${t('dashboard.pendingClaimServers')}</h3>${pendingServers.map((server) => mobileCard(server, true)).join('')}` : ''}</div>`;
}

const feedbackIcons = { empty: 'inbox', search: 'search', error: 'alert', offline: 'offline', locked: 'lock' };

function feedbackKind(error) {
  return error?.kind === 'network' ? 'offline' : 'error';
}

// Member feedback uses the theme's illustration for each kind; themes without one get a tinted icon badge.
function feedbackArt(kind = 'empty') {
  const art = theme.feedbackArt?.(kind) || (kind === 'empty' ? theme.emptyArt?.() : '');
  return `<span class="feedback-visual" aria-hidden="true">${art || `<span class="feedback-badge">${icon(feedbackIcons[kind] || 'inbox')}</span>`}</span>`;
}

function friendlyEmpty(title, detail, action = '', { kind = 'empty', className = '' } = {}) {
  const classes = ['friendly-empty', `feedback-${kind}`, className].filter(Boolean).join(' ');
  const role = kind === 'error' || kind === 'offline' ? ' role="alert"' : '';
  return `<div class="${classes}"${role}>${feedbackArt(kind)}${title ? `<strong>${escapeHtml(title)}</strong>` : ''}${detail ? `<p>${escapeHtml(detail)}</p>` : ''}${action}</div>`;
}

// Admin feedback stays compact: a status-toned icon, the message and any retry beside it.
function adminFeedback(kind, message, { title = '', action = '', className = '' } = {}) {
  const classes = ['admin-table-empty', 'admin-feedback', `admin-feedback-${kind}`, className].filter(Boolean).join(' ');
  const role = kind === 'error' || kind === 'offline' ? ' role="alert"' : '';
  return `<div class="${classes}"${role}>
    <span class="admin-feedback-icon" aria-hidden="true">${icon(feedbackIcons[kind] || 'inbox')}</span>
    <span class="admin-feedback-copy">${title ? `<strong>${escapeHtml(title)}</strong>` : ''}<span>${escapeHtml(message)}</span></span>${action}
  </div>`;
}

function pageRetryButton(zone = 'member') {
  return zone === 'admin'
    ? `<button type="button" data-page-retry>${icon('refresh')}${t('admin.plugins.retry')}</button>`
    : `<button type="button" class="ghost" data-page-retry>${icon('refresh')}${t('dashboard.retry')}</button>`;
}

// Member areas get the theme's illustrated loader; admin work keeps a compact progress line with row placeholders.
function loadingState(zone = 'member', { title = t('common.loading'), hint = '', className = '' } = {}) {
  const classes = ['loading-state', `loading-${zone}`, className].filter(Boolean).join(' ');
  const copy = `<span class="loading-copy"><strong>${escapeHtml(title)}</strong>${hint ? `<small>${escapeHtml(hint)}</small>` : ''}</span>`;
  if (zone === 'admin') {
    return `<div class="${classes}" role="status" aria-live="polite">
      <span class="loading-progress" aria-hidden="true"></span>
      <span class="loading-heading"><span class="loading-spinner" aria-hidden="true"></span>${copy}</span>
      <span class="loading-skeleton" aria-hidden="true"><i></i><i></i><i></i></span>
    </div>`;
  }
  const art = theme.loadingArt?.() || '<span class="loading-dots"><i></i><i></i><i></i></span>';
  return `<div class="${classes}" role="status" aria-live="polite">
    <span class="loading-visual" aria-hidden="true">${art}</span>${copy}
  </div>`;
}

// Fade freshly loaded admin content in where the loader stood; member pages already rise in with their own panels.
function revealLoadedContent() {
  const page = root.querySelector('.main');
  if (!page) return;
  page.classList.remove('content-arrive');
  void page.offsetWidth;
  page.classList.add('content-arrive');
  clearTimeout(revealLoadedContent.timer);
  revealLoadedContent.timer = setTimeout(() => page.classList.remove('content-arrive'), 420);
}

function dashboardServerLoading() {
  return loadingState('member', {
    title: t('dashboard.loadingServers'),
    hint: t('dashboard.loadingServersHint'),
    className: 'dashboard-server-loading',
  });
}

function dashboardServerLoadError(message, kind = 'error') {
  return friendlyEmpty(t('dashboard.loadErrorTitle'), message, `<button type="button" class="ghost" data-dashboard-retry>${icon('refresh')}${t('dashboard.retry')}</button>`, { kind });
}

async function hydrateDashboardServers(renderId) {
  const host = root.querySelector('[data-dashboard-servers]');
  if (!host) return;
  host.innerHTML = dashboardServerLoading();
  try {
    const serverData = await api('/api/servers');
    if (renderId !== state.renderId || location.pathname !== '/dashboard') return;
    const nextHost = root.querySelector('[data-dashboard-servers]');
    if (nextHost) {
      unmountTheme(nextHost);
      nextHost.innerHTML = dashboardServerTable(serverData.servers || []);
      mountTheme(nextHost);
    }
  } catch (error) {
    if (renderId !== state.renderId || location.pathname !== '/dashboard') return;
    const nextHost = root.querySelector('[data-dashboard-servers]');
    if (nextHost) {
      unmountTheme(nextHost);
      nextHost.innerHTML = dashboardServerLoadError(error.message || t('dashboard.loadErrorHint'), feedbackKind(error));
      mountTheme(nextHost);
    }
  }
}

async function dashboardPage() {
  const { resources } = await api("/api/resources");
  state.bootstrap.resources = resources;
  return renderThemeView("renderDashboard", resources, dashboardPluginCards());
}

async function createPage() {
  const [resourceData, catalog] = await Promise.all([api('/api/resources'), api('/api/catalog')]);
  state.bootstrap.resources = resourceData.resources;
  state.bootstrap.resourcePrices = resourceData.prices || state.bootstrap.resourcePrices || [];
  state.catalog = catalog;
  const firstEgg = catalog.eggs[0] || { min_cpu: 0, min_ram: 0, min_disk: 0 };
  const minimums = {
    cpu: minimumServerResource(firstEgg.min_cpu),
    ram: minimumServerResource(firstEgg.min_ram),
    disk: minimumServerResource(firstEgg.min_disk),
  };
  const canCreate = catalog.eggs.length > 0 && catalog.nodes.length > 0;
  const eggPicker = eggPickerHtml(catalog.eggs);
  const nodePicker = nodePickerHtml(catalog.nodes);
  return `
    ${pageHead(t('create.title'), t('create.subtitle'))}
    <section class="panel create-form-panel">
      <form id="create-server-form" class="form-grid create-flow-form" novalidate>
        <div class="full form-section-heading"><span class="form-step">01</span><div><h2>${t('create.identityTitle')}</h2><p>${t('create.identityHint')}</p></div></div>
        <label class="full">${t('create.name')}<input name="name" required minlength="3" maxlength="48" placeholder="Survival-01" /></label>
        <div class="full form-section-heading"><span class="form-step">02</span><div><h2>${t('create.environmentTitle')}</h2><p>${t('create.environmentHint')}</p></div></div>
        <label class="full create-picker-field">${t('create.type')}${eggPicker}</label>
        <label class="full create-picker-field">${t('create.node')}${nodePicker}</label>
        <div class="full form-section-heading"><span class="form-step">03</span><div><h2>${t('create.resourcesTitle')}</h2><p>${t('create.resourcesHint')}</p></div></div>
        <label>${t('create.cpu')}<input name="cpu" type="number" min="${minimums.cpu}" value="${minimums.cpu}" /></label>
        <label>${t('create.memory')}<input name="ram" type="number" min="${minimums.ram}" value="${minimums.ram}" /></label>
        <label>${t('create.disk')}<input name="disk" type="number" min="${minimums.disk}" value="${minimums.disk}" /></label>
        <label>${t('create.extraPorts')}<input name="additional_port" type="number" min="0" value="0" /></label>
        <label>${t('create.backups')}<input name="backup" type="number" min="0" value="0" /></label>
        <label>${t('resources.databases')}<input name="databases" type="number" min="0" value="0" /></label>
        <div class="full create-cost-summary" data-create-server-cost>
          ${createServerCostHtml(localCreateServerQuote(null, { ...minimums, additional_port: 0, backup: 0, databases: 0 }), state.bootstrap.user?.coin || 0, canCreate)}
        </div>
      </form>
    </section>
  `;
}

function groupedEggs(eggs) {
  const groups = new Map();
  for (const egg of eggs) {
    const nest = egg.egg_nests || t('create.uncategorized');
    if (!groups.has(nest)) groups.set(nest, []);
    groups.get(nest).push(egg);
  }
  return [...groups.entries()];
}

function eggPickerHtml(eggs, selectedEggId = null) {
  const selectedEgg = eggs.find((egg) => String(egg.egg_id) === String(selectedEggId)) || eggs[0];
  if (!selectedEgg) {
    return `
      <div class="egg-picker disabled" data-egg-picker>
        <input type="hidden" name="egg_id" value="" data-egg-input />
        <button class="create-picker-trigger" type="button" disabled>${escapeHtml(t('create.noEggs'))}</button>
      </div>
    `;
  }

  const groups = groupedEggs(eggs)
    .map(([nest, group]) => {
      const options = group
        .map(
          (egg) => `
            <button class="create-picker-option ${String(egg.egg_id) === String(selectedEgg.egg_id) ? 'active' : ''}" type="button" data-egg-option="${egg.egg_id}">
              ${escapeHtml(egg.egg_name)}
            </button>
          `
        )
        .join('');
      return `
        <div class="create-picker-group">
          <div class="create-picker-group-title">${escapeHtml(nest)}</div>
          ${options}
        </div>
      `;
    })
    .join('');

  return `
    <div class="egg-picker" data-egg-picker>
      <input type="hidden" name="egg_id" value="${selectedEgg.egg_id}" data-egg-input />
      <button class="create-picker-trigger" type="button" data-egg-picker-toggle aria-expanded="false">
        <span data-egg-picker-label>${escapeHtml(selectedEgg.egg_name)}</span>
        ${icon('chevron')}
      </button>
      <div class="create-picker-menu" role="listbox">
        ${groups}
      </div>
    </div>
  `;
}

function nodePickerHtml(nodes) {
  const firstNode = nodes[0];
  if (!firstNode) {
    return `
      <div class="node-picker disabled" data-node-picker>
        <input type="hidden" name="node_id" value="" data-node-input />
        <button class="create-picker-trigger" type="button" disabled>${escapeHtml(t('create.noNodes'))}</button>
      </div>
    `;
  }

  const options = nodes
    .map((node) => {
      const name = node.display_name || node.name || t('common.nodeId', { id: node.ptero_node_id });
      return `
        <button class="create-picker-option ${node.ptero_node_id === firstNode.ptero_node_id ? 'active' : ''}" type="button" data-node-option="${node.ptero_node_id}">
          ${escapeHtml(name)}
        </button>
      `;
    })
    .join('');

  return `
    <div class="node-picker" data-node-picker>
      <input type="hidden" name="node_id" value="${firstNode.ptero_node_id}" data-node-input />
      <button class="create-picker-trigger" type="button" data-node-picker-toggle aria-expanded="false">
        <span data-node-picker-label>${escapeHtml(firstNode.display_name || firstNode.name || t('common.nodeId', { id: firstNode.ptero_node_id }))}</span>
        ${icon('chevron')}
      </button>
      <div class="create-picker-menu" role="listbox">
        <div class="create-picker-group">
          ${options}
        </div>
      </div>
    </div>
  `;
}

function minimumServerResource(value) {
  return Math.max(Number(value) || 0, 1);
}

function closeEggPickers(except = null) {
  document.querySelectorAll('[data-egg-picker].open, [data-node-picker].open').forEach((picker) => {
    if (picker === except) return;
    picker.classList.remove('open');
    picker.querySelector('[data-egg-picker-toggle], [data-node-picker-toggle]')?.setAttribute('aria-expanded', 'false');
  });
}

function applyEggMinimums(eggId) {
  if (!state.catalog) return;
  const egg = state.catalog.eggs.find((item) => String(item.egg_id) === String(eggId));
  if (!egg) return;
  const form = document.getElementById('create-server-form');
  if (!form) return;
  for (const [name, value] of [
    ['cpu', minimumServerResource(egg.min_cpu)],
    ['ram', minimumServerResource(egg.min_ram)],
    ['disk', minimumServerResource(egg.min_disk)],
  ]) {
    const input = form.elements[name];
    if (!input) continue;
    input.min = value;
    if (Number(input.value) < Number(value)) input.value = value;
  }
}

function resourcePurchaseItems() {
  return [
    { resource: 'cpu', icon: 'cpu', label: t('upgrade.resource.cpu'), priceLabel: t('upgrade.price.cpu') },
    { resource: 'ram', icon: 'ram', label: t('upgrade.resource.ram'), priceLabel: t('upgrade.price.ram') },
    { resource: 'disk', icon: 'disk', label: t('upgrade.resource.disk'), priceLabel: t('upgrade.price.disk') },
    { resource: 'max_server', icon: 'server', label: t('upgrade.resource.max_server'), priceLabel: t('upgrade.price.max_server') },
    { resource: 'additional_port', icon: 'port', label: t('upgrade.resource.additional_port'), priceLabel: t('upgrade.price.additional_port') },
    { resource: 'backup', icon: 'backup', label: t('upgrade.resource.backup'), priceLabel: t('upgrade.price.backup') },
    { resource: 'databases', icon: 'database', label: t('upgrade.resource.databases'), priceLabel: t('upgrade.price.databases') },
  ];
}

function resourcePriceMap() {
  return Object.fromEntries((state.bootstrap.resourcePrices || []).map((item) => [item.resource, item]));
}

function resourcePurchasePayload(form = document.getElementById('resource-upgrade-form')) {
  const resources = {};
  if (!form) return resources;
  form.querySelectorAll('[data-resource-purchase]').forEach((input) => {
    const value = Math.max(Math.trunc(Number(input.value) || 0), 0);
    resources[input.name] = value;
    if (String(input.value) !== String(value)) input.value = String(value);
  });
  return resources;
}

function localResourceQuote(resources) {
  const prices = resourcePriceMap();
  const labels = Object.fromEntries(resourcePurchaseItems().map((item) => [item.resource, item.label.replace(/ \(.+\)$/, '')]));
  const items = Object.entries(resources || {})
    .map(([resource, amount]) => {
      const value = Math.max(Math.trunc(Number(amount) || 0), 0);
      if (!value) return null;
      const price = prices[resource] || {};
      const unitAmount = Math.max(Number(price.unit_amount || 1), 1);
      return {
        resource,
        label: labels[resource] || resource,
        amount: value,
        price: Math.max(Math.ceil((Number(price.price || 0) * value) / unitAmount), 0),
      };
    })
    .filter(Boolean);
  return {
    items,
    total_price: items.reduce((sum, item) => sum + item.price, 0),
  };
}

const CREATE_SERVER_PRICE_RESOURCES = ['cpu', 'ram', 'disk', 'additional_port', 'backup', 'databases'];

function localCreateServerQuote(form = document.getElementById('create-server-form'), fallback = {}) {
  const prices = resourcePriceMap();
  const labels = Object.fromEntries(resourcePurchaseItems().map((item) => [item.resource, item.label.replace(/ \(.+\)$/, '')]));
  const percent = Math.min(Math.max(Math.trunc(Number(state.bootstrap.config?.server_create_price_percent || 0)), 0), 100);
  const valueFor = (name) => Math.max(Math.trunc(Number(form?.elements?.[name]?.value ?? fallback[name] ?? 0) || 0), 0);
  const resources = {
    cpu: valueFor('cpu'),
    ram: valueFor('ram'),
    disk: valueFor('disk'),
    additional_port: valueFor('additional_port'),
    backup: valueFor('backup'),
    databases: valueFor('databases'),
  };
  const items = CREATE_SERVER_PRICE_RESOURCES.map((resource) => {
    const amount = resources[resource];
    const price = prices[resource] || {};
    const unitAmount = Math.max(Number(price.unit_amount || 1), 1);
    if (!amount) return null;
    return {
      resource,
      label: labels[resource] || resource,
      amount,
      price: Math.max(Math.ceil((Number(price.price || 0) * amount) / unitAmount), 0),
    };
  }).filter(Boolean);
  const subtotal = items.reduce((sum, item) => sum + item.price, 0);
  return {
    percent,
    items,
    subtotal_price: subtotal,
    total_price: Math.max(Math.ceil((subtotal * percent) / 100), 0),
  };
}

function createServerCostHtml(quote, coin, canCreate = true) {
  const total = Number(quote.total_price || 0);
  const enough = Number(coin || 0) >= total;
  return `
    <div class="create-cost-heading">
      ${icon('coin')}
      <strong>${t('create.createFee')}</strong>
    </div>
    <div class="create-cost-actions">
      <div class="resource-summary-totals">
        <div class="resource-total-line">
          <span>${t('upgrade.needCoins')}</span>
          <strong class="${!enough && total > 0 ? 'danger-text' : ''}">${icon('coin')} ${number(total)}</strong>
        </div>
        <div class="resource-balance-line">
          <span>${t('upgrade.balance')}</span>
          <strong>${icon('coin')} ${number(coin || 0)}</strong>
        </div>
      </div>
      <button class="primary" type="submit" ${canCreate ? '' : 'disabled'}>${icon('check')} ${t('create.submit')}</button>
    </div>
  `;
}

// Avoid replacing a focused action on blur when the input event already rendered the same quote.
function updateSummaryMarkup(host, html) {
  const template = document.createElement('template');
  template.innerHTML = html;
  if (host.innerHTML !== template.innerHTML) host.replaceChildren(template.content);
}

function updateCreateServerCost() {
  const host = document.querySelector('[data-create-server-cost]');
  if (!host) return;
  const form = host.closest('form');
  const canCreate = Boolean(form?.elements?.egg_id?.value && form?.elements?.node_id?.value);
  updateSummaryMarkup(host, createServerCostHtml(localCreateServerQuote(), state.bootstrap.user?.coin || 0, canCreate));
}

function resourceSubtotalHtml(quote, coin) {
  const items = quote.items || [];
  const total = Number(quote.total_price || 0);
  const enough = Number(coin || 0) >= total;
  const rows = items.length
    ? items
        .map((item) => `<li><span>${escapeHtml(item.label)} +${number(item.amount)}</span><strong>${icon('coin')} ${number(item.price)}</strong></li>`)
        .join('')
    : `<li class="muted">${t('upgrade.noneSelected')}</li>`;
  return `
    <div class="resource-summary-main">
      <span class="eyebrow">${t('upgrade.summary')}</span>
      <ul class="resource-summary-list">${rows}</ul>
    </div>
    <div class="resource-summary-totals">
      <div class="resource-total-line">
        <span>${t('upgrade.needCoins')}</span>
        <strong class="${!enough && total > 0 ? 'danger-text' : ''}">${icon('coin')} ${number(total)}</strong>
      </div>
      <div class="resource-balance-line">
        <span>${t('upgrade.balance')}</span>
        <strong>${icon('coin')} ${number(coin || 0)}</strong>
      </div>
    </div>
    <button type="button" class="primary" data-resource-buy ${total > 0 ? '' : 'disabled'}>${icon('check')} ${t('upgrade.buyResources')}</button>
  `;
}

function updateResourceSubtotal() {
  const host = document.querySelector('[data-resource-subtotal]');
  if (!host) return;
  const quote = localResourceQuote(resourcePurchasePayload());
  updateSummaryMarkup(host, resourceSubtotalHtml(quote, state.bootstrap.user?.coin || 0));
}

function resourceQuoteRows(quote) {
  const itemLabels = Object.fromEntries(resourcePurchaseItems().map((item) => [item.resource, item.label]));
  return (quote.items || [])
    .map((item) => {
      const label = itemLabels[item.resource] || resourceLabel(item.resource);
      const unitLabel = ['cpu', 'ram', 'disk'].includes(item.resource) ? item.unit_label || '' : '';
      return `
        <li>
          <span>${escapeHtml(label)} +${number(item.amount)}${unitLabel ? ` ${escapeHtml(unitLabel)}` : ''}</span>
          <strong>${icon('coin')} ${number(item.price)}</strong>
        </li>
      `;
    })
    .join('');
}

async function buyResources() {
  const resources = resourcePurchasePayload();
  const quoteData = await api('/api/resources/upgrade/quote', {
    method: 'POST',
    body: JSON.stringify({ resources }),
  });
  const quote = quoteData.quote;
  const rows = resourceQuoteRows(quote);
  const result = await dialog({
    icon: 'question',
    title: t('upgrade.confirmTitle'),
    html: `
      <div class="resource-confirm-box">
        <ul class="resource-summary-list">${rows}</ul>
        <div class="resource-total-line">
          <span>${t('upgrade.confirmSpend')}</span>
          <strong>${icon('coin')} ${number(quote.total_price)}</strong>
        </div>
      </div>
    `,
    showCancelButton: true,
    confirmButtonText: t('upgrade.confirmBuy'),
  });
  if (!result.isConfirmed) return;
  const data = await api('/api/resources/upgrade', {
    method: 'POST',
    body: JSON.stringify({ resources }),
  });
  state.bootstrap.user = data.user;
  state.bootstrap.resources = data.resources;
  notify(t('upgrade.success'));
  render();
}

async function resourcesPage() {
  const resourceData = await api('/api/resources');
  state.bootstrap.resources = resourceData.resources;
  state.bootstrap.resourcePrices = resourceData.prices || state.bootstrap.resourcePrices || [];
  const user = state.bootstrap.user;
  const priceMap = Object.fromEntries((state.bootstrap.resourcePrices || []).map((item) => [item.resource, item]));
  const rows = resourcePurchaseItems()
    .map((item) => {
      const price = priceMap[item.resource] || {};
      const unitPrice = number(price.price || 0);
      return `
        <label class="resource-buy-card">
          <span class="resource-buy-icon">${icon(item.icon)}</span>
          <span class="resource-buy-main">
            <span class="resource-buy-title">${escapeHtml(item.label)}</span>
            <span class="resource-buy-price">${escapeHtml(item.priceLabel)} ${icon('coin')} <strong>${unitPrice}</strong></span>
          </span>
          <span class="resource-buy-input">
            <input data-resource-purchase name="${escapeHtml(item.resource)}" type="number" inputmode="numeric" min="0" step="1" value="0" aria-label="${escapeHtml(t('upgrade.amountAria', { resource: item.label }))}" />
          </span>
        </label>
      `;
    })
    .join('');
  return `
    ${pageHead(t('upgrade.title'), t('upgrade.subtitle'), `<span class="tag">${t('common.coin')} ${number(user.coin)}</span>`)}
    <section class="panel resource-shop">
      <form id="resource-upgrade-form" class="resource-buy-grid">
        ${rows}
      </form>
      <aside class="resource-subtotal" data-resource-subtotal>
        ${resourceSubtotalHtml({ items: [], total_price: 0 }, user.coin)}
      </aside>
    </section>
  `;
}

async function redeemPage() {
  const logs = await api("/api/logs");
  return renderThemeView("renderRedeem", logs);
}

async function managePage() {
  const serverData = await api('/api/servers');
  const html = serverData.servers.length
    ? `<div class="server-list">${serverData.servers.map(serverCard).join('')}</div>`
    : `<div class="empty">${t('dashboard.noServers')}</div>`;
  return `
    ${pageHead(t('manage.title'), t('manage.subtitle'))}
    ${html}
  `;
}

function serverEggSelect(eggs, currentEggId) {
  return eggPickerHtml(eggs, currentEggId);
}

function serverDetailInput(label, name, value) {
  return `
    <label class="server-detail-field">
      <span>${escapeHtml(label)}</span>
      <div class="server-detail-input">
        <input name="${escapeHtml(name)}" type="number" min="${['cpu', 'ram', 'disk'].includes(name) ? '1' : '0'}" value="${escapeHtml(value)}" />
      </div>
    </label>
  `;
}

async function serverDetailPage(path) {
  const uid = decodeURIComponent(path.split('/').pop() || '');
  const [detail, catalog] = await Promise.all([api(`/api/servers/${encodeURIComponent(uid)}`), api('/api/catalog')]);
  const server = detail.server;
  const panelButton = server.panel_url
    ? `<a class="button" href="${escapeHtml(server.panel_url)}" target="_blank" rel="noopener">${icon('external')} ${t('dashboard.openPanel')}</a>`
    : `<button type="button" disabled>${icon('external')} ${t('dashboard.openPanel')}</button>`;
  return `
    ${pageHead(t('manage.detailTitle'), t('manage.detailSubtitle'), `<button class="button ghost" type="button" data-nav="/dashboard">${t('manage.back')}</button>`)}
    <section class="dashboard-panel server-detail-panel" data-server-detail data-server-uid="${escapeHtml(server.identifier || uid)}" data-current-egg-id="${escapeHtml(server.egg_id || '')}">
      <header class="server-detail-hero">
        <div>
          <h2>${escapeHtml(server.name)} <span>${escapeHtml(server.identifier || server.uuid || '-')}</span></h2>
        </div>
        <div class="server-detail-meta">
          <span>${icon('server')} ${escapeHtml(server.node_name || '-')}</span>
          ${serverStatusBlock(server)}
        </div>
      </header>

      <div class="server-detail-grid">
        <label class="server-detail-field span-2">
          <span>${t('manage.serverName')}</span>
          <div class="server-detail-inline">
            <input name="name" value="${escapeHtml(server.name)}" />
            <button type="button" class="primary" data-server-detail-save="name">${icon('check')} ${t('manage.change')}</button>
          </div>
        </label>

        <label class="server-detail-field span-2">
          <span>${t('manage.serverType')}</span>
          <div class="server-detail-inline">
            ${serverEggSelect(catalog.eggs, server.egg_id)}
            <button type="button" class="primary" data-server-detail-save="egg">${icon('check')} ${t('manage.change')}</button>
          </div>
        </label>

        ${serverDetailInput(t('upgrade.resource.cpu'), 'cpu', server.cpu)}
        ${serverDetailInput(t('upgrade.resource.ram'), 'ram', server.ram)}
        ${serverDetailInput(t('upgrade.resource.disk'), 'disk', server.disk)}
        ${serverDetailInput(t('upgrade.resource.additional_port'), 'additional_port', server.additional_port)}
        ${serverDetailInput(t('upgrade.resource.backup'), 'backup', server.backup)}
        ${serverDetailInput(t('upgrade.resource.databases'), 'databases', server.databases)}
      </div>

      <div class="server-detail-actions">
        <button type="button" class="primary" data-server-detail-save="resources">${icon('refresh')} ${t('manage.changeResources')}</button>
        ${panelButton}
        <button type="button" class="danger" data-server-action="delete" data-server-id="${server.id}" data-after-delete="/dashboard">${icon('trash')} ${t('manage.deleteServer')}</button>
      </div>
    </section>
  `;
}

function currentFilters() {
  return Object.fromEntries(new URLSearchParams(location.search).entries());
}

function filterValue(filters, key) {
  return escapeHtml(filters[key] || '');
}

// Filter values are the stored log types. The server matches a type and its
// suffixed variants, so "server_egg_update" also finds the failed attempts.
function logTypeSelect(selected, { admin = false } = {}) {
  const types = Object.keys(logTypeKeys).filter(type => !type.startsWith('bot_') &&
    !/_(?:rollback|failed)$/.test(type) && (admin || !/^(?:admin|api_key|api_code)_/.test(type)));
  if (selected && !types.includes(selected)) types.push(selected);
  const options = [['', t(admin ? 'admin.logs.typeAll' : 'logs.typeAll')], ...types.map(type => [type, logTypeLabel(type)])];
  return `<select name="type">${options.map(([value, label]) =>
    `<option value="${escapeHtml(value)}" ${value === selected ? 'selected' : ''}>${escapeHtml(label)}</option>`).join('')}</select>`;
}

function logFilterForm(admin = false) {
  const filters = currentFilters();
  const prefix = admin ? 'admin.logs' : 'logs';
  return `
    <form id="log-filter-form" class="log-filter-form ${admin ? 'admin' : 'user'}">
      <label>${t(`${prefix}.keyword`)}<input name="q" value="${filterValue(filters, 'q')}" placeholder="${t(`${prefix}.keywordPlaceholder`)}" /></label>
      ${admin ? `<label>${t('admin.logs.actor')}<input name="user" value="${filterValue(filters, 'user')}" placeholder="${t('admin.logs.userPlaceholder')}" /></label>` : ''}
      <label>${t(`${prefix}.type`)}${logTypeSelect(filters.type || '', { admin })}</label>
      <label>${t(`${prefix}.from`)}<input name="from" type="datetime-local" value="${filterValue(filters, 'from')}" /></label>
      <label>${t(`${prefix}.until`)}<input name="until" type="datetime-local" value="${filterValue(filters, 'until')}" /></label>
      <div class="log-filter-actions">
        <button class="primary" type="submit">${icon('search')} ${t(`${prefix}.filter`)}</button>
        <button type="button" data-log-filter-clear>${t(`${prefix}.clear`)}</button>
      </div>
    </form>
  `;
}

function logList(logs, { filtered = false } = {}) {
  if (!logs.length) return friendlyEmpty('', t(filtered ? 'logs.noResults' : 'common.none'), '', { kind: filtered ? 'search' : 'empty', className: 'empty feedback-compact' });
  return `
    <div class="log-list">
      ${logs
        .map(
          (log) => `
            <article class="log-row">
              <strong>${escapeHtml(logTypeLabel(log.operate_type))}</strong>
              <span>${escapeHtml(logDetailText(log))}</span>
              <time class="muted">${formatDate(log.operate_at)}</time>
            </article>
          `
        )
        .join('')}
    </div>
  `;
}

async function logsPage() {
  const logs = await api(`/api/logs${location.search}`);
  return `
    ${pageHead(t('logs.title'), t('logs.subtitle'))}
    ${logFilterForm(false)}
    ${logList(logs.logs, { filtered: Boolean(location.search) })}
  `;
}

async function adminPage() {
  const data = await api('/api/admin');
  return `
      ${adminHead(t('admin.title'), t('admin.subtitle'))}
      ${adminUpdateNotice(data.update)}
      <section class="admin-metrics">
        ${data.cards
          .map(
            (card) => {
              const unit = t(`admin.metrics.${card.id}.unit`);
              return `
              <article class="admin-metric panel">
                <span>${t(`admin.metrics.${card.id}.label`)}</span>
                <strong>${number(card.value)} ${escapeHtml(unit)}</strong>
                <small>${t('admin.metrics.today', { count: number(card.today), unit })}</small>
              </article>
            `;
            }
          )
          .join('')}
      </section>
      <div class="admin-route-groups">
        ${adminRouteGroup('admin.ui.operations', `
          ${adminOption('/admin/servers', t('admin.options.servers.title'), t('admin.options.servers.description'), 'server')}
          ${adminOption('/admin/users', t('admin.options.users.title'), t('admin.options.users.description'), 'user')}
          ${adminOption('/admin/codes', t('admin.options.codes.title'), t('admin.options.codes.description'), 'gift')}
        `)}
        ${adminRouteGroup('admin.ui.system', `
          ${adminOption('/admin/settings', t('admin.options.settings.title'), t('admin.options.settings.description'), 'settings')}
          ${adminOption('/admin/logs', t('admin.options.logs.title'), t('admin.options.logs.description'), 'history')}
        `)}
      </div>
  `;
}

function adminLockedPage() {
  return `
    ${pageHead(t('admin.title'), t('admin.subtitle'))}
    <div class="admin-table-panel">${adminFeedback('locked', t('admin.locked'))}</div>
  `;
}

const adminParents = {
  '/admin/settings': ['/admin', 'community.adminSpace'],
  '/admin/settings/panel': ['/admin/settings', 'admin.settings.title'],
  '/admin/settings/panel/nodes': ['/admin/settings/panel', 'admin.pterodactyl.title'],
  '/admin/settings/panel/eggs': ['/admin/settings/panel', 'admin.pterodactyl.title'],
  '/admin/settings/dashboard-management': ['/admin/settings', 'admin.settings.title'],
  '/admin/settings/dashboard': ['/admin/settings', 'admin.settings.title'],
  '/admin/settings/plugins': ['/admin/settings', 'admin.settings.title'],
  '/admin/settings/update': ['/admin/settings', 'admin.settings.title'],
  '/admin/settings/discord': ['/admin/settings', 'admin.settings.title'],
  '/admin/settings/api': ['/admin/settings', 'admin.settings.title'],
};

function adminBreadcrumb(path = location.pathname) {
  if (path === '/admin') return escapeHtml(t('community.adminSpace'));
  const parts = [];
  for (let current = path; current !== '/admin';) {
    const [url, label] = adminParents[current] || (current.startsWith('/admin/users/')
      ? ['/admin/users', 'admin.users.title'] : ['/admin', 'community.adminSpace']);
    parts.unshift(`<a href="${url}" data-nav="${url}">${escapeHtml(t(label))}</a>`);
    current = url;
  }
  return `<span class="admin-breadcrumb" role="navigation" aria-label="${escapeHtml(t('admin.ui.breadcrumb'))}">${parts.join('<span aria-hidden="true">/</span>')}</span>`;
}

function adminHead(title, subtitle, actions = '') {
  return pageHead(title, subtitle, actions, adminBreadcrumb());
}

function adminPageActions(parent, action) {
  return `<div class="admin-actions inline">${adminBack(parent)}${action}</div>`;
}

function adminStatus(label, tone = 'neutral', detail = '') {
  return `<span class="admin-status" data-tone="${tone}"${detail ? ` title="${escapeHtml(detail)}"` : ''}>${escapeHtml(label)}</span>`;
}

function adminRouteGroup(labelKey, links) {
  const label = escapeHtml(t(labelKey));
  return `<nav class="admin-route-group" aria-label="${label}">
    <h2>${label}</h2>
    ${links}
  </nav>`;
}

function adminOption(path, title, detail, iconName) {
  return `
    <a class="admin-route-link" href="${path}" data-nav="${path}">
      ${icon(iconName)}
      <span>
        <strong>${escapeHtml(title)}</strong>
        <small>${escapeHtml(detail)}</small>
      </span>
      ${icon('arrowRight')}
    </a>
  `;
}

function adminBack(path = '/admin') {
  return `<button class="button ghost" type="button" data-nav="${path}">${t('common.back')}</button>`;
}

function badge(value, goodText = t('common.enabled'), badText = t('common.disabled')) {
  return adminStatus(value ? goodText : badText, value ? 'success' : 'neutral');
}

function statusBadge(status) {
  const info = localizedStatusInfo(status || {}, status?.key || 'normal');
  const tone = { normal: 'success', banned: 'danger', suspended: 'warning', incomplete: 'warning', installing: 'info', pendingClaim: 'warning', panelMissing: 'danger', recreateFailed: 'danger' };
  return adminStatus(info.label, tone[info.key], info.detailText);
}

function adminTable(title, columns, items, cellsFor, { empty = t('common.none'), actions = false, rowAttributes, kind = '', numeric = [] } = {}) {
  if (!items.length) return adminFeedback('empty', empty);
  const labels = columns.map((key) => escapeHtml(t(key)));
  const cellClass = (index) => actions && index === labels.length - 1 ? ' class="admin-table-actions"' : numeric.includes(index) ? ' class="admin-numeric"' : '';
  return `
    <table class="admin-data-table" data-kind="${kind}" role="table" aria-label="${escapeHtml(title)}">
      <thead role="rowgroup"><tr role="row">
        ${labels.map((label, index) => `<th scope="col" role="columnheader"${cellClass(index)}>${label}</th>`).join('')}
      </tr></thead>
      <tbody role="rowgroup">
        ${items.map((item) => `<tr role="row" ${rowAttributes?.(item) || ''}>
          ${cellsFor(item).map((cell, index) => index === 0
            ? `<th scope="row" role="rowheader">${cell}</th>`
            : `<td role="cell"${cellClass(index)}><span class="admin-cell-label" aria-hidden="true">${labels[index]}</span>${cell}</td>`).join('')}
        </tr>`).join('')}
      </tbody>
    </table>
  `;
}

function adminTableDetails(values) {
  return `<dl class="admin-cell-details">${values.map(([label, value]) => `<div><dt>${escapeHtml(t(label))}</dt><dd>${value}</dd></div>`).join('')}</dl>`;
}

/**
 * 資料列操作的圖示鍵；提示文字與無障礙名稱寫出動作及對象。
 * danger 用於刪除、撤銷等破壞性操作；hint 取代提示文字，用來說明按鈕為何不可用。
 */
function adminIconAction(iconName, label, name, attributes = '', { danger = false, hint = '' } = {}) {
  const accessible = escapeHtml(name ? t('admin.ui.actionFor', { action: label, name }) : label);
  return `<button type="button" class="table-icon-button${danger ? ' danger' : ''}" title="${escapeHtml(hint || label)}" aria-label="${accessible}" ${attributes}>${icon(iconName)}</button>`;
}

/** 刪除仍被伺服器使用的節點或 Egg 時停用按鈕，並在提示寫出原因。 */
function adminDeleteAction(label, name, attributes, linkedCount) {
  const linked = linkedCount > 0;
  return adminIconAction('trash', label, name, `${attributes}${linked ? ' disabled' : ''}`,
    { danger: true, hint: linked ? t('admin.ui.resourceLinked') : '' });
}

/** 連到外部頁面的列操作，外觀與 adminIconAction 相同。 */
function adminIconLink(iconName, label, name, href) {
  const accessible = escapeHtml(name ? t('admin.ui.actionFor', { action: label, name }) : label);
  return `<a class="button table-icon-button" href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer" title="${escapeHtml(label)}" aria-label="${accessible}">${icon(iconName)}</a>`;
}

/** 列操作選單。傳入資料列名稱時，螢幕閱讀器會聽到是哪一列的選單。 */
function adminMore(actions, name = '') {
  const label = escapeHtml(name ? t('admin.plugins.moreFor', { name }) : t('admin.plugins.more'));
  return `<details class="admin-more">
    <summary title="${label}" aria-label="${label}">${icon('more')}</summary>
    <div class="admin-more-actions">${actions}</div>
  </details>`;
}

const adminCollections = new Map();
const adminListPreferences = new Map();
let adminCollectionId = 0;

function adminListView(key) {
  if (!adminListPreferences.has(key)) adminListPreferences.set(key, { query: '', filters: {}, order: '', page: 1, size: 10 });
  return adminListPreferences.get(key);
}

/** Query string for a list the server searches and pages (users, codes). */
function adminListQuery(view) {
  const params = new URLSearchParams();
  if (view.query.trim()) params.set('q', view.query.trim());
  for (const [name, value] of Object.entries(view.filters)) if (value) params.set(name, value);
  if (view.order) params.set('order', view.order);
  params.set('page', String(view.page));
  params.set('size', String(view.size));
  return params.toString();
}

function adminSelect(label, name, options, selected) {
  return `<label>${escapeHtml(label)} <select data-admin-filter="${name}">${options.map(([key, text]) => `<option value="${escapeHtml(key)}" ${key === selected ? 'selected' : ''}>${escapeHtml(text)}</option>`).join('')}</select></label>`;
}

// `remote` loads one page from the server for the current view; without it the
// collection searches, filters and pages `records` in the browser.
function adminCollection(key, records, table, { searchable, filters = [], orders = [], toolbar = '', limited = false, empty, extraFilters = [], remote = null, total = 0 } = {}) {
  const view = adminListView(key);
  for (const [name, , values] of filters) {
    if (!values.some(([value]) => value === view.filters[name])) delete view.filters[name];
  }
  const id = String(++adminCollectionId);
  const config = { records, table, view, searchable, filters, orders, limited, empty, extraFilters, remote, total, ticket: 0 };
  adminCollections.set(id, config);
  const controls = searchable || filters.length || orders.length;
  const filterControl = ([name, label, values]) => adminSelect(label, name, [['', t('admin.plugins.all')], ...values], view.filters[name] || '');
  const orderControl = orders.length ? adminSelect(t('admin.plugins.sort'), 'order', [['', t('admin.ui.defaultOrder')], ...orders.map(([key, label]) => [key, label])], view.order) : '';
  return `<div data-admin-collection="${id}">
    ${controls ? `<div class="plugin-toolbar admin-toolbar">
      ${searchable ? `<label class="plugin-search">${icon('search')}<span class="sr-only">${t('admin.ui.search')}</span><input type="search" data-admin-query placeholder="${escapeHtml(t('admin.ui.search'))}" value="${escapeHtml(view.query)}" /></label>` : ''}
      ${filters.filter(([name]) => !extraFilters.includes(name)).map(filterControl).join('')}
      ${extraFilters.length ? `<details class="admin-filter-disclosure"><summary>${t('admin.ui.moreFilters')}<span data-admin-extra-count>${adminExtraFilterCount(config)}</span>${icon('chevron')}</summary>
        <div class="admin-filter-options">${filters.filter(([name]) => extraFilters.includes(name)).map(filterControl).join('')}${orderControl}</div>
      </details>` : orderControl}
      ${toolbar}</div>` : toolbar}
    <div data-admin-results>${adminCollectionResults(config)}</div>
  </div>`;
}

function adminExtraFilterCount({ extraFilters, view }) {
  const count = extraFilters.filter(name => view.filters[name]).length + Number(Boolean(view.order));
  return count ? ` (${number(count)})` : '';
}

function adminCollectionResults({ records, table, view, searchable, filters, orders, limited, empty, remote, total: remoteTotal }) {
  let visible;
  let total;
  let filtered;
  if (remote) {
    visible = records;
    total = remoteTotal;
    filtered = Boolean(view.query.trim() || Object.values(view.filters).some(Boolean));
  } else {
    const query = view.query.trim().toLocaleLowerCase();
    const items = records.filter((item) => (!query || !searchable || searchable(item).some((value) =>
      String(value ?? '').toLocaleLowerCase().includes(query))) && filters.every(([key, , , match]) =>
      !view.filters[key] || match(item, view.filters[key])));
    const compare = orders.find(([key]) => key === view.order)?.[2];
    if (compare) items.sort(compare);
    view.page = Math.max(1, Math.min(view.page, Math.max(1, Math.ceil(items.length / view.size))));
    visible = items.slice((view.page - 1) * view.size, view.page * view.size);
    total = items.length;
    filtered = records.length > 0;
  }
  const pages = Math.max(1, Math.ceil(total / view.size));
  const start = (view.page - 1) * view.size;
  return `${visible.length ? table(visible) : filtered ? adminFeedback('search', t('admin.ui.noResults')) : adminFeedback('empty', empty || t('common.none'))}
    <footer class="plugin-pagination">
      <span role="status" tabindex="-1" data-admin-range>${escapeHtml(t(limited ? 'admin.ui.loadedRange' : 'admin.ui.range', {
        first: number(visible.length ? start + 1 : 0), last: number(start + visible.length), total: number(total),
      }))}</span>
      <div class="plugin-page-controls">
        ${adminSelect(t('admin.plugins.pageSize'), 'size', [10, 25, 50, 100].map(size => [String(size), number(size)]), String(view.size))}
        <button class="ghost" type="button" data-admin-page="-1" ${view.page === 1 ? 'disabled' : ''}>${pluginText('previous')}</button>
        <button class="ghost" type="button" data-admin-page="1" ${view.page === pages ? 'disabled' : ''}>${pluginText('next')}</button>
      </div>
    </footer>`;
}

function updateAdminCollection(control, update, focus = '') {
  const container = control.closest('[data-admin-collection]');
  const config = adminCollections.get(container?.dataset.adminCollection);
  if (!config) return;
  update(config.view);
  if (config.remote) {
    // Typing waits for a pause; selects and page buttons load at once.
    loadAdminCollection(container, config, focus, 'adminQuery' in control.dataset ? 300 : 0);
    return;
  }
  renderAdminCollection(container, config, focus);
}

function renderAdminCollection(container, config, focus) {
  const results = container.querySelector('[data-admin-results]');
  results.innerHTML = adminCollectionResults(config);
  const extraCount = container.querySelector('[data-admin-extra-count]');
  if (extraCount) extraCount.textContent = adminExtraFilterCount(config);
  if (focus) (results.querySelector(focus + ':not(:disabled)') || results.querySelector('[data-admin-range]'))?.focus({ preventScroll: true });
}

function loadAdminCollection(container, config, focus, delay) {
  const ticket = ++config.ticket;
  clearTimeout(config.timer);
  config.timer = setTimeout(async () => {
    const results = container.querySelector('[data-admin-results]');
    results.setAttribute('aria-busy', 'true');
    try {
      const page = await config.remote(config.view);
      // A newer search or page change has already replaced this request.
      if (ticket !== config.ticket || !container.isConnected) return;
      config.records = page.items;
      config.total = page.total;
      config.view.page = page.page;
      renderAdminCollection(container, config, focus);
    } catch (error) {
      if (ticket === config.ticket && error.message !== 'AUTH_REQUIRED') notify(error.message, 'error');
    } finally {
      if (ticket === config.ticket) results.removeAttribute('aria-busy');
    }
  }, delay);
}

function adminTabs(id, entries) {
  const active = entries.some(([key]) => key === adminTabPreferences.get(id)) ? adminTabPreferences.get(id) : entries[0][0];
  return `<div class="admin-tab-set" data-admin-tabs="${id}">
    <div class="plugin-categories" role="tablist" aria-label="${escapeHtml(t('admin.ui.sections'))}">
      ${entries.map(([key, label]) => `<button class="admin-tab" id="${id}-tab-${key}" role="tab" aria-controls="${id}-panel-${key}" type="button" data-admin-tab="${key}" aria-selected="${active === key}" ${active === key ? '' : 'tabindex="-1"'}>${escapeHtml(label)}</button>`).join('')}
    </div>
    ${entries.map(([key, , html]) => `<section id="${id}-panel-${key}" role="tabpanel" aria-labelledby="${id}-tab-${key}" data-admin-tab-panel="${key}" ${active === key ? '' : 'hidden'}>${html}</section>`).join('')}
  </div>`;
}

const adminTabPreferences = new Map();

function selectAdminTab(button, focus = false) {
  const tabs = button.closest('[data-admin-tabs]');
  const key = button.dataset.adminTab;
  adminTabPreferences.set(tabs.dataset.adminTabs, key);
  tabs.querySelectorAll('[data-admin-tab]').forEach(tab => {
    tab.setAttribute('aria-selected', String(tab === button));
    tab.tabIndex = tab === button ? 0 : -1;
  });
  tabs.querySelectorAll('[data-admin-tab-panel]').forEach(panel => { panel.hidden = panel.dataset.adminTabPanel !== key; });
  if (focus) button.focus();
}

function adminKeyValues(entries) {
  return `<dl class="info-list compact admin-key-values">${entries.map(([label, value]) =>
    `<div><dt>${escapeHtml(label)}</dt><dd>${value}</dd></div>`).join('')}</dl>`;
}

function adminPanel(title, content, iconName = '') {
  return `<section class="admin-section panel"><h2 class="admin-section-title">${iconName ? icon(iconName) : ''}${escapeHtml(title)}</h2>${content}</section>`;
}

function adminLongText(value, title) {
  return `<button class="admin-expand-text" type="button" data-admin-text="${escapeHtml(value)}" data-admin-text-title="${escapeHtml(title)}">${escapeHtml(value)}</button>`;
}

function adminCopy(value, label = t('admin.ui.copy')) {
  return `<button class="ghost table-icon-button" type="button" data-admin-copy="${escapeHtml(value)}" title="${escapeHtml(label)}" aria-label="${escapeHtml(label)}">${icon('copy')}</button>`;
}

async function adminSettingsPage() {
  return `
    ${adminHead(t('admin.settings.title'), t('admin.settings.subtitle'), adminBack())}
    <div class="admin-route-groups">
      ${adminRouteGroup('admin.settings.integrations', `
        ${adminOption('/admin/settings/panel', t('admin.settings.pterodactyl.title'), t('admin.settings.pterodactyl.description'), 'server')}
        ${adminOption('/admin/settings/api', t('admin.api.title'), t('admin.api.subtitle'), 'link')}
        ${adminOption('/admin/settings/discord', t('admin.settings.discord.title'), t('admin.settings.discord.description'), 'discord')}
      `)}
      ${adminSiteSettingsGroup()}
    </div>
  `;
}

function adminSiteSettingsGroup() {
  return adminRouteGroup('admin.settings.site', `
    ${adminOption('/admin/settings/dashboard', t('admin.settings.dashboard.title'), t('admin.settings.dashboard.description'), 'settings')}
    ${adminOption('/admin/settings/plugins', t('admin.plugins.title'), t('admin.plugins.subtitle'), 'gift')}
    ${adminOption('/admin/settings/update', t('admin.update.title'), t('admin.update.optionDescription'), 'download')}
  `);
}

// System update: version check, verification facts, one-click install and live progress.
const updateView = { timer: null, logOpen: false, sawRestart: false, offline: false };
const UPDATE_ACTIVE = ['running', 'restarting'];
const UPDATE_GUIDE = 'https://github.com/speedtwcloud/SCResDash/blob/main/docs/UPDATES.md';

function adminUpdateNotice(update) {
  if (!update) return '';
  const problem = ['rollback_failed', 'interrupted'].includes(update.state);
  if (!problem && !update.available) return '';
  const text = problem ? t('admin.update.noticeProblem') : t('admin.update.notice', { version: update.latest });
  return `<a class="admin-update-notice" data-tone="${problem ? 'danger' : 'warning'}" href="/admin/settings/update" data-nav="/admin/settings/update">
    ${icon(problem ? 'alert' : 'download')}<span>${escapeHtml(text)}</span><strong>${escapeHtml(t('admin.update.noticeAction'))}${icon('arrowRight')}</strong>
  </a>`;
}

function updateErrorText(item) {
  const text = translated(`errors.api.${item.code}`, item.code);
  return item.detail && item.code === 'UPDATE_NOT_WRITABLE' ? `${text} (${item.detail})` : text;
}

// Release notes are plain text from GitHub. They are never parsed as HTML.
function releaseNotesHtml(notes) {
  const lines = String(notes || '').replace(/\r/g, '').split('\n');
  const blocks = [];
  let list = [];
  const flush = () => {
    if (list.length) blocks.push(`<ul>${list.map(item => `<li>${escapeHtml(item)}</li>`).join('')}</ul>`);
    list = [];
  };
  for (const raw of lines) {
    const line = raw.trim();
    const bullet = /^[-*+]\s+(.+)$/.exec(line);
    const heading = /^#{1,6}\s+(.+)$/.exec(line);
    if (bullet) { list.push(bullet[1].replace(/\*\*(.+?)\*\*/g, '$1').replace(/`([^`]+)`/g, '$1')); continue; }
    flush();
    if (heading) blocks.push(`<h3>${escapeHtml(heading[1])}</h3>`);
    else if (line) blocks.push(`<p>${escapeHtml(line.replace(/\*\*(.+?)\*\*/g, '$1').replace(/`([^`]+)`/g, '$1'))}</p>`);
  }
  flush();
  return blocks.join('') || `<p class="muted">${escapeHtml(t('admin.update.notes.empty'))}</p>`;
}

function adminUpdateStatus(data) {
  if (data.mode === 'off') return adminStatus(t('admin.update.state.off'), 'neutral');
  if (data.checkError) return adminStatus(t('admin.update.state.unknown'), 'danger');
  if (!data.latest) return adminStatus(t('admin.update.state.unknown'), 'neutral');
  return data.available ? adminStatus(t('admin.update.state.available'), 'warning') : adminStatus(t('admin.update.state.latest'), 'success');
}

// Versions, one primary action and only the reasons that change what the admin can do.
function adminUpdateOverview(data) {
  const active = UPDATE_ACTIVE.includes(data.status?.state);
  const blocked = data.mode === 'install' && data.available ? data.preflight.errors : [];
  const canInstall = data.mode === 'install' && data.available && !blocked.length && !active;
  const version = (label, value) => `<div class="admin-update-version"><span>${escapeHtml(label)}</span><strong>v${escapeHtml(value)}</strong></div>`;
  const versions = `${version(t('admin.update.version.current'), data.current)}${data.available
    ? `<span class="admin-update-arrow" aria-hidden="true">${icon('arrowRight')}</span>${version(t('admin.update.version.latest'), data.latest.version)}`
    : ''}`;
  const meta = data.mode === 'off'
    ? t('admin.update.offHint')
    : data.checkedAt ? t('admin.update.checkedAt', { time: formatDate(data.checkedAt) }) : t('admin.update.version.never');
  const actions = data.mode === 'off' ? '' : `<div class="admin-update-actions">
    <button type="button" class="button ghost" data-update-check ${active ? 'disabled' : ''}>${icon('refresh')}${escapeHtml(t('admin.update.check'))}</button>
    ${canInstall ? `<button type="button" class="primary" data-update-install="${escapeHtml(data.latest.version)}" data-update-from="${escapeHtml(data.current)}">${icon('download')}${escapeHtml(t('admin.update.installTo', { version: data.latest.version }))}</button>` : ''}
  </div>`;
  const checkError = data.mode !== 'off' && data.checkError
    ? `<p class="admin-update-reason">${escapeHtml(translated(`errors.api.${data.checkError}`, data.checkError))}</p>`
    : '';
  const reasons = blocked.length ? `<div class="admin-update-blocked" role="note">
    <strong>${icon('lock')}${escapeHtml(t('admin.update.blocked.title'))}</strong>
    <ul>${blocked.map(item => `<li>${escapeHtml(updateErrorText(item))}</li>`).join('')}</ul>
    <a href="${UPDATE_GUIDE}" target="_blank" rel="noopener noreferrer">${escapeHtml(t('admin.update.blocked.guide'))}${icon('external')}</a>
  </div>` : '';
  const warnings = data.mode === 'install' && data.available && !blocked.length
    ? data.preflight.warnings.map(item => `<li>${escapeHtml(updateErrorText(item))}</li>`).join('')
    : '';
  return `<section class="admin-section panel admin-update-overview">
    <div class="admin-update-overview-row">
      <div class="admin-update-overview-text">
        <div class="admin-update-versions">${versions}</div>
        <p class="admin-update-state">${adminUpdateStatus(data)}<span>${escapeHtml(meta)}</span></p>
        ${checkError}
      </div>
      ${actions}
    </div>
    ${reasons}${warnings ? `<ul class="admin-update-warnings">${warnings}</ul>` : ''}
  </section>`;
}

function adminUpdateProgress(data) {
  const status = data.status;
  const state = status.state;
  const active = UPDATE_ACTIVE.includes(state);
  const unresolved = ['rollback_failed', 'interrupted'].includes(state);
  const failed = ['failed', 'rolled_back', 'rollback_failed', 'interrupted'].includes(state);
  const index = Math.max(0, data.steps.indexOf(status.step));
  const stepName = t(`admin.update.step.${data.steps[index]}`);
  const done = state === 'succeeded';
  const tone = { running: 'info', restarting: 'info', succeeded: 'success', failed: 'danger', rolled_back: 'warning', rollback_failed: 'danger', interrupted: 'danger' }[state] || 'neutral';
  const chip = adminStatus(t(`admin.update.status.${state}`), tone);
  const stepText = t('admin.update.progress.step', { step: index + 1, total: data.steps.length, name: stepName });
  const progress = active ? `<progress class="admin-update-bar" max="${data.steps.length}" value="${index + 1}" aria-label="${escapeHtml(stepText)}"></progress>
    <p class="admin-update-step">${escapeHtml(stepText)}</p>` : '';
  const reason = failed && status.message ? `<p class="admin-update-reason">${escapeHtml(translated(`errors.api.${status.message}`, status.message))}</p>` : '';
  const details = failed ? `<p class="admin-update-meta">${escapeHtml(t('admin.update.progress.failedAt', { name: stepName }))}${status.backup && unresolved ? `<br>${escapeHtml(t('admin.update.progress.backup'))}: <code>${escapeHtml(status.backup)}</code>` : ''}</p>` : '';
  const log = done ? '' : (status.log || []).map(line => line.text).join('\n');
  const actions = active ? '' : `<div class="admin-update-actions">
    ${done && updateView.sawRestart ? `<button type="button" class="primary" data-update-reload>${icon('refresh')}${escapeHtml(t('admin.update.progress.reload'))}</button>` : ''}
    <button type="button" class="button ghost" data-update-dismiss="${unresolved ? 'confirm' : 'plain'}">${escapeHtml(t(unresolved ? 'admin.update.progress.resolve' : 'admin.update.progress.dismiss'))}</button>
  </div>`;
  return `<section class="admin-section panel admin-update-progress" data-state="${escapeHtml(state)}" aria-live="polite">
    <div class="admin-update-progress-head">
      <h2 class="admin-section-title">${icon(failed ? 'alert' : done ? 'check' : 'download')}${escapeHtml(t('admin.update.progress.heading', { from: status.from, to: status.to }))}${done ? chip : ''}</h2>
      ${done ? actions : chip}
    </div>
    ${done ? '' : `<p class="admin-update-summary">${escapeHtml(t(`admin.update.summary.${state}`, { from: status.from, to: status.to }))}</p>`}
    ${progress}${reason}${details}
    ${updateView.offline && active ? `<p class="admin-update-reason" role="status">${escapeHtml(t('admin.update.progress.offline'))}</p>` : ''}
    ${log ? `<details class="admin-update-log" ${updateView.logOpen ? 'open' : ''}><summary>${escapeHtml(t('admin.update.progress.log'))}</summary><pre>${escapeHtml(log)}</pre></details>` : ''}
    ${done ? '' : actions}
  </section>`;
}

function adminUpdateBody(data) {
  // While an update runs, or one still needs a manual restore, only that update matters.
  if ([...UPDATE_ACTIVE, 'rollback_failed', 'interrupted'].includes(data.status?.state)) return adminUpdateProgress(data);
  const notes = data.latest && data.available
    ? adminPanel(t('admin.update.notes.title', { version: data.latest.version }), `${data.latest.publishedAt ? `<p class="admin-update-published">${escapeHtml(t('admin.update.publishedAt', { time: formatDate(data.latest.publishedAt) }))}</p>` : ''}
      <div class="admin-update-notes">${releaseNotesHtml(data.latest.notes)}</div>
      <a class="admin-update-link" href="${escapeHtml(data.latest.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(t('admin.update.notes.open'))}${icon('external')}</a>`, 'history')
    : '';
  return `${data.status ? adminUpdateProgress(data) : ''}${adminUpdateOverview(data)}${notes}`;
}

function scheduleUpdatePoll(data) {
  clearTimeout(updateView.timer);
  updateView.timer = null;
  if (!UPDATE_ACTIVE.includes(data.status?.state) && !(updateView.offline && updateView.sawRestart)) return;
  updateView.timer = setTimeout(pollUpdate, 1500);
}

async function pollUpdate() {
  updateView.timer = null;
  const live = root.querySelector('#admin-update-live');
  if (location.pathname !== '/admin/settings/update' || !live) return;
  let data;
  try {
    const response = await fetch('/api/admin/update', { cache: 'no-store' });
    if (!response.ok) throw new Error(String(response.status));
    data = await response.json();
    updateView.offline = false;
  } catch {
    // The service restarts at the end of an update; keep asking until it answers again.
    updateView.offline = true;
    updateView.timer = setTimeout(pollUpdate, 2000);
    const summary = live.querySelector('.admin-update-summary');
    if (summary && !live.querySelector('[role="status"].admin-update-reason')) summary.insertAdjacentHTML('afterend', `<p class="admin-update-reason" role="status">${escapeHtml(t('admin.update.progress.offline'))}</p>`);
    return;
  }
  if (data.status?.state === 'restarting') updateView.sawRestart = true;
  live.innerHTML = adminUpdateBody(data);
  if (data.status?.state === 'succeeded' && updateView.sawRestart) notify(t('admin.update.done', { version: data.current }));
  scheduleUpdatePoll(data);
}

async function adminUpdatePage() {
  const data = await api('/api/admin/update');
  updateView.offline = false;
  if (!UPDATE_ACTIVE.includes(data.status?.state) && data.status?.state !== 'succeeded') updateView.sawRestart = false;
  scheduleUpdatePoll(data);
  return `${adminHead(t('admin.update.title'), t('admin.update.subtitle'), adminBack('/admin/settings'))}
    <div id="admin-update-live" class="admin-update">${adminUpdateBody(data)}</div>`;
}

async function refreshUpdatePage(request, button) {
  if (button) button.disabled = true;
  try {
    const data = await request();
    const live = root.querySelector('#admin-update-live');
    if (live) live.innerHTML = adminUpdateBody(data);
    scheduleUpdatePoll(data);
    return data;
  } catch (error) {
    notify(error.message, 'error');
    if (button?.isConnected) button.disabled = false;
    return null;
  }
}

async function startAdminUpdate(button) {
  const version = button.dataset.updateInstall;
  const current = button.dataset.updateFrom || '';
  const result = await dialog({
    icon: 'warning',
    titleText: t('admin.update.confirm.title', { version }),
    html: `<p>${escapeHtml(t('admin.update.confirm.body', { from: current, to: version }))}</p><p>${escapeHtml(t('admin.update.confirm.rollback', { from: current }))}</p>`,
    showCancelButton: true,
    confirmButtonText: t('admin.update.confirm.start'),
    cancelButtonText: t('common.cancel'),
  });
  if (!result.isConfirmed) {
    button.focus();
    return;
  }
  updateView.sawRestart = false;
  const data = await refreshUpdatePage(() => api('/api/admin/update', { method: 'POST', body: JSON.stringify({ version }) }), button);
  if (data) notify(t('admin.update.started'));
}

function dashboardManagementPage() {
  return `${adminHead(t('admin.plugins.management'), t('admin.plugins.managementDescription'), adminBack('/admin/settings'))}
    ${adminSiteSettingsGroup()}`;
}

function dashboardPluginCards() {
  return (state.bootstrap.pluginCards || []).map(card => `
    <section class="dashboard-panel plugin-dashboard-card">
      <h2>${escapeHtml(card.title)}</h2><p>${escapeHtml(card.body)}</p>
      ${card.url ? `<a class="button plugin-card-link" href="${escapeHtml(card.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(card.linkLabel)}${icon('external')}</a>` : ''}
    </section>`).join('');
}

const pluginCategories = ['all', 'plugin', 'theme', 'language'];
const pluginErrors = {
  PLUGIN_ARCHIVE_INVALID: 'invalidArchive', PLUGIN_IN_USE: 'inUse',
  'Request body is too large.': 'archiveTooLarge',
  PLUGIN_MANIFEST_INVALID: 'invalidManifest', PLUGIN_ASSET_INVALID: 'invalidAsset',
  PLUGIN_THEME_HOST_INSTALL: 'hostTheme', PLUGIN_INCOMPATIBLE: 'incompatible',
  PLUGIN_VERSION_EXISTS: 'duplicate', PLUGIN_ACTION_INVALID: 'invalidAction',
  PLUGIN_PACKAGE_UNAVAILABLE: 'unavailable', PLUGIN_LANGUAGE_CONFLICT: 'languageConflict',
  PLUGIN_STATE_INVALID: 'stateError', PLUGIN_BUSY: 'busy', PLUGIN_DEFAULT_FORCED: 'forcedDefault',
  PLUGIN_PATH_INVALID: 'pathInvalid',
};

function pluginText(key, values) { return t(`admin.plugins.${key}`, values); }

const pluginView = { catalog: null, category: 'all', pending: false };
const pluginStates = ['active', 'enabled', 'disabled', 'installed', 'available', 'incompatible', 'unavailable'];
const pluginIcons = { plugin: 'gift', theme: 'sun', language: 'globe' };
const pluginTones = { active: 'info', enabled: 'success', incompatible: 'danger', unavailable: 'danger' };

/** 伺服器回傳欄位時一併顯示，讓管理員知道 plugin.json 要改哪裡。 */
function pluginError(error) {
  const code = error.code || error.message;
  const message = pluginErrors[code] ? pluginText(pluginErrors[code]) : error.message;
  return error.field ? pluginText('fieldError', { message, field: error.field }) : message;
}

function pluginCategoryUrl(category) {
  const url = new URL(location.href);
  if (category === 'all') url.searchParams.delete('category');
  else url.searchParams.set('category', category);
  return url.pathname + url.search;
}

function pluginStatus(item) {
  if (item.unavailable) return 'unavailable';
  if (item.active) return 'active';
  if (!item.installed) return item.versions.some(option => option.compatible) ? 'available' : 'incompatible';
  if (item.category === 'theme') return 'installed';
  return item.enabled ? 'enabled' : 'disabled';
}

function pluginVersion(item) {
  return item.installed || item.versions[0]?.version;
}

function newerPluginVersion(version, current) {
  const [left, right] = [version, current].map(value => value.split('.').map(Number));
  return (left[0] - right[0] || left[1] - right[1] || left[2] - right[2]) > 0;
}

function pluginRequirement(item) {
  const required = pluginStatus(item) === 'incompatible' && item.versions.find(option => option.minDashVersion)?.minDashVersion;
  return required ? pluginText('requiresDash', { version: required }) : '';
}

/** 套件操作的資料屬性。版本操作會帶入目標版本，事件處理不必再從畫面推測。 */
function pluginActionAttributes(item, action, version = '', locked = '') {
  const reload = item.category === 'theme' && (item.active || action === 'activate');
  return [
    `data-plugin-action="${action}"`, `data-plugin-id="${escapeHtml(item.id)}"`,
    version ? `data-plugin-version="${escapeHtml(version)}"` : '', reload ? 'data-plugin-reload' : '',
    locked ? `data-plugin-locked title="${escapeHtml(locked)}"` : '', pluginView.pending || locked ? 'disabled' : '',
  ].filter(Boolean).join(' ');
}

/** 選單中的操作：圖示加文字。 */
function pluginAction(item, action, { label = action, version = '', className = '', iconName = '', locked = '' } = {}) {
  return `<button type="button" ${className ? `class="${className}" ` : ''}${pluginActionAttributes(item, action, version, locked)}>${iconName ? icon(iconName) : ''}${escapeHtml(pluginText(label, { version }))}</button>`;
}

const pluginActionIcons = { install: 'download', activate: 'check', enable: 'play', disable: 'pause' };

/** 依狀態排在選單最上面的主要操作：安裝、套用主題、啟用或停用，以及更新到最新版。 */
function pluginPrimaryActions(item, catalog) {
  const primary = action => pluginAction(item, action, { iconName: pluginActionIcons[action] });
  if (!item.installed) return item.latest ? [pluginAction(item, 'install', { version: item.latest, iconName: 'download' })] : [];
  const update = item.updateAvailable ? pluginAction(item, 'update', { label: 'updateTo', version: item.latest, iconName: 'arrowUp' }) : '';
  let toggle = '';
  if (item.category === 'theme') {
    const canApply = item.builtin ? catalog.configuredTheme !== item.id : !item.active && !item.unavailable && !catalog.forcedDefault;
    if (canApply) toggle = primary('activate');
  } else if (item.enabled) toggle = primary('disable');
  else if (!item.unavailable) toggle = primary('enable');
  return [update, toggle].filter(Boolean);
}

/** 外掛列的操作會隨狀態與版本增減，所以全部收在「⋯」選單，依主要、資訊、版本、移除分組。 */
function pluginMenu(item, catalog) {
  const versions = item.versions.filter(option => option.compatible && option.version !== item.installed &&
    !(option.version === item.latest && (!item.installed || item.updateAvailable))).map(option => {
    if (!item.installed) return pluginAction(item, 'install', { label: 'installVersion', version: option.version, iconName: 'download' });
    const newer = newerPluginVersion(option.version, item.installed);
    return pluginAction(item, 'update', { label: newer ? 'updateTo' : 'switchTo', version: option.version, iconName: newer ? 'arrowUp' : 'history' });
  });
  const locked = item.inUse ? pluginText('inUse') : '';
  const destructive = item.builtin ? [] : [
    item.installed ? pluginAction(item, 'uninstall', { iconName: 'close', locked }) : '',
    pluginAction(item, 'remove', { className: 'danger', iconName: 'trash', locked }),
  ].filter(Boolean);
  const details = `<button type="button" data-plugin-details="${escapeHtml(item.id)}">${icon('info')}${escapeHtml(pluginText('details'))}</button>`;
  return adminMore([pluginPrimaryActions(item, catalog), [details], versions, destructive].filter(group => group.length)
    .map(group => group.join('')).join('<span class="admin-more-divider" role="separator"></span>'), item.name);
}

function pluginCells(item, catalog) {
  const status = pluginStatus(item);
  const version = pluginVersion(item);
  return [
    `<div class="plugin-identity">
      <span class="plugin-package-icon">${icon(pluginIcons[item.category])}</span>
      <div class="plugin-package-copy">
        <span class="plugin-name"><strong>${escapeHtml(item.name)}</strong>${item.builtin ? `<span class="plugin-builtin">${pluginText('builtin')}</span>` : ''}</span>
        <small class="table-note">${pluginText(`kind.${item.category}`)} · <bdi>${escapeHtml(item.id)}</bdi></small>
        ${item.description ? `<small class="table-note plugin-description">${escapeHtml(item.description)}</small>` : ''}
      </div>
    </div>`,
    `<span class="plugin-version">${version ? escapeHtml(version) : '—'}</span>
      ${item.updateAvailable ? `<small class="table-note plugin-update-note">${icon('arrowUp')}${escapeHtml(pluginText('updateAvailable', { version: item.latest }))}</small>` : ''}
      ${pluginRequirement(item) ? `<small class="table-note">${escapeHtml(pluginRequirement(item))}</small>` : ''}`,
    adminStatus(pluginText(status), pluginTones[status], status === 'unavailable' ? pluginText('unavailableDetail') : ''),
    item.author ? escapeHtml(item.author) : '—',
    `<div class="table-actions">${pluginMenu(item, catalog)}</div>`,
  ];
}

/** 無法讀取的套件不會出現在清單，改在這裡列出路徑與原因，避免套件無聲消失。 */
function pluginIssues(issues = []) {
  if (!issues.length) return '';
  const reason = issue => {
    const message = pluginErrors[issue.error] ? pluginText(pluginErrors[issue.error]) : issue.error;
    const detail = issue.detail === 'ENOENT' ? pluginText('fileMissing') : issue.detail;
    return `${escapeHtml(message)}${issue.field ? ` <code>${escapeHtml(issue.field)}</code>` : ''}${detail ? `<small class="table-note">${escapeHtml(detail)}</small>` : ''}`;
  };
  return `<details class="admin-table-panel plugin-issues">
    <summary>${icon('ban')}${escapeHtml(pluginText('issuesTitle', { count: number(issues.length) }))}</summary>
    <p class="admin-table-note">${escapeHtml(pluginText('issuesHelp'))}</p>
    <ul>${issues.map(issue => `<li><code><bdi>packages/${escapeHtml(issue.id)}${issue.version ? `/${escapeHtml(issue.version)}` : ''}</bdi></code><span>${reason(issue)}</span></li>`).join('')}</ul>
  </details>`;
}

function pluginNotice(catalog) {
  let notice = '';
  if (catalog.forcedDefault) notice = 'forcedDefault';
  else if (catalog.activeTheme !== catalog.configuredTheme) notice = 'fallback';
  else if (document.body.dataset.siteTheme === '_recovery') notice = 'preview';
  return notice ? `<p class="admin-surface-meta plugin-notice" role="status">${pluginText(notice)}</p>` : '';
}

function pluginHelp() {
  return `<details class="admin-help plugin-help">
    <summary>${pluginText('help.title')}</summary>
    <ul>${['upload', 'theme', 'recovery'].map(key => `<li>${escapeHtml(pluginText(`help.${key}`))}</li>`).join('')}</ul>
  </details>`;
}

/** 載入、錯誤與完成狀態共用同一個標頭和面板，切換時版面不跳動。 */
function pluginPageLayout(content, actions = adminBack('/admin/settings'), before = '') {
  return `${adminHead(pluginText('title'), pluginText('subtitle'), actions)}${before}
    <section class="admin-table-panel plugin-catalog">${content}</section>`;
}

async function pluginsPage() {
  const renderId = state.renderId;
  try {
    const catalog = await api('/api/admin/plugins');
    if (renderId !== state.renderId) return '';
    pluginView.catalog = catalog;
    const requested = new URLSearchParams(location.search).get('category');
    const category = pluginCategories.includes(requested) ? requested : 'all';
    const view = adminListPreferences.get('plugins');
    if (view && category !== pluginView.category) view.page = 1;
    pluginView.category = category;
    const counts = { all: catalog.items.length, plugin: 0, theme: 0, language: 0 };
    for (const item of catalog.items) counts[item.category]++;
    const compare = new Intl.Collator(state.lang, { numeric: true, sensitivity: 'base' }).compare;
    const byName = (a, b) => compare(a.name, b.name) || compare(a.id, b.id);
    const rows = catalog.items.filter(item => category === 'all' || item.category === category).sort(byName);
    const statuses = new Set(rows.map(pluginStatus));
    const table = visible => adminTable(pluginText('title'),
      ['admin.plugins.package', 'admin.plugins.version', 'admin.plugins.status', 'admin.plugins.author', 'admin.plugins.actions'],
      visible, item => pluginCells(item, catalog),
      { actions: true, kind: 'plugins', rowAttributes: item => `data-plugin-row="${escapeHtml(item.id)}"` });
    const upload = `<button class="primary" type="button" data-plugin-upload ${pluginView.pending ? 'disabled' : ''}>${icon('plus')} ${pluginText('importPackage')}</button>
      <input type="file" id="plugin-archive" aria-label="${pluginText('importPackage')}" accept=".zip,application/zip" hidden />`;
    const tabs = `<nav class="plugin-categories" aria-label="${pluginText('category')}">
      ${pluginCategories.map(key => {
        const url = escapeHtml(pluginCategoryUrl(key));
        return `<a class="admin-tab" href="${url}" data-nav="${url}" ${category === key ? 'aria-current="page"' : ''}>${pluginText(key)}<span class="plugin-count">${number(counts[key])}</span></a>`;
      }).join('')}
    </nav>`;
    return pluginPageLayout(`${tabs}${pluginNotice(catalog)}${pluginHelp()}
      <p class="admin-surface-meta" data-plugin-processing role="status" ${pluginView.pending ? '' : 'hidden'}>${pluginText('processing')}</p>
      ${adminCollection('plugins', rows, table, {
        searchable: item => [item.name, item.description, item.author, item.id, pluginVersion(item)],
        filters: [['status', pluginText('status'), pluginStates.filter(status => statuses.has(status)).map(status => [status, pluginText(status)]),
          (item, status) => pluginStatus(item) === status]],
        orders: [
          ['nameDesc', pluginText('sort.nameDesc'), (a, b) => byName(b, a)],
          ['author', pluginText('sort.author'), (a, b) => Number(!a.author) - Number(!b.author) || compare(a.author || '', b.author || '') || byName(a, b)],
          ['versionDesc', pluginText('sort.versionDesc'), (a, b) => compare(pluginVersion(b) || '', pluginVersion(a) || '') || byName(a, b)],
        ],
        empty: pluginText('empty'),
      })}`, adminPageActions('/admin/settings', upload), pluginIssues(catalog.issues));
  } catch (error) {
    if (renderId !== state.renderId || error.message === 'AUTH_REQUIRED') return '';
    return pluginPageLayout(`<div class="admin-table-empty"><p role="alert">${escapeHtml(pluginError(error))}</p>
      <button type="button" data-plugin-retry>${pluginText('retry')}</button></div>`);
  }
}

async function showPluginDetails(item) {
  const versions = item.versions.map(({ version, compatible, minDashVersion }) => compatible ? version
    : `${version} (${minDashVersion ? pluginText('requiresDash', { version: minDashVersion }) : pluginText('incompatible')})`);
  const fields = [
    ['identifier', `<bdi>${escapeHtml(item.id)}</bdi>`], ['category', escapeHtml(pluginText(`kind.${item.category}`))],
    ['status', escapeHtml(pluginText(pluginStatus(item)))], ['version', escapeHtml(pluginVersion(item) || '—')],
    ['author', escapeHtml(item.author || '—')],
    ...(versions.length ? [['versions', escapeHtml(versions.join(', '))]] : []),
  ];
  await dialog({
    titleText: item.name,
    html: `${adminKeyValues(fields.map(([label, value]) => [pluginText(label), value]))}
      ${item.description ? `<p class="plugin-full-description">${escapeHtml(item.description)}</p>` : ''}`,
    confirmButtonText: t('common.done'),
  });
}

function setPluginProcessing(pending) {
  pluginView.pending = pending;
  const page = root.querySelector('.main');
  const status = page?.querySelector('[data-plugin-processing]');
  if (!status) return;
  status.hidden = !pending;
  for (const control of page.querySelectorAll('[data-plugin-action], [data-plugin-upload]')) {
    control.disabled = pending || control.hasAttribute('data-plugin-locked');
  }
}

/** 操作完成後把焦點留在同一列；上傳後移到新套件並短暫標示。 */
function focusPluginRow(id, highlight = false) {
  const row = id && root.querySelector(`[data-plugin-row="${CSS.escape(id)}"]`);
  const target = row?.querySelector('.table-actions > button:not(:disabled), .admin-more summary') || root.querySelector('[data-plugin-upload]');
  target?.focus({ preventScroll: !highlight });
  if (row && highlight) {
    row.dataset.pluginHighlight = '';
    setTimeout(() => delete row.dataset.pluginHighlight, 2400);
  }
}

async function updatePlugin(request, control, reload = false) {
  if (pluginView.pending) return;
  setPluginProcessing(true);
  try {
    const result = await api('/api/admin/plugins', { method: 'POST', ...request });
    if (reload) {
      const url = new URL(location.href);
      url.searchParams.delete('theme');
      location.replace(url.href);
      return;
    }
    const imported = result.imported;
    if (imported && location.pathname === '/admin/settings/plugins') {
      adminListPreferences.delete('plugins');
      history.replaceState(null, '', pluginCategoryUrl(imported.category));
    }
    await refreshBootstrap();
    setPluginProcessing(false);
    await render();
    focusPluginRow(imported?.id || control.dataset.pluginId, Boolean(imported));
    const name = result.items?.find(item => item.id === imported?.id)?.name || imported?.id;
    notify(imported ? pluginText('uploadedNamed', { name, version: imported.version }) : pluginText('saved'));
  } catch (error) {
    if (error.message !== 'AUTH_REQUIRED') notify(pluginError(error), 'error');
  } finally {
    setPluginProcessing(false);
  }
}


async function adminPterodactylPage() {
  const data = await api('/api/admin/settings/pterodactyl');
  const provider = data.provider === 'pelican' ? 'Pelican' : 'Pterodactyl';
  const apiStatus = data.apiKey.configured
    ? `<code>${escapeHtml(data.apiKey.masked)}</code> ${adminStatus(t('admin.pterodactyl.apiKeyConfigured'), 'success')}`
    : adminStatus(t('admin.pterodactyl.apiKeyMissing'));
  return `
    ${adminHead(t('admin.pterodactyl.title'), t('admin.pterodactyl.subtitle'), adminBack('/admin/settings'))}
    ${adminPanel(t('admin.pterodactyl.panelInfo'), `
      ${adminKeyValues([
        [t('admin.pterodactyl.provider'), provider],
        [t('admin.pterodactyl.panelUrl'), data.panelUrl ? `<code>${escapeHtml(data.panelUrl)}</code> ${adminCopy(data.panelUrl)}` : adminStatus(t('admin.pterodactyl.apiKeyMissing'))],
        [t('admin.pterodactyl.apiKey'), apiStatus],
      ])}
      <div class="admin-block-actions admin-panel-connection">
        <p role="status" data-panel-test-result>${t(data.configured ? 'admin.pterodactyl.connectionUntested' : 'admin.pterodactyl.connectionMissing')}</p>
        ${data.configured ? `<button class="primary" type="button" data-ptero-test>${icon('refresh')} ${t('admin.pterodactyl.connectionTest')}</button>` : ''}
      </div>
      <details class="admin-help" ${data.configured ? '' : 'open'}><summary>${t('admin.pterodactyl.apiKeyGuideTitle')}</summary>
        <p>${t('admin.pterodactyl.apiKeyGuide', { provider })}</p>
      </details>`, 'link')}
    ${adminRouteGroup('admin.pterodactyl.management.title', `
      ${adminOption('/admin/settings/panel/nodes', t('admin.pterodactyl.nodes.title'), t('admin.pterodactyl.localCount', { count: number(data.counts.nodes) }), 'server')}
      ${adminOption('/admin/settings/panel/eggs', t(data.provider === 'pelican' ? 'admin.pterodactyl.nests.eggsTitle' : 'admin.pterodactyl.nests.title'), t('admin.pterodactyl.localCount', { count: number(data.counts.eggs) }), 'gift')}
    `)}`;
}

function configuredLabel(value) {
  return badge(value, t('admin.discord.configured'), t('admin.discord.missing'));
}

async function adminDiscordSettingsPage() {
  const { oauth, discordBot } = await api('/api/admin/settings/discord');
  const publicValue = value => value ? `<code>${escapeHtml(value)}</code> ${adminCopy(value)}` : '-';
  const maskedValue = value => `${value.configured ? `<code>${escapeHtml(value.masked)}</code> ` : ''}${configuredLabel(value.configured)}`;
  return `
    ${adminHead(t('admin.discord.title'), t('admin.discord.subtitle'), adminBack('/admin/settings'))}
    <div class="admin-detail-grid">
      ${adminPanel(t('admin.discord.oauth.title'), adminKeyValues([
        [t('admin.discord.oauth.clientId'), publicValue(oauth.clientId)],
        [t('admin.discord.oauth.clientSecret'), maskedValue(oauth.clientSecret)],
        [t('admin.discord.oauth.redirectUri'), publicValue(oauth.redirectUri)],
        [t('admin.discord.oauth.status'), configuredLabel(oauth.configured)],
      ]), 'link')}
      ${adminPanel(t('admin.discord.bot.title'), adminKeyValues([
        [t('admin.discord.bot.status'), configuredLabel(discordBot.configured)],
        [t('admin.discord.bot.guildId'), publicValue(discordBot.guildId)],
        [t('admin.discord.bot.token'), maskedValue(discordBot.botToken)],
        [t('admin.discord.bot.termsRoleId'), publicValue(discordBot.termsRoleId)],
      ]), 'discord')}
    </div>`;
}


let adminApiKeyDefaults = null;

async function adminApiSettingsPage() {
  const [settings, { keys }, { requests }] = await Promise.all([
    api('/api/admin/settings/api'), api('/api/admin/api-keys'), api('/api/admin/api-requests'),
  ]);
  adminApiKeyDefaults = { scopes: settings.scopes, rateLimit: settings.default_rate_limit };
  const openApiPath = settings.endpoints.find(endpoint => endpoint.path.endsWith('/openapi.json'))?.path;
  const overview = `<div class="admin-api-overview">
    ${adminKeyValues([
      [t('admin.api.baseUrl'), `<code>${escapeHtml(settings.base_url)}</code> ${adminCopy(settings.base_url)}`],
      [t('admin.api.status'), badge(settings.enabled)],
      [t('admin.api.maxCoin'), number(settings.max_coin_adjustment)],
      [t('admin.api.cors'), escapeHtml(settings.cors_origins.join(', ') || t('admin.api.noCors'))],
      ...(openApiPath ? [[t('admin.ui.openApi'), `<code>${escapeHtml(openApiPath)}</code> ${adminCopy(openApiPath)}`]] : []),
    ])}
    <aside class="admin-help">
      <strong><code>${escapeHtml(t('admin.api.authorizationHeader'))}</code></strong>
      <p>${t('admin.api.guide')}</p>
    </aside>
  </div>`;
  const keyColumns = ['admin.api.name', 'admin.api.rateLimit', 'admin.api.scopes', 'admin.api.status', 'admin.api.expiry', 'admin.api.lastUsed', 'admin.api.actions'];
  const keyTable = rows => adminTable(t('admin.api.keys'), keyColumns, rows, adminApiKeyCells, { actions: true, kind: 'keys', numeric: [1] });
  const keyCatalog = adminCollection('keys', keys, keyTable, {
    searchable: key => [key.name, key.prefix, ...key.scopes],
    filters: [['status', t('admin.api.status'), [...new Set(keys.map(key => key.status))].map(status => [status, t(`admin.api.keyStatus.${status}`)]), (key, status) => key.status === status]],
    toolbar: `<button type="button" class="primary" data-admin-api-key-create>${icon('plus')} ${t('admin.api.create')}</button>`,
    empty: t('admin.api.empty'),
  });
  const endpointTable = rows => adminTable(t('admin.api.endpoints'), ['admin.ui.method', 'admin.api.endpoint', 'admin.api.scopes', 'admin.api.actions'], rows, endpoint => [
    adminStatus(endpoint.method, endpoint.method === 'GET' ? 'info' : 'warning'),
    `<code>${escapeHtml(endpoint.path)}</code>`,
    escapeHtml(endpoint.scope || t('admin.api.anyKey')),
    adminCopy(endpoint.path),
  ], { actions: true, kind: 'endpoints' });
  const endpoints = adminCollection('endpoints', settings.endpoints, endpointTable, {
    searchable: endpoint => [endpoint.path, endpoint.method, endpoint.scope],
  });
  const auditTable = rows => adminTable(t('admin.api.requests'), ['admin.api.time', 'admin.api.name', 'admin.ui.method', 'admin.api.endpoint', 'admin.api.status', 'admin.api.requestId'], rows, request => [
    formatDate(request.created_at),
    escapeHtml(request.key_name || request.key_id || '-'),
    adminStatus(request.method, request.method === 'GET' ? 'info' : 'neutral'),
    `<code>${escapeHtml(request.endpoint)}</code>`,
    adminStatus(request.status, httpTone(request.status)),
    `<span class="admin-copy-value"><code title="${escapeHtml(request.request_id)}">${escapeHtml(request.request_id)}</code>${adminCopy(request.request_id)}</span>`,
  ], { kind: 'audit' });
  const audit = `<p class="admin-surface-meta muted">${t('admin.api.auditHelp')}</p>` + adminCollection('audit', requests, auditTable, {
    searchable: request => [request.key_name, request.method, request.endpoint, request.status, request.request_id],
    filters: [['status', t('admin.api.status'), [2, 3, 4, 5].map(group => [String(group), `${group}xx`]), (request, value) => Math.floor(Number(request.status) / 100) === Number(value)]],
    empty: t('admin.api.noRequests'), limited: true,
  });
  return `
    ${adminHead(t('admin.api.title'), t('admin.api.subtitle'), adminBack('/admin/settings'))}
    <section class="admin-table-panel">${adminTabs('api', [
      ['overview', t('admin.ui.apiOverview'), overview],
      ['keys', t('admin.api.keys'), keyCatalog],
      ['endpoints', t('admin.api.endpoints'), endpoints],
      ['audit', t('admin.api.requests'), audit],
    ])}</section>`;
}

function httpTone(status) {
  const group = Math.floor(Number(status) / 100);
  return { 2: 'success', 3: 'info', 4: 'warning', 5: 'danger' }[group] || 'neutral';
}

function adminApiKeyCells(key) {
  const scopes = key.scopes.map(scope => `${t(`admin.api.scope.${scope}`)} (${scope})`);
  const writes = key.scopes.filter(scope => scope.endsWith(':write')).length;
  const label = t('admin.ui.scopeCount', { count: number(scopes.length), writes: number(writes) });
  return [
    `<strong>${escapeHtml(key.name)}</strong><code class="table-note">${escapeHtml(key.prefix)}…</code>`,
    `${number(key.rate_limit)} <small class="table-note">${t('admin.api.perMinute')}</small>`,
    `<button class="ghost" type="button" data-admin-text-title="${escapeHtml(t('admin.api.scopes'))}" data-admin-text="${escapeHtml(scopes.join('\n'))}">${escapeHtml(label)}</button>`,
    adminStatus(t(`admin.api.keyStatus.${key.status}`), { active: 'success', expired: 'warning', revoked: 'neutral' }[key.status]),
    key.expires_at ? formatDate(key.expires_at) : t('admin.api.never'),
    `${key.last_used_at ? formatDate(key.last_used_at) : t('admin.api.unused')}<small class="table-note">${escapeHtml(key.last_used_ip || '')}</small>`,
    `<div class="table-actions">
      ${key.status === 'active' ? adminIconAction('refresh', t('admin.api.rotate'), key.name, `data-api-key-rotate="${escapeHtml(key.id)}"`) : ''}
      ${key.revoked_at ? '' : adminIconAction('ban', t('admin.api.revoke'), key.name, `data-api-key-revoke="${escapeHtml(key.id)}"`, { danger: true })}
    </div>`,
  ];
}

function adminApiScopeFields(scopes, title) {
  return `<fieldset class="admin-dialog-section"><legend>${escapeHtml(title)}</legend>
    <div class="api-scope-fields">
      ${scopes.map(scope => `<label><input type="checkbox" name="scopes" value="${escapeHtml(scope)}" ${scope === 'status:read' ? 'checked' : ''} /><span>${escapeHtml(t(`admin.api.scope.${scope}`))}<small>${escapeHtml(scope)}</small></span></label>`).join('')}
    </div>
  </fieldset>`;
}

async function showAdminApiKeyCreate() {
  const { rateLimit, scopes } = adminApiKeyDefaults;
  const result = await adminFormDialog({
    title: t('admin.api.create'), action: t('admin.api.create'), formId: 'admin-api-key-form', size: 'wide-form',
    html: `<form id="admin-api-key-form" class="admin-dialog-form" autocomplete="off">
      <fieldset class="admin-dialog-section"><legend>${t('admin.users.basic')}</legend>
        <div class="form-grid">
          <label>${t('admin.api.name')}<input name="name" required maxlength="80" placeholder="${escapeHtml(t('admin.api.namePlaceholder'))}" /></label>
          <label>${t('admin.api.rateLimit')}<input type="number" name="rate_limit" required min="1" max="6000" value="${escapeHtml(rateLimit)}" /></label>
          <label>${t('admin.api.expiry')}<select name="expiry_days"><option value="30">${t('admin.api.days', { days: 30 })}</option><option value="90" selected>${t('admin.api.days', { days: 90 })}</option><option value="365">${t('admin.api.days', { days: 365 })}</option><option value="never">${t('admin.api.never')}</option></select></label>
        </div>
      </fieldset>
      <p class="admin-form-note muted">${t('admin.api.scopeHelp')}</p>
      ${adminApiScopeFields(scopes.filter(scope => !scope.endsWith(':write')), t('admin.ui.readScopes'))}
      ${adminApiScopeFields(scopes.filter(scope => scope.endsWith(':write')), t('admin.ui.writeScopes'))}
      <p class="admin-form-note muted" data-api-write-warning hidden>${t('admin.api.writeWarning')}</p>
    </form>`,
    setup: (form, popup) => {
      const summary = document.createElement('p');
      summary.className = 'admin-scope-summary';
      summary.setAttribute('role', 'status');
      popup.querySelector('.swal2-actions').prepend(summary);
      const update = () => {
        const selected = [...form.querySelectorAll('input[name="scopes"]:checked')];
        const writes = selected.filter(input => input.value.endsWith(':write')).length;
        summary.textContent = t('admin.api.scopeSummary', { read: number(selected.length - writes), write: number(writes) });
        form.querySelector('[data-api-write-warning]').hidden = !writes;
      };
      form.addEventListener('change', update);
      update();
    },
    submit: form => {
      const selected = form.getAll('scopes');
      if (!selected.length) throw new Error(t('errors.api.INVALID_API_KEY_SCOPES'));
      const days = form.get('expiry_days');
      return api('/api/admin/api-keys', { method: 'POST', body: JSON.stringify({
        name: form.get('name'), scopes: selected, rate_limit: Number(form.get('rate_limit')),
        expires_at: days === 'never' ? null : new Date(Date.now() + Number(days) * 86400000).toISOString(),
      }) });
    },
  });
  if (result.isConfirmed) await showCreatedApiKey(result.value);
}

async function showCreatedApiKey(data) {
  await dialog({
    title: t('admin.api.created'),
    html: `<p>${t('admin.api.showOnce')}</p><label for="created-api-key">${t('admin.api.keyLabel')}</label><textarea id="created-api-key" class="api-key-secret" readonly rows="3" spellcheck="false" autocomplete="off">${escapeHtml(data.token)}</textarea><button type="button" data-copy-api-key>${t('admin.api.copy')}</button><p role="status" id="api-key-copy-status"></p>`,
    confirmButtonText: t('admin.api.saved'), allowOutsideClick: false, allowEscapeKey: false, showCloseButton: false,
  });
  await render();
}


function input(name, value, type = 'text', attrs = '') {
  return `<input name="${escapeHtml(name)}" type="${escapeHtml(type)}" value="${escapeHtml(value ?? '')}" ${attrs} />`;
}

function normalizeHexColor(value, fallback = '#000000') {
  const hex = String(value || '').trim();
  if (!isHexColor(hex)) return fallback;
  const raw = hex.slice(1);
  const normalized = raw.length === 3 ? raw.split('').map((part) => part + part).join('') : raw;
  return `#${normalized.toLowerCase()}`;
}

function colorInput(name, value, fallback = '#000000') {
  const safeValue = normalizeHexColor(value, fallback);
  return `
    <span class="color-field" data-color-field>
      <input class="color-picker" type="color" value="${escapeHtml(safeValue)}" data-color-picker aria-label="${escapeHtml(t('admin.dashboardSettings.colorPicker'))}" />
      <input name="${escapeHtml(name)}" type="text" value="${escapeHtml(safeValue)}" placeholder="#000000" pattern="^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$" data-color-text />
    </span>
  `;
}

// Path fields for site images show a thumbnail of what the path loads, so a
// typo or a blocked address is visible before saving.
function imagePathInput(name, value) {
  const path = String(value ?? '').trim();
  return `
    <span class="image-field" data-image-field>
      <span class="image-preview" data-image-preview data-state="${path ? 'loading' : 'empty'}" data-src="${escapeHtml(path)}" aria-hidden="true">${imagePreviewContent(path)}</span>
      ${input(name, value, 'text', 'data-image-path spellcheck="false"')}
    </span>
    <small class="image-field-error" data-image-error hidden>${t('admin.dashboardSettings.imageUnavailable')}</small>
  `;
}

function imagePreviewContent(path) {
  return path ? `<img src="${escapeHtml(path)}" alt="" />${icon('alert')}` : '';
}

const imagePreviewTimers = new WeakMap();

function scheduleImagePreview(field, delay = 400) {
  clearTimeout(imagePreviewTimers.get(field));
  imagePreviewTimers.set(field, setTimeout(() => {
    const path = field.querySelector('[data-image-path]').value.trim();
    const preview = field.querySelector('[data-image-preview]');
    if (preview.dataset.src === path) return;
    preview.dataset.src = path;
    preview.dataset.state = path ? 'loading' : 'empty';
    preview.innerHTML = imagePreviewContent(path);
    field.parentElement.querySelector('[data-image-error]')?.setAttribute('hidden', '');
  }, delay));
}

// Image load and error events do not bubble, so previews listen while capturing.
for (const type of ['load', 'error']) {
  document.addEventListener(type, (event) => {
    if (!(event.target instanceof HTMLImageElement)) return;
    const preview = event.target.closest('[data-image-preview]');
    if (!preview) return;
    preview.dataset.state = type === 'load' ? 'ready' : 'error';
    preview.closest('[data-image-field]').parentElement.querySelector('[data-image-error]')?.toggleAttribute('hidden', type === 'load');
  }, true);
}

function percentRangeInput(name, value, label) {
  return `
    <span class="range-field" data-range-field>
      ${input(name, value, 'number', 'min="0" max="100" step="1" data-range-number')}
      <input type="range" min="0" max="100" step="1" value="${escapeHtml(value)}" data-range-slider aria-label="${escapeHtml(label)}" />
    </span>
  `;
}

function syncRangeInput(target) {
  const field = target.closest?.('[data-range-field]');
  if (!field) return;
  const slider = field.querySelector('[data-range-slider]');
  const value = field.querySelector('[data-range-number]');
  if (target === slider) value.value = slider.value;
  else if (target === value && value.value.trim() !== '' && Number.isFinite(Number(value.value))) slider.value = value.value;
}

async function adminDashboardSettingsPage() {
  const data = await api('/api/admin/settings/dashboard');
  const config = data.config;
  const prices = data.prices;
  const priceValue = (key) => prices[key]?.price ?? 0;
  return `
    ${adminHead(t('admin.dashboardSettings.title'), t('admin.dashboardSettings.subtitle'), adminBack('/admin/settings'))}
    <form id="admin-dashboard-settings-form" class="admin-table-panel" data-path="${escapeHtml(location.pathname + location.search)}">
      ${adminTabs('dashboard', [
      ['appearance', t('admin.dashboardSettings.brand.title'), `<section class="admin-section panel">
        <div class="panel-title-row">
          <h2>${icon('settings')} ${t('admin.dashboardSettings.brand.title')}</h2>
        </div>
        <div class="form-grid">
          <label>${t('admin.dashboardSettings.brand.name')} ${input('config.name', config.name)}</label>
          <label>${t('admin.dashboardSettings.brand.icon')} ${imagePathInput('config.ico', config.ico)}<small>${t('admin.dashboardSettings.brand.iconHelp')}</small></label>
          <label>${t('admin.dashboardSettings.brand.banner')} ${imagePathInput('config.banner', config.banner)}<small>${t('admin.dashboardSettings.brand.bannerHelp')}</small></label>
          <label>${t('admin.dashboardSettings.brand.sidebarBanner')} ${imagePathInput('config.sidebar_banner', config.sidebar_banner)}<small>${t('admin.dashboardSettings.brand.sidebarBannerHelp')}</small></label>
          <label>${t('admin.dashboardSettings.brand.background')} ${imagePathInput('config.background', config.background)}</label>
          <div class="form-divider" aria-hidden="true"></div>
          <label>${t('admin.dashboardSettings.brand.lightColor')} ${colorInput('config.light_hex_color', config.light_hex_color, '#f3f7ff')}</label>
          <label>${t('admin.dashboardSettings.brand.deepColor')} ${colorInput('config.deep_hex_color', config.deep_hex_color, '#20243c')}</label>
          <label>${t('admin.dashboardSettings.appearance.panelLightColor')} ${colorInput('config.panel_light_hex_color', config.panel_light_hex_color, '#ffffff')}</label>
          <label>${t('admin.dashboardSettings.appearance.panelDeepColor')} ${colorInput('config.panel_deep_hex_color', config.panel_deep_hex_color, '#2b304d')}</label>
          <label>
            ${t('admin.dashboardSettings.appearance.panelOpacity')}
            ${percentRangeInput('config.panel_opacity', config.panel_opacity ?? 92, t('admin.dashboardSettings.appearance.panelOpacity'))}
            <small>${t('admin.dashboardSettings.appearance.panelOpacityHelp')}</small>
          </label>
          <label>
            ${t('admin.dashboardSettings.appearance.menuOpacity')}
            ${percentRangeInput('config.menu_opacity', config.menu_opacity ?? 98, t('admin.dashboardSettings.appearance.menuOpacity'))}
            <small>${t('admin.dashboardSettings.appearance.menuOpacityHelp')}</small>
          </label>
          <label>
            ${t('admin.dashboardSettings.appearance.backgroundBlur')}
            ${percentRangeInput('config.background_blur', config.background_blur ?? 58, t('admin.dashboardSettings.appearance.backgroundBlur'))}
            <small>${t('admin.dashboardSettings.appearance.backgroundBlurHelp')}</small>
          </label>
        </div>
      </section>`],
      ['resources', t('admin.dashboardSettings.defaults.title'), `<section class="admin-section panel">
        <div class="panel-title-row"><h2>${icon('arrowUp')} ${t('admin.dashboardSettings.defaults.title')}</h2></div>
        <div class="form-grid">
          <label>${t('admin.dashboardSettings.defaults.cpu')} ${input('config.default_cpu', config.default_cpu, 'number')}</label>
          <label>${t('admin.dashboardSettings.defaults.ram')} ${input('config.default_ram', config.default_ram, 'number')}</label>
          <label>${t('admin.dashboardSettings.defaults.disk')} ${input('config.default_disk', config.default_disk, 'number')}</label>
          <label>${t('admin.dashboardSettings.defaults.server')} ${input('config.default_max_server', config.default_max_server, 'number')}</label>
          <label>${t('admin.dashboardSettings.defaults.additionalPort')} ${input('config.default_additional_port', config.default_additional_port, 'number')}</label>
          <label>${t('admin.dashboardSettings.defaults.backup')} ${input('config.default_backup', config.default_backup, 'number')}</label>
          <label>${t('admin.dashboardSettings.defaults.databases')} ${input('config.default_databases', config.default_databases, 'number')}</label>
          <label>${t('admin.dashboardSettings.defaults.coin')} ${input('config.default_coin', config.default_coin, 'number')}</label>
        </div>
      </section>`],
      ['prices', t('admin.dashboardSettings.prices.title'), `<section class="admin-section panel">
        <div class="panel-title-row"><h2>${icon('coin')} ${t('admin.dashboardSettings.prices.title')}</h2></div>
        <div class="form-grid">
          <label>${t('admin.dashboardSettings.prices.cpu')} ${input('prices.cpu', priceValue('cpu'), 'number')}</label>
          <label>${t('admin.dashboardSettings.prices.ram')} ${input('prices.ram', priceValue('ram'), 'number')}</label>
          <label>${t('admin.dashboardSettings.prices.disk')} ${input('prices.disk', priceValue('disk'), 'number')}</label>
          <label>${t('admin.dashboardSettings.prices.server')} ${input('prices.max_server', priceValue('max_server'), 'number')}</label>
          <label>${t('admin.dashboardSettings.prices.additionalPort')} ${input('prices.additional_port', priceValue('additional_port'), 'number')}</label>
          <label>${t('admin.dashboardSettings.prices.backup')} ${input('prices.backup', priceValue('backup'), 'number')}</label>
          <label>${t('admin.dashboardSettings.prices.databases')} ${input('prices.databases', priceValue('databases'), 'number')}</label>
          <label>${t('admin.dashboardSettings.prices.createServerPercent')} ${input('config.server_create_price_percent', config.server_create_price_percent ?? 0, 'number', 'min="0" max="100" step="1"')}<small>${t('admin.dashboardSettings.prices.createServerPercentHelp')}</small></label>
        </div>
      </section>`],
      ['logs', t('admin.dashboardSettings.logs.title'), `<section class="admin-section panel">
        <div class="panel-title-row"><h2>${icon('history')} ${t('admin.dashboardSettings.logs.title')}</h2></div>
        <div class="form-grid">
          <label>${t('admin.dashboardSettings.logs.retentionDays')} ${input('config.log_retention_days', config.log_retention_days ?? 90, 'number')}<small>${t('admin.dashboardSettings.logs.retentionHelp')}</small></label>
        </div>
      </section>`],
      ])}
      <div class="admin-form-actions admin-settings-save" hidden>
        <p class="admin-form-error" role="alert" data-admin-dashboard-save-error hidden></p>
        <span role="status" data-admin-dashboard-save-status></span>
        <button class="ghost" type="reset">${t('admin.dashboardSettings.discard')}</button>
        <button class="primary" type="submit">${t('admin.dashboardSettings.save')}</button>
      </div>
    </form>
  `;
}


const adminNodeDrafts = new Map();

function setNodeInputsPending(row, pending) {
  for (const field of row.querySelectorAll('input[data-original]')) field.readOnly = pending;
  row.querySelector('[data-admin-node-toggle]').disabled = pending;
}

function activationFilter(title) {
  return ['active', title, [['yes', t('common.enabled')], ['no', t('common.disabled')]], (item, value) => (item.is_active === 1) === (value === 'yes')];
}

async function adminNodesPage() {
  const { nodes } = await api('/api/admin/settings/pterodactyl/nodes');
  const sync = `<button class="primary" type="button" data-sync-nodes>${icon('refresh')} ${t('admin.nodes.sync')}</button>`;
  const table = rows => adminTable(t('admin.nodes.list'),
    ['admin.nodes.name', 'admin.nodes.displayName', 'admin.nodes.location', 'admin.nodes.memory', 'admin.nodes.storage', 'admin.nodes.status', 'admin.nodes.priority', 'admin.nodes.actions'],
    rows, nodeCells, { actions: true, kind: 'nodes', numeric: [3, 4], rowAttributes: node => `data-node-id="${escapeHtml(node.ptero_node_id)}"` });
  return `
    ${adminHead(t('admin.nodes.title'), t('admin.nodes.subtitle'), adminPageActions('/admin/settings/panel', sync))}
    <section class="admin-table-panel">
      <details class="admin-help">
        <summary>${t('admin.nodes.helpTitle')}</summary>
        <ul>
          <li>${t('admin.nodes.help.active')}</li>
          <li>${t('admin.nodes.help.priority')}</li>
          <li>${t('admin.nodes.help.delete')}</li>
        </ul>
      </details>
      ${adminCollection('nodes', nodes, table, {
        searchable: node => [node.name, node.display_name, node.location, node.fqdn, node.ptero_node_id],
        filters: [activationFilter(t('admin.nodes.status'))],
      })}
    </section>`;
}

function nodeCells(node) {
  const draft = adminNodeDrafts.get(String(node.ptero_node_id));
  const name = node.display_name || node.name;
  const field = (key, value, label, type = 'text') =>
    input(key, draft?.[key] ?? value, type, `data-original="${escapeHtml(value)}" aria-label="${escapeHtml(label)}"`);
  return [
    `<strong>${escapeHtml(node.name)}</strong><small class="table-note">${escapeHtml(t('common.nodeId', { id: node.ptero_node_id }))}</small>`,
    field('display_name', name, t('admin.nodes.displayName')),
    `${escapeHtml(node.location || '-')}<small class="table-note">${node.fqdn ? adminLongText(node.fqdn, t('admin.nodes.fqdn')) : '-'}</small>`,
    formatMib(node.max_ram),
    formatMib(node.max_disk),
    badge(node.is_active === 1),
    field('priority', node.priority, t('admin.nodes.priority'), 'number'),
    `<div class="table-actions">
        ${input('is_active', node.is_active, 'hidden')}
        <small class="admin-node-dirty" data-node-dirty ${draft ? '' : 'hidden'}>${t('admin.users.unsaved')}</small>
        ${adminIconAction('save', t('admin.nodes.save'), name, `data-admin-node-save ${draft ? '' : 'disabled'}`)}
        ${adminActiveToggle(node.is_active === 1, name, 'data-admin-node-toggle')}
        ${adminDeleteAction(t('admin.nodes.delete'), name, 'data-admin-node-delete', node.server_count)}
      </div>`,
  ];
}

function syncNodeDraft(row) {
  const inputs = [...row.querySelectorAll('input[data-original]')];
  const dirty = inputs.some(field => field.value !== field.dataset.original || field.validity.badInput);
  if (dirty) adminNodeDrafts.set(row.dataset.nodeId, rowPayload(row));
  else adminNodeDrafts.delete(row.dataset.nodeId);
  row.querySelector('[data-node-dirty]').hidden = !dirty;
  row.querySelector('[data-admin-node-save]').disabled = !dirty || inputs.some(field => !field.validity.valid);
}

async function adminNestsPage() {
  const { provider, eggs } = await api('/api/admin/settings/pterodactyl/nests');
  const pelican = provider === 'pelican';
  const title = t(pelican ? 'admin.nests.eggsTitle' : 'admin.nests.title');
  const sync = `<button class="primary" type="button" data-sync-eggs>${icon('refresh')} ${t(pelican ? 'admin.nests.syncEggs' : 'admin.nests.sync')}</button>`;
  const table = rows => adminTable(title, ['admin.nests.egg', 'admin.nests.description', 'admin.nests.status', 'admin.nests.actions'],
    rows, eggCells, { actions: true, kind: 'eggs', rowAttributes: egg => `data-egg-id="${escapeHtml(egg.egg_id)}"` });
  return `
    ${adminHead(title, t(pelican ? 'admin.nests.eggsSubtitle' : 'admin.nests.subtitle'), adminPageActions('/admin/settings/panel', sync))}
    <section class="admin-table-panel">
      <p class="admin-surface-meta">${pelican ? 'Pelican' : 'Pterodactyl'} · ${escapeHtml(t('admin.ui.eggCount', { count: number(eggs.length) }))}</p>
      ${adminCollection('eggs', eggs, table, {
        searchable: egg => [egg.egg_id, egg.egg_name, egg.egg_description, egg.egg_nests],
        filters: [activationFilter(t('admin.nests.status'))],
        orders: [['name', t('admin.plugins.sort.name'), (a, b) => String(a.egg_name).localeCompare(b.egg_name, state.lang)]],
      })}
    </section>`;
}

function panelEggUrl(eggId) {
  const panel = state.bootstrap.config.links.panel;
  if (!panel || panel === '#') return '';
  if (state.bootstrap.config.panel_provider === 'pelican') return panel;
  return `${panel.replace(/\/+$/, '')}/admin/nests/egg/${encodeURIComponent(eggId)}`;
}

function eggCells(egg) {
  const url = panelEggUrl(egg.egg_id);
  return [
    `<strong>${escapeHtml(egg.egg_name)}</strong>
      <small class="table-note">${escapeHtml(egg.egg_nests || t('admin.nests.uncategorized'))} · ${t('admin.nests.id')} ${escapeHtml(egg.egg_id)}</small>`,
    egg.egg_description ? adminLongText(egg.egg_description, egg.egg_name) : '-',
    badge(egg.is_active === 1),
    `<div class="table-actions">
        ${url ? adminIconLink('external', t('admin.nests.openPanel'), egg.egg_name, url) : ''}
        ${adminActiveToggle(egg.is_active === 1, egg.egg_name, 'data-admin-egg-toggle')}
        ${adminDeleteAction(t('admin.nests.delete'), egg.egg_name, 'data-admin-egg-delete', egg.server_count)}
      </div>`,
  ];
}

/** 節點與 Egg 的啟用／停用鍵：目前啟用時顯示暫停，停用時顯示播放。 */
function adminActiveToggle(active, name, attribute) {
  return adminIconAction(active ? 'pause' : 'play', t(active ? 'common.disable' : 'common.enable'), name, `${attribute} data-active="${active ? '1' : '0'}"`);
}

function adminFilterInput(key, name, type = 'text') {
  const label = t(key);
  return `<label>${escapeHtml(label)}<input name="${name}" type="${type}" value="${filterValue(currentFilters(), name)}" /></label>`;
}

function adminServerFilterForm() {
  const selected = currentFilters().status || '';
  const options = [
    ['', 'admin.servers.filters.allStatus'], ['running', 'status.normal'], ['installing', 'status.installing'],
    ['suspended', 'status.suspended'], ['pending_claim', 'status.pendingClaim'], ['panel_missing', 'status.panelMissing'],
  ];
  return `<form id="admin-server-filter-form" class="plugin-toolbar admin-filter-form">
    ${adminFilterInput('admin.servers.filters.keyword', 'q')}
    ${adminFilterInput('admin.servers.filters.owner', 'owner')}
    ${adminFilterInput('admin.servers.filters.node', 'node')}
    <label>${t('admin.servers.filters.status')}<select name="status">
      ${options.map(([value, label]) => `<option value="${value}" ${selected === value ? 'selected' : ''}>${t(label)}</option>`).join('')}
    </select></label>
    <div class="admin-filter-actions">
      <button class="primary" type="submit">${t('admin.servers.filters.apply')}</button>
      <button type="button" data-admin-server-filter-clear>${t('admin.servers.filters.clear')}</button>
    </div>
  </form>`;
}

function adminLogFilterForm() {
  const filters = currentFilters();
  return `<form id="log-filter-form" class="plugin-toolbar admin-filter-form">
    ${adminFilterInput('admin.logs.keyword', 'q')}
    ${adminFilterInput('admin.logs.actor', 'user')}
    <label>${t('admin.logs.type')}${logTypeSelect(filters.type || '', { admin: true })}</label>
    <div class="admin-filter-actions">
      <button class="primary" type="submit">${t('admin.logs.filter')}</button>
      <button type="button" data-log-filter-clear>${t('admin.logs.clear')}</button>
    </div>
    <details class="admin-filter-advanced" ${filters.from || filters.until ? 'open' : ''}>
      <summary>${t('admin.ui.advanced')}${icon('chevron')}</summary>
      <div class="form-grid">${adminFilterInput('admin.logs.from', 'from', 'datetime-local')}${adminFilterInput('admin.logs.until', 'until', 'datetime-local')}</div>
    </details>
  </form>`;
}

function adminServerStatusBlock(server) {
  const status = localizedStatusInfo(server.status || {}, server.status?.status || 'normal');
  return `<div class="server-status-stack">${statusBadge(server.status)}${status.detailHtml}</div>`;
}

function adminServerActions(server) {
  const suspended = server.status?.status === 'suspended' || Number(server.suspended) === 1;
  const disabled = server.status?.status === 'pending_claim';
  const changeStatus = t(suspended ? 'admin.servers.actions.unsuspend' : 'admin.servers.actions.suspend');
  return `
    <div class="table-actions">
      ${
        server.admin_url
          ? adminIconLink('external', t('admin.servers.actions.openPanel'), server.name, server.admin_url)
          : adminIconAction('external', t('admin.servers.actions.noPanelId'), '', 'disabled')
      }
      ${adminIconAction(suspended ? 'play' : 'pause', changeStatus, server.name,
        `data-admin-server-action="${suspended ? 'unsuspend' : 'suspend'}" data-admin-server-id="${server.id}" data-admin-server-name="${escapeHtml(server.name)}" ${disabled ? 'disabled' : ''}`)}
      ${adminIconAction('trash', t('admin.servers.actions.delete'), server.name, `data-admin-server-action="delete" data-admin-server-id="${server.id}"`, { danger: true })}
    </div>
  `;
}

function adminServerCells(server) {
  const ownerUrl = `/admin/users/${encodeURIComponent(server.owner_identity)}`;
  return [
    `<div class="server-name-cell">
      <span class="table-server-icon">${icon('server')}</span>
      <div><strong>${escapeHtml(server.name)}</strong><small>${escapeHtml(server.identifier || server.uuid || '-')} · #${escapeHtml(server.ptero_server_id || '-')}</small></div>
    </div>`,
    `<a class="log-actor" href="${ownerUrl}" data-nav="${ownerUrl}">${escapeHtml(server.owner_name || '-')}</a>
      <small class="table-note">${escapeHtml(server.owner_email || server.owner_discord_id || '-')}</small>`,
    `${escapeHtml(server.node_name || '-')}<small class="table-note">${escapeHtml(t('common.nodeId', { id: server.node_id || '-' }))}</small>`,
    adminServerStatusBlock(server),
    adminServerActions(server),
  ];
}


async function adminServersPage() {
  const data = await api(`/api/admin/servers${location.search}`);
  const orphans = `<button class="primary" type="button" data-admin-orphan-servers>${icon('link')} ${t('admin.servers.orphans.button')}</button>`;
  const table = rows => adminTable(t('admin.servers.title'),
    ['admin.servers.columns.name', 'admin.servers.columns.owner', 'admin.servers.columns.node', 'admin.servers.columns.status', 'admin.servers.columns.actions'],
    rows, adminServerCells, { actions: true, kind: 'servers' });
  return `
    ${adminHead(t('admin.servers.title'), t('admin.servers.subtitle'), adminPageActions('/admin', orphans))}
    ${data.panelError ? `<div class="admin-table-panel admin-table-note" role="alert">${t('admin.servers.panelError', { message: escapeHtml(localizeApiMessage(data.panelError)) })}</div>` : ''}
    <section class="admin-table-panel">
      ${adminCollection('servers', data.servers, table, { toolbar: adminServerFilterForm(), empty: t('admin.servers.empty') })}
    </section>`;
}

async function adminDataDialog(title, load, content, description = '', errorLabel = '') {
  await dialog({
    titleText: title,
    html: `${description ? `<p class="admin-form-note muted">${escapeHtml(description)}</p>` : ''}<div data-admin-dialog-content aria-busy="true">${loadingState('admin', { className: 'loading-compact' })}</div>`,
    confirmButtonText: t('common.done'),
    customClass: { popup: 'speedcloud-modal admin-modal-data' },
    didOpen: async popup => {
      const host = popup.querySelector('[data-admin-dialog-content]');
      try {
        const result = await load();
        if (host.isConnected) host.innerHTML = content(result);
      } catch (error) {
        const message = errorLabel ? t(errorLabel, { message: error.message }) : error.message;
        if (host.isConnected) host.innerHTML = adminFeedback(feedbackKind(error), message);
      } finally {
        host.removeAttribute('aria-busy');
      }
    },
  });
}

async function showAdminOrphanServers() {
  const title = t('admin.servers.orphans.title');
  await adminDataDialog(title, () => api('/api/admin/servers/orphans'), ({ orphans, pterodactylConfigured }) => {
    if (!pterodactylConfigured) {
      return `<div class="admin-orphan-state"><p>${t('admin.servers.orphans.notConfigured')}</p>
        <a class="button" href="/admin/settings/panel" data-admin-orphan-settings>${t('admin.pterodactyl.title')}</a></div>`;
    }
    if (!orphans.length) return adminFeedback('empty', t('admin.servers.orphans.empty'));
    return `<p class="admin-surface-meta">${escapeHtml(t('admin.ui.resultCount', { count: number(orphans.length) }))}</p>
    ${adminTable(title, ['admin.servers.columns.name', 'admin.servers.columns.owner', 'admin.servers.columns.node', 'admin.servers.columns.actions'], orphans, server => [
      `${server.admin_url ? `<a href="${escapeHtml(server.admin_url)}" target="_blank" rel="noopener">${escapeHtml(server.name)}</a>` : `<strong>${escapeHtml(server.name)}</strong>`}
        <small class="table-note">${escapeHtml(server.identifier || server.uuid || '-')} · #${escapeHtml(server.ptero_server_id)}</small>`,
      `${adminStatus(t(server.matched_user ? 'admin.servers.orphans.found' : 'admin.servers.orphans.notFound'), server.matched_user ? 'success' : 'warning')}
       ${server.matched_user
         ? `<strong class="table-note">${escapeHtml(server.matched_user.discord_name)}</strong><small class="table-note"><bdi>${escapeHtml(server.matched_user.discord_id)}</bdi></small>`
         : `<small class="table-note">${escapeHtml(server.owner_last_name || t('admin.servers.orphans.unsetOwner'))}</small>`}`,
      escapeHtml(server.node_name || '-'),
      `<button class="primary" type="button" data-admin-claim-server="${escapeHtml(server.ptero_server_id)}" ${server.matched_user ? '' : 'disabled'}>${icon('check')} ${t('admin.servers.actions.claim')}</button>`,
    ], { actions: true, kind: 'orphans' })}`;
  }, t('admin.ui.orphanHelp'), 'admin.servers.orphans.loadError');
}


async function adminUsersPage() {
  const load = async (view) => {
    const data = await api(`/api/admin/users?${adminListQuery(view)}`);
    return { items: data.users, total: data.total, page: data.page };
  };
  const view = adminListView('users');
  const first = await load(view);
  view.page = first.page;
  const filters = [
    ['status', t('admin.users.status'), ['normal', 'incomplete', 'banned'].map(key => [key, localizedStatusInfo({ key }, key).label])],
    ['role', t('admin.ui.role'), [['yes', t('admin.users.admin')], ['no', t('admin.ui.member')]]],
    ['guild', t('admin.users.guild'), [['yes', t('admin.users.joined')], ['no', t('admin.users.notJoined')]]],
    ['terms', t('admin.users.agreeTerms'), [['yes', t('admin.users.agreed')], ['no', t('admin.users.notAgreed')]]],
  ];
  const table = (rows) => adminTable(t('admin.users.title'),
    ['admin.users.name', 'admin.users.access', 'admin.users.status', 'admin.users.coin', 'admin.users.registeredAt', 'admin.users.actions'],
    rows, adminUserCells, { actions: true, kind: 'users', numeric: [3] });
  return `
    ${adminHead(t('admin.users.title'), t('admin.users.subtitle'), adminBack())}
    <section class="admin-table-panel">
      ${adminCollection('users', first.items, table, {
        remote: load, total: first.total, searchable: true, filters,
        extraFilters: ['role', 'guild', 'terms'],
        orders: [['name', t('admin.plugins.sort.name')], ['coins', t('admin.ui.coinOrder')]],
      })}
    </section>`;
}

function adminUserCells(user) {
  const url = `/admin/users/${encodeURIComponent(user.admin_identity)}`;
  return [
    `<div class="admin-identity">${avatar(user)}<div>
      <strong>${escapeHtml(user.discord_name)}</strong>
      <small class="table-note">${escapeHtml(user.email || '-')}</small>
      <small class="table-note"><bdi>${escapeHtml(user.discord_id)}</bdi> · ${t('admin.users.panelId')} <bdi>${escapeHtml(user.panel_id || '-')}</bdi></small>
      <small class="table-note admin-tablet-date">${formatDate(user.created_at)}</small>
    </div></div>`,
    adminTableDetails([
      ['admin.ui.role', user.admin ? t('admin.users.admin') : t('admin.ui.member')],
      ['admin.users.guild', user.in_dc_server ? t('admin.users.joined') : t('admin.users.notJoined')],
      ['admin.users.agreeTerms', user.agree_terms ? t('admin.users.agreed') : t('admin.users.notAgreed')],
    ]),
    statusBadge(user.status),
    number(user.coin),
    formatDate(user.created_at),
    `<a class="button" href="${url}" data-nav="${url}" title="${escapeHtml(t('admin.users.editTitle'))}" aria-label="${escapeHtml(t('admin.users.editAria', { name: user.discord_name }))}">${icon('pencil')} ${t('admin.users.edit')}</a>`,
  ];
}

const adminResources = [
  ['coin', 'common.coin', '', 'coin'],
  ['max_server', 'resources.serverCount', '', 'server', 'server_count'],
  ['cpu', 'resources.cpu', '%', 'cpu', 'cpu'],
  ['ram', 'resources.ram', 'MiB', 'ram', 'ram'],
  ['disk', 'resources.disk', 'MiB', 'disk', 'disk'],
  ['additional_port', 'resources.port', '', 'port', 'additional_port'],
  ['backup', 'resources.backup', '', 'backup', 'backup'],
  ['databases', 'resources.databases', '', 'database', 'databases'],
];

function adminUserResourcesForm(user, { total, used }) {
  return `<form id="admin-user-resources-form" data-identity="${escapeHtml(user.admin_identity)}" data-path="${escapeHtml(location.pathname + location.search)}">
    <p class="admin-form-note muted">${t('admin.users.quotaHelp')}</p>
    <div class="form-grid admin-resource-fields">
      ${adminResources.map(([name, label, unit, symbol, usedKey]) => {
        const allocated = usedKey ? used[usedKey] : 0;
        const help = usedKey ? t('admin.users.allocated', { value: [number(allocated), unit].filter(Boolean).join(' ') }) : t('admin.users.balance');
        return `<label>
          <span class="admin-resource-label">${icon(symbol)} ${escapeHtml(t(label))} ${unit ? `<small>${unit}</small>` : ''}</span>
          <input name="${name}" type="number" value="${escapeHtml(total[name])}" min="${Math.min(total[name], allocated)}" data-minimum="${allocated}" max="${Number.MAX_SAFE_INTEGER}" step="1" aria-describedby="admin-resource-${name}" required />
          <small id="admin-resource-${name}">${escapeHtml(help)}</small>
        </label>`;
      }).join('')}
    </div>
    <p class="admin-form-error" role="alert" data-admin-edit-error hidden></p>
    <footer class="admin-form-actions">
      <span class="muted" role="status" data-admin-edit-status></span>
      <button type="reset" class="ghost" disabled>${t('admin.users.discard')}</button>
      <button type="submit" class="primary" disabled>${t('admin.users.saveChanges')}</button>
    </footer>
  </form>`;
}

async function adminUserEditPage(path) {
  const identity = decodeURIComponent(path.slice('/admin/users/'.length));
  const { user, resources, servers } = await api(`/api/admin/users/${encodeURIComponent(identity)}`);
  const own = String(user.discord_id) === String(state.bootstrap.user.discord_id);
  const status = localizedStatusInfo(user.status, user.status?.key);
  const basic = adminKeyValues([
    [t('admin.users.email'), escapeHtml(user.email || '-')],
    [t('admin.users.panelId'), escapeHtml(user.panel_id || '-')],
    [t('admin.users.language'), escapeHtml(user.language || '-')],
    [t('admin.ui.role'), escapeHtml(user.admin ? t('admin.users.admin') : t('admin.ui.member'))],
    [t('admin.users.guild'), escapeHtml(user.in_dc_server ? t('admin.users.joined') : t('admin.users.notJoined'))],
    [t('admin.users.agreeTerms'), escapeHtml(user.agree_terms ? t('admin.users.agreed') : t('admin.users.notAgreed'))],
    ...(status.detailHtml ? [[t('admin.users.status'), status.detailHtml]] : []),
    [t('admin.users.registeredAt'), formatDate(user.created_at)],
  ]);
  return `
    <header class="page-head admin-user-detail-head">
      <div>
        <div class="page-context">${adminBreadcrumb(path)}</div>
        <div class="admin-detail-title">${avatar(user)}<div>
          <h1 class="page-title">${t('admin.users.editTitle')}</h1>
          <p class="page-subtitle admin-user-byline"><strong>${escapeHtml(user.discord_name)}</strong><bdi>${escapeHtml(user.discord_id)}</bdi>${statusBadge(user.status)}</p>
        </div></div>
      </div>
      ${adminBack('/admin/users')}
    </header>
    <div class="admin-detail-grid admin-user-detail-grid">
      ${adminPanel(t('admin.users.resources'), adminUserResourcesForm(user, resources), 'cpu')}
      <details class="admin-section panel admin-user-account-details">
        <summary class="admin-section-title">${icon('user')} ${t('admin.users.accountDetails')}</summary>
        ${basic}
      </details>
    </div>
    ${adminPanel(t('admin.users.servers'), `<div class="admin-block-actions">
      <span class="muted">${escapeHtml(servers.length ? t('admin.users.serverCount', { count: number(servers.length) }) : t('admin.users.noServers'))}</span>
      ${servers.length ? `<button type="button" data-admin-user-servers="${escapeHtml(user.admin_identity)}">${icon('server')} ${t('admin.users.viewServers')}</button>` : ''}
    </div>`, 'server')}
    <section class="admin-section panel admin-danger-zone">
      <h2 class="admin-section-title">${icon('ban')}${t('admin.users.dangerZone')}</h2>
      <div class="admin-block-actions">
        <p class="muted">${t(own ? 'admin.users.selfProtection' : 'admin.users.dangerHelp')}</p>
        ${own ? '' : `<div class="admin-actions inline">
          <button type="button" data-admin-user-ban="${escapeHtml(user.admin_identity)}" data-banned="${user.status.key === 'banned' ? '1' : '0'}">
            ${user.status.key === 'banned' ? `${icon('play')} ${t('admin.users.unban')}` : `${icon('ban')} ${t('admin.users.ban')}`}
          </button>
          <button class="danger" type="button" data-admin-user-delete="${escapeHtml(user.admin_identity)}" data-user-name="${escapeHtml(user.discord_name)}" data-user-discord-id="${escapeHtml(user.discord_id)}">${icon('trash')} ${t('admin.users.delete')}</button>
        </div>`}
      </div>
    </section>`;
}

function adminResourceEdits(form) {
  return Object.fromEntries([...form.querySelectorAll('input[name]')].filter(field => field.valueAsNumber !== Number(field.defaultValue))
    .map(field => [field.name, field.value]));
}

function syncAdminResourceForm(form) {
  const edits = adminResourceEdits(form);
  const changed = Object.keys(edits).length > 0;
  for (const field of form.querySelectorAll('input[data-minimum]')) {
    field.min = Object.hasOwn(edits, field.name) ? field.dataset.minimum : Math.min(Number(field.defaultValue), Number(field.dataset.minimum));
  }
  const pending = form.dataset.saving === 'true';
  form.querySelector('[type="submit"]').disabled = pending || !changed || ![...form.elements].every(field => field.validity.valid);
  form.querySelector('[type="reset"]').disabled = pending || !changed;
  const status = form.querySelector('[data-admin-edit-status]');
  const message = pending ? t('admin.ui.saving') : changed ? t('admin.users.unsaved') : '';
  if (status.textContent !== message) status.textContent = message;
}

function adminEditForm() { return root.querySelector('#admin-user-resources-form'); }

let dashboardSettingsSaving = false;

function currentAdminEditForm() {
  return adminEditForm() || root.querySelector('#admin-dashboard-settings-form');
}

function adminFormEdits(form) {
  if (form.id === 'admin-user-resources-form') return adminResourceEdits(form);
  return Object.fromEntries([...form.querySelectorAll('input[name]')]
    .filter(field => field.value !== field.defaultValue).map(field => [field.name, field.value]));
}

function syncAdminDashboardForm(form) {
  const fields = Object.keys(adminFormEdits(form)).map(name => form.elements.namedItem(name));
  const pending = dashboardSettingsSaving;
  for (const field of form.querySelectorAll('[data-image-field]')) scheduleImagePreview(field);
  const actions = form.querySelector('.admin-settings-save');
  actions.hidden = !pending && !fields.length;
  for (const field of form.querySelectorAll('input, .admin-settings-save button')) field.disabled = pending;
  const feedback = form.querySelector('[data-admin-dashboard-save-status]');
  const message = pending ? t('admin.ui.saving') : fields.length ? t('admin.dashboardSettings.saveScope') : '';
  if (feedback.textContent !== message) feedback.textContent = message;
  for (const tab of form.querySelectorAll('[role="tab"]')) {
    const panel = document.getElementById(tab.getAttribute('aria-controls'));
    const dirty = fields.some(field => panel.contains(field));
    tab.dataset.dirty = String(dirty);
    if (dirty) tab.setAttribute('aria-label', t('admin.dashboardSettings.dirtyTab', { tab: tab.textContent.trim() }));
    else tab.removeAttribute('aria-label');
  }
  if (form.contains(document.activeElement)) revealDashboardField(document.activeElement);
}

function revealDashboardField(field) {
  if (!field.matches('input')) return;
  const actions = field.form?.querySelector('.admin-settings-save:not([hidden])');
  if (actions && field.getBoundingClientRect().bottom > actions.getBoundingClientRect().top) {
    field.scrollIntoView({ block: 'center', behavior: 'instant' });
  }
}

async function confirmAdminEdits(form = currentAdminEditForm()) {
  if (!form || !Object.keys(adminFormEdits(form)).length) return true;
  if (form.dataset.saving === 'true' || dashboardSettingsSaving) return false;
  return (await confirmDialog(t('admin.users.unsaved'), t('admin.users.leaveConfirm'), t('admin.dashboardSettings.discard'))).isConfirmed;
}

async function saveAdminResources(form) {
  if (form.dataset.saving === 'true' || !form.reportValidity()) return;
  const changes = adminResourceEdits(form);
  if (!Object.keys(changes).length) return;
  const errorBox = form.querySelector('[data-admin-edit-error]');
  errorBox.hidden = true;
  form.dataset.saving = 'true';
  syncAdminResourceForm(form);
  const fields = [...form.querySelectorAll('input[name]')];
  fields.forEach(field => { field.readOnly = true; });
  try {
    const data = await api(`/api/admin/users/${encodeURIComponent(form.dataset.identity)}/resources`, {
      method: 'POST', body: JSON.stringify(changes),
    });
    if (form.isConnected) {
      form.outerHTML = adminUserResourcesForm(data.user, data.resources);
      adminEditForm().querySelector('[data-admin-edit-status]').textContent = t('admin.users.resourceUpdated');
    }
    notify(t('admin.users.resourceUpdated'));
  } catch (error) {
    if (error.message !== 'AUTH_REQUIRED') {
      errorBox.textContent = error.message;
      errorBox.hidden = false;
    }
  } finally {
    delete form.dataset.saving;
    fields.forEach(field => { field.readOnly = false; });
    syncAdminResourceForm(form);
  }
}


function codeRewards(code) {
  const rewards = [
    ['prize_coin', 'common.coin', ''],
    ['prize_cpu', 'resources.cpu', '%'],
    ['prize_ram', 'resources.ram', ' MiB'],
    ['prize_disk', 'resources.disk', ' MiB'],
    ['prize_databases', 'resources.databases', ''],
    ['prize_backup', 'resources.backup', ''],
    ['prize_port', 'resources.port', ''],
    ['prize_server', 'resources.server', ''],
  ].filter(([key]) => Number(code[key]) > 0)
    .map(([key, label, unit]) => `${t(label)} ${number(code[key])}${unit}`);
  if (!rewards.length) return `<span class="muted">${t('admin.codes.noReward')}</span>`;
  const overflow = rewards.length > 2 ? `<button type="button" data-admin-text-title="${escapeHtml(t('admin.ui.rewards'))}" data-admin-text="${escapeHtml(rewards.join('\n'))}">${escapeHtml(t('admin.ui.moreRewards', { count: number(rewards.length - 2) }))}</button>` : '';
  return `<div class="code-rewards">${rewards.slice(0, 2).map(value => `<span>${escapeHtml(value)}</span>`).join('')}${overflow}</div>`;
}

function codeWindow(code) {
  const from = code.valid_from ? formatDate(code.valid_from) : '';
  const until = code.valid_until ? formatDate(code.valid_until) : '';
  const start = from ? t('admin.codes.startsAt', { time: escapeHtml(from) }) : t('admin.codes.startsImmediately');
  const end = until ? t('admin.codes.endsAt', { time: escapeHtml(until) }) : t('admin.codes.unlimitedPeriod');
  return `<div class="code-period"><span>${start}</span><span>${end}</span></div>`;
}

function codeTypeLabel(code) {
  return code.type === 'reusable' ? t('admin.codes.typeReusable') : t('admin.codes.typeSingle');
}

function codeStatus(code) {
  const now = Date.now();
  const from = code.valid_from ? new Date(code.valid_from).getTime() : 0;
  const until = code.valid_until ? new Date(code.valid_until).getTime() : 0;
  if (code.is_active !== 1) return { key: 'inactive', label: t('common.disabled'), detail: t('admin.codes.disabledDetail') };
  if (from && from > now) return { key: 'pending', label: t('admin.codes.pending'), detail: t('admin.codes.pendingDetail') };
  if (until && until < now) return { key: 'expired', label: t('admin.codes.expired'), detail: t('admin.codes.expiredDetail') };
  if (Number(code.max_uses || 0) > 0 && Number(code.used_count || 0) >= Number(code.max_uses || 0)) {
    return { key: 'exhausted', label: t('admin.codes.exhausted'), detail: t('admin.codes.exhaustedDetail') };
  }
  return { key: 'good', label: t('admin.codes.active'), detail: t('admin.codes.activeDetail') };
}


function codeStatusBadge(code) {
  const status = codeStatus(code);
  return adminStatus(status.label, { good: 'success', pending: 'warning', expired: 'warning', exhausted: 'neutral' }[status.key], status.detail);
}

/** 目前清單的兌換碼資料，編輯對話框從這裡帶入原本的設定。 */
const adminCodeRecords = new Map();

async function adminCodesPage() {
  const load = async (view) => {
    const data = await api(`/api/admin/codes?${adminListQuery(view)}`);
    adminCodeRecords.clear();
    for (const code of data.codes) adminCodeRecords.set(code.code, code);
    return { items: data.codes, total: data.total, page: data.page };
  };
  const view = adminListView('codes');
  const first = await load(view);
  view.page = first.page;
  const create = `<button class="primary" type="button" data-admin-code-create>${icon('plus')} ${t('admin.codes.create')}</button>`;
  const table = rows => adminTable(t('admin.codes.title'),
    ['admin.codes.code', 'admin.codes.reward', 'admin.codes.use', 'admin.codes.period', 'admin.codes.type', 'admin.codes.status', 'admin.codes.createdAt', 'admin.codes.actions'],
    rows, adminCodeCells, { actions: true, kind: 'codes', numeric: [2] });
  return `
    ${adminHead(t('admin.codes.title'), t('admin.codes.subtitle'), adminPageActions('/admin', create))}
    <section class="admin-table-panel">
      ${adminCollection('codes', first.items, table, {
        remote: load, total: first.total, searchable: true,
        filters: [
          ['status', t('admin.codes.status'), [['good', t('admin.codes.active')], ['pending', t('admin.codes.pending')],
            ['expired', t('admin.codes.expired')], ['exhausted', t('admin.codes.exhausted')], ['inactive', t('common.disabled')]]],
          ['type', t('admin.codes.type'), [['single', t('admin.codes.typeSingle')], ['reusable', t('admin.codes.typeReusable')]]],
        ],
      })}
    </section>`;
}

function adminCodeCells(code) {
  const active = code.is_active === 1;
  const codeValue = escapeHtml(code.code);
  return [
    `<strong>${codeValue}</strong>`,
    codeRewards(code),
    `${number(code.used_count)} / ${code.max_uses === 0 ? t('admin.codes.unlimited') : number(code.max_uses)}`,
    codeWindow(code),
    codeTypeLabel(code),
    codeStatusBadge(code),
    formatDate(code.created_at),
    `<div class="table-actions">
      ${adminIconAction(active ? 'pause' : 'play', t(active ? 'admin.codes.disable' : 'admin.codes.enable'), code.code, `data-admin-code-toggle data-code="${codeValue}" data-active="${active ? '1' : '0'}"`)}
      ${adminIconAction('pencil', t('admin.codes.edit'), code.code, `data-admin-code-edit data-code="${codeValue}"`)}
      ${adminIconAction('trash', t('admin.codes.delete'), code.code, `data-admin-code-delete data-code="${codeValue}"`, { danger: true })}
    </div>`,
  ];
}

async function adminLogsPage() {
  const { logs } = await api(`/api/admin/logs${location.search}`);
  const table = rows => adminTable(t('admin.logs.title'), ['admin.logs.actor', 'admin.logs.operation', 'admin.logs.description', 'admin.logs.time'], rows, log => {
    const url = `/admin/users/${encodeURIComponent(log.actor_identity || `discord-${log.discord_id}`)}`;
    const operation = logTypeLabel(log.operate_type);
    const description = formatLogDetail(log);
    return [
      `<a class="log-actor" href="${url}" data-nav="${url}">${escapeHtml(log.actor_name || log.discord_name || log.email || log.discord_id || '-')}</a>
        <small class="table-note"><bdi>${escapeHtml(log.discord_id || '')}</bdi></small>`,
      adminStatus(operation, 'info'),
      description ? adminLongText(description, operation) : '-',
      `<time>${formatDate(log.operate_at)}</time>`,
    ];
  }, { kind: 'logs' });
  return `
    ${adminHead(t('admin.logs.title'), t('admin.logs.subtitle'), adminBack())}
    <section class="admin-table-panel">
      ${adminCollection('logs', logs, table, { toolbar: adminLogFilterForm(), limited: true })}
    </section>`;
}

async function pageContent(path) {
  if (/^\/admin(?:\/|$)/.test(path) && !state.bootstrap.user.admin) return adminLockedPage();
  if (path === '/dashboard') return dashboardPage();
  if (path.startsWith('/dashboard/servers/')) return serverDetailPage(path);
  if (path === '/servers/create') return createPage();
  if (path === '/resources') return resourcesPage();
  if (path === '/redeem') return redeemPage();
  if (path === '/logs') return logsPage();
  if (path === '/admin') return adminPage();
  if (path === '/admin/servers') return adminServersPage();
  if (path === '/admin/settings') return adminSettingsPage();
  if (path === '/admin/settings/dashboard-management') return dashboardManagementPage();
  if (path === '/admin/settings/plugins') return pluginsPage();
  if (path === '/admin/settings/update') return adminUpdatePage();
  if (path === '/admin/settings/panel' || path === '/admin/settings/pterodactyl') return adminPterodactylPage();
  if (path === '/admin/settings/api') return adminApiSettingsPage();
  if (path === '/admin/settings/discord') return adminDiscordSettingsPage();
  if (path === '/admin/settings/dashboard') return adminDashboardSettingsPage();
  if (path === '/admin/settings/panel/nodes' || path === '/admin/settings/pterodactyl/nodes') return adminNodesPage();
  if (path === '/admin/settings/panel/eggs' || path === '/admin/settings/pterodactyl/nests') return adminNestsPage();
  if (path === '/admin/users') return adminUsersPage();
  if (path.startsWith('/admin/users/')) return adminUserEditPage(path);
  if (path === '/admin/codes') return adminCodesPage();
  if (path === '/admin/logs') return adminLogsPage();
  return dashboardPage();
}

async function render() {
  const renderId = ++state.renderId;
  if (!state.bootstrap) await refreshBootstrap();
  if (renderId !== state.renderId) return;
  if (location.pathname.startsWith('/auth/login')) {
    renderLogin();
    return;
  }
  if (!state.bootstrap.user) {
    history.replaceState(null, '', '/auth/login');
    renderLogin();
    return;
  }
  const legacyPanelPaths = {
    '/admin/settings/pterodactyl': '/admin/settings/panel',
    '/admin/settings/pterodactyl/nodes': '/admin/settings/panel/nodes',
    '/admin/settings/pterodactyl/nests': '/admin/settings/panel/eggs',
  };
  if (legacyPanelPaths[location.pathname]) {
    history.replaceState(null, '', legacyPanelPaths[location.pathname]);
  }
  const knownPaths = ['/dashboard', '/servers/create', '/resources', '/redeem', '/logs', '/admin', '/admin/servers', '/admin/settings', '/admin/settings/panel', '/admin/settings/panel/nodes', '/admin/settings/panel/eggs', '/admin/settings/pterodactyl', '/admin/settings/pterodactyl/nodes', '/admin/settings/pterodactyl/nests', '/admin/settings/discord', '/admin/settings/api', '/admin/settings/dashboard', '/admin/settings/dashboard-management', '/admin/settings/plugins', '/admin/settings/update', '/admin/users', '/admin/codes', '/admin/logs'];
  if (!knownPaths.includes(location.pathname) && !location.pathname.startsWith('/dashboard/servers/') && !location.pathname.startsWith('/admin/users/')) {
    history.replaceState(null, '', '/dashboard');
  }
  const showResources = ['/servers/create', '/resources'].includes(location.pathname) || location.pathname.startsWith('/dashboard/servers/');
  const path = location.pathname;
  if (path === '/admin/settings/plugins') {
    setShellContent(pluginPageLayout(loadingState('admin')), false);
  } else if (/^\/admin(?:\/|$)/.test(path) && root.querySelector('.main')?.dataset.adminPath !== path) {
    setShellContent(`<div class="admin-table-panel" aria-busy="true">${loadingState('admin')}</div>`, false);
  } else if (!root.querySelector('.app-shell')) {
    setShellContent(`<div class="loading-page" aria-busy="true">${loadingState('member')}</div>`, showResources);
  } else {
    syncShellState();
  }
  try {
    const content = await pageContent(path);
    if (renderId !== state.renderId || location.pathname !== path) return;
    const replacesLoader = Boolean(root.querySelector('.main .loading-state'));
    setShellContent(content, ['/servers/create', '/resources'].includes(location.pathname) || location.pathname.startsWith('/dashboard/servers/'));
    if (replacesLoader) revealLoadedContent();
    if (path === '/dashboard') hydrateDashboardServers(renderId);
  } catch (error) {
    if (renderId !== state.renderId) return;
    if (error.message !== 'AUTH_REQUIRED') {
      const kind = feedbackKind(error);
      const titleKey = kind === 'offline' ? 'offlineTitle' : 'errorTitle';
      setShellContent(path.startsWith('/admin')
        ? `<section class="admin-table-panel">${adminFeedback(kind, error.message, { title: t(`admin.feedback.${titleKey}`), action: pageRetryButton('admin') })}</section>`
        : `<div class="feedback-page">${friendlyEmpty(t(`feedback.${titleKey}`), error.message, pageRetryButton(), { kind })}</div>`, showResources);
    }
  }
}

function rowPayload(row) {
  return Object.fromEntries(Array.from(row.querySelectorAll('input, select, textarea')).map((input) => [input.name, input.value]));
}

async function postAndRefresh(path, body, successMessage, control, onSuccess) {
  if (control) control.disabled = true;
  try {
    await api(path, { method: 'POST', body: JSON.stringify(body || {}) });
    onSuccess?.();
    notify(successMessage);
    await refreshBootstrap();
    await render();
  } catch (error) {
    if (error.message !== 'AUTH_REQUIRED') notify(error.message, 'error');
  } finally {
    if (control) control.disabled = false;
  }
}

function swalInput(label, name, value = '', type = 'number', attrs = '') {
  return `<label>${escapeHtml(label)}<input name="${escapeHtml(name)}" type="${escapeHtml(type)}" value="${escapeHtml(value ?? '')}" ${attrs} /></label>`;
}

async function showAdminUserServers(identity) {
  const title = t('admin.users.servers');
  await adminDataDialog(title, () => api(`/api/admin/users/${encodeURIComponent(identity)}`), ({ user, servers }) => `
    <p class="admin-surface-meta">${escapeHtml(t('admin.users.serversTitle', { name: user.discord_name }))} · ${escapeHtml(t('admin.users.serverCount', { count: number(servers.length) }))}</p>
    ${adminTable(title, ['admin.servers.columns.name', 'resources.cpu', 'resources.ram', 'resources.disk'], servers, server => [
      `<div class="server-name-cell"><span class="table-server-icon">${icon('server')}</span><div><strong>${escapeHtml(server.name)}</strong>
        <small>${escapeHtml(server.identifier || server.uuid || '-')}</small></div></div>`,
      `${number(server.cpu)}%`, formatMib(server.ram), formatMib(server.disk),
    ], { empty: t('admin.users.noServers'), numeric: [1, 2, 3] })}`);
}

async function adminFormDialog({ title, html, formId, action, submit, size = 'form', icon: symbol, setup }) {
  const swal = getSwal();
  if (!swal) {
    notify(t('status.error'), 'error');
    return { isConfirmed: false };
  }
  return dialog({
    titleText: title,
    html,
    icon: symbol,
    customClass: { popup: `speedcloud-modal admin-modal-${size}` },
    showCancelButton: true,
    showLoaderOnConfirm: true,
    allowOutsideClick: () => !swal?.isLoading(),
    allowEscapeKey: () => !swal?.isLoading(),
    confirmButtonText: action,
    didOpen: popup => {
      const form = popup.querySelector('form');
      form.addEventListener('submit', event => {
        event.preventDefault();
        if (!swal.isLoading()) swal.clickConfirm();
      });
      setup?.(form, popup);
    },
    preConfirm: async () => {
      const form = document.getElementById(formId);
      if (!form?.reportValidity()) return false;
      const close = swal.getCloseButton();
      if (close) close.disabled = true;
      try {
        return await submit(new FormData(form));
      } catch (error) {
        if (error.message !== 'AUTH_REQUIRED') swal.showValidationMessage(escapeHtml(error.message));
        return false;
      } finally {
        if (close) close.disabled = false;
      }
    },
  });
}

async function showAdminBanDialog(identity, isBanned) {
  const data = await api(`/api/admin/users/${encodeURIComponent(identity)}`);
  if (isBanned) {
    const confirmed = await confirmDialog(t('admin.users.unbanConfirmTitle'), t('admin.users.unbanConfirmBody', { name: data.user.discord_name }), t('admin.users.unban'));
    if (!confirmed.isConfirmed) return;
    await api(`/api/admin/users/${encodeURIComponent(identity)}/ban`, {
      method: 'POST',
      body: JSON.stringify({ ban: false }),
    });
    notify(t('admin.users.unbanned'));
    render();
    return;
  }

  const result = await adminFormDialog({
    icon: 'warning',
    title: t('admin.users.banTitle', { name: data.user.discord_name }),
    formId: 'admin-ban-form',
    action: t('admin.users.ban'),
    html: `
      <form id="admin-ban-form" class="swal-form-grid single">
        ${swalInput(t('admin.users.banReason'), 'ban_reason', '', 'text', `placeholder="${t('admin.users.banReasonPlaceholder')}" required`)}
        <label>${t('admin.users.banDuration')}<select data-ban-duration>
          <option value="until">${t('admin.users.banUntil')}</option>
          <option value="permanent">${t('admin.users.banPermanent')}</option>
        </select></label>
        ${swalInput(t('admin.users.banExpiry'), 'ban_expiry', '', 'datetime-local', 'required')}
      </form>
    `,
    setup: form => {
      const duration = form.querySelector('[data-ban-duration]');
      const expiry = form.elements.ban_expiry;
      duration.addEventListener('change', () => {
        const permanent = duration.value === 'permanent';
        expiry.disabled = permanent;
        expiry.closest('label').hidden = permanent;
      });
    },
    submit: form => api(`/api/admin/users/${encodeURIComponent(identity)}/ban`, {
      method: 'POST',
      body: JSON.stringify({ ban: true, ...Object.fromEntries(form) }),
    }),
  });
  if (!result.isConfirmed) return;
  notify(t('admin.users.banned'));
  render();
}

async function showAdminServerSuspendDialog(serverId, serverName) {
  const result = await adminFormDialog({
    icon: 'warning',
    title: t('admin.servers.suspend.title', { name: serverName || `#${serverId}` }),
    formId: 'admin-server-suspend-form',
    action: t('admin.servers.actions.suspend'),
    html: `
      <form id="admin-server-suspend-form" class="swal-form-grid single">
        ${swalInput(t('admin.servers.suspend.reason'), 'suspend_reason', '', 'text', `placeholder="${t('admin.servers.suspend.reasonPlaceholder')}" required`)}
        ${swalInput(t('admin.servers.suspend.expiry'), 'suspend_expiry', '', 'datetime-local')}
        <p class="muted">${t('admin.servers.suspend.permanentHint')}</p>
      </form>
    `,
    submit: form => api(`/api/admin/servers/${encodeURIComponent(serverId)}/suspend`, {
      method: 'POST',
      body: JSON.stringify(Object.fromEntries(form)),
    }),
  });
  if (!result.isConfirmed) return;
  notify(t('admin.servers.suspended'));
  render();
}


/** 把儲存的 ISO 時間轉成 datetime-local 欄位使用的本地時間。 */
function localDateTimeValue(value) {
  const date = value ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) return '';
  const pad = part => String(part).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

const codeResourceRewards = [
  ['prize_cpu', () => `${t('resources.cpu')} (%)`], ['prize_ram', () => `${t('resources.ram')} (MB)`],
  ['prize_disk', () => `${t('resources.disk')} (MB)`], ['prize_databases', () => t('resources.databases')],
  ['prize_backup', () => t('resources.backup')], ['prize_port', () => t('resources.port')], ['prize_server', () => t('resources.server')],
];

/** 建立或編輯兌換碼。編輯時帶入原本設定，兌換碼本身不能改。 */
async function showAdminCodeDialog(code = null) {
  const editing = Boolean(code);
  const reusable = code?.type === 'reusable';
  const resources = codeResourceRewards.filter(([name]) => Number(code?.[name]) > 0).length;
  const codeField = editing
    ? `<label class="full">${t('admin.codes.code')}
        <input name="code" value="${escapeHtml(code.code)}" disabled />
        <small>${t('admin.codes.codeFixed')}</small>
      </label>`
    : `<label class="full">${t('admin.codes.code')}
        <span class="inline-input">
          <input name="code" placeholder="${escapeHtml(t('admin.codes.codePlaceholder'))}" />
          <button type="button" data-random-code>${t('admin.codes.random')}</button>
        </span>
      </label>`;
  const result = await adminFormDialog({
    title: t(editing ? 'admin.codes.editTitle' : 'admin.codes.createTitle'),
    action: t(editing ? 'common.save' : 'admin.codes.create'), formId: 'admin-code-form', size: 'wide-form',
    html: `<form id="admin-code-form" class="admin-dialog-form">
      <fieldset class="admin-dialog-section"><legend>${t('admin.users.basic')}</legend>
        <div class="form-grid">
          ${codeField}
          <label>${t('admin.codes.type')}
            <select name="type">
              <option value="single" ${reusable ? '' : 'selected'}>${t('admin.codes.typeSingle')}</option>
              <option value="reusable" ${reusable ? 'selected' : ''}>${t('admin.codes.typeReusable')}</option>
            </select>
          </label>
          <label data-code-usage ${reusable ? '' : 'hidden'}>${t('admin.codes.maxUses')}
            <input name="max_uses" type="number" min="0" step="1" value="${escapeHtml(reusable ? code.max_uses : 1)}" ${reusable ? '' : 'disabled'} required />
            <small>${t('admin.codes.maxUsesHelp')}${editing ? ` ${escapeHtml(t('admin.codes.usedSoFar', { count: number(code.used_count) }))}` : ''}</small>
          </label>
        </div>
      </fieldset>
      <fieldset class="admin-dialog-section"><legend>${t('admin.codes.reward')}</legend>
        <div class="form-grid">
          ${swalInput(t('common.coin'), 'prize_coin', code?.prize_coin ?? 0)}
          <details class="admin-code-rewards full" ${resources ? 'open' : ''}><summary>${t('admin.codes.addResources')}<span data-code-resource-count>${resources ? ` (${number(resources)})` : ''}</span></summary>
            <div class="form-grid">
              ${codeResourceRewards.map(([name, label]) => swalInput(label(), name, code?.[name] ?? 0)).join('')}
            </div>
          </details>
        </div>
      </fieldset>
      <fieldset class="admin-dialog-section"><legend>${t('admin.codes.period')}</legend>
        <div class="form-grid">
          ${swalInput(t('admin.codes.startTime'), 'valid_from', localDateTimeValue(code?.valid_from), 'datetime-local')}
          ${swalInput(t('admin.codes.endTime'), 'valid_until', localDateTimeValue(code?.valid_until), 'datetime-local')}
        </div>
        <small>${t('admin.codes.periodHelp')}</small>
      </fieldset>
    </form>`,
    setup: form => {
      const type = form.elements.type;
      const uses = form.elements.max_uses;
      type.addEventListener('change', () => {
        uses.disabled = type.value !== 'reusable';
        uses.closest('[data-code-usage]').hidden = uses.disabled;
      });
      const rewards = form.querySelector('.admin-code-rewards');
      const count = rewards.querySelector('[data-code-resource-count]');
      rewards.addEventListener('invalid', () => { rewards.open = true; }, true);
      rewards.addEventListener('input', () => {
        const filled = [...rewards.querySelectorAll('input')].filter(field => Number(field.value) > 0).length;
        count.textContent = filled ? ` (${number(filled)})` : '';
      });
    },
    submit: form => api(editing ? `/api/admin/codes/${encodeURIComponent(code.code)}/update` : '/api/admin/codes',
      { method: 'POST', body: JSON.stringify(Object.fromEntries(form)) }),
  });
  if (!result.isConfirmed) return;
  notify(t(editing ? 'admin.codes.updated' : 'admin.codes.created'));
  await render();
}

async function handleClick(event) {
  const adminTab = event.target.closest('[data-admin-tab]');
  if (adminTab) { selectAdminTab(adminTab); return; }
  const adminPageButton = event.target.closest('[data-admin-page]');
  if (adminPageButton) {
    const step = adminPageButton.dataset.adminPage;
    updateAdminCollection(adminPageButton, view => { view.page += Number(step); }, `[data-admin-page="${step}"]`);
    return;
  }
  const adminText = event.target.closest('[data-admin-text]');
  if (adminText) {
    await dialog({ titleText: adminText.dataset.adminTextTitle, text: adminText.dataset.adminText, confirmButtonText: t('common.done') });
    return;
  }
  const copy = event.target.closest('[data-admin-copy]');
  if (copy) {
    try {
      await navigator.clipboard.writeText(copy.dataset.adminCopy);
      notify(t('admin.api.copied'));
    } catch {
      await dialog({ titleText: t('admin.ui.copy'), html: `<textarea class="admin-copy-field" aria-label="${escapeHtml(t('admin.ui.copy'))}" readonly>${escapeHtml(copy.dataset.adminCopy)}</textarea>`, confirmButtonText: t('common.done') });
    }
    return;
  }
  const pageRetry = event.target.closest('[data-page-retry]');
  if (pageRetry) {
    // Show the loader where the failure stood, so a slow retry still answers the click.
    const host = pageRetry.closest('.feedback-page, .admin-table-panel');
    if (host) host.innerHTML = loadingState(host.matches('.admin-table-panel') ? 'admin' : 'member');
    await render();
    return;
  }
  if (state.userDockOpen && !event.target.closest('.sidebar-user-area')) {
    state.userDockOpen = false;
    state.languageMenuOpen = false;
    syncShellState();
  }
  for (const menu of root.querySelectorAll('.admin-more[open]')) {
    if (!menu.contains(event.target)) {
      menu.open = false;
    } else if (event.target.closest('.admin-more-actions button:not(:disabled)')) {
      menu.open = false;
      menu.querySelector('summary')?.focus({ preventScroll: true });
    }
  }
  if (event.target.closest('[data-update-check]')) {
    const button = event.target.closest('[data-update-check]');
    await refreshUpdatePage(() => api('/api/admin/update/check', { method: 'POST' }), button);
    return;
  }
  const updateInstall = event.target.closest('[data-update-install]');
  if (updateInstall && !updateInstall.disabled) {
    await startAdminUpdate(updateInstall);
    return;
  }
  if (event.target.closest('[data-update-reload]')) {
    location.reload();
    return;
  }
  const updateDismiss = event.target.closest('[data-update-dismiss]');
  if (updateDismiss) {
    const confirm = updateDismiss.dataset.updateDismiss === 'confirm';
    if (confirm && !(await confirmDialog(t('admin.update.progress.resolve'), t('admin.update.progress.resolveConfirm'), t('admin.update.progress.resolve'), true)).isConfirmed) return;
    await refreshUpdatePage(() => api('/api/admin/update/dismiss', { method: 'POST', body: JSON.stringify({ confirm }) }), updateDismiss);
    return;
  }
  if (event.target.closest('[data-plugin-upload]')) {
    document.getElementById('plugin-archive')?.click();
    return;
  }
  const detailsButton = event.target.closest('[data-plugin-details]');
  if (detailsButton) {
    const item = pluginView.catalog?.items.find(item => item.id === detailsButton.dataset.pluginDetails);
    if (item) await showPluginDetails(item);
    return;
  }
  if (event.target.closest('[data-plugin-retry]')) {
    await render();
    return;
  }
  const pluginButton = event.target.closest('[data-plugin-action]');
  if (pluginButton) {
    if (pluginView.pending || pluginButton.disabled) return;
    const { pluginAction: action, pluginId: id, pluginVersion: version } = pluginButton.dataset;
    if (action === 'remove' || action === 'uninstall') {
      const name = pluginView.catalog?.items.find(item => item.id === id)?.name || id;
      const remove = action === 'remove';
      pluginButton.disabled = true;
      let confirmed;
      try {
        confirmed = (await confirmDialog(pluginText(`${action}Title`, { name }), pluginText(`${action}Confirm`), pluginText(action), remove)).isConfirmed;
      } finally { pluginButton.disabled = false; }
      if (!confirmed) {
        (pluginButton.closest('.admin-more')?.querySelector('summary') || pluginButton).focus();
        return;
      }
    }
    await updatePlugin({ body: JSON.stringify({ action, id, version }) }, pluginButton, pluginButton.hasAttribute('data-plugin-reload'));
    return;
  }
  const copyKey = event.target.closest('[data-copy-api-key]');
  if (copyKey) {
    const field = document.getElementById('created-api-key');
    try {
      await navigator.clipboard.writeText(field.value);
      document.getElementById('api-key-copy-status').textContent = t('admin.api.copied');
    } catch {
      field.focus(); field.select();
      document.getElementById('api-key-copy-status').textContent = t('admin.api.copyManually');
    }
    return;
  }
  const keyAction = event.target.closest('[data-api-key-revoke], [data-api-key-rotate]');
  if (event.target.closest('[data-admin-api-key-create]')) {
    await showAdminApiKeyCreate();
    return;
  }
  if (keyAction) {
    const rotate = Boolean(keyAction.dataset.apiKeyRotate);
    const id = keyAction.dataset.apiKeyRotate || keyAction.dataset.apiKeyRevoke;
    keyAction.disabled = true;
    try {
      const action = t(rotate ? 'admin.api.rotate' : 'admin.api.revoke');
      if (!(await confirmDialog(action, t(rotate ? 'admin.api.rotateConfirm' : 'admin.api.revokeConfirm'), action, !rotate)).isConfirmed) return;
      const data = await api('/api/admin/api-keys/' + id + (rotate ? '/rotate' : ''), { method: rotate ? 'POST' : 'DELETE', body: '{}' });
      if (rotate) await showCreatedApiKey(data);
      else { notify(t('admin.api.revoked')); await render(); }
    } catch (error) { notify(error.message, 'error'); }
    finally { keyAction.disabled = false; }
    return;
  }

  if (state.sidebarOpen && !event.target.closest('.sidebar, [data-sidebar-toggle]')) {
    state.sidebarOpen = false;
    syncShellState();
  }
  if (event.target.closest('[data-dashboard-retry]')) {
    await hydrateDashboardServers(state.renderId);
    return;
  }
  if (event.target.closest('[data-log-filter-clear]')) {
    if (location.pathname === '/admin/logs') { await navigate(location.pathname); return; }
    history.pushState(null, '', location.pathname);
    render();
    return;
  }

  if (event.target.closest('[data-admin-server-filter-clear]')) {
    await navigate(location.pathname);
    return;
  }

  const eggPickerToggle = event.target.closest('[data-egg-picker-toggle]');
  if (eggPickerToggle) {
    const picker = eggPickerToggle.closest('[data-egg-picker]');
    const willOpen = !picker.classList.contains('open');
    closeEggPickers(picker);
    picker.classList.toggle('open', willOpen);
    eggPickerToggle.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
    return;
  }

  const eggOption = event.target.closest('[data-egg-option]');
  if (eggOption) {
    const picker = eggOption.closest('[data-egg-picker]');
    const input = picker.querySelector('[data-egg-input]');
    const label = picker.querySelector('[data-egg-picker-label]');
    const eggId = eggOption.dataset.eggOption;
    if (input) input.value = eggId;
    if (label) label.textContent = eggOption.textContent.trim();
    picker.querySelectorAll('[data-egg-option]').forEach((option) => option.classList.toggle('active', option === eggOption));
    closeEggPickers();
    applyEggMinimums(eggId);
    updateCreateServerCost();
    return;
  }

  const nodePickerToggle = event.target.closest('[data-node-picker-toggle]');
  if (nodePickerToggle) {
    const picker = nodePickerToggle.closest('[data-node-picker]');
    const willOpen = !picker.classList.contains('open');
    closeEggPickers(picker);
    picker.classList.toggle('open', willOpen);
    nodePickerToggle.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
    return;
  }

  const nodeOption = event.target.closest('[data-node-option]');
  if (nodeOption) {
    const picker = nodeOption.closest('[data-node-picker]');
    const input = picker.querySelector('[data-node-input]');
    const label = picker.querySelector('[data-node-picker-label]');
    if (input) input.value = nodeOption.dataset.nodeOption;
    if (label) label.textContent = nodeOption.textContent.trim();
    picker.querySelectorAll('[data-node-option]').forEach((option) => option.classList.toggle('active', option === nodeOption));
    closeEggPickers();
    return;
  }

  if (!event.target.closest('[data-egg-picker], [data-node-picker]')) closeEggPickers();

  const randomCode = event.target.closest('[data-random-code]');
  if (randomCode) {
    event.preventDefault();
    const input = document.querySelector('#admin-code-form input[name="code"]');
    if (input) input.value = clientRandomCode();
    return;
  }

  const nav = event.target.closest('[data-nav]');
  if (nav) {
    if (nav.matches('a[href]') && (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)) return;
    event.preventDefault();
    if (!theme.navigateFromMenu?.(nav)) {
      theme.cancelNavigation?.();
      if (nav.closest('.plugin-categories')) {
        await navigate(nav.dataset.nav);
        root.querySelector('.plugin-categories a[aria-current="page"]')?.focus({ preventScroll: true });
      } else navigate(nav.dataset.nav);
    }
    return;
  }

  if (event.target.closest('[data-sidebar-toggle]')) {
    if (state.sidebarOpen) { state.sidebarOpen = false; syncShellState(); }
    else if (theme.openNavigation) theme.openNavigation();
    else { state.sidebarOpen = true; syncShellState(); }
    return;
  }

  const orbitStep = event.target.closest('[data-orbit-step]');
  if (orbitStep) { theme.stepNavigation?.(Number(orbitStep.dataset.orbitStep)); return; }

  if (event.target.closest('[data-sidebar-close]')) {
    state.sidebarOpen = false;
    syncShellState();
    return;
  }

  if (event.target.closest('[data-user-toggle]')) {
    state.userDockOpen = !state.userDockOpen;
    state.languageMenuOpen = false;
    const dock = event.target.closest('.user-dock');
    const area = event.target.closest('.sidebar-user-area');
    const toggle = event.target.closest('[data-user-toggle]');
    if (dock) dock.classList.toggle('expanded', state.userDockOpen);
    if (area) area.classList.toggle('expanded', state.userDockOpen);
    if (toggle) toggle.setAttribute('aria-expanded', state.userDockOpen ? 'true' : 'false');
    const actions = dock?.querySelector('.dock-actions');
    if (actions) actions.inert = !state.userDockOpen;
    const popover = dock?.querySelector('.language-popover');
    if (popover) popover.inert = true;
    const languageControl = area?.querySelector('.language-control');
    const languageToggle = area?.querySelector('[data-language-menu]');
    if (languageControl) languageControl.classList.remove('open');
    if (languageToggle) languageToggle.setAttribute('aria-expanded', 'false');
    return;
  }

  const languageMenu = event.target.closest('[data-language-menu]');
  if (languageMenu) {
    state.languageMenuOpen = !state.languageMenuOpen;
    const control = languageMenu.closest('.language-control');
    if (control) control.classList.toggle('open', state.languageMenuOpen);
    languageMenu.setAttribute('aria-expanded', state.languageMenuOpen ? 'true' : 'false');
    const popover = control?.querySelector('.language-popover');
    if (popover) popover.inert = !state.languageMenuOpen;
    return;
  }

  const languageOption = event.target.closest('[data-language-option]');
  if (languageOption) {
    try {
      await api('/api/preferences', { method: 'POST', body: JSON.stringify({ language: languageOption.dataset.languageOption }) });
      state.languageMenuOpen = false;
      await loadLocale(languageOption.dataset.languageOption);
      await refreshBootstrap();
      render();
    } catch (error) {
      notify(error.message, 'error');
    }
    return;
  }

  if (!event.target.closest('.language-control') && state.languageMenuOpen) {
    state.languageMenuOpen = false;
    const control = document.querySelector('.language-control.open');
    const trigger = document.querySelector('[data-language-menu]');
    if (control) control.classList.remove('open');
    if (trigger) trigger.setAttribute('aria-expanded', 'false');
    const popover = control?.querySelector('.language-popover');
    if (popover) popover.inert = true;
  }

  if (event.target.closest('[data-theme-toggle]')) {
    state.theme = state.theme === 'dark' ? 'light' : 'dark';
    localStorage.setItem('dash.theme', state.theme);
    applyTheme();
    root.querySelectorAll('[data-theme-toggle]').forEach(button => {
      const themeIcon = icon(state.theme === 'dark' ? 'sun' : 'moon');
      button.innerHTML = button.closest('.sidebar-user-area')
        ? `${themeIcon}<span>${state.theme === 'dark' ? t('shell.lightTheme') : t('shell.darkTheme')}</span>`
        : themeIcon;
    });
    return;
  }

  const adminUserServers = event.target.closest('[data-admin-user-servers]');
  if (adminUserServers) {
    await showAdminUserServers(adminUserServers.dataset.adminUserServers);
    return;
  }

  const adminUserBan = event.target.closest('[data-admin-user-ban]');
  if (adminUserBan) {
    adminUserBan.disabled = true;
    try {
      await showAdminBanDialog(adminUserBan.dataset.adminUserBan, adminUserBan.dataset.banned === '1');
    } catch (error) {
      if (error.message !== 'AUTH_REQUIRED') notify(error.message, 'error');
    } finally {
      adminUserBan.disabled = false;
    }
    return;
  }

  const adminUserDelete = event.target.closest('[data-admin-user-delete]');
  if (adminUserDelete) {
    if (!await confirmAdminEdits()) return;
    const confirmed = await confirmDialog(t('admin.users.deleteConfirmTitle'), t('admin.users.deleteConfirmBody', {
      name: adminUserDelete.dataset.userName, id: adminUserDelete.dataset.userDiscordId,
    }), t('admin.users.delete'), true);
    if (!confirmed.isConfirmed) return;
    adminUserDelete.disabled = true;
    try {
      await api(`/api/admin/users/${encodeURIComponent(adminUserDelete.dataset.adminUserDelete)}/delete`, { method: 'POST', body: '{}' });
      notify(t('admin.users.deleted'));
      adminEditForm()?.reset();
      await navigate('/admin/users');
    } catch (error) { notify(error.message, 'error'); }
    finally { adminUserDelete.disabled = false; }
    return;
  }

  if (event.target.closest('[data-admin-code-create]')) {
    await showAdminCodeDialog();
    return;
  }

  const adminCodeEdit = event.target.closest('[data-admin-code-edit]');
  if (adminCodeEdit) {
    const code = adminCodeRecords.get(adminCodeEdit.dataset.code);
    if (code) await showAdminCodeDialog(code);
    else await render();
    return;
  }

  if (event.target.closest('[data-admin-orphan-servers]')) {
    await showAdminOrphanServers();
    return;
  }

  if (event.target.closest('[data-admin-orphan-settings]')) {
    event.preventDefault();
    getSwal()?.close();
    await navigate('/admin/settings/panel');
    return;
  }

  const adminClaimServer = event.target.closest('[data-admin-claim-server]');
  if (adminClaimServer) {
    adminClaimServer.disabled = true;
    try {
      await api(`/api/admin/servers/orphans/${adminClaimServer.dataset.adminClaimServer}/claim`, { method: 'POST', body: '{}' });
      notify(t('admin.servers.orphans.claimed'));
      const swal = getSwal();
      if (swal) swal.close();
      await render();
      await showAdminOrphanServers();
    } catch (error) {
      notify(error.message, 'error');
    } finally {
      adminClaimServer.disabled = false;
    }
    return;
  }

  const adminServerAction = event.target.closest('[data-admin-server-action]');
  if (adminServerAction) {
    const actionName = adminServerAction.dataset.adminServerAction;
    if (actionName === 'suspend') {
      await showAdminServerSuspendDialog(adminServerAction.dataset.adminServerId, adminServerAction.dataset.adminServerName || '');
      return;
    }
    if (actionName === 'delete') {
      const confirmed = await confirmDialog(t('admin.servers.deleteConfirmTitle'), t('admin.servers.deleteConfirmBody'), t('admin.servers.actions.delete'), true);
      if (!confirmed.isConfirmed) return;
    }
    adminServerAction.disabled = true;
    try {
      await api(`/api/admin/servers/${adminServerAction.dataset.adminServerId}/${actionName}`, { method: 'POST', body: '{}' });
      notify(actionName === 'unsuspend' ? t('admin.servers.unsuspended') : t('admin.servers.actionDone'));
      render();
    } catch (error) {
      notify(error.message, 'error');
    } finally {
      adminServerAction.disabled = false;
    }
    return;
  }

  const adminCodeToggle = event.target.closest('[data-admin-code-toggle]');
  if (adminCodeToggle) {
    const nextActive = adminCodeToggle.dataset.active !== '1';
    await postAndRefresh(`/api/admin/codes/${encodeURIComponent(adminCodeToggle.dataset.code)}/active`, { is_active: nextActive }, t(nextActive ? 'admin.codes.enabled' : 'admin.codes.disabled'), adminCodeToggle);
    return;
  }

  const adminCodeDelete = event.target.closest('[data-admin-code-delete]');
  if (adminCodeDelete) {
    const confirmed = await confirmDialog(t('admin.codes.deleteConfirmTitle'), t('admin.codes.deleteConfirmBody', { code: adminCodeDelete.dataset.code }), t('admin.codes.delete'), true);
    if (!confirmed.isConfirmed) return;
    await postAndRefresh(`/api/admin/codes/${encodeURIComponent(adminCodeDelete.dataset.code)}/delete`, {}, t('admin.codes.deleted'), adminCodeDelete);
    return;
  }

  const pteroTest = event.target.closest('[data-ptero-test]');
  if (pteroTest) {
    const feedback = root.querySelector('[data-panel-test-result]');
    pteroTest.disabled = true;
    feedback.textContent = t('admin.pterodactyl.connectionTesting');
    delete feedback.dataset.tone;
    try {
      const data = await api('/api/admin/settings/pterodactyl/test', { method: 'POST', body: '{}' });
      feedback.textContent = t('admin.pterodactyl.connectionOkDetail', { count: number(data.test.totalUsers) });
      feedback.dataset.tone = 'success';
    } catch (error) {
      if (error.message === 'AUTH_REQUIRED') return;
      feedback.textContent = t('admin.pterodactyl.connectionError', { message: error.message });
      feedback.dataset.tone = 'danger';
    } finally {
      pteroTest.disabled = false;
    }
    return;
  }

  const syncNodes = event.target.closest('[data-sync-nodes]');
  if (syncNodes) {
    syncNodes.disabled = true;
    try {
      const data = await api('/api/admin/settings/pterodactyl/nodes/sync', { method: 'POST', body: '{}' });
      notify(t('admin.nodes.synced', { count: number(data.synced) }));
      render();
    } catch (error) {
      notify(error.message, 'error');
    } finally {
      syncNodes.disabled = false;
    }
    return;
  }

  const nodeSave = event.target.closest('[data-admin-node-save]');
  if (nodeSave) {
    const row = nodeSave.closest('[data-node-id]');
    const payload = rowPayload(row);
    payload.is_active = payload.is_active === '1';
    setNodeInputsPending(row, true);
    try {
      await postAndRefresh(`/api/admin/settings/pterodactyl/nodes/${row.dataset.nodeId}`, payload, t('admin.nodes.saved'), nodeSave, () => adminNodeDrafts.delete(row.dataset.nodeId));
    } finally {
      setNodeInputsPending(row, false);
    }
    return;
  }

  const nodeToggle = event.target.closest('[data-admin-node-toggle]');
  if (nodeToggle) {
    const row = nodeToggle.closest('[data-node-id]');
    const payload = Object.fromEntries([...row.querySelectorAll('input[data-original]')].map(field => [field.name, field.dataset.original]));
    payload.is_active = nodeToggle.dataset.active !== '1';
    await postAndRefresh(`/api/admin/settings/pterodactyl/nodes/${row.dataset.nodeId}`, payload, payload.is_active ? t('admin.nodes.enabled') : t('admin.nodes.disabled'), nodeToggle);
    return;
  }

  const nodeDelete = event.target.closest('[data-admin-node-delete]');
  if (nodeDelete) {
    const row = nodeDelete.closest('[data-node-id]');
    const confirmed = await confirmDialog(t('admin.nodes.deleteConfirmTitle'), t('admin.nodes.deleteConfirmBody'), t('admin.nodes.delete'), true);
    if (!confirmed.isConfirmed) return;
    await postAndRefresh(`/api/admin/settings/pterodactyl/nodes/${row.dataset.nodeId}/delete`, {}, t('admin.nodes.deleted'), nodeDelete, () => adminNodeDrafts.delete(row.dataset.nodeId));
    return;
  }

  const syncEggs = event.target.closest('[data-sync-eggs]');
  if (syncEggs) {
    syncEggs.disabled = true;
    try {
      const data = await api('/api/admin/settings/pterodactyl/nests/sync', { method: 'POST', body: '{}' });
      notify(data.provider === 'pelican' ? t('admin.nests.syncedEggs', { eggs: number(data.synced) }) : t('admin.nests.synced', { nests: number(data.nests), eggs: number(data.synced) }));
      render();
    } catch (error) {
      notify(error.message, 'error');
    } finally {
      syncEggs.disabled = false;
    }
    return;
  }

  const eggToggle = event.target.closest('[data-admin-egg-toggle]');
  if (eggToggle) {
    const row = eggToggle.closest('[data-egg-id]');
    const payload = rowPayload(row);
    payload.is_active = eggToggle.dataset.active !== '1';
    await postAndRefresh(`/api/admin/settings/pterodactyl/eggs/${row.dataset.eggId}`, payload, payload.is_active ? t('admin.nests.enabled') : t('admin.nests.disabled'), eggToggle);
    return;
  }

  const eggDelete = event.target.closest('[data-admin-egg-delete]');
  if (eggDelete) {
    const row = eggDelete.closest('[data-egg-id]');
    const confirmed = await confirmDialog(t('admin.nests.deleteConfirmTitle'), t('admin.nests.deleteConfirmBody'), t('admin.nests.delete'), true);
    if (!confirmed.isConfirmed) return;
    await postAndRefresh(`/api/admin/settings/pterodactyl/eggs/${row.dataset.eggId}/delete`, {}, t('admin.nests.deleted'), eggDelete);
    return;
  }

  const resetButton = event.target.closest('[data-reset-password]');
  if (resetButton) {
    const confirmed = await confirmDialog(t('dashboard.resetConfirmTitle'), t('dashboard.resetConfirmBody'), t('dashboard.resetPassword'));
    if (!confirmed.isConfirmed) return;
    try {
      resetButton.disabled = true;
      const data = await api('/api/panel/reset-password', { method: 'POST', body: '{}' });
      await dialog({
        icon: 'success',
        title: localizeApiMessage(data.message),
        html: `<span class="swal-password">${escapeHtml(data.temporaryPassword)}</span><p>${t('dashboard.resetDoneHint')}</p>`,
        confirmButtonText: t('common.done'),
      });
    } catch (error) {
      notify(error.message, 'error');
    } finally {
      resetButton.disabled = false;
    }
    return;
  }

  const upgrade = event.target.closest('[data-upgrade]');
  if (upgrade) {
    try {
      const data = await api('/api/resources/upgrade', {
        method: 'POST',
        body: JSON.stringify({ plan_id: upgrade.dataset.upgrade }),
      });
      state.bootstrap.user = data.user;
      state.bootstrap.resources = data.resources;
      notify(t('upgrade.success'));
      render();
    } catch (error) {
      notify(error.message, 'error');
    }
    return;
  }

  const resourceBuy = event.target.closest('[data-resource-buy]');
  if (resourceBuy) {
    resourceBuy.disabled = true;
    try {
      await buyResources();
    } catch (error) {
      notify(error.message, 'error');
    } finally {
      resourceBuy.disabled = false;
    }
    return;
  }

  const serverDetailSave = event.target.closest('[data-server-detail-save]');
  if (serverDetailSave) {
    const panel = serverDetailSave.closest('[data-server-detail]');
    const uid = panel?.dataset.serverUid;
    if (!panel || !uid) return;
    const mode = serverDetailSave.dataset.serverDetailSave;
    const payload = {};
    if (mode === 'name') payload.name = panel.querySelector('input[name="name"]')?.value || '';
    if (mode === 'egg') {
      const nextEggId = panel.querySelector('input[name="egg_id"]')?.value || '';
      const currentEggId = panel.dataset.currentEggId || '';
      if (!nextEggId) {
        notify(t('manage.selectType'), 'error');
        return;
      }
      if (String(nextEggId) === String(currentEggId)) {
        notify(t('manage.sameType'), 'error');
        return;
      }
      const warning = await dialog({
        icon: 'warning',
        title: t('manage.changeTypeWarningTitle'),
        html: `<p>${t('manage.changeTypeWarningBody')}</p>`,
        showCancelButton: true,
        confirmButtonText: t('manage.changeTypeWarningConfirm'),
        cancelButtonText: t('common.cancel'),
      });
      if (!warning.isConfirmed) return;
      const confirmed = await confirmDialog(
        t('manage.changeTypeConfirmTitle'),
        t('manage.changeTypeConfirmBody'),
        t('manage.changeTypeConfirm')
      );
      if (!confirmed.isConfirmed) return;
      payload.egg_id = nextEggId;
      payload.confirm_recreate = true;
    }
    if (mode === 'resources') {
      for (const key of ['cpu', 'ram', 'disk', 'additional_port', 'backup', 'databases']) {
        payload[key] = panel.querySelector(`input[name="${key}"]`)?.value || '0';
      }
    }
    const endpoint = mode === 'name' ? 'name' : mode === 'egg' ? 'egg' : 'resources';
    serverDetailSave.disabled = true;
    try {
      if (mode === 'resources') {
        const quoteData = await api(`/api/servers/${encodeURIComponent(uid)}/resources/quote`, {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        const quote = quoteData.quote || { items: [], total_price: 0 };
        if (quote.total_price > 0 && quote.enough_coin === false) {
          notify(t('errors.resources.notEnoughCoins'), 'error');
          return;
        }
        if (quote.total_price > 0) {
          const result = await dialog({
            icon: 'question',
            title: t('manage.resourceChangeConfirmTitle'),
            html: `
              <div class="resource-confirm-box">
                <ul class="resource-summary-list">${resourceQuoteRows(quote)}</ul>
                <div class="resource-total-line">
                  <span>${t('upgrade.confirmSpend')}</span>
                  <strong>${icon('coin')} ${number(quote.total_price)}</strong>
                </div>
              </div>
            `,
            showCancelButton: true,
            confirmButtonText: t('manage.resourceChangeConfirm'),
            cancelButtonText: t('common.cancel'),
          });
          if (!result.isConfirmed) return;
        }
      }
      const data = await api(`/api/servers/${encodeURIComponent(uid)}/${endpoint}`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      if (data.user) state.bootstrap.user = data.user;
      if (data.resources) state.bootstrap.resources = data.resources;
      if (mode === 'egg' && data.server?.identifier) {
        const nextPath = `/dashboard/servers/${encodeURIComponent(data.server.identifier)}`;
        if (location.pathname !== nextPath) history.replaceState(null, '', nextPath);
      }
      if (data.server?.recreate_warning) {
        notify(localizeApiMessage(data.server.recreate_warning.code, data.server.recreate_warning.params), 'error');
      } else {
        notify(mode === 'name' ? t('manage.nameUpdated') : mode === 'egg' ? t('manage.typeUpdated') : t('manage.resourcesUpdated'));
      }
      render();
    } catch (error) {
      notify(error.message, 'error');
    } finally {
      serverDetailSave.disabled = false;
    }
    return;
  }

  const action = event.target.closest('[data-server-action]');
  if (action) {
    const verb = action.dataset.serverAction;
    if (verb === 'delete') {
      const confirmed = await confirmDialog(t('manage.deleteConfirmTitle'), t('manage.deleteConfirmBody'), t('manage.delete'));
      if (!confirmed.isConfirmed) return;
    }
    try {
      const data = await api(`/api/servers/${action.dataset.serverId}/${verb}`, { method: 'POST', body: '{}' });
      if (data.resources) state.bootstrap.resources = data.resources;
      notify(t('manage.actionSuccess'));
      if (verb === 'delete' && action.dataset.afterDelete) {
        await refreshBootstrap();
        navigate(action.dataset.afterDelete);
        return;
      }
      render();
    } catch (error) {
      notify(error.message, 'error');
    }
  }
}

async function handleSubmit(event) {
  if (event.target.id === 'admin-user-resources-form') {
    event.preventDefault();
    await saveAdminResources(event.target);
    return;
  }
  if (event.target.matches('.admin-dialog-form')) {
    event.preventDefault();
    getSwal()?.clickConfirm();
    return;
  }

  if (event.target.id === 'log-filter-form') {
    event.preventDefault();
    const params = new URLSearchParams();
    for (const [key, value] of new FormData(event.target).entries()) {
      const normalized = String(value || '').trim();
      if (normalized) params.set(key, normalized);
    }
    history.pushState(null, '', `${location.pathname}${params.toString() ? `?${params}` : ''}`);
    render();
    return;
  }

  if (event.target.id === 'admin-server-filter-form') {
    event.preventDefault();
    const params = new URLSearchParams();
    for (const [key, value] of new FormData(event.target).entries()) {
      const normalized = String(value || '').trim();
      if (normalized) params.set(key, normalized);
    }
    history.pushState(null, '', `${location.pathname}${params.toString() ? `?${params}` : ''}`);
    render();
    return;
  }

  if (event.target.id === 'admin-dashboard-settings-form') {
    event.preventDefault();
    const form = event.target;
    if (dashboardSettingsSaving || !Object.keys(adminFormEdits(form)).length) return;
    const payload = new FormData(form);
    dashboardSettingsSaving = true;
    form.querySelector('[data-admin-dashboard-save-error]').hidden = true;
    syncAdminDashboardForm(form);
    try {
      const config = {};
      const prices = {};
      for (const [key, value] of payload) {
        if (key.startsWith('config.')) config[key.slice('config.'.length)] = value;
        if (key.startsWith('prices.')) prices[key.slice('prices.'.length)] = value;
      }
      const data = await api('/api/admin/settings/dashboard', { method: 'POST', body: JSON.stringify({ config, prices }) });
      if (data.config) {
        state.bootstrap.config = {
          ...state.bootstrap.config,
          ...data.config,
          sidebar_banner: data.config.sidebar_banner || data.config.ico || state.bootstrap.config.sidebar_banner,
        };
      }
      if (data.prices) state.bootstrap.prices = data.prices;
      applyDashboardConfig(state.bootstrap.config);
      notify(t('admin.dashboardSettings.saved'));
      const current = root.querySelector('#admin-dashboard-settings-form');
      if (current) {
        current.reset();
        await render();
      }
    } catch (error) {
      const feedback = root.querySelector('[data-admin-dashboard-save-error]');
      if (feedback && error.message !== 'AUTH_REQUIRED') {
        feedback.textContent = error.message;
        feedback.hidden = false;
      }
    } finally {
      dashboardSettingsSaving = false;
      const current = root.querySelector('#admin-dashboard-settings-form');
      if (current) syncAdminDashboardForm(current);
    }
    return;
  }

  if (event.target.id === 'create-server-form') {
    event.preventDefault();
    const submit = event.target.querySelector('button[type="submit"]');
    submit.disabled = true;
    try {
      const form = Object.fromEntries(new FormData(event.target).entries());
      form.name = String(form.name || '').trim();
      if (form.name.length < 3 || form.name.length > 48) throw new Error(t('errors.create.nameLength'));
      if (!form.egg_id) throw new Error(t('errors.create.noEgg'));
      if (!form.node_id) throw new Error(t('errors.create.noNode'));
      for (const [field, label] of [
        ['cpu', t('create.cpu')],
        ['ram', t('create.memory')],
        ['disk', t('create.disk')],
      ]) {
        if (Number(form[field] || 0) <= 0) throw new Error(t('errors.create.resourcePositive', { resource: label }));
      }
      await api('/api/servers', { method: 'POST', body: JSON.stringify(form) });
      await refreshBootstrap();
      notify(t('create.success'));
      navigate('/dashboard');
    } catch (error) {
      notify(error.message, 'error');
    } finally {
      submit.disabled = false;
    }
  }

  if (event.target.id === 'resource-upgrade-form') {
    event.preventDefault();
    try {
      await buyResources();
    } catch (error) {
      notify(error.message, 'error');
    }
    return;
  }

  if (event.target.id === 'redeem-form') {
    event.preventDefault();
    const submit = event.target.querySelector('button[type="submit"]');
    submit.disabled = true;
    try {
      const form = Object.fromEntries(new FormData(event.target).entries());
      form.code = String(form.code || '').trim();
      if (!form.code) throw new Error(t('errors.redeem.required'));
      const data = await api('/api/redeem', { method: 'POST', body: JSON.stringify(form) });
      state.bootstrap.user = data.user;
      state.bootstrap.resources = data.resources;
      notify(t('redeem.success'));
      event.target.reset();
      render();
    } catch (error) {
      notify(error.message, 'error');
    } finally {
      submit.disabled = false;
    }
  }
}

async function handleChange(event) {
  const filter = event.target.dataset.adminFilter;
  if (filter) {
    const value = event.target.value;
    updateAdminCollection(event.target, view => {
      view.page = 1;
      if (filter === 'size') view.size = Number(value);
      else if (filter === 'order') view.order = value;
      else view.filters[filter] = value;
    }, filter === 'size' ? '[data-admin-filter="size"]' : '');
    return;
  }
  if (event.target.id === 'plugin-archive') {
    const input = event.target;
    const file = input.files[0];
    input.value = '';
    if (!file) return;
    if (!/\.zip$/i.test(file.name)) { notify(pluginText('invalidArchive'), 'error'); return; }
    if (file.size > 4 * 1024 * 1024) { notify(pluginText('archiveTooLarge'), 'error'); return; }
    const button = root.querySelector('[data-plugin-upload]');
    if (!button || button.disabled) return;
    await updatePlugin({ body: file, headers: { 'Content-Type': 'application/zip' } }, button);
    return;
  }
  syncColorInput(event.target);
  syncRangeInput(event.target);
  const dashboardForm = event.target.closest('#admin-dashboard-settings-form');
  if (dashboardForm) syncAdminDashboardForm(dashboardForm);
  const eggSelect = event.target.closest('[data-egg-select]');
  if (eggSelect && state.catalog) {
    applyEggMinimums(eggSelect.value);
  }
  if (event.target.closest('[data-resource-purchase]')) {
    updateResourceSubtotal();
  }
  if (event.target.closest('#create-server-form')) {
    updateCreateServerCost();
  }
}

function syncColorInput(target) {
  const field = target.closest?.('[data-color-field]');
  if (!field) return;
  const picker = field.querySelector('[data-color-picker]');
  const text = field.querySelector('[data-color-text]');
  if (!picker || !text) return;
  if (target === picker) {
    text.value = picker.value;
    return;
  }
  if (target === text && isHexColor(text.value)) {
    picker.value = normalizeHexColor(text.value);
  }
}

function handleInput(event) {
  const node = event.target.closest('[data-node-id]');
  if (node && event.target.matches('input[data-original]')) { syncNodeDraft(node); return; }
  if ('adminQuery' in event.target.dataset && !event.isComposing) {
    updateAdminCollection(event.target, view => { view.query = event.target.value; view.page = 1; });
    return;
  }
  const edit = event.target.closest('#admin-user-resources-form');
  if (edit) {
    edit.querySelector('[data-admin-edit-error]').hidden = true;
    syncAdminResourceForm(edit);
    return;
  }
  syncColorInput(event.target);
  syncRangeInput(event.target);
  const dashboardForm = event.target.closest('#admin-dashboard-settings-form');
  if (dashboardForm) syncAdminDashboardForm(dashboardForm);
  if (event.target.closest('[data-resource-purchase]')) {
    updateResourceSubtotal();
  }
  if (event.target.closest('#create-server-form')) {
    updateCreateServerCost();
  }
}

async function start() {
  document.body.classList.toggle('motion-paused', document.hidden);
  applyTheme();
  await refreshBootstrap();
  await render();
  document.addEventListener('click', handleClick);
  document.addEventListener('toggle', (event) => {
    if (event.target.matches?.('.admin-update-log')) updateView.logOpen = event.target.open;
  }, true);
  document.addEventListener('submit', handleSubmit);
  document.addEventListener('change', handleChange);
  document.addEventListener('input', handleInput);
  document.addEventListener('keydown', handleKeydown);
  document.addEventListener('focusin', event => {
    if (event.target.closest('#admin-dashboard-settings-form')) revealDashboardField(event.target);
  });
  document.addEventListener('invalid', event => {
    const section = event.target.closest('#admin-dashboard-settings-form [data-admin-tab-panel][hidden]');
    const firstInvalid = section && [...event.target.form.elements].find(field => field.willValidate && !field.validity.valid);
    if (event.target !== firstInvalid) return;
    selectAdminTab(document.getElementById(section.getAttribute('aria-labelledby')));
  }, true);
  theme.attachNavigation?.();
  window.matchMedia('(max-width: 980px)').addEventListener('change', () => {
    state.sidebarOpen = false;
    syncShellState();
  });
  document.addEventListener('reset', event => {
    const form = event.target;
    if (form.id === 'admin-dashboard-settings-form') {
      event.preventDefault();
      for (const field of form.querySelectorAll('input')) field.value = field.defaultValue;
      form.querySelector('[data-admin-dashboard-save-error]').hidden = true;
      syncAdminDashboardForm(form);
      return;
    }
    if (form.id !== 'admin-user-resources-form') return;
    event.preventDefault();
    for (const field of form.querySelectorAll('input[name]')) field.value = field.defaultValue;
    form.querySelector('[data-admin-edit-error]').hidden = true;
    syncAdminResourceForm(form);
  });
  window.addEventListener('beforeunload', event => {
    const form = currentAdminEditForm();
    if (!form || !Object.keys(adminFormEdits(form)).length) return;
    event.preventDefault();
    event.returnValue = '';
  });
  window.addEventListener('popstate', async () => {
    theme.cancelNavigation?.();
    const form = currentAdminEditForm();
    if (form && form.dataset.path !== location.pathname + location.search && !await confirmAdminEdits(form)) {
      history.pushState(null, '', form.dataset.path);
      return;
    }
    render();
  });
  window.addEventListener('resize', () => { theme.cancelNavigation?.(); });
  await showInitialPanelCredentials().catch((error) => {
    if (error.message !== 'AUTH_REQUIRED') notify(error.message, 'error');
  });
  await showRootAdminProfileReview().catch(() => {});
}

function showStartupError(error) {
  unmountTheme();
  const retryText = translated('dashboard.retry', String(state.lang).startsWith('zh') ? '再試一次' : 'Try again');
  const art = theme.feedbackArt ? `<span class="feedback-visual feedback-hero" aria-hidden="true">${theme.feedbackArt(feedbackKind(error))}</span>` : theme.startupArt?.() || '';
  root.innerHTML = `<main class="boot-screen">${art}<p role="alert">${escapeHtml(error.message)}</p><button id="locale-retry" type="button" class="primary">${retryText}</button></main>`;
  document.getElementById('locale-retry').addEventListener('click', (event) => {
    event.currentTarget.disabled = true;
    start().catch(showStartupError);
  }, { once: true });
}

const themeContext = Object.freeze({
  root, state, t, icon, escapeHtml, clampPercent, brandImage, refreshBrandImages, communityLink, navItems,
  avatar, greeting, number, resourceStrip, resourceDefinitions, resourceCard, dashboardServerLoading,
  formatShortDate, pageHead, logList, navigate, syncShellState,
});
const defaultTheme = window.SCResDashDefaultTheme(themeContext);

function recoverTheme(error) {
  console.warn('SCResDash theme fallback', error);
  document.querySelectorAll('[data-theme-asset]').forEach(asset => asset.remove());
  const style = document.createElement('link');
  style.rel = 'stylesheet';
  style.href = '/assets/default-theme.css?v=20261130-plugins.3';
  document.head.appendChild(style);
  document.body.dataset.siteTheme = '_recovery';
  return defaultTheme;
}

function createTheme() {
  if (!document.querySelector('[data-theme-entry]')) return defaultTheme;
  try {
    const extension = window.SCResDashTheme(themeContext);
    if (!extension || typeof extension !== 'object') throw new Error('Invalid theme entry.');
    return { ...defaultTheme, ...extension };
  } catch (error) {
    return recoverTheme(error);
  }
}

theme = createTheme();

function renderThemeView(name, ...args) {
  try {
    const html = theme[name](...args);
    if (typeof html !== 'string' || !html.trim()) throw new Error('Theme returned no markup for ' + name);
    return html;
  } catch (error) {
    if (theme === defaultTheme) throw error;
    try { theme.unmount?.(root); } catch { /* Continue with recovery. */ }
    theme = recoverTheme(error);
    delete root.dataset.shellKey;
    applyDashboardConfig(state.bootstrap?.config);
    return theme[name](...args);
  }
}

function mountTheme(scope = root) {
  refreshBrandImages();
  theme.mount?.(scope);
}

function unmountTheme(scope = root) {
  theme.unmount?.(scope);
}

start().catch(showStartupError);
