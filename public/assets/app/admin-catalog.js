// @ts-check
// Panel nodes and Eggs.

import { state, icon } from './core.js';
import { html, raw } from './html.js';
import { t } from './i18n.js';
import { api } from './api.js';
import { number, formatMib } from './format.js';
import {
  adminHead, adminPageActions, badge, adminTable, adminIconAction, adminDeleteAction, adminIconLink,
  adminCollection, adminLongText,
} from './admin-common.js';
import { input } from './admin-settings.js';
import { adminActiveToggle } from './admin-servers.js';
import { rowPayload } from './admin-dialogs.js';

export const adminNodeDrafts = new Map();

export function setNodeInputsPending(row, pending) {
  for (const field of row.querySelectorAll('input[data-original]')) field.readOnly = pending;
  row.querySelector('[data-admin-node-toggle]').disabled = pending;
}

/** @param {string} title @returns {import('./admin-common.js').AdminFilter} */
function activationFilter(title) {
  return ['active', title, [['yes', t('common.enabled')], ['no', t('common.disabled')]], (item, value) => (item.is_active === 1) === (value === 'yes')];
}

export async function adminNodesPage() {
  const { nodes } = await api('/api/admin/settings/pterodactyl/nodes');
  const sync = html`<button class="primary" type="button" data-sync-nodes>${icon('refresh')} ${t('admin.nodes.sync')}</button>`;
  const table = rows => adminTable(t('admin.nodes.list'),
    ['admin.nodes.name', 'admin.nodes.displayName', 'admin.nodes.location', 'admin.nodes.memory', 'admin.nodes.storage', 'admin.nodes.status', 'admin.nodes.priority', 'admin.nodes.actions'],
    rows, nodeCells, { actions: true, kind: 'nodes', numeric: [3, 4], rowAttributes: node => html`data-node-id="${node.ptero_node_id}"` });
  return html`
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
  // input() still builds a string; its output is trusted markup.
  const field = (key, value, label, type = 'text') =>
    raw(input(key, draft?.[key] ?? value, type, html`data-original="${value}" aria-label="${label}"`));
  return [
    html`<strong>${node.name}</strong><small class="table-note">${t('common.nodeId', { id: node.ptero_node_id })}</small>`,
    field('display_name', name, t('admin.nodes.displayName')),
    html`${node.location || '-'}<small class="table-note">${node.fqdn ? adminLongText(node.fqdn, t('admin.nodes.fqdn')) : '-'}</small>`,
    html`${formatMib(node.max_ram)}`,
    html`${formatMib(node.max_disk)}`,
    badge(node.is_active === 1),
    field('priority', node.priority, t('admin.nodes.priority'), 'number'),
    html`<div class="table-actions">
        ${raw(input('is_active', node.is_active, 'hidden'))}
        <small class="admin-node-dirty" data-node-dirty ${!draft && 'hidden'}>${t('admin.users.unsaved')}</small>
        ${adminIconAction('save', t('admin.nodes.save'), name, html`data-admin-node-save ${!draft && 'disabled'}`)}
        ${adminActiveToggle(node.is_active === 1, name, 'data-admin-node-toggle')}
        ${adminDeleteAction(t('admin.nodes.delete'), name, 'data-admin-node-delete', node.server_count)}
      </div>`,
  ];
}

export function syncNodeDraft(row) {
  const inputs = [...row.querySelectorAll('input[data-original]')];
  const dirty = inputs.some(field => field.value !== field.dataset.original || field.validity.badInput);
  if (dirty) adminNodeDrafts.set(row.dataset.nodeId, rowPayload(row));
  else adminNodeDrafts.delete(row.dataset.nodeId);
  row.querySelector('[data-node-dirty]').hidden = !dirty;
  row.querySelector('[data-admin-node-save]').disabled = !dirty || inputs.some(field => !field.validity.valid);
}

export async function adminNestsPage() {
  const { provider, eggs } = await api('/api/admin/settings/pterodactyl/nests');
  const pelican = provider === 'pelican';
  const title = t(pelican ? 'admin.nests.eggsTitle' : 'admin.nests.title');
  const sync = html`<button class="primary" type="button" data-sync-eggs>${icon('refresh')} ${t(pelican ? 'admin.nests.syncEggs' : 'admin.nests.sync')}</button>`;
  const table = rows => adminTable(title, ['admin.nests.egg', 'admin.nests.description', 'admin.nests.status', 'admin.nests.actions'],
    rows, eggCells, { actions: true, kind: 'eggs', rowAttributes: egg => html`data-egg-id="${egg.egg_id}"` });
  return html`
    ${adminHead(title, t(pelican ? 'admin.nests.eggsSubtitle' : 'admin.nests.subtitle'), adminPageActions('/admin/settings/panel', sync))}
    <section class="admin-table-panel">
      <p class="admin-surface-meta">${pelican ? 'Pelican' : 'Pterodactyl'} · ${t('admin.ui.eggCount', { count: number(eggs.length) })}</p>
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
    html`<strong>${egg.egg_name}</strong>
      <small class="table-note">${egg.egg_nests || t('admin.nests.uncategorized')} · ${t('admin.nests.id')} ${egg.egg_id}</small>`,
    egg.egg_description ? adminLongText(egg.egg_description, egg.egg_name) : '-',
    badge(egg.is_active === 1),
    html`<div class="table-actions">
        ${url && adminIconLink('external', t('admin.nests.openPanel'), egg.egg_name, url)}
        ${adminActiveToggle(egg.is_active === 1, egg.egg_name, 'data-admin-egg-toggle')}
        ${adminDeleteAction(t('admin.nests.delete'), egg.egg_name, 'data-admin-egg-delete', egg.server_count)}
      </div>`,
  ];
}
