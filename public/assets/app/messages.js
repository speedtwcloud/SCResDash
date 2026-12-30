// @ts-check
// Text for API errors, server status details and log entries.

import { state, escapeHtml } from './core.js';
import { t, hasLocaleKey, translated, resourceLabel } from './i18n.js';
import { formatDate, number } from './format.js';

// Browser API error codes and the messages that show them.
const apiErrorKeys = {
  NOT_ENOUGH_COINS: 'errors.resources.notEnoughCoins',
  COST_CHANGED: 'upgrade.costChanged',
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
  NODE_FULL: 'errors.create.nodeFull',
  NODE_NO_PORTS: 'errors.create.nodeNoPorts',
  SERVER_NOT_FOUND: 'errors.server.notFound',
  SERVER_ACTION_UNSUPPORTED: 'errors.server.unsupportedAction',
  SERVER_ALREADY_LINKED: 'errors.server.alreadyLinked',
  SERVER_CLAIM_REQUIRED: 'errors.server.claimFirst',
  SERVER_CLAIM_NOT_FOUND: 'errors.server.claimNotFound',
  SERVER_SAME_TYPE: 'errors.server.sameType',
  SERVER_SUSPENDED: 'errors.server.suspended',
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
  install_failed: 'status.detail.installFailed',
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

export function apiErrorVars(data) {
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

export function localizeApiMessage(message, vars = {}) {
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
    install_failed: 'installFailed',
    installfailed: 'installFailed',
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

export function localizedStatusInfo(raw = {}, fallback = 'normal') {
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

export const logTypeKeys = {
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
  admin_login_rules_update: 'logs.type.adminLoginRules',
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

export function logTypeLabel(type) {
  const key = logTypeKeys[type];
  return key ? t(key) : String(type || '-');
}

function actionLabel(action) {
  const key = `logs.action.${String(action || '').toLowerCase()}`;
  return hasLocaleKey(key) ? t(key) : String(action || '-');
}

export function resourceAmountLabel(resource, value) {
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

/** @param {string} name @param {unknown} amount */
const rewardItem = (name, amount) => ({ name, label: resourceLabel(name, false), amount: `+${resourceAmountLabel(name, amount)}` });

/**
 * The code and the received items of a redemption that just went through.
 * @param {{ code: string, prizes: Record<string, number> }} result
 */
export function redeemRewards({ code, prizes }) {
  return { code, rewards: Object.entries(prizes).filter(([, amount]) => Number(amount) > 0).map(([name, amount]) => rewardItem(name, amount)) };
}

/**
 * The same for a redemption entry in the log, for example 使用兌換碼 GIFT，獲得 coin +100、cpu +50.
 * Null for any other entry, for a code without rewards and for entries from before the amounts were recorded.
 * @param {{ detailed?: string }} log
 */
export function redeemLogRewards(log) {
  const match = String(log.detailed || '').match(/^使用兌換碼 (.+?)，獲得 ([a-z_]+ \+\d+(?:、[a-z_]+ \+\d+)*)$/u);
  if (!match) return null;
  const rewards = match[2].split('、').map((item) => {
    const [name, amount] = item.split(' +');
    return rewardItem(name, amount);
  });
  return { code: match[1], rewards };
}

// One switch as the server records it, for example 自動加入社群 開啟（自動推算） → 關閉（後台設定）.
function loginRuleChange(text) {
  const names = { 必須加入社群: 'requireGuild', 自動加入社群: 'autoJoin', 必須有條款身分組: 'requireRole' };
  const sources = { 後台設定: 'saved', '.env 設定': 'env', 自動推算: 'auto', 身分組要求: 'role' };
  const match = text.match(/^(\S+) (開啟|關閉)（(.+)） → (開啟|關閉)（(.+)）$/u);
  if (!match || !names[match[1]] || !sources[match[3]] || !sources[match[5]]) return text;
  const value = (on, source) => t('logs.detail.loginRuleValue', {
    value: t(on === '開啟' ? 'admin.discord.rules.on' : 'admin.discord.rules.off'), source: t(`logs.detail.loginRuleSource.${sources[source]}`),
  });
  return t('logs.detail.loginRuleChange', { name: t(`admin.discord.rules.${names[match[1]]}`), from: value(match[2], match[3]), to: value(match[4], match[5]) });
}

function signedNumberLabel(value) {
  const raw = String(value || '').trim();
  const numeric = Number(raw.replace(/,/g, ''));
  if (!Number.isFinite(numeric)) return raw;
  return `${numeric > 0 ? '+' : ''}${number(numeric)}`;
}

// A detail that only repeats the type label adds nothing to the row.
export function logDetailText(log) {
  const detail = formatLogDetail(log);
  return detail === logTypeLabel(log.operate_type) ? '' : detail;
}

export function formatLogDetail(log) {
  const detail = String(log.detailed || '').trim();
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

  const redeemed = redeemLogRewards(log);
  if (redeemed) {
    // No-break spaces keep an item's name, amount and unit on one line.
    const items = redeemed.rewards.map(({ label, amount }) => `${label} ${amount}`.replaceAll(' ', '\u00a0'));
    return t('logs.detail.redeemRewards', { code: redeemed.code, rewards: items.join(t('logs.detail.redeemSeparator')) });
  }
  match = detail.match(/^使用兌換碼 (.+)，沒有獲得資源$/u);
  if (match) return t('logs.detail.redeemEmpty', { code: match[1] });
  // Entries from before the amounts were recorded hold only the code, and say so instead of guessing.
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

  match = detail.match(/^更新登入規則：(.+)$/u);
  if (match) return t('logs.detail.adminLoginRules', { changes: match[1].split('；').map(loginRuleChange).join(t('logs.detail.loginRuleSeparator')) });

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
