const root = document.getElementById('app');

const state = {
  bootstrap: null,
  locale: {},
  lang: localStorage.getItem('dash.language') || 'zh-TW',
  theme: localStorage.getItem('dash.theme') || 'dark',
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
  home: '<svg viewBox="0 0 24 24"><path d="M3 10.7 12 3l9 7.7v8.8a1.5 1.5 0 0 1-1.5 1.5h-5v-6h-5v6h-5A1.5 1.5 0 0 1 3 19.5z"/></svg>',
  plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
  arrowUp: '<svg viewBox="0 0 24 24"><path d="M12 20V4m0 0-6 6m6-6 6 6"/></svg>',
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
  let value = state.locale[key] || key;
  for (const [name, replacement] of Object.entries(vars)) {
    value = value.replaceAll(`{${name}}`, replacement);
  }
  return value;
}

function hasLocaleKey(key) {
  return Object.prototype.hasOwnProperty.call(state.locale, key);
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

const apiErrorKeys = {
  'Request failed.': 'errors.generic',
  NOT_ENOUGH_COINS: 'errors.resources.notEnoughCoins',
  '請至少輸入一項要擴充的資源。': 'errors.resources.noSelection',
  '請至少選擇一項要擴充的資源。': 'errors.resources.noSelection',
  '代幣不足。': 'errors.resources.notEnoughCoins',
  '請輸入兌換代碼。': 'errors.redeem.required',
  '找不到可用的兌換代碼。': 'errors.redeem.notFound',
  '這個兌換代碼尚未開放。': 'errors.redeem.notStarted',
  '這個兌換代碼已過期。': 'errors.redeem.expired',
  '這個兌換代碼已達使用上限。': 'errors.redeem.exhausted',
  '這個兌換代碼只能使用一次。': 'errors.redeem.singleUse',
  '伺服器名稱需要 3 到 48 個字元。': 'errors.create.nameLength',
  '你已達到可建立伺服器上限。': 'errors.create.serverLimit',
  '找不到可用 Egg。': 'errors.create.noEgg',
  '找不到可用節點。': 'errors.create.noNode',
  '找不到這台伺服器。': 'errors.server.notFound',
  '請先繼承這台伺服器後再進行管理。': 'errors.server.claimFirst',
  '找不到可繼承的伺服器。': 'errors.server.claimNotFound',
  '此伺服器已經是這個類型，未進行任何變更。': 'errors.server.sameType',
  '更改伺服器類型需要確認刪除並重新建立伺服器。': 'errors.server.confirmRecreate',
  '目前資源低於此類型的最低需求，請先調整資源。': 'errors.server.belowMinimum',
  '資源低於目前伺服器類型的最低需求。': 'errors.server.belowMinimum',
  'Pterodactyl 尚未完成舊伺服器刪除，請稍後再試。': 'errors.server.deletePending',
  '找不到原本的主要端口 allocation，無法保留端口重新建立。': 'errors.server.allocationMissing',
  '找不到原本的節點設定，無法重新建立伺服器。': 'errors.server.nodeMissing',
  '找不到這個用戶。': 'errors.admin.userNotFound',
  '暫停到期時間必須晚於現在。': 'errors.admin.expiryFuture',
  '找不到這個兌換碼。': 'errors.admin.codeNotFound',
  '找不到節點。': 'errors.admin.nodeNotFound',
  '找不到 Egg。': 'errors.admin.eggNotFound',
  '找不到可歸戶的 Dash 使用者。': 'errors.admin.claimUserNotFound',
  '找不到這個語言包。': 'errors.language.notFound',
  '密碼已重設，請立即到 panel 登入後更換。': 'dashboard.resetDoneTitle',
};

const statusDetailKeys = {
  '正常': 'status.detail.normal',
  running: 'status.detail.normal',
  normal: 'status.detail.normal',
  installing: 'status.detail.installing',
  install: 'status.detail.installing',
  '伺服器目前在 Pterodactyl 上為暫停狀態': 'status.detail.suspended',
  '正在建立乾淨環境，請稍候。': 'status.detail.recreating',
  '正在建立乾淨環境': 'status.detail.recreating',
  '請聯繫管理員處理。': 'status.detail.contactAdmin',
  'Dash 有紀錄，但 Pterodactyl 上找不到這台伺服器。': 'status.detail.panelMissing',
  '取得 Pterodactyl 狀態失敗，請聯繫管理員。': 'status.detail.panelCheckFailed',
  '未加入社群和同意條款': 'status.detail.missingGuildAndTerms',
  '未加入社群': 'status.detail.missingGuild',
  '未同意條款': 'status.detail.missingTerms',
};

function localizeApiMessage(message) {
  const text = String(message || '').trim();
  if (!text) return t('errors.generic');
  if (text === 'AUTH_REQUIRED') return text;
  if (apiErrorKeys[text]) return t(apiErrorKeys[text]);

  let match = text.match(/^(.+) 不能是負數。$/u);
  if (match) return t('errors.validation.nonNegative', { field: resourceLabel(match[1]) });

  match = text.match(/^(.+) 配額不足。$/u);
  if (match) return t('errors.quota.insufficient', { resource: resourceLabel(match[1], false) });

  match = text.match(/^(.+) 配額不能低於目前使用量。$/u);
  if (match) return t('errors.quota.belowUsage', { resource: resourceLabel(match[1], false) });

  match = text.match(/^更改類型失敗，已重建原本類型的乾淨伺服器。原因：(.+)$/u);
  if (match) return t('errors.server.typeRollback', { reason: match[1] });

  match = text.match(/^更改類型失敗，無法恢復原類型：(.+)$/u);
  if (match) return t('errors.server.typeRestoreFailed', { reason: match[1] });

  match = text.match(/^Pterodactyl API 錯誤 \((\d+)\)：(.+)$/u);
  if (match) return t('errors.pterodactyl.apiStatus', { status: match[1], message: match[2] });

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
  return text;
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
  admin_nodes_sync: 'logs.type.adminNodesSync',
  admin_eggs_sync: 'logs.type.adminEggsSync',
  admin_user_resources_update: 'logs.type.adminUserResources',
  admin_user_ban: 'logs.type.adminUserBan',
  admin_user_unban: 'logs.type.adminUserUnban',
  admin_user_delete: 'logs.type.adminUserDelete',
  admin_code_create: 'logs.type.adminCodeCreate',
  admin_code_enable: 'logs.type.adminCodeEnable',
  admin_code_disable: 'logs.type.adminCodeDisable',
  admin_code_delete: 'logs.type.adminCodeDelete',
  admin_server_suspend: 'logs.type.adminServerSuspend',
  admin_server_unsuspend: 'logs.type.adminServerUnsuspend',
  admin_server_delete: 'logs.type.adminServerDelete',
  admin_server_claim: 'logs.type.adminServerClaim',
  bot_coin_adjust: 'logs.type.botCoinAdjust',
  bot_code_create: 'logs.type.botCodeCreate',
  bot_event: 'logs.type.botEvent',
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

function formatLogDetail(log) {
  const detail = String(log.detailed || '').trim();
  const type = String(log.operate_type || '');
  if (!detail) return '-';

  const exact = {
    '登入 Dash': 'logs.detail.login',
    '重設 Pterodactyl panel 密碼': 'logs.detail.passwordReset',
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

  match = detail.match(/^Bot 調整代幣 ([+-]?\d+)：(.+)$/u);
  if (match) return t('logs.detail.botCoinAdjust', { amount: signedNumberLabel(match[1]), reason: match[2] });

  match = detail.match(/^Bot 建立兌換碼 (.+)$/u);
  if (match) return t('logs.detail.botCodeCreate', { code: match[1] });

  match = detail.match(/^Bot 紀錄 ([a-z0-9_-]+): (.+)$/u);
  if (match) return t('logs.detail.botEvent', { event: match[1], detail: match[2] });

  match = detail.match(/^花費 (\d+) 代幣擴充 (.+)$/u);
  if (match) return t('logs.detail.resourceUpgrade', { coins: number(match[1]), detail: formatUpgradeLogDetail(match[2]) });

  match = detail.match(/^從 Pterodactyl 同步 (\d+) 個節點$/u);
  if (match) return t('logs.detail.adminNodesSync', { count: number(match[1]) });

  match = detail.match(/^從 Pterodactyl 同步 (\d+) 個 Egg$/u);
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
  if (swal) return swal.fire(swalOptions(options));
  const text = options.text || String(options.html || '').replace(/<[^>]*>/g, ' ');
  if (options.showCancelButton) return { isConfirmed: window.confirm(`${options.title || ''}\n\n${text}`) };
  window.alert(`${options.title || ''}\n\n${text}`);
  return { isConfirmed: true };
}

async function confirmDialog(title, text, confirmButtonText = t('common.confirm')) {
  return dialog({
    icon: 'warning',
    title,
    text,
    showCancelButton: true,
    confirmButtonText,
    cancelButtonText: t('common.cancel'),
  });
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
        title: message,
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
  applyDashboardConfig(state.bootstrap?.config);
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
}

function applyDashboardConfig(config = {}) {
  if (!document.body || !config) return;
  document.title = config.name || 'SpeedCloud';
  setFavicon(config.ico);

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
          sidebarMix: [5, 10, 20],
        }
      : {
          surface: [12, 22, 40],
          surfaceSolid: [12, 22, 40],
          surface2: [18, 34, 61],
          surface3: [26, 45, 79],
          sidebar: [7, 13, 26],
          sidebar2: [5, 10, 20],
          panelMix: [24, 45, 79],
          sidebarMix: [3, 7, 14],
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
  document.body.style.setProperty('--user-dock-bg', rgbaColor(userDockColor, Math.min(panelAlpha + 0.08, 1)));
  document.body.style.setProperty('--user-dock-bg-2', rgbaColor(mixRgb(userDockColor, [3, 8, 16], 0.24), Math.min(panelAlpha + 0.1, 1)));
  document.body.style.setProperty('--user-dock-control-bg', rgbaColor(mixRgb(userDockColor, [3, 8, 16], 0.16), Math.min(panelAlpha + 0.02, 1)));
  document.body.style.setProperty('--user-dock-popover-bg', rgbaColor(mixRgb(userDockColor, [3, 8, 16], 0.42), menuAlpha));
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
}

async function loadLocale(lang) {
  try {
    const bundle = await loadLocaleBundle(lang);
    state.locale = bundle.data;
    state.lang = lang;
    localStorage.setItem('dash.language', lang);
  } catch {
    state.locale = {};
  }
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
    const response = await fetch(versionedLocaleUrl(url), { cache: 'force-cache' });
    if (!response.ok) return null;
    return response.json();
  } catch {
    return null;
  }
}

async function loadLocaleBundle(lang, seen = new Set()) {
  if (seen.has(lang)) return { data: {}, manifest: null };
  if (localeBundleCache.has(lang)) return localeBundleCache.get(lang);

  const loadPromise = (async () => {
    seen.add(lang);
    const encoded = encodeURIComponent(lang);
    const manifest = await fetchJsonOrNull(`/locales/${encoded}/manifest.json`);
    if (!manifest) {
      const data = (await fetchJsonOrNull(`/locales/${encoded}.json`)) || {};
      return { data, manifest: null };
    }

    const fallbackPromise = manifest.fallback ? loadLocaleBundle(manifest.fallback, seen) : Promise.resolve({ data: {} });
    const filePromises = (Array.isArray(manifest.files) ? manifest.files : []).map(async (file) => {
      const safePath = localeFilePath(file);
      return safePath ? (await fetchJsonOrNull(`/locales/${encoded}/${safePath}`)) || {} : {};
    });
    const [fallback, files] = await Promise.all([fallbackPromise, Promise.all(filePromises)]);
    const data = {
      ...fallback.data,
      'language.name': manifest.name || manifest.nativeName || manifest.code || lang,
      'language.nativeName': manifest.nativeName || manifest.name || manifest.code || lang,
      'language.direction': manifest.direction || 'ltr',
    };

    for (const fileData of files) Object.assign(data, fileData);
    return { data, manifest };
  })();

  localeBundleCache.set(lang, loadPromise);
  return loadPromise;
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

async function refreshBootstrap() {
  const response = await fetch('/api/bootstrap', { cache: 'no-store' });
  state.bootstrap = await response.json();
  const preferredLanguage =
    state.bootstrap.user?.language ||
    localStorage.getItem('dash.language') ||
    state.bootstrap.config.default_language ||
    'zh-TW';
  if (preferredLanguage !== state.lang || !Object.keys(state.locale).length) await loadLocale(preferredLanguage);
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
  const response = await fetch(path, requestOptions);
  const data = await response.json().catch(() => ({}));
  if (response.status === 401) {
    state.bootstrap.user = null;
    history.replaceState(null, '', '/auth/login');
    await render();
    throw new Error('AUTH_REQUIRED');
  }
  if (!response.ok) throw new Error(localizeApiMessage(data.error || data.message || 'Request failed.'));
  return data;
}

function navigate(path) {
  if (location.pathname === path) return;
  history.pushState(null, '', path);
  state.sidebarOpen = false;
  render();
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

function formatMb(value) {
  const mb = Number(value || 0);
  if (mb >= 1024) return `${(mb / 1024).toFixed(mb >= 10240 ? 0 : 1)} GB`;
  return `${number(mb)} MB`;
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
  const config = state.bootstrap.config;
  const links = config.links;
  delete root.dataset.shellKey;
  root.innerHTML = `
    <div class="login-page fade-in">
      <header class="login-nav">
        <a class="brand" href="/auth/login">
          <img src="${escapeHtml(cacheSafeAssetUrl(config.ico))}" alt="" />
          <span>${escapeHtml(config.name)}</span>
        </a>
        <nav class="login-links" aria-label="login navigation">
          <a href="${escapeHtml(links.official)}">${t('login.official')}</a>
          <a href="${escapeHtml(links.panel)}">${t('login.panel')}</a>
          <a href="${escapeHtml(links.discord)}">${t('login.discordCommunity')}</a>
          <a href="${escapeHtml(links.docs)}">${t('login.docs')}</a>
        </nav>
      </header>
      <main class="login-main login-simple-main">
        <section class="login-card login-card-simple">
          <img class="login-card-logo" src="${escapeHtml(cacheSafeAssetUrl(config.banner))}" alt="${escapeHtml(config.name)}" />
          <p class="login-lead">${t('login.lead')}</p>
          <div class="login-card-actions">
            <a class="button primary" href="/auth/discord">${t('login.discord')}</a>
          </div>
          <p class="terms-line">
            ${t('login.agree.prefix')}
            <a href="${escapeHtml(links.terms)}">${t('login.terms')}</a>
            ${t('login.agree.middle')}
            <a href="${escapeHtml(links.privacy)}">${t('login.privacy')}</a>
          </p>
        </section>
      </main>
      <div class="toast-host" id="toast-host"></div>
    </div>
  `;
  showAuthDialogIfNeeded();
}

function resourceDefinitions(resources) {
  const used = resources.used;
  const total = resources.total;
  return [
    { key: 'cpu', icon: 'cpu', label: t('resources.cpuUsage'), used: used.cpu, total: total.cpu, value: number(used.cpu), unit: `/ ${number(total.cpu)}%`, color: 'blue' },
    { key: 'ram', icon: 'ram', label: t('resources.ram'), used: used.ram, total: total.ram, value: number(used.ram), unit: `/ ${number(total.ram)} MB`, color: 'green' },
    { key: 'disk', icon: 'disk', label: t('resources.disk'), used: used.disk, total: total.disk, value: number(used.disk), unit: `/ ${number(total.disk)} MB`, color: 'purple' },
    { key: 'port', icon: 'port', label: t('resources.port'), used: used.additional_port, total: total.additional_port, value: number(used.additional_port), unit: `/ ${number(total.additional_port)}`, color: 'cyan' },
    { key: 'backup', icon: 'backup', label: t('resources.backup'), used: used.backup, total: total.backup, value: number(used.backup), unit: `/ ${number(total.backup)}`, color: 'rose' },
    { key: 'database', icon: 'database', label: t('resources.databases'), used: used.databases, total: total.databases, value: number(used.databases), unit: `/ ${number(total.databases)}`, color: 'teal' },
    { key: 'server', icon: 'server', label: t('resources.serverCount'), used: used.server_count, total: total.max_server, value: number(used.server_count), unit: `/ ${number(total.max_server)}`, color: 'amber' },
  ];
}

function resourceCard(item, index = 0) {
  const ratio = percent(item.used, item.total);
  return `
    <article class="metric-card metric-${item.color}" style="--value:${ratio}; --delay:${index * 70}ms">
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

function userDock(user) {
  const activeLanguage = state.bootstrap.languages.find((lang) => lang.code === state.lang) || state.bootstrap.languages[0];
  const languages = state.bootstrap.languages
    .map(
      (lang) => `
        <button class="${lang.code === state.lang ? 'active' : ''}" type="button" data-language-option="${escapeHtml(lang.code)}">
          <span>${escapeHtml(lang.name)}</span>
          <small>${escapeHtml(lang.code)}</small>
        </button>
      `
    )
    .join('');
  return `
    <div class="sidebar-user-area ${state.userDockOpen ? 'expanded' : ''}">
      <section class="user-dock ${state.userDockOpen ? 'expanded' : ''}">
        <button class="user-main" type="button" data-user-toggle="true" aria-expanded="${state.userDockOpen ? 'true' : 'false'}">
          ${avatar(user)}
          <span class="user-copy">
            <span class="user-greeting">${escapeHtml(greeting())}</span>
            <strong class="user-name">${escapeHtml(user.discord_name)}</strong>
            <span class="user-meta">${icon('coin')} ${number(user.coin)}</span>
          </span>
          <span class="dock-chevron">${icon('chevron')}</span>
        </button>
        <div class="dock-actions">
          <button type="button" data-theme-toggle="true">${state.theme === 'dark' ? t('shell.lightTheme') : t('shell.darkTheme')}</button>
          <div class="language-control ${state.languageMenuOpen ? 'open' : ''}">
            <span class="language-label">${t('shell.language')}</span>
            <button class="language-trigger" type="button" data-language-menu="true" aria-expanded="${state.languageMenuOpen ? 'true' : 'false'}">
              <span>${escapeHtml(activeLanguage?.name || state.lang)}</span>
              ${icon('chevron')}
            </button>
            <div class="language-popover">
              ${languages}
            </div>
          </div>
          <a class="button danger" href="/auth/logout">${t('shell.logout')}</a>
        </div>
      </section>
    </div>
  `;
}

function sidebar(user) {
  const config = state.bootstrap.config;
  const isAdmin = user?.admin === true || Number(user?.admin) === 1;
  const nav = navItems
    .map((item, index) => {
      const active = location.pathname === item.path ? 'active' : '';
      return `
        <button class="nav-button ${active}" type="button" data-nav="${item.path}" style="--delay:${index * 45}ms">
          ${icon(item.icon)}
          <span>${t(item.labelKey)}</span>
        </button>
      `;
    })
    .join('');
  return `
    <aside class="sidebar ${state.sidebarOpen ? 'open' : ''}">
      <section class="sidebar-brand-card">
        <a class="sidebar-brand" href="/dashboard" data-nav="/dashboard" aria-label="${escapeHtml(config.name)}">
          <img src="${escapeHtml(cacheSafeAssetUrl(config.sidebar_banner || config.ico))}" alt="${escapeHtml(config.name)}" />
        </a>
      </section>
      <nav class="sidebar-nav">
        ${nav}
        <a class="nav-button nav-link" href="${escapeHtml(config.links.panel)}" target="_blank" rel="noreferrer">
          ${icon('external')}
          <span>${t('nav.panel')}</span>
        </a>
        ${
          isAdmin
            ? `
              <div class="sidebar-divider"></div>
              <button class="nav-button admin ${location.pathname.startsWith('/admin') ? 'active' : ''}" type="button" data-nav="/admin">
                ${icon('settings')}
                <span>${t('nav.admin')}</span>
              </button>
            `
            : ''
        }
      </nav>
      ${userDock(user)}
    </aside>
  `;
}

function shell(content, showResources) {
  const user = state.bootstrap.user;
  const config = state.bootstrap.config;
  return `
    <div class="app-shell fade-in">
      ${sidebar(user)}
      <button class="sidebar-scrim ${state.sidebarOpen ? 'show' : ''}" type="button" data-sidebar-close="true" aria-label="${t('shell.closeMenu')}"></button>
      <div class="app-content">
        <header class="mobile-topbar">
          <button type="button" class="icon-button" data-sidebar-toggle="true" aria-label="${t('shell.menu')}">${icon('menu')}<span>${t('shell.menu')}</span></button>
          <a class="mobile-brand" href="/dashboard" data-nav="/dashboard">
            <img src="${escapeHtml(cacheSafeAssetUrl(config.ico))}" alt="" />
            <span>${escapeHtml(config.name)}</span>
          </a>
        </header>
        <main class="main">
          ${showResources ? resourceStrip() : ''}
          ${content}
        </main>
      </div>
    </div>
    <div class="toast-host" id="toast-host"></div>
  `;
}

function shellKey() {
  const user = state.bootstrap?.user || {};
  const config = state.bootstrap?.config || {};
  return JSON.stringify({
    admin: Number(user.admin || 0),
    avatar: user.avatar_url || '',
    coin: Number(user.coin || 0),
    discordName: user.discord_name || '',
    ico: config.ico || '',
    language: state.lang,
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

  root.querySelectorAll('.sidebar-nav [data-nav]').forEach((item) => {
    const path = item.dataset.nav;
    const active =
      path === '/admin'
        ? location.pathname.startsWith('/admin')
        : path === '/dashboard'
          ? location.pathname === '/dashboard' || location.pathname.startsWith('/dashboard/')
          : location.pathname === path;
    item.classList.toggle('active', active);
  });
}

function setShellContent(content, showResources) {
  const key = shellKey();
  const main = root.querySelector('.app-shell .main');

  if (!main || root.dataset.shellKey !== key) {
    root.innerHTML = shell(content, showResources);
    root.dataset.shellKey = key;
  } else {
    main.innerHTML = `${showResources ? resourceStrip() : ''}${content}`;
  }

  syncShellState();
}

function pageHead(title, subtitle, actions = '') {
  return `
    <header class="page-head">
      <div>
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
        <span class="tag">${escapeHtml(server.status)}</span>
      </div>
      <div class="server-specs">
        <div class="spec"><span>${t('resources.cpu')}</span><strong>${server.cpu}%</strong></div>
        <div class="spec"><span>${t('resources.ram')}</span><strong>${formatMib(server.ram)}</strong></div>
        <div class="spec"><span>${t('resources.disk')}</span><strong>${formatMib(server.disk)}</strong></div>
        <div class="spec"><span>Egg</span><strong>${escapeHtml(server.egg_name || server.egg_id || '-')}</strong></div>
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
    return `<div class="empty dashboard-empty">${t('dashboard.noServers')}</div>`;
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
              <th>CPU</th>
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
    : `<div class="empty dashboard-empty">${t('dashboard.noServers')}</div>`;
  const pendingTable = pendingServers.length
    ? `
      <section class="pending-claim-section">
        <h3>${t('dashboard.pendingClaimServers')}</h3>
        <div class="server-table-wrap">
          <table class="server-table pending-claim-table">
            <thead>
              <tr>
                <th>${t('dashboard.serverName')}</th>
                <th>CPU</th>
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
  return `${activeTable}${pendingTable}`;
}

function dashboardServerLoading() {
  return `
    <div class="dashboard-server-loading" aria-live="polite">
      <span class="loading-dot"></span>
      <div>
        <strong>${t('dashboard.loadingServers')}</strong>
        <small>${t('dashboard.loadingServersHint')}</small>
      </div>
    </div>
  `;
}

function dashboardServerLoadError(message) {
  return `
    <div class="empty dashboard-empty">
      <strong>${t('dashboard.loadErrorTitle')}</strong>
      <span>${escapeHtml(message)}</span>
    </div>
  `;
}

async function hydrateDashboardServers(renderId) {
  const host = root.querySelector('[data-dashboard-servers]');
  if (!host) return;
  host.innerHTML = dashboardServerLoading();
  try {
    const serverData = await api('/api/servers');
    if (renderId !== state.renderId || location.pathname !== '/dashboard') return;
    const nextHost = root.querySelector('[data-dashboard-servers]');
    if (nextHost) nextHost.innerHTML = dashboardServerTable(serverData.servers || []);
  } catch (error) {
    if (renderId !== state.renderId || location.pathname !== '/dashboard') return;
    const nextHost = root.querySelector('[data-dashboard-servers]');
    if (nextHost) nextHost.innerHTML = dashboardServerLoadError(error.message || t('dashboard.loadErrorHint'));
  }
}

async function dashboardPage() {
  const resourceData = await api('/api/resources');
  state.bootstrap.resources = resourceData.resources;
  const user = state.bootstrap.user;
  return `
    <section class="dashboard-page">
      <header class="dashboard-title-block">
        <h1>${t('dashboard.title')}</h1>
        <p>${t('dashboard.subtitle')}</p>
      </header>
      <section class="dashboard-metrics">
        ${resourceDefinitions(resourceData.resources).map(resourceCard).join('')}
      </section>
      <section class="dashboard-layout">
        <section class="dashboard-panel server-table-panel">
          <div class="panel-title-row">
            <h2>${icon('server')} ${t('dashboard.servers')}</h2>
            <button type="button" class="primary" data-nav="/servers/create">${icon('plus')} ${t('dashboard.addServer')}</button>
          </div>
          <div data-dashboard-servers>${dashboardServerLoading()}</div>
        </section>
        <aside class="dashboard-side">
          <section class="dashboard-panel account-panel dashboard-account-panel">
            <h2>${icon('user')} ${t('dashboard.account')}</h2>
            <dl class="info-list">
              <div><dt>${t('dashboard.accountName')}</dt><dd>${escapeHtml(user.discord_id)}</dd></div>
              <div><dt>${t('dashboard.email')}</dt><dd>${escapeHtml(user.email)}</dd></div>
              <div><dt>${t('dashboard.registeredAt')}</dt><dd>${formatShortDate(user.created_at)}</dd></div>
              <div><dt>${t('dashboard.coins')}</dt><dd class="coin-value">${icon('coin')} ${number(user.coin)}</dd></div>
            </dl>
            <div class="panel-info-actions">
              <button type="button" class="primary" data-reset-password="true">${icon('refresh')} ${t('dashboard.resetPassword')}</button>
              <a class="button" href="${escapeHtml(state.bootstrap.config.links.panel)}" target="_blank" rel="noreferrer">${icon('external')} ${t('dashboard.openPanel')}</a>
            </div>
          </section>
        </aside>
      </section>
    </section>
  `;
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
        <label class="full">${t('create.name')}<input name="name" required minlength="3" maxlength="48" placeholder="Survival-01" /></label>
        <label class="full create-picker-field">${t('create.type')}${eggPicker}</label>
        <label class="full create-picker-field">${t('create.node')}${nodePicker}</label>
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
      const name = node.display_name || node.name || `Node ${node.ptero_node_id}`;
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
        <span data-node-picker-label>${escapeHtml(firstNode.display_name || firstNode.name || `Node ${firstNode.ptero_node_id}`)}</span>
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

function updateCreateServerCost() {
  const host = document.querySelector('[data-create-server-cost]');
  if (!host) return;
  const form = host.closest('form');
  const canCreate = Boolean(form?.elements?.egg_id?.value && form?.elements?.node_id?.value);
  host.innerHTML = createServerCostHtml(localCreateServerQuote(), state.bootstrap.user?.coin || 0, canCreate);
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
  host.innerHTML = resourceSubtotalHtml(quote, state.bootstrap.user?.coin || 0);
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
  const logs = await api('/api/logs');
  return `
    ${pageHead(t('redeem.title'), t('redeem.subtitle'))}
    <section class="panel">
      <form id="redeem-form" class="redeem-box" novalidate>
        <input name="code" placeholder="${t('redeem.placeholder')}" autocomplete="one-time-code" required />
        <button class="primary" type="submit">${t('redeem.submit')}</button>
      </form>
    </section>
    <section class="panel">
      <h2>${t('logs.title')}</h2>
      ${logList(logs.logs.filter((log) => log.operate_type === 'redeem').slice(0, 8))}
    </section>
  `;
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

function logFilterForm(admin = false) {
  const filters = currentFilters();
  const prefix = admin ? 'admin.logs' : 'logs';
  return `
    <form id="log-filter-form" class="log-filter-form ${admin ? 'admin' : 'user'}">
      <label>${t(`${prefix}.keyword`)}<input name="q" value="${filterValue(filters, 'q')}" placeholder="${t(`${prefix}.keywordPlaceholder`)}" /></label>
      ${admin ? `<label>${t('admin.logs.actor')}<input name="user" value="${filterValue(filters, 'user')}" placeholder="${t('admin.logs.userPlaceholder')}" /></label>` : ''}
      <label>${t(`${prefix}.type`)}<input name="type" value="${filterValue(filters, 'type')}" placeholder="${t(`${prefix}.typePlaceholder`)}" /></label>
      <label>${t(`${prefix}.from`)}<input name="from" type="datetime-local" value="${filterValue(filters, 'from')}" /></label>
      <label>${t(`${prefix}.until`)}<input name="until" type="datetime-local" value="${filterValue(filters, 'until')}" /></label>
      <div class="log-filter-actions">
        <button class="primary" type="submit">${icon('settings')} ${t(`${prefix}.filter`)}</button>
        <button type="button" data-log-filter-clear>${t(`${prefix}.clear`)}</button>
      </div>
    </form>
  `;
}

function logList(logs, options = {}) {
  if (!logs.length) return `<div class="empty">${t('common.none')}</div>`;
  const admin = Boolean(options.admin);
  return `
    <div class="log-list">
      ${logs
        .map(
          (log) => `
            <article class="log-row ${admin ? 'admin-log-row' : ''}">
              ${
                admin
                  ? `<button class="log-actor" type="button" data-nav="/admin/users/${encodeURIComponent(log.actor_identity || `discord-${log.discord_id}`)}">${escapeHtml(log.actor_name || log.discord_name || log.email || log.discord_id || '-')}</button>`
                  : ''
              }
              <strong>${escapeHtml(logTypeLabel(log.operate_type))}</strong>
              <span>${escapeHtml(formatLogDetail(log))}</span>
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
    ${logList(logs.logs)}
  `;
}

async function adminPage() {
  try {
    const data = await api('/api/admin');
    return `
      ${pageHead(t('admin.title'), t('admin.subtitle'))}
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
      <section class="admin-section">
        <div class="panel-title-row">
          <h2>${icon('settings')} ${t('admin.options.title')}</h2>
        </div>
        <div class="admin-option-grid">
          ${adminOption('/admin/settings', t('admin.options.settings.title'), t('admin.options.settings.description'), 'settings')}
          ${adminOption('/admin/servers', t('admin.options.servers.title'), t('admin.options.servers.description'), 'server')}
          ${adminOption('/admin/users', t('admin.options.users.title'), t('admin.options.users.description'), 'user')}
          ${adminOption('/admin/codes', t('admin.options.codes.title'), t('admin.options.codes.description'), 'gift')}
          ${adminOption('/admin/logs', t('admin.options.logs.title'), t('admin.options.logs.description'), 'history')}
        </div>
      </section>
    `;
  } catch {
    return adminLockedPage();
  }
}

function adminLockedPage() {
  return `
    ${pageHead(t('admin.title'), t('admin.subtitle'))}
    <div class="empty">${t('admin.locked')}</div>
  `;
}

function adminOption(path, title, detail, iconName) {
  return `
    <button class="admin-option-card" type="button" data-nav="${path}">
      ${icon(iconName)}
      <span>
        <strong>${escapeHtml(title)}</strong>
        <small>${escapeHtml(detail)}</small>
      </span>
    </button>
  `;
}

function adminBack(path = '/admin') {
  return `<button class="button ghost" type="button" data-nav="${path}">${t('common.back')}</button>`;
}

function badge(value, goodText = t('common.enabled'), badText = t('common.disabled')) {
  return `<span class="status-badge ${value ? 'good' : 'bad'}">${value ? goodText : badText}</span>`;
}

function statusBadge(status) {
  const info = localizedStatusInfo(status || {}, status?.key || 'normal');
  return `<span class="status-badge ${info.key}">${escapeHtml(info.label)}</span>`;
}

async function adminSettingsPage() {
  return `
    ${pageHead(t('admin.settings.title'), t('admin.settings.subtitle'))}
    <div class="admin-option-grid">
      ${adminOption('/admin/settings/pterodactyl', t('admin.settings.pterodactyl.title'), t('admin.settings.pterodactyl.description'), 'server')}
      ${adminOption('/admin/settings/discord', t('admin.settings.discord.title'), t('admin.settings.discord.description'), 'link')}
      ${adminOption('/admin/settings/dashboard', t('admin.settings.dashboard.title'), t('admin.settings.dashboard.description'), 'settings')}
    </div>
  `;
}

async function adminPterodactylPage() {
  try {
    const data = await api('/api/admin/settings/pterodactyl');
    const apiStatus = data.apiKey.configured ? `✅ ${t('admin.pterodactyl.apiKeyConfigured')}` : `❌ ${t('admin.pterodactyl.apiKeyMissing')}`;
    return `
      ${pageHead(t('admin.pterodactyl.title'), t('admin.pterodactyl.subtitle'))}
      <section class="admin-section panel">
        <div class="panel-title-row">
          <h2>${icon('link')} ${t('admin.pterodactyl.panelInfo')}</h2>
          ${adminBack('/admin/settings')}
        </div>
        <dl class="info-list compact">
          <div><dt>${t('admin.pterodactyl.panelUrl')}</dt><dd>${escapeHtml(data.panelUrl || '-')}</dd></div>
          <div><dt>${t('admin.pterodactyl.apiKey')}</dt><dd>${escapeHtml(data.apiKey.masked || '************')} ${apiStatus}</dd></div>
          <div><dt>${t('admin.pterodactyl.counts')}</dt><dd>${number(data.counts.nodes)} / ${number(data.counts.eggs)}</dd></div>
        </dl>
        <div class="admin-help">
          <strong>${t('admin.pterodactyl.apiKeyGuideTitle')}</strong>
          <p>${t('admin.pterodactyl.apiKeyGuide')}</p>
        </div>
        <div class="admin-actions">
          <button class="primary" type="button" data-ptero-test>${icon('refresh')} ${t('admin.pterodactyl.connectionTest')}</button>
        </div>
      </section>
      <section class="admin-section">
        <div class="panel-title-row"><h2>${icon('settings')} ${t('admin.pterodactyl.management.title')}</h2></div>
        <div class="admin-option-grid">
          ${adminOption('/admin/settings/pterodactyl/nodes', t('admin.pterodactyl.nodes.title'), t('admin.pterodactyl.nodes.description'), 'server')}
          ${adminOption('/admin/settings/pterodactyl/nests', t('admin.pterodactyl.nests.title'), t('admin.pterodactyl.nests.description'), 'gift')}
        </div>
      </section>
    `;
  } catch {
    return adminLockedPage();
  }
}

function configuredLabel(value) {
  return value ? `✅ ${t('admin.discord.configured')}` : `❌ ${t('admin.discord.missing')}`;
}

async function adminDiscordSettingsPage() {
  try {
    const data = await api('/api/admin/settings/discord');
    const test = data.test;
    return `
      ${pageHead(t('admin.discord.title'), t('admin.discord.subtitle'))}
      <section class="admin-section panel">
        <div class="panel-title-row">
          <h2>${icon('link')} ${t('admin.discord.identity.title')}</h2>
          ${adminBack('/admin/settings')}
        </div>
        <dl class="info-list compact">
          <div><dt>${t('admin.discord.oauth.clientId')}</dt><dd>${escapeHtml(data.oauth.clientId || '-')}</dd></div>
          <div><dt>${t('admin.discord.oauth.clientSecret')}</dt><dd>${escapeHtml(data.oauth.clientSecret.masked || '************')} ${configuredLabel(data.oauth.clientSecret.configured)}</dd></div>
          <div><dt>${t('admin.discord.oauth.redirectUri')}</dt><dd>${escapeHtml(data.oauth.redirectUri || '-')}</dd></div>
          <div><dt>${t('admin.discord.bot.guildId')}</dt><dd>${escapeHtml(data.discordBot.guildId || '-')}</dd></div>
          <div><dt>${t('admin.discord.bot.termsRoleId')}</dt><dd>${escapeHtml(data.discordBot.termsRoleId || '-')}</dd></div>
          <div><dt>${t('admin.discord.bot.token')}</dt><dd>${escapeHtml(data.discordBot.botToken.masked || '************')} ${configuredLabel(data.discordBot.botToken.configured)}</dd></div>
          <div><dt>${t('admin.discord.oauth.status')}</dt><dd>${configuredLabel(data.oauth.configured)}</dd></div>
          <div><dt>${t('admin.discord.bot.status')}</dt><dd>${configuredLabel(data.discordBot.configured)}</dd></div>
        </dl>
      </section>
      <section class="admin-section panel">
        <div class="panel-title-row"><h2>${icon('refresh')} ${t('admin.discord.api.title')}</h2></div>
        <dl class="info-list compact">
          <div><dt>${t('admin.discord.api.dashUrl')}</dt><dd>${escapeHtml(data.botApi.dash.internalUrl || '-')}</dd></div>
          <div><dt>${t('admin.discord.api.dashToken')}</dt><dd>${escapeHtml(data.botApi.dash.token.masked || '************')} ${configuredLabel(data.botApi.dash.configured)}</dd></div>
          <div><dt>${t('admin.discord.api.localOnly')}</dt><dd>${data.botApi.dash.localOnly ? t('common.enabled') : t('common.disabled')}</dd></div>
          <div><dt>${t('admin.discord.api.maxCoin')}</dt><dd>${number(data.botApi.dash.maxCoinAdjustment || 0)}</dd></div>
          <div><dt>${t('admin.discord.api.botUrl')}</dt><dd>${escapeHtml(data.botApi.discordBot.url || '-')}</dd></div>
          <div><dt>${t('admin.discord.api.statusPath')}</dt><dd>${escapeHtml(data.botApi.discordBot.statusPath || '-')}</dd></div>
          <div><dt>${t('admin.discord.api.botToken')}</dt><dd>${escapeHtml(data.botApi.discordBot.token.masked || '************')} ${configuredLabel(data.botApi.discordBot.configured)}</dd></div>
          <div><dt>${t('admin.discord.api.botStatus')}</dt><dd>${test ? escapeHtml(test.service || '-') : configuredLabel(data.botApi.discordBot.configured)}</dd></div>
        </dl>
        ${test ? `<div class="admin-help"><strong>${t('admin.discord.connectionOk')}</strong><p>${escapeHtml(t('admin.discord.connectionOkDetail', { service: test.service || '-', version: test.version || '-', latency: test.latency ?? '-' }))}</p></div>` : ''}
        <div class="admin-actions">
          <button class="primary" type="button" data-discord-bot-test>${icon('refresh')} ${t('admin.discord.connectionTest')}</button>
        </div>
      </section>
    `;
  } catch {
    return adminLockedPage();
  }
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

async function adminDashboardSettingsPage() {
  const data = await api('/api/admin/settings/dashboard');
  const config = data.config;
  const prices = data.prices;
  const priceValue = (key) => prices[key]?.price ?? 0;
  return `
    ${pageHead(t('admin.dashboardSettings.title'), t('admin.dashboardSettings.subtitle'))}
    <form id="admin-dashboard-settings-form" class="admin-settings-form">
      <section class="admin-section panel">
        <div class="panel-title-row">
          <h2>${icon('settings')} ${t('admin.dashboardSettings.brand.title')}</h2>
          ${adminBack('/admin/settings')}
        </div>
        <div class="form-grid">
          <label>${t('admin.dashboardSettings.brand.name')} ${input('config.name', config.name)}</label>
          <label>${t('admin.dashboardSettings.brand.icon')} ${input('config.ico', config.ico)}</label>
          <label>${t('admin.dashboardSettings.brand.banner')} ${input('config.banner', config.banner)}</label>
          <label>${t('admin.dashboardSettings.brand.sidebarBanner')} ${input('config.sidebar_banner', config.sidebar_banner)}</label>
          <label>${t('admin.dashboardSettings.brand.background')} ${input('config.background', config.background)}</label>
          <div class="form-divider" aria-hidden="true"></div>
          <label>${t('admin.dashboardSettings.brand.lightColor')} ${colorInput('config.light_hex_color', config.light_hex_color, '#eef7f8')}</label>
          <label>${t('admin.dashboardSettings.brand.deepColor')} ${colorInput('config.deep_hex_color', config.deep_hex_color, '#071316')}</label>
          <label>${t('admin.dashboardSettings.appearance.panelLightColor')} ${colorInput('config.panel_light_hex_color', config.panel_light_hex_color, '#ffffff')}</label>
          <label>${t('admin.dashboardSettings.appearance.panelDeepColor')} ${colorInput('config.panel_deep_hex_color', config.panel_deep_hex_color, '#0c1628')}</label>
          <label>${t('admin.dashboardSettings.appearance.sidebarLightColor')} ${colorInput('config.sidebar_light_hex_color', config.sidebar_light_hex_color, '#0a1020')}</label>
          <label>${t('admin.dashboardSettings.appearance.sidebarDeepColor')} ${colorInput('config.sidebar_deep_hex_color', config.sidebar_deep_hex_color, '#070d1a')}</label>
          <label>${t('admin.dashboardSettings.appearance.userDockLightColor')} ${colorInput('config.user_dock_light_hex_color', config.user_dock_light_hex_color, '#10233d')}</label>
          <label>${t('admin.dashboardSettings.appearance.userDockDeepColor')} ${colorInput('config.user_dock_deep_hex_color', config.user_dock_deep_hex_color, '#0c2436')}</label>
          <label>${t('admin.dashboardSettings.appearance.userDockLightTextColor')} ${colorInput('config.user_dock_light_text_hex_color', config.user_dock_light_text_hex_color, '#f4f8ff')}</label>
          <label>${t('admin.dashboardSettings.appearance.userDockDeepTextColor')} ${colorInput('config.user_dock_deep_text_hex_color', config.user_dock_deep_text_hex_color, '#f4f8ff')}</label>
          <label>
            ${t('admin.dashboardSettings.appearance.panelOpacity')}
            ${input('config.panel_opacity', config.panel_opacity ?? 92, 'number', 'min="0" max="100" step="1"')}
            <small>${t('admin.dashboardSettings.appearance.panelOpacityHelp')}</small>
          </label>
          <label>
            ${t('admin.dashboardSettings.appearance.menuOpacity')}
            ${input('config.menu_opacity', config.menu_opacity ?? 98, 'number', 'min="0" max="100" step="1"')}
            <small>${t('admin.dashboardSettings.appearance.menuOpacityHelp')}</small>
          </label>
          <label>
            ${t('admin.dashboardSettings.appearance.backgroundBlur')}
            ${input('config.background_blur', config.background_blur ?? 58, 'number', 'min="0" max="100" step="1"')}
            <small>${t('admin.dashboardSettings.appearance.backgroundBlurHelp')}</small>
          </label>
        </div>
      </section>
      <section class="admin-section panel">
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
      </section>
      <section class="admin-section panel">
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
      </section>
      <section class="admin-section panel">
        <div class="panel-title-row"><h2>${icon('history')} ${t('admin.dashboardSettings.logs.title')}</h2></div>
        <div class="form-grid">
          <label>${t('admin.dashboardSettings.logs.retentionDays')} ${input('config.log_retention_days', config.log_retention_days ?? 90, 'number')}<small>${t('admin.dashboardSettings.logs.retentionHelp')}</small></label>
        </div>
      </section>
      <div class="admin-actions">
        <button class="primary" type="submit">${icon('refresh')} ${t('admin.dashboardSettings.save')}</button>
      </div>
    </form>
  `;
}

async function adminNodesPage() {
  const data = await api('/api/admin/settings/pterodactyl/nodes');
  return `
    ${pageHead(t('admin.nodes.title'), t('admin.nodes.subtitle'))}
    <section class="admin-section">
      <div class="panel-title-row">
        <h2>${icon('server')} ${t('admin.nodes.list')}</h2>
        <div class="admin-actions inline">
          ${adminBack('/admin/settings/pterodactyl')}
          <button class="primary" type="button" data-sync-nodes>${icon('refresh')} ${t('admin.nodes.sync')}</button>
        </div>
      </div>
      <div class="admin-help">
        <strong>${t('admin.nodes.helpTitle')}</strong>
        <ul>
          <li>${t('admin.nodes.help.active')}</li>
          <li>${t('admin.nodes.help.priority')}</li>
          <li>${t('admin.nodes.help.delete')}</li>
        </ul>
      </div>
      <div class="server-table-wrap">
        <table class="server-table admin-table">
          <thead><tr><th>${t('admin.nodes.id')}</th><th>${t('admin.nodes.name')}</th><th>${t('admin.nodes.displayName')}</th><th>${t('admin.nodes.location')}</th><th>${t('admin.nodes.fqdn')}</th><th>${t('admin.nodes.memory')}</th><th>${t('admin.nodes.storage')}</th><th>${t('admin.nodes.status')}</th><th>${t('admin.nodes.priority')}</th><th>${t('admin.nodes.actions')}</th></tr></thead>
          <tbody>
            ${data.nodes.map(nodeRow).join('')}
          </tbody>
        </table>
      </div>
    </section>
  `;
}

function nodeRow(node) {
  return `
    <tr data-node-id="${node.ptero_node_id}">
      <td>${node.ptero_node_id}</td>
      <td><strong>${escapeHtml(node.name)}</strong></td>
      <td><input name="display_name" value="${escapeHtml(node.display_name || node.name)}" /></td>
      <td>${escapeHtml(node.location || '-')}</td>
      <td>${escapeHtml(node.fqdn || '-')}</td>
      <td>${number(node.max_ram)} MB</td>
      <td>${number(node.max_disk)} MB</td>
      <td>${badge(node.is_active === 1)}</td>
      <td><input class="small-input" name="priority" type="number" value="${escapeHtml(node.priority)}" /></td>
      <td>
        <div class="table-actions">
          <button type="button" data-admin-node-save>${t('admin.nodes.save')}</button>
          <button type="button" data-admin-node-toggle data-active="${node.is_active === 1 ? '1' : '0'}">${node.is_active === 1 ? t('common.disable') : t('common.enable')}</button>
          <button class="danger" type="button" data-admin-node-delete>${icon('trash')} ${t('admin.nodes.delete')}</button>
        </div>
      </td>
    </tr>
  `;
}

async function adminNestsPage() {
  const data = await api('/api/admin/settings/pterodactyl/nests');
  const groups = data.eggs.reduce((map, egg) => {
    const key = egg.egg_nests || t('admin.nests.uncategorized');
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(egg);
    return map;
  }, new Map());
  return `
    ${pageHead(t('admin.nests.title'), t('admin.nests.subtitle'))}
    <section class="admin-section">
      <div class="panel-title-row">
        <h2>${icon('gift')} ${t('admin.nests.list')}</h2>
        <div class="admin-actions inline">
          ${adminBack('/admin/settings/pterodactyl')}
          <button class="primary" type="button" data-sync-eggs>${icon('refresh')} ${t('admin.nests.sync')}</button>
        </div>
      </div>
      ${groups.size ? Array.from(groups.entries()).map(([nest, eggs]) => eggGroup(nest, eggs)).join('') : `<div class="empty">${t('common.none')}</div>`}
    </section>
  `;
}

function eggGroup(nest, eggs) {
  return `
    <section class="egg-group panel">
      <div class="panel-title-row"><h2>${escapeHtml(nest)}</h2><span class="muted">${number(eggs.length)} eggs</span></div>
      <div class="server-table-wrap">
        <table class="server-table admin-table">
          <thead><tr><th>${t('admin.nests.id')}</th><th>${t('admin.nests.egg')}</th><th>${t('admin.nests.description')}</th><th>${t('admin.nests.status')}</th><th>${t('admin.nests.actions')}</th></tr></thead>
          <tbody>${eggs.map(eggRow).join('')}</tbody>
        </table>
      </div>
    </section>
  `;
}

function panelEggUrl(eggId) {
  const panel = state.bootstrap.config.links.panel || '#';
  if (!panel || panel === '#') return '#';
  return `${panel.replace(/\/+$/, '')}/admin/nests/egg/${encodeURIComponent(eggId)}`;
}

function eggRow(egg) {
  return `
    <tr data-egg-id="${egg.egg_id}">
      <td>${egg.egg_id}</td>
      <td><strong>${escapeHtml(egg.egg_name)}</strong></td>
      <td>${escapeHtml(egg.egg_description || '-')}</td>
      <td>${badge(egg.is_active === 1)}</td>
      <td>
        <div class="table-actions">
          <a class="button" href="${escapeHtml(panelEggUrl(egg.egg_id))}" target="_blank" rel="noreferrer">${icon('external')} ${t('admin.nests.openPanel')}</a>
          <button type="button" data-admin-egg-toggle data-active="${egg.is_active === 1 ? '1' : '0'}">${egg.is_active === 1 ? t('common.disable') : t('common.enable')}</button>
          <button class="danger" type="button" data-admin-egg-delete>${icon('trash')} ${t('admin.nests.delete')}</button>
        </div>
      </td>
    </tr>
  `;
}

function adminServerFilterForm() {
  const filters = currentFilters();
  const statusOptions = [
    ['', t('admin.servers.filters.allStatus')],
    ['running', t('status.normal')],
    ['installing', t('status.installing')],
    ['suspended', t('status.suspended')],
    ['pending_claim', t('status.pendingClaim')],
    ['panel_missing', t('status.panelMissing')],
  ];
  return `
    <form id="admin-server-filter-form" class="log-filter-form server-filter-form">
      <label>${t('admin.servers.filters.keyword')}<input name="q" value="${filterValue(filters, 'q')}" placeholder="${t('admin.servers.filters.keywordPlaceholder')}" /></label>
      <label>${t('admin.servers.filters.owner')}<input name="owner" value="${filterValue(filters, 'owner')}" placeholder="${t('admin.servers.filters.ownerPlaceholder')}" /></label>
      <label>${t('admin.servers.filters.node')}<input name="node" value="${filterValue(filters, 'node')}" placeholder="${t('admin.servers.filters.nodePlaceholder')}" /></label>
      <label>${t('admin.servers.filters.status')}
        <select name="status">
          ${statusOptions
            .map(([value, label]) => `<option value="${escapeHtml(value)}" ${filters.status === value ? 'selected' : ''}>${escapeHtml(label)}</option>`)
            .join('')}
        </select>
      </label>
      <div class="log-filter-actions">
        <button class="primary" type="submit">${icon('settings')} ${t('admin.servers.filters.apply')}</button>
        <button type="button" data-admin-server-filter-clear>${t('admin.servers.filters.clear')}</button>
      </div>
    </form>
  `;
}

function adminServerStatusBlock(server) {
  const status = localizedStatusInfo(server.status || {}, server.status?.status || 'normal');
  return `<div class="server-status-stack"><span class="status-badge ${escapeHtml(status.key)}">${escapeHtml(status.label)}</span>${status.detailHtml}</div>`;
}

function adminServerActions(server) {
  const suspended = server.status?.status === 'suspended' || Number(server.suspended) === 1;
  const disabled = server.status?.status === 'pending_claim';
  return `
    <div class="table-actions icon-actions">
      ${
        server.admin_url
          ? `<a class="button table-icon-button" href="${escapeHtml(server.admin_url)}" target="_blank" rel="noopener" title="${t('admin.servers.actions.openPanel')}">${icon('external')}</a>`
          : `<button class="table-icon-button" type="button" disabled title="${t('admin.servers.actions.noPanelId')}">${icon('external')}</button>`
      }
      <button class="table-icon-button" type="button" data-admin-server-action="${suspended ? 'unsuspend' : 'suspend'}" data-admin-server-id="${server.id}" data-admin-server-name="${escapeHtml(server.name)}" ${disabled ? 'disabled' : ''} title="${suspended ? t('admin.servers.actions.unsuspend') : t('admin.servers.actions.suspend')}">
        ${icon(suspended ? 'play' : 'pause')}
      </button>
      <button class="table-icon-button danger" type="button" data-admin-server-action="delete" data-admin-server-id="${server.id}" title="${t('admin.servers.actions.delete')}">${icon('trash')}</button>
    </div>
  `;
}

function adminServerTable(servers) {
  if (!servers.length) return `<div class="empty">${t('admin.servers.empty')}</div>`;
  return `
    <div class="server-table-wrap">
      <table class="server-table admin-table admin-server-table">
        <thead>
          <tr>
            <th>${t('admin.servers.columns.name')}</th>
            <th>${t('admin.servers.columns.owner')}</th>
            <th>${t('admin.servers.columns.node')}</th>
            <th>${t('admin.servers.columns.status')}</th>
            <th>${t('admin.servers.columns.actions')}</th>
          </tr>
        </thead>
        <tbody>
          ${servers
            .map(
              (server) => `
                <tr>
                  <td>
                    <div class="server-name-cell">
                      <span class="table-server-icon">${icon('server')}</span>
                      <div>
                        <strong>${escapeHtml(server.name)}</strong>
                        <small>${escapeHtml(server.identifier || server.uuid || '-')} · #${escapeHtml(server.ptero_server_id || '-')}</small>
                      </div>
                    </div>
                  </td>
                  <td>
                    <button class="log-actor" type="button" data-nav="/admin/users/${encodeURIComponent(server.owner_identity)}">${escapeHtml(server.owner_name || '-')}</button>
                    <small class="table-note">${escapeHtml(server.owner_email || server.owner_discord_id || '-')}</small>
                  </td>
                  <td>${escapeHtml(server.node_name || '-')}<small class="table-note">Node ${escapeHtml(server.node_id || '-')}</small></td>
                  <td>${adminServerStatusBlock(server)}</td>
                  <td>${adminServerActions(server)}</td>
                </tr>
              `
            )
            .join('')}
        </tbody>
      </table>
    </div>
  `;
}

async function adminServersPage() {
  const data = await api(`/api/admin/servers${location.search}`);
  return `
    ${pageHead(
      t('admin.servers.title'),
      t('admin.servers.subtitle'),
      `<div class="admin-actions inline"><button class="primary" type="button" data-admin-orphan-servers>${icon('link')} ${t('admin.servers.orphans.button')}</button></div>`
    )}
    ${data.panelError ? `<div class="empty">${t('admin.servers.panelError', { message: escapeHtml(localizeApiMessage(data.panelError)) })}</div>` : ''}
    ${adminServerFilterForm()}
    <section class="admin-section">
      ${adminServerTable(data.servers)}
    </section>
  `;
}

async function showAdminOrphanServers() {
  let data;
  try {
    data = await api('/api/admin/servers/orphans');
  } catch (error) {
    await dialog({ icon: 'error', title: t('admin.servers.orphans.fetchFailed'), text: error.message });
    return;
  }
  const rows = data.orphans.length
    ? data.orphans
        .map(
          (server) => `
            <article class="orphan-server-row">
              <a href="${escapeHtml(server.admin_url || '#')}" target="_blank" rel="noopener">${escapeHtml(server.name)}</a>
              <span>${escapeHtml(server.identifier || '-')}</span>
              <span><b class="status-badge ${server.matched_user ? 'good' : 'bad'}">${server.matched_user ? t('admin.servers.orphans.found') : t('admin.servers.orphans.notFound')}</b> ${escapeHtml(server.owner_last_name || t('admin.servers.orphans.unsetOwner'))}</span>
              <span>${escapeHtml(server.node_name || '-')}</span>
              <button class="primary" type="button" data-admin-claim-server="${server.ptero_server_id}" ${server.matched_user ? '' : 'disabled'}>${icon('check')} ${t('admin.servers.actions.claim')}</button>
            </article>
          `
        )
        .join('')
    : `<div class="empty">${t('admin.servers.orphans.empty')}</div>`;
  await dialog({
    icon: 'info',
    title: t('admin.servers.orphans.title'),
    html: `<div class="orphan-server-list">${rows}</div>`,
    confirmButtonText: t('common.done'),
    customClass: { popup: 'speedcloud-modal wide-modal' },
  });
}

async function adminUsersPage() {
  const data = await api('/api/admin/users');
  return `
    ${pageHead(t('admin.users.title'), t('admin.users.subtitle'))}
    <section class="admin-section">
      <div class="server-table-wrap">
        <table class="server-table admin-table">
          <thead><tr><th>${t('admin.users.discordId')}</th><th>${t('admin.users.name')}</th><th>${t('admin.users.email')}</th><th>${t('admin.users.panelId')}</th><th>${t('admin.users.admin')}</th><th>${t('admin.users.guild')}</th><th>${t('admin.users.agreeTerms')}</th><th>${t('admin.users.status')}</th><th>${t('admin.users.coin')}</th><th>${t('admin.users.registeredAt')}</th><th>${t('admin.users.actions')}</th></tr></thead>
          <tbody>
            ${data.users
              .map(
                (user) => `
                  <tr>
                    <td>${escapeHtml(user.discord_id)}</td>
                    <td><strong>${escapeHtml(user.discord_name)}</strong></td>
                    <td>${escapeHtml(user.email)}</td>
                    <td>${escapeHtml(user.panel_id || '-')}</td>
                    <td>${badge(user.admin, t('common.yes'), t('common.no'))}</td>
                    <td>${badge(user.in_dc_server, t('admin.users.joined'), t('admin.users.notJoined'))}</td>
                    <td>${badge(user.agree_terms, t('admin.users.agreed'), t('admin.users.notAgreed'))}</td>
                    <td>${statusBadge(user.status)}</td>
                    <td>${number(user.coin)}</td>
                    <td>${formatDate(user.created_at)}</td>
                    <td>
                      <button class="icon-button table-icon-button" type="button" title="${t('admin.users.detail')}" aria-label="${t('admin.users.detailAria', { name: escapeHtml(user.discord_name) })}" data-nav="/admin/users/${encodeURIComponent(user.admin_identity)}">${icon('external')}</button>
                    </td>
                  </tr>
                `
              )
              .join('')}
          </tbody>
        </table>
      </div>
    </section>
  `;
}

function resourceLine(label, used, total, unit = '') {
  return `${number(used)}${unit} / ${number(total)}${unit}`;
}

function adminQuotaCard(label, value, detail = '', attrs = '') {
  const tag = attrs ? 'button' : 'article';
  const title = detail ? ` title="${escapeHtml(detail)}" aria-label="${escapeHtml(`${label}，${detail}`)}"` : '';
  return `
    <${tag} class="admin-quota-card" ${attrs ? `type="button" ${attrs}` : ''}${title}>
      <span>${escapeHtml(label)}</span>
      <strong>${value}</strong>
    </${tag}>
  `;
}

function adminUserDetailHead(user, actions = '') {
  return `
    <header class="page-head admin-user-detail-head">
      <div class="admin-detail-title">
        ${avatar(user)}
        <div>
          <h1 class="page-title">${t('admin.users.detail.title', { name: escapeHtml(user.discord_name) })}</h1>
          <p class="page-subtitle">${t('admin.users.detail.subtitle')}</p>
        </div>
      </div>
      ${actions}
    </header>
  `;
}

async function adminUserDetailPage(path) {
  const identity = decodeURIComponent(path.replace('/admin/users/', ''));
  const data = await api(`/api/admin/users/${encodeURIComponent(identity)}`);
  const user = data.user;
  const resources = data.resources;
  const used = resources.used;
  const total = resources.total;
  const actions = `<div class="admin-actions inline">${adminBack('/admin/users')}</div>`;
  return `
    ${adminUserDetailHead(user, actions)}
    <section class="admin-detail-grid">
      <article class="panel">
        <h2>${icon('user')} ${t('admin.users.detail.basic')}</h2>
        <dl class="info-list compact">
          <div><dt>${t('admin.users.name')}</dt><dd>${escapeHtml(user.discord_name)} (${escapeHtml(user.discord_id)})</dd></div>
          <div><dt>${t('admin.users.email')}</dt><dd>${escapeHtml(user.email)}</dd></div>
          <div><dt>${t('admin.users.panelId')}</dt><dd>${escapeHtml(user.panel_id || '-')}</dd></div>
          <div><dt>${t('admin.users.language')}</dt><dd>${escapeHtml(user.language || '-')}</dd></div>
          <div><dt>${t('admin.users.status')}</dt><dd>${escapeHtml(localizedStatusInfo(user.status || {}, user.status?.key).detailText || localizedStatusInfo(user.status || {}, user.status?.key).label)}</dd></div>
          <div><dt>${t('admin.users.admin')}</dt><dd>${user.admin ? t('common.yes') : t('common.no')}</dd></div>
          <div><dt>${t('admin.users.registeredAt')}</dt><dd>${formatDate(user.created_at)}</dd></div>
        </dl>
      </article>
      <article class="panel">
        <h2>${icon('cpu')} ${t('admin.users.detail.resource')}</h2>
        <div class="admin-quota-grid">
          ${adminQuotaCard(t('common.coin'), `${icon('coin')} ${number(total.coin)}`)}
          ${adminQuotaCard(t('resources.server'), resourceLine(t('resources.server'), used.server_count, total.max_server), t('admin.users.serversHint'), `data-admin-user-servers="${escapeHtml(user.admin_identity)}"`)}
          ${adminQuotaCard('CPU', resourceLine('CPU', used.cpu, total.cpu, '%'))}
          ${adminQuotaCard(t('resources.port'), resourceLine(t('resources.port'), used.additional_port, total.additional_port))}
          ${adminQuotaCard(t('resources.ram'), resourceLine(t('resources.ram'), used.ram, total.ram, ' MB'))}
          ${adminQuotaCard(t('resources.backup'), resourceLine(t('resources.backup'), used.backup, total.backup))}
          ${adminQuotaCard(t('resources.disk'), resourceLine(t('resources.disk'), used.disk, total.disk, ' MB'))}
          ${adminQuotaCard(t('resources.databases'), resourceLine(t('resources.databases'), used.databases, total.databases))}
        </div>
      </article>
    </section>
    <div class="admin-detail-actions">
      <button class="primary" type="button" data-admin-user-resources="${escapeHtml(user.admin_identity)}">${icon('settings')} ${t('admin.users.editResources')}</button>
      <button type="button" data-admin-user-ban="${escapeHtml(user.admin_identity)}" data-banned="${user.status.key === 'banned' ? '1' : '0'}">
        ${user.status.key === 'banned' ? `${icon('play')} ${t('admin.users.unban')}` : `${icon('ban')} ${t('admin.users.ban')}`}
      </button>
      <button class="danger" type="button" data-admin-user-delete="${escapeHtml(user.admin_identity)}">${icon('trash')} ${t('admin.users.delete')}</button>
    </div>
  `;
}

function codeRewards(code) {
  const rewards = [
    ['coin', '', code.prize_coin, icon('coin')],
    ['cpu', 'CPU: ', code.prize_cpu, '%'],
    ['ram', `${t('resources.ram')}: `, code.prize_ram, 'MB'],
    ['disk', `${t('resources.disk')}: `, code.prize_disk, 'MB'],
    ['databases', `${t('resources.databases')}: `, code.prize_databases, ''],
    ['backup', `${t('resources.backup')}: `, code.prize_backup, ''],
    ['port', `${t('resources.port')}: `, code.prize_port, ''],
    ['server', `${t('resources.server')}: `, code.prize_server, ''],
  ]
    .filter(([, , value]) => Number(value || 0) > 0)
    .map(([key, prefix, value, suffix]) => {
      const content = key === 'coin' ? `${number(value)} ${suffix}` : `${escapeHtml(prefix)}${number(value)}${escapeHtml(suffix)}`;
      return `<span>${content}</span>`;
    });
  return rewards.length ? `<div class="code-rewards">${rewards.join('')}</div>` : `<span class="muted">${t('admin.codes.noReward')}</span>`;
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
  if (code.is_active !== 1) return { key: 'bad', label: t('common.disabled'), detail: t('admin.codes.disabledDetail') };
  if (from && from > now) return { key: 'pending', label: t('admin.codes.pending'), detail: t('admin.codes.pendingDetail') };
  if (until && until < now) return { key: 'expired', label: t('admin.codes.expired'), detail: t('admin.codes.expiredDetail') };
  if (Number(code.max_uses || 0) > 0 && Number(code.used_count || 0) >= Number(code.max_uses || 0)) {
    return { key: 'exhausted', label: t('admin.codes.exhausted'), detail: t('admin.codes.exhaustedDetail') };
  }
  return { key: 'good', label: t('admin.codes.active'), detail: t('admin.codes.activeDetail') };
}

function codeStatusBadge(code) {
  const status = codeStatus(code);
  return `<span class="status-badge ${status.key}" title="${escapeHtml(status.detail)}">${escapeHtml(status.label)}</span>`;
}

async function adminCodesPage() {
  const data = await api('/api/admin/codes');
  return `
    ${pageHead(t('admin.codes.title'), t('admin.codes.subtitle'), `<button class="primary" type="button" data-admin-code-create>${t('admin.codes.create')}</button>`)}
    <section class="admin-section">
      <div class="server-table-wrap">
        <table class="server-table admin-table">
          <thead><tr><th>${t('admin.codes.code')}</th><th>${t('admin.codes.reward')}</th><th>${t('admin.codes.use')}</th><th>${t('admin.codes.period')}</th><th>${t('admin.codes.type')}</th><th>${t('admin.codes.status')}</th><th>${t('admin.codes.createdAt')}</th><th>${t('admin.codes.actions')}</th></tr></thead>
          <tbody>
            ${data.codes
              .map(
                (code) => `
                  <tr data-code="${escapeHtml(code.code)}">
                    <td><strong>${escapeHtml(code.code)}</strong></td>
                    <td>${codeRewards(code)}</td>
                    <td>${number(code.used_count)} / ${code.max_uses === 0 ? t('admin.codes.unlimited') : number(code.max_uses)}</td>
                    <td>${codeWindow(code)}</td>
                    <td>${codeTypeLabel(code)}</td>
                    <td>${codeStatusBadge(code)}</td>
                    <td>${formatDate(code.created_at)}</td>
                    <td>
                      <div class="table-actions">
                        <button type="button" data-admin-code-toggle data-code="${escapeHtml(code.code)}" data-active="${code.is_active === 1 ? '1' : '0'}">${code.is_active === 1 ? `${icon('pause')} ${t('admin.codes.disable')}` : `${icon('play')} ${t('admin.codes.enable')}`}</button>
                        <button class="danger" type="button" data-admin-code-delete data-code="${escapeHtml(code.code)}">${icon('trash')} ${t('admin.codes.delete')}</button>
                      </div>
                    </td>
                  </tr>
                `
              )
              .join('')}
          </tbody>
        </table>
      </div>
    </section>
  `;
}

async function adminLogsPage() {
  const data = await api(`/api/admin/logs${location.search}`);
  return `
    ${pageHead(t('admin.logs.title'), t('admin.logs.subtitle'))}
    ${logFilterForm(true)}
    ${logList(data.logs, { admin: true })}
  `;
}

async function pageContent(path) {
  if (path === '/dashboard') return dashboardPage();
  if (path.startsWith('/dashboard/servers/')) return serverDetailPage(path);
  if (path === '/servers/create') return createPage();
  if (path === '/resources') return resourcesPage();
  if (path === '/redeem') return redeemPage();
  if (path === '/logs') return logsPage();
  if (path === '/admin') return adminPage();
  if (path === '/admin/servers') return adminServersPage();
  if (path === '/admin/settings') return adminSettingsPage();
  if (path === '/admin/settings/pterodactyl') return adminPterodactylPage();
  if (path === '/admin/settings/discord') return adminDiscordSettingsPage();
  if (path === '/admin/settings/dashboard') return adminDashboardSettingsPage();
  if (path === '/admin/settings/pterodactyl/nodes') return adminNodesPage();
  if (path === '/admin/settings/pterodactyl/nests') return adminNestsPage();
  if (path === '/admin/users') return adminUsersPage();
  if (path.startsWith('/admin/users/')) return adminUserDetailPage(path);
  if (path === '/admin/codes') return adminCodesPage();
  if (path === '/admin/logs') return adminLogsPage();
  history.replaceState(null, '', '/dashboard');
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
  const showResources = ['/servers/create', '/resources'].includes(location.pathname) || location.pathname.startsWith('/dashboard/servers/');
  const path = location.pathname;
  if (!root.querySelector('.app-shell')) {
    setShellContent(`<div class="empty">${t('common.loading')}</div>`, showResources);
  } else {
    syncShellState();
  }
  try {
    const content = await pageContent(path);
    if (renderId !== state.renderId || location.pathname !== path) return;
    setShellContent(content, ['/servers/create', '/resources'].includes(location.pathname) || location.pathname.startsWith('/dashboard/servers/'));
    if (path === '/dashboard') hydrateDashboardServers(renderId);
  } catch (error) {
    if (renderId !== state.renderId) return;
    if (error.message !== 'AUTH_REQUIRED') {
      setShellContent(`<div class="empty">${escapeHtml(error.message)}</div>`, ['/servers/create', '/resources'].includes(location.pathname) || location.pathname.startsWith('/dashboard/servers/'));
    }
  }
}

function rowPayload(row) {
  return Object.fromEntries(Array.from(row.querySelectorAll('input, select, textarea')).map((input) => [input.name, input.value]));
}

async function postAndRefresh(path, body, successMessage) {
  try {
    await api(path, { method: 'POST', body: JSON.stringify(body || {}) });
    notify(successMessage);
    await refreshBootstrap();
    render();
  } catch (error) {
    notify(error.message, 'error');
  }
}

function swalInput(label, name, value = '', type = 'number', attrs = '') {
  return `<label>${escapeHtml(label)}<input name="${escapeHtml(name)}" type="${escapeHtml(type)}" value="${escapeHtml(value ?? '')}" ${attrs} /></label>`;
}

function collectForm(formId) {
  const form = document.getElementById(formId);
  return form ? Object.fromEntries(new FormData(form).entries()) : {};
}

async function showAdminUserServers(identity) {
  const data = await api(`/api/admin/users/${encodeURIComponent(identity)}`);
  const rows = data.servers.length
    ? data.servers
        .map(
          (server) => `
            <article class="swal-list-item">
              <strong>${escapeHtml(server.name)}</strong>
              <span>${escapeHtml(server.identifier || server.uuid || '-')}</span>
              <small>CPU ${number(server.cpu)}% / RAM ${number(server.ram)} MB / DISK ${number(server.disk)} MB</small>
            </article>
          `
        )
        .join('')
    : `<div class="empty">${t('admin.users.noServers')}</div>`;
  await dialog({
    icon: 'info',
    title: t('admin.users.serversTitle', { name: data.user.discord_name }),
    html: `<div class="swal-list">${rows}</div>`,
    confirmButtonText: t('common.done'),
  });
}

async function showAdminResourceEditor(identity) {
  const data = await api(`/api/admin/users/${encodeURIComponent(identity)}`);
  const total = data.resources.total;
  const used = data.resources.used;
  const result = await dialog({
    icon: 'info',
    title: t('admin.users.editResourcesTitle', { name: data.user.discord_name }),
    html: `
      <form id="admin-resource-form" class="swal-form-grid">
        ${swalInput(t('common.coin'), 'coin', total.coin, 'number', 'min="0"')}
        ${swalInput('CPU (%)', 'cpu', total.cpu, 'number', `min="${used.cpu}"`)}
        ${swalInput(`${t('resources.ram')} (MB)`, 'ram', total.ram, 'number', `min="${used.ram}"`)}
        ${swalInput(`${t('resources.disk')} (MB)`, 'disk', total.disk, 'number', `min="${used.disk}"`)}
        ${swalInput(t('resources.serverCount'), 'max_server', total.max_server, 'number', `min="${used.server_count}"`)}
        ${swalInput(t('resources.port'), 'additional_port', total.additional_port, 'number', `min="${used.additional_port}"`)}
        ${swalInput(t('resources.backup'), 'backup', total.backup, 'number', `min="${used.backup}"`)}
        ${swalInput(t('resources.databases'), 'databases', total.databases, 'number', `min="${used.databases}"`)}
      </form>
    `,
    showCancelButton: true,
    confirmButtonText: t('common.save'),
    preConfirm: () => collectForm('admin-resource-form'),
  });
  if (!result.isConfirmed) return;
  await api(`/api/admin/users/${encodeURIComponent(identity)}/resources`, {
    method: 'POST',
    body: JSON.stringify(result.value || {}),
  });
  notify(t('admin.users.resourceUpdated'));
  render();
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

  const result = await dialog({
    icon: 'warning',
    title: t('admin.users.banTitle', { name: data.user.discord_name }),
    html: `
      <form id="admin-ban-form" class="swal-form-grid single">
        ${swalInput(t('admin.users.banReason'), 'ban_reason', '', 'text', `placeholder="${t('admin.users.banReasonPlaceholder')}" required`)}
        ${swalInput(t('admin.users.banExpiry'), 'ban_expiry', '', 'datetime-local')}
        <p class="muted">${t('admin.users.banPermanentHint')}</p>
      </form>
    `,
    showCancelButton: true,
    confirmButtonText: t('admin.users.ban'),
    preConfirm: () => collectForm('admin-ban-form'),
  });
  if (!result.isConfirmed) return;
  await api(`/api/admin/users/${encodeURIComponent(identity)}/ban`, {
    method: 'POST',
    body: JSON.stringify({ ban: true, ...(result.value || {}) }),
  });
  notify(t('admin.users.banned'));
  render();
}

async function showAdminServerSuspendDialog(serverId, serverName) {
  const result = await dialog({
    icon: 'warning',
    title: t('admin.servers.suspend.title', { name: serverName || `#${serverId}` }),
    html: `
      <form id="admin-server-suspend-form" class="swal-form-grid single">
        ${swalInput(t('admin.servers.suspend.reason'), 'suspend_reason', '', 'text', `placeholder="${t('admin.servers.suspend.reasonPlaceholder')}" required`)}
        ${swalInput(t('admin.servers.suspend.expiry'), 'suspend_expiry', '', 'datetime-local')}
        <p class="muted">${t('admin.servers.suspend.permanentHint')}</p>
      </form>
    `,
    showCancelButton: true,
    confirmButtonText: t('admin.servers.actions.suspend'),
    preConfirm: () => collectForm('admin-server-suspend-form'),
  });
  if (!result.isConfirmed) return;
  await api(`/api/admin/servers/${encodeURIComponent(serverId)}/suspend`, {
    method: 'POST',
    body: JSON.stringify(result.value || {}),
  });
  notify(t('admin.servers.suspended'));
  render();
}

async function showAdminCodeCreateDialog() {
  const result = await dialog({
    icon: 'info',
    title: t('admin.codes.createTitle'),
    html: `
      <form id="admin-code-form" class="swal-form-grid">
        <label class="span-2">${t('admin.codes.code')}
          <span class="inline-input">
            <input name="code" placeholder="${t('admin.codes.codePlaceholder')}" />
            <button type="button" data-random-code>${t('admin.codes.random')}</button>
          </span>
        </label>
        ${swalInput(t('common.coin'), 'prize_coin', 0)}
        ${swalInput('CPU (%)', 'prize_cpu', 0)}
        ${swalInput(`${t('resources.ram')} (MB)`, 'prize_ram', 0)}
        ${swalInput(`${t('resources.disk')} (MB)`, 'prize_disk', 0)}
        ${swalInput(t('resources.databases'), 'prize_databases', 0)}
        ${swalInput(t('resources.backup'), 'prize_backup', 0)}
        ${swalInput(t('resources.port'), 'prize_port', 0)}
        ${swalInput(t('resources.server'), 'prize_server', 0)}
        ${swalInput(t('admin.codes.maxUses'), 'max_uses', 1, 'number', 'min="0"')}
        <label>${t('admin.codes.type')}
          <select name="type">
            <option value="single">${t('admin.codes.typeSingle')}</option>
            <option value="reusable">${t('admin.codes.typeReusable')}</option>
          </select>
        </label>
        ${swalInput(t('admin.codes.startTime'), 'valid_from', '', 'datetime-local')}
        ${swalInput(t('admin.codes.endTime'), 'valid_until', '', 'datetime-local')}
      </form>
    `,
    showCancelButton: true,
    confirmButtonText: t('admin.codes.create'),
    preConfirm: () => collectForm('admin-code-form'),
  });
  if (!result.isConfirmed) return;
  const payload = result.value || {};
  await api('/api/admin/codes', { method: 'POST', body: JSON.stringify(payload) });
  notify(t('admin.codes.created'));
  render();
}

async function handleClick(event) {
  if (event.target.closest('[data-log-filter-clear]')) {
    history.pushState(null, '', location.pathname);
    render();
    return;
  }

  if (event.target.closest('[data-admin-server-filter-clear]')) {
    history.pushState(null, '', location.pathname);
    render();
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
    event.preventDefault();
    navigate(nav.dataset.nav);
    return;
  }

  if (event.target.closest('[data-sidebar-toggle]')) {
    state.sidebarOpen = !state.sidebarOpen;
    syncShellState();
    return;
  }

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
  }

  if (event.target.closest('[data-theme-toggle]')) {
    state.theme = state.theme === 'dark' ? 'light' : 'dark';
    localStorage.setItem('dash.theme', state.theme);
    applyTheme();
    render();
    return;
  }

  const adminUserServers = event.target.closest('[data-admin-user-servers]');
  if (adminUserServers) {
    await showAdminUserServers(adminUserServers.dataset.adminUserServers);
    return;
  }

  const adminUserResources = event.target.closest('[data-admin-user-resources]');
  if (adminUserResources) {
    await showAdminResourceEditor(adminUserResources.dataset.adminUserResources);
    return;
  }

  const adminUserBan = event.target.closest('[data-admin-user-ban]');
  if (adminUserBan) {
    await showAdminBanDialog(adminUserBan.dataset.adminUserBan, adminUserBan.dataset.banned === '1');
    return;
  }

  const adminUserDelete = event.target.closest('[data-admin-user-delete]');
  if (adminUserDelete) {
    const confirmed = await confirmDialog(t('admin.users.deleteConfirmTitle'), t('admin.users.deleteConfirmBody'), t('admin.users.delete'));
    if (!confirmed.isConfirmed) return;
    await api(`/api/admin/users/${encodeURIComponent(adminUserDelete.dataset.adminUserDelete)}/delete`, { method: 'POST', body: '{}' });
    notify(t('admin.users.deleted'));
    navigate('/admin/users');
    return;
  }

  if (event.target.closest('[data-admin-code-create]')) {
    await showAdminCodeCreateDialog();
    return;
  }

  if (event.target.closest('[data-admin-orphan-servers]')) {
    await showAdminOrphanServers();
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
      const confirmed = await confirmDialog(t('admin.servers.deleteConfirmTitle'), t('admin.servers.deleteConfirmBody'), t('admin.servers.actions.delete'));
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
    await api(`/api/admin/codes/${encodeURIComponent(adminCodeToggle.dataset.code)}/active`, {
      method: 'POST',
      body: JSON.stringify({ is_active: nextActive }),
    });
    notify(nextActive ? t('admin.codes.enabled') : t('admin.codes.disabled'));
    render();
    return;
  }

  const adminCodeDelete = event.target.closest('[data-admin-code-delete]');
  if (adminCodeDelete) {
    const confirmed = await confirmDialog(t('admin.codes.deleteConfirmTitle'), t('admin.codes.deleteConfirmBody', { code: adminCodeDelete.dataset.code }), t('admin.codes.delete'));
    if (!confirmed.isConfirmed) return;
    await api(`/api/admin/codes/${encodeURIComponent(adminCodeDelete.dataset.code)}/delete`, { method: 'POST', body: '{}' });
    notify(t('admin.codes.deleted'));
    render();
    return;
  }

  const pteroTest = event.target.closest('[data-ptero-test]');
  if (pteroTest) {
    pteroTest.disabled = true;
    try {
      const data = await api('/api/admin/settings/pterodactyl/test', { method: 'POST', body: '{}' });
      await dialog({
        icon: 'success',
        title: t('admin.pterodactyl.connectionOk'),
        text: t('admin.pterodactyl.connectionOkDetail', { count: number(data.test.totalUsers) }),
      });
    } catch (error) {
      await dialog({ icon: 'error', title: t('admin.pterodactyl.connectionFailed'), text: error.message });
    } finally {
      pteroTest.disabled = false;
    }
    return;
  }

  const discordBotTest = event.target.closest('[data-discord-bot-test]');
  if (discordBotTest) {
    discordBotTest.disabled = true;
    try {
      const data = await api('/api/admin/settings/discord/test', { method: 'POST', body: '{}' });
      await dialog({
        icon: 'success',
        title: t('admin.discord.connectionOk'),
        text: t('admin.discord.connectionOkDetail', {
          service: data.test?.service || '-',
          version: data.test?.version || '-',
          latency: data.test?.latency ?? '-',
        }),
      });
      render();
    } catch (error) {
      await dialog({ icon: 'error', title: t('admin.discord.connectionFailed'), text: error.message });
    } finally {
      discordBotTest.disabled = false;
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
    await postAndRefresh(`/api/admin/settings/pterodactyl/nodes/${row.dataset.nodeId}`, rowPayload(row), t('admin.nodes.saved'));
    return;
  }

  const nodeToggle = event.target.closest('[data-admin-node-toggle]');
  if (nodeToggle) {
    const row = nodeToggle.closest('[data-node-id]');
    const payload = rowPayload(row);
    payload.is_active = nodeToggle.dataset.active !== '1';
    await postAndRefresh(`/api/admin/settings/pterodactyl/nodes/${row.dataset.nodeId}`, payload, payload.is_active ? t('admin.nodes.enabled') : t('admin.nodes.disabled'));
    return;
  }

  const nodeDelete = event.target.closest('[data-admin-node-delete]');
  if (nodeDelete) {
    const row = nodeDelete.closest('[data-node-id]');
    const confirmed = await confirmDialog(t('admin.nodes.deleteConfirmTitle'), t('admin.nodes.deleteConfirmBody'), t('admin.nodes.delete'));
    if (!confirmed.isConfirmed) return;
    await postAndRefresh(`/api/admin/settings/pterodactyl/nodes/${row.dataset.nodeId}/delete`, {}, t('admin.nodes.deleted'));
    return;
  }

  const syncEggs = event.target.closest('[data-sync-eggs]');
  if (syncEggs) {
    syncEggs.disabled = true;
    try {
      const data = await api('/api/admin/settings/pterodactyl/nests/sync', { method: 'POST', body: '{}' });
      notify(t('admin.nests.synced', { nests: number(data.nests), eggs: number(data.synced) }));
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
    await postAndRefresh(`/api/admin/settings/pterodactyl/eggs/${row.dataset.eggId}`, payload, payload.is_active ? t('admin.nests.enabled') : t('admin.nests.disabled'));
    return;
  }

  const eggDelete = event.target.closest('[data-admin-egg-delete]');
  if (eggDelete) {
    const row = eggDelete.closest('[data-egg-id]');
    const confirmed = await confirmDialog(t('admin.nests.deleteConfirmTitle'), t('admin.nests.deleteConfirmBody'), t('admin.nests.delete'));
    if (!confirmed.isConfirmed) return;
    await postAndRefresh(`/api/admin/settings/pterodactyl/eggs/${row.dataset.eggId}/delete`, {}, t('admin.nests.deleted'));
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
        notify(localizeApiMessage(data.server.recreate_warning), 'error');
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
    const submit = event.target.querySelector('button[type="submit"]');
    submit.disabled = true;
    try {
      const config = {};
      const prices = {};
      for (const [key, value] of new FormData(event.target).entries()) {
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
      render();
    } catch (error) {
      notify(error.message, 'error');
    } finally {
      submit.disabled = false;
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
  syncColorInput(event.target);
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
  syncColorInput(event.target);
  if (event.target.closest('[data-resource-purchase]')) {
    updateResourceSubtotal();
  }
  if (event.target.closest('#create-server-form')) {
    updateCreateServerCost();
  }
}

async function start() {
  applyTheme();
  await refreshBootstrap();
  await render();
  document.addEventListener('click', handleClick);
  document.addEventListener('submit', handleSubmit);
  document.addEventListener('change', handleChange);
  document.addEventListener('input', handleInput);
  window.addEventListener('popstate', render);
}

start().catch((error) => {
  root.innerHTML = `<main class="boot-screen"><p>${escapeHtml(error.message)}</p></main>`;
});
