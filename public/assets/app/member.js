// Member pages: dashboard, server creation and management, resources, redeem codes and logs.

import { root, state, icon, escapeHtml } from './core.js';
import { t, resourceLabel } from './i18n.js';
import { localizedStatusInfo, logTypeKeys, logTypeLabel, logDetailText, resourceAmountLabel, redeemLogRewards, redeemRewards } from './messages.js';
import { notify } from './dialogs.js';
import { api, refreshBootstrap } from './api.js';
import { formatDate, number, formatMib } from './format.js';
import { pageHead, feedbackKind, friendlyEmpty, loadingState } from './shell.js';
import { dashboardPluginCards } from './admin-plugins.js';
import { render } from './router.js';
import { renderThemeView, mountTheme, unmountTheme } from './theme.js';
import { redraw } from './motion.js';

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

export function dashboardServerLoading() {
  return loadingState('member', {
    title: t('dashboard.loadingServers'),
    hint: t('dashboard.loadingServersHint'),
    className: 'dashboard-server-loading',
  });
}

function dashboardServerLoadError(message, kind = 'error') {
  return friendlyEmpty(t('dashboard.loadErrorTitle'), message, `<button type="button" class="ghost" data-dashboard-retry>${icon('refresh')}${t('dashboard.retry')}</button>`, { kind });
}

export async function hydrateDashboardServers(renderId) {
  const host = root.querySelector('[data-dashboard-servers]');
  if (!host) return;
  host.innerHTML = dashboardServerLoading();
  try {
    const serverData = await api('/api/servers');
    if (renderId !== state.renderId || location.pathname !== '/dashboard') return;
    const nextHost = root.querySelector('[data-dashboard-servers]');
    if (nextHost) redraw(nextHost, () => {
      unmountTheme(nextHost);
      nextHost.innerHTML = dashboardServerTable(serverData.servers || []);
      mountTheme(nextHost);
    });
  } catch (error) {
    if (renderId !== state.renderId || location.pathname !== '/dashboard') return;
    const nextHost = root.querySelector('[data-dashboard-servers]');
    if (nextHost) redraw(nextHost, () => {
      unmountTheme(nextHost);
      nextHost.innerHTML = dashboardServerLoadError(error.message || t('dashboard.loadErrorHint'), feedbackKind(error));
      mountTheme(nextHost);
    });
  }
}

export async function dashboardPage() {
  const { resources } = await api("/api/resources");
  state.bootstrap.resources = resources;
  return renderThemeView("renderDashboard", resources, dashboardPluginCards());
}

