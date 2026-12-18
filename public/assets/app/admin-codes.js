// Redeem codes and the admin log page.

import { icon, escapeHtml } from './core.js';
import { t } from './i18n.js';
import { logTypeLabel, formatLogDetail } from './messages.js';
import { api } from './api.js';
import { formatDate, number } from './format.js';
import {
  adminHead, adminPageActions, adminStatus, adminBack, adminTable, adminIconAction, adminListView,
  adminListQuery, adminCollection, adminLongText,
} from './admin-common.js';
import { adminLogFilterForm } from './admin-servers.js';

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
export const adminCodeRecords = new Map();

export async function adminCodesPage() {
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

export async function adminLogsPage() {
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