export async function createPage() {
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
          ${createServerCostHtml(localCreateServerQuote(null, { ...minimums, additional_port: 0, backup: 0, databases: 0 }), canCreate)}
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

export function closeEggPickers(except = null) {
  document.querySelectorAll('[data-egg-picker].open, [data-node-picker].open').forEach((picker) => {
    if (picker === except) return;
    picker.classList.remove('open');
    picker.querySelector('[data-egg-picker-toggle], [data-node-picker-toggle]')?.setAttribute('aria-expanded', 'false');
  });
}

export function applyEggMinimums(eggId) {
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
  const items = Object.entries(resources || {})
    .map(([resource, amount]) => {
      const value = Math.max(Math.trunc(Number(amount) || 0), 0);
      if (!value) return null;
      const price = prices[resource] || {};
      const unitAmount = Math.max(Number(price.unit_amount || 1), 1);
      return {
        resource,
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

const SERVER_PRICE_RESOURCES = ['cpu', 'ram', 'disk', 'additional_port', 'backup', 'databases'];

/** Prices resources added to a server the way the API charges them. `amountFor` gives the added amount of a resource. */
function localServerQuote(amountFor) {
  const prices = resourcePriceMap();
  const percent = Math.min(Math.max(Math.trunc(Number(state.bootstrap.config?.server_create_price_percent || 0)), 0), 100);
  const items = SERVER_PRICE_RESOURCES.map((resource) => {
    const amount = Math.max(Math.trunc(Number(amountFor(resource)) || 0), 0);
    const price = prices[resource] || {};
    const unitAmount = Math.max(Number(price.unit_amount || 1), 1);
    if (!amount) return null;
    return {
      resource,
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

function localCreateServerQuote(form = document.getElementById('create-server-form'), fallback = {}) {
  // The API raises an amount below the minimum of the chosen type, so the price counts that minimum too.
  return localServerQuote((resource) => {
    const input = form?.elements?.[resource];
    return input ? Math.max(Number(input.value) || 0, Number(input.min) || 0) : fallback[resource];
  });
}

/** Says how item prices become the total when the site charges only a share of them. */
function costRateNote(quote) {
  const rate = quote.percent;
  if (!rate || rate === 100 || !quote.subtotal_price) return '';
  return `<small class="cost-rate-note">${t('upgrade.rateNote', { subtotal: number(quote.subtotal_price), rate: number(rate) })}</small>`;
}

/** Cost, balance and the button that spends the coins, for the pages that create or change a server. */
function serverCostHtml(title, quote, button) {
  const total = quote.total_price;
  const coin = Number(state.bootstrap.user?.coin || 0);
  return `
    <div class="create-cost-heading">
      ${icon('coin')}
      <div><strong>${title}</strong>${costRateNote(quote)}</div>
    </div>
    <div class="create-cost-actions">
      <div class="resource-summary-totals">
        <div class="resource-total-line">
          <span>${t('upgrade.needCoins')}</span>
          <strong class="${total > coin ? 'danger-text' : ''}">${icon('coin')} ${number(total)}</strong>
        </div>
        <div class="resource-balance-line">
          <span>${t('upgrade.balance')}</span>
          <strong>${icon('coin')} ${number(coin)}</strong>
        </div>
      </div>
      ${button}
    </div>
  `;
}

function createServerCostHtml(quote, canCreate) {
  return serverCostHtml(t('create.createFee'), quote,
    `<button class="primary" type="submit" ${canCreate ? '' : 'disabled'}>${icon('check')} ${t('create.submit')}</button>`);
}

function resourceChangeCostHtml(quote) {
  return serverCostHtml(t('manage.changeFee'), quote,
    `<button type="button" class="primary" data-server-detail-save="resources" data-shown-cost="${quote.total_price}">${icon('refresh')} ${t('manage.changeResources')}</button>`);
}

// Avoid replacing a focused action on blur when the input event already rendered the same quote: a button that is replaced
// while it is pressed never gets its click. An animation may be changing the markup on the page, so the quote is compared
// with what was last written.
const writtenSummaries = new WeakMap();

function updateSummaryMarkup(host, html) {
  const template = document.createElement('template');
  template.innerHTML = html;
  const markup = template.innerHTML;
  if ((writtenSummaries.get(host) ?? host.innerHTML) === markup) return;
  writtenSummaries.set(host, markup);
  redraw(host, () => host.replaceChildren(template.content));
}

export function updateCreateServerCost() {
  const host = document.querySelector('[data-create-server-cost]');
  if (!host) return;
  const form = host.closest('form');
  const canCreate = Boolean(form?.elements?.egg_id?.value && form?.elements?.node_id?.value);
  updateSummaryMarkup(host, createServerCostHtml(localCreateServerQuote(), canCreate));
}

/** Prices the resources typed on the server page: a note beside each changed field, and the total beside the button. */
export function updateServerResourceCost() {
  const panel = document.querySelector('[data-server-detail]');
  if (!panel) return;
  // The default value of each field is what the server has now.
  const added = (resource) => {
    const input = panel.querySelector(`input[name="${resource}"]`);
    return Math.trunc(Number(input.value) || 0) - Number(input.defaultValue);
  };
  const quote = localServerQuote(added);
  for (const resource of SERVER_PRICE_RESOURCES) {
    const item = quote.items.find((entry) => entry.resource === resource);
    let note = '';
    if (quote.percent && item) note = t('manage.raiseNote', { amount: resourceAmountLabel(resource, item.amount), price: number(item.price) });
    if (quote.percent && added(resource) < 0) note = t('manage.lowerNote');
    panel.querySelector(`[data-cost-note="${resource}"]`).textContent = note;
  }
  const host = panel.querySelector('[data-server-resource-cost]');
  host.hidden = !SERVER_PRICE_RESOURCES.some(added);
  updateSummaryMarkup(host, resourceChangeCostHtml(quote));
}

function resourceSubtotalHtml(quote, coin) {
  const items = quote.items || [];
  const total = Number(quote.total_price || 0);
  const enough = Number(coin || 0) >= total;
  const rows = items.length
    ? items
        .map((item) => `<li><span>${escapeHtml(quoteItemText(item))}</span><strong>${icon('coin')} ${number(item.price)}</strong></li>`)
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

export function updateResourceSubtotal() {
  const host = document.querySelector('[data-resource-subtotal]');
  if (!host) return;
  const quote = localResourceQuote(resourcePurchasePayload());
  updateSummaryMarkup(host, resourceSubtotalHtml(quote, state.bootstrap.user?.coin || 0));
}

/** The name and added amount of a quoted resource, such as 「記憶體 +1,024 MiB」. */
function quoteItemText(item) {
  return `${resourceLabel(item.resource, false)} +${resourceAmountLabel(item.resource, item.amount)}`;
}

/** Puts the current prices on the page after the API refused a price that was no longer right. */
export async function showCurrentPrices() {
  await refreshBootstrap();
  for (const { resource, price } of state.bootstrap.resourcePrices || []) {
    const label = document.querySelector(`[data-unit-price="${resource}"]`);
    if (label) label.textContent = number(price);
  }
  updateResourceSubtotal();
  // A change made on the panel meanwhile moves what an increase counts from. Amounts the member typed stay.
  const detail = document.querySelector('[data-server-detail]');
  if (detail instanceof HTMLElement) {
    const { server } = await api(`/api/servers/${encodeURIComponent(detail.dataset.serverUid || '')}`);
    for (const resource of SERVER_PRICE_RESOURCES) detail.querySelector(`input[name="${resource}"]`)?.setAttribute('value', server[resource]);
  }
  updateServerResourceCost();
  // The minimum of a type is part of the price of a new server.
  const picked = document.querySelector('#create-server-form [data-egg-input]');
  if (picked instanceof HTMLInputElement) {
    state.catalog = await api('/api/catalog');
    applyEggMinimums(picked.value);
  }
  updateCreateServerCost();
}

/**
 * Sends a request that may spend coins. Until it is answered the form is out of reach, so nothing can be edited or
 * sent twice. The API charges only the price the member saw; when prices changed meanwhile, the page shows the new one.
 * @template T
 * @param {HTMLElement} form @param {() => Promise<T>} request
 */
export async function sendOnce(form, request) {
  const focused = document.activeElement;
  form.inert = true;
  try {
    return await request();
  } catch (error) {
    if (error.code === 'COST_CHANGED') await showCurrentPrices();
    throw error;
  } finally {
    form.inert = false;
    if (focused instanceof HTMLElement && focused.isConnected && document.activeElement === document.body) focused.focus({ preventScroll: true });
  }
}

/** The price the create page shows for the amounts in its form. */
export const shownCreatePrice = () => localCreateServerQuote().total_price;

export async function buyResources() {
  const form = document.getElementById('resource-upgrade-form');
  if (!form || form.inert) return;
  const resources = resourcePurchasePayload(form);
  const data = await sendOnce(form, () => api('/api/resources/upgrade', {
    method: 'POST',
    body: JSON.stringify({ resources, expected_price: localResourceQuote(resources).total_price }),
  }));
  state.bootstrap.user = data.user;
  state.bootstrap.resources = data.resources;
  notify(t('upgrade.success'));
  // The button works again once this returns, so wait until the page no longer holds the amounts just bought.
  await render();
}

export async function resourcesPage() {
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
            <span class="resource-buy-price">${escapeHtml(item.priceLabel)} ${icon('coin')} <strong data-unit-price="${escapeHtml(item.resource)}">${unitPrice}</strong></span>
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

/** @type {{ logs: any[] } | null} The records the redeem page loaded last. */
let redeemLogs = null;

export async function redeemPage() {
  try {
    redeemLogs = await api("/api/logs");
  } catch (error) {
    // The code is already used, so its receipt must appear. The list below it stays as it was.
    if (!state.redeemed || !redeemLogs || error.message === 'AUTH_REQUIRED') throw error;
  }
  return renderThemeView("renderRedeem", redeemLogs, state.redeemed && redeemRewards(state.redeemed));
}

function rewardList(rewards, attributes = '') {
  const icons = Object.fromEntries([['coin', 'coin'], ...resourcePurchaseItems().map((item) => [item.resource, item.icon])]);
  return `
    <ul class="reward-list"${attributes}>
      ${rewards.map(({ name, label, amount }) => `<li>${icon(icons[name])}<span>${escapeHtml(label)}</span><strong>${escapeHtml(amount)}</strong></li>`).join('')}
    </ul>
  `;
}

// The receipt shows three rewards at a time. A longer list scrolls and says how many are still below.
function receiptRewards(rewards) {
  const below = rewards.length - 3;
  if (below <= 0) return `<div class="reward-box">${rewardList(rewards)}</div>`;
  // The keyboard scrolls the list itself, so the button is for the mouse and touch only.
  return `
    <div class="reward-box">
      ${rewardList(rewards, ' tabindex="0" aria-labelledby="redeem-receipt-title"')}
      <button class="reward-more" type="button" tabindex="-1" aria-hidden="true" data-reward-more>${icon('chevron')}<span>${escapeHtml(t('redeem.more', { count: number(below) }))}</span></button>
    </div>
  `;
}

/** What a code just gave, shown in place of the redeem form until the member enters another one or leaves the page. */
export function redeemReceipt({ code, rewards }) {
  const [first] = rewards;
  const title = rewards.length > 1 ? t('redeem.receivedMany', { count: number(rewards.length) })
    // Chinese sets no space between a measure word and the noun: 1 台伺服器.
    : first ? t('redeem.receivedOne', { label: first.label, amount: first.amount.slice(1) }).replace(/(\p{Script=Han}) (?=\p{Script=Han})/gu, '$1')
      : t('redeem.success');
  return `
    <div class="redeem-receipt" data-redeem-receipt>
      <h2 id="redeem-receipt-title" tabindex="-1">${icon('check')}${escapeHtml(title)}</h2>
      <p>${escapeHtml(t(first ? 'redeem.usedCode' : 'logs.detail.redeemEmpty', { code }))}</p>
      ${rewards.length > 1 ? receiptRewards(rewards) : ''}
      <button class="primary" type="button" data-redeem-again>${escapeHtml(t('redeem.again'))}</button>
    </div>
  `;
}

function serverEggSelect(eggs, currentEggId) {
  return eggPickerHtml(eggs, currentEggId);
}

function serverDetailInput(label, name, value) {
  return `
    <label class="server-detail-field">
      <span class="server-detail-label"><span>${escapeHtml(label)}</span><small data-cost-note="${escapeHtml(name)}"></small></span>
      <div class="server-detail-input">
        <input name="${escapeHtml(name)}" type="number" min="${['cpu', 'ram', 'disk'].includes(name) ? '1' : '0'}" value="${escapeHtml(value)}" />
      </div>
    </label>
  `;
}

export async function serverDetailPage(path) {
  const uid = decodeURIComponent(path.split('/').pop() || '');
  const [detail, catalog, resourceData] = await Promise.all([api(`/api/servers/${encodeURIComponent(uid)}`), api('/api/catalog'), api('/api/resources')]);
  state.bootstrap.resourcePrices = resourceData.prices || state.bootstrap.resourcePrices || [];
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
      <div class="create-cost-summary" data-server-resource-cost hidden>${resourceChangeCostHtml(localServerQuote(() => 0))}</div>

      <div class="server-detail-actions">
        ${panelButton}
        <button type="button" class="danger" data-server-action="delete" data-server-id="${server.id}" data-after-delete="/dashboard">${icon('trash')} ${t('manage.deleteServer')}</button>
      </div>
    </section>
  `;
}

export function currentFilters() {
  return Object.fromEntries(new URLSearchParams(location.search).entries());
}

export function filterValue(filters, key) {
  return escapeHtml(filters[key] || '');
}

// Filter values are the stored log types. The server matches a type and its
// suffixed variants, so "server_egg_update" also finds the failed attempts.
export function logTypeSelect(selected, { admin = false } = {}) {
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

// A redemption opens to a list of what it added; every other entry is one line of text.
function logDetail(log) {
  const redeemed = redeemLogRewards(log);
  if (!redeemed) return `<span>${escapeHtml(logDetailText(log))}</span>`;
  return `
    <details class="log-rewards">
      <summary>
        <span>${escapeHtml(t('logs.detail.redeemCode', { code: redeemed.code }))}</span>
        <span class="log-rewards-toggle">${escapeHtml(t('logs.rewards', { count: number(redeemed.rewards.length) }))}${icon('chevron')}</span>
      </summary>
      ${rewardList(redeemed.rewards)}
    </details>
  `;
}

// showType: false leaves out the name of the action where a list holds only one kind.
export function logList(logs, { filtered = false, showType = true } = {}) {
  if (!logs.length) return friendlyEmpty('', t(filtered ? 'logs.noResults' : 'common.none'), '', { kind: filtered ? 'search' : 'empty', className: 'empty feedback-compact' });
  return `
    <div class="log-list${showType ? '' : ' single-type'}">
      ${logs
        .map(
          (log) => `
            <article class="log-row">
              ${showType ? `<strong>${escapeHtml(logTypeLabel(log.operate_type))}</strong>` : ''}
              ${logDetail(log)}
              <time class="muted">${formatDate(log.operate_at)}</time>
            </article>
          `
        )
        .join('')}
    </div>
  `;
}

export async function logsPage() {
  const logs = await api(`/api/logs${location.search}`);
  return `
    ${pageHead(t('logs.title'), t('logs.subtitle'))}
    ${logFilterForm(false)}
    ${logList(logs.logs, { filtered: Boolean(location.search) })}
  `;
}
