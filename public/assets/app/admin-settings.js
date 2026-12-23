// Settings pages: panel connection, Discord, Dash API keys and site appearance.

import { root, icon, escapeHtml } from './core.js';
import { t } from './i18n.js';
import { dialog } from './dialogs.js';
import { isHexColor } from './branding.js';
import { api } from './api.js';
import { formatDate, number } from './format.js';
import {
  adminHead, adminStatus, adminRouteGroup, adminOption, adminBack, badge, adminTable, adminIconAction,
  adminCollection, adminTabs, adminKeyValues, adminPanel, adminCopy,
} from './admin-common.js';
import { render } from './router.js';
import { adminFormDialog } from './admin-dialogs.js';

export async function adminPterodactylPage() {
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

const loginRuleSwitches = ['requireGuild', 'autoJoin', 'requireRole'];

// What decides who may sign in, where each answer comes from and what to fix.
function adminLoginRules(rules) {
  const variables = Object.fromEntries(loginRuleSwitches.map(name => [name, rules[name].variable]));
  const problems = (items, group) => items.map(({ code, setting }) =>
    `<li>${escapeHtml(t(`admin.discord.rules.${group}.${code}`, { variable: variables[setting] || '' }))}</li>`).join('');
  const rows = loginRuleSwitches.map((name) => {
    const { enabled, source, variable } = rules[name];
    const unreadable = rules.errors.some(({ code, setting }) => code === 'SWITCH_INVALID' && setting === name);
    const status = unreadable ? adminStatus(t('admin.discord.rules.unreadable'), 'danger')
      : badge(enabled, t('admin.discord.rules.on'), t('admin.discord.rules.off'));
    return [t(`admin.discord.rules.${name}`), `${status}<span class="table-note">${escapeHtml(t(`admin.discord.rules.source.${source}`, { variable }))}</span>`];
  });
  const warnings = `${problems(rules.warnings, 'warning')}${!rules.blocked && !rules.requireGuild.enabled ? `<li>${escapeHtml(t('admin.discord.rules.openRisk'))}</li>` : ''}`;
  return adminPanel(t('admin.discord.rules.title'), `
    ${rules.blocked ? `<div class="admin-notice" data-tone="danger" role="alert">
      <strong>${icon('alert')}${escapeHtml(t('admin.discord.rules.blockedTitle'))}</strong>
      <ul>${problems(rules.errors, 'error')}</ul>
      <p>${escapeHtml(t('admin.discord.rules.blockedHelp'))}</p>
    </div>` : ''}
    ${adminKeyValues(rows)}
    ${warnings ? `<div class="admin-notice" role="note"><strong>${icon('alert')}${escapeHtml(t('admin.discord.rules.warningTitle'))}</strong><ul>${warnings}</ul></div>` : ''}
    <p class="admin-form-note muted">${escapeHtml(t('admin.discord.rules.timing'))}</p>`, 'shield');
}

const discordCheckTones = { ok: 'success', fail: 'danger', unknown: 'warning', skipped: 'neutral' };

function discordCheckItems(items) {
  return adminKeyValues(items.map(({ key, status, reason, name }) => [t(`admin.discord.check.item.${key}`),
    `${adminStatus(t(`admin.discord.check.status.${status}`), discordCheckTones[status])}${reason || name
      ? `<span class="table-note">${escapeHtml(reason ? t(`admin.discord.check.reason.${reason}`) : name)}</span>` : ''}`]));
}

// Rules that never ask Discord, or that cannot work yet, have nothing to check.
function adminDiscordCheck(rules) {
  const idle = rules.blocked ? 'blocked' : rules.requireGuild.enabled ? '' : 'not_needed';
  return adminPanel(t('admin.discord.check.title'), idle ? `<p class="admin-form-note muted">${escapeHtml(t(`admin.discord.check.state.${idle}`))}</p>` : `
    <div data-discord-check-items></div>
    <div class="admin-block-actions admin-panel-connection">
      <p role="status" data-discord-check-result>${escapeHtml(t('admin.discord.check.running'))}</p>
      <button type="button" data-discord-check disabled>${icon('refresh')} ${escapeHtml(t('admin.discord.check.run'))}</button>
    </div>`, 'check');
}

// Fills in the check after the page is up, so a slow or unreachable Discord never delays it.
export async function hydrateDiscordCheck({ fresh = false } = {}) {
  const button = root.querySelector('[data-discord-check]');
  if (!button) return;
  const items = root.querySelector('[data-discord-check-items]');
  const result = root.querySelector('[data-discord-check-result]');
  button.disabled = true;
  result.textContent = t('admin.discord.check.running');
  delete result.dataset.tone;
  try {
    const { check } = await api('/api/admin/settings/discord/check', fresh ? { method: 'POST', body: '{}' } : {});
    items.innerHTML = check.items.length ? discordCheckItems(check.items) : '';
    const limited = check.state === 'unavailable' && check.retryAfter;
    result.innerHTML = `${escapeHtml(t(`admin.discord.check.state.${limited ? 'rate_limited' : check.state}`, { seconds: number(check.retryAfter || 0) }))}
      <small>${escapeHtml(t('admin.discord.check.checkedAt', { time: formatDate(check.checkedAt) }))}</small>`;
    result.dataset.tone = { ok: 'success', unavailable: 'warning', not_needed: '' }[check.state] ?? 'danger';
  } catch (error) {
    if (error.message === 'AUTH_REQUIRED') return;
    result.textContent = t('admin.discord.check.failed', { message: error.message });
    result.dataset.tone = 'danger';
  } finally {
    button.disabled = false;
  }
}

export async function adminDiscordSettingsPage() {
  const { oauth, discordBot, rules } = await api('/api/admin/settings/discord');
  const publicValue = value => value ? `<code>${escapeHtml(value)}</code> ${adminCopy(value)}` : '-';
  const maskedValue = value => `${value.configured ? `<code>${escapeHtml(value.masked)}</code> ` : ''}${configuredLabel(value.configured)}`;
  return `
    ${adminHead(t('admin.discord.title'), t('admin.discord.subtitle'), adminBack('/admin/settings'))}
    <div class="admin-detail-grid">
      ${adminLoginRules(rules)}
      ${adminDiscordCheck(rules)}
      ${adminPanel(t('admin.discord.oauth.title'), adminKeyValues([
        [t('admin.discord.oauth.clientId'), publicValue(oauth.clientId)],
        [t('admin.discord.oauth.clientSecret'), maskedValue(oauth.clientSecret)],
        [t('admin.discord.oauth.redirectUri'), publicValue(oauth.redirectUri)],
        [t('admin.discord.oauth.status'), configuredLabel(oauth.configured)],
      ]), 'link')}
      ${adminPanel(t('admin.discord.bot.title'), adminKeyValues([
        [t('admin.discord.bot.guildId'), publicValue(discordBot.guildId)],
        [t('admin.discord.bot.token'), maskedValue(discordBot.botToken)],
        [t('admin.discord.bot.termsRoleId'), publicValue(discordBot.termsRoleId)],
      ]), 'discord')}
    </div>`;
}


let adminApiKeyDefaults = null;

export async function adminApiSettingsPage() {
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

export async function showAdminApiKeyCreate() {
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

export async function showCreatedApiKey(data) {
  await dialog({
    title: t('admin.api.created'),
    html: `<p>${t('admin.api.showOnce')}</p><label for="created-api-key">${t('admin.api.keyLabel')}</label><textarea id="created-api-key" class="api-key-secret" readonly rows="3" spellcheck="false" autocomplete="off">${escapeHtml(data.token)}</textarea><button type="button" data-copy-api-key>${t('admin.api.copy')}</button><p role="status" id="api-key-copy-status"></p>`,
    confirmButtonText: t('admin.api.saved'), allowOutsideClick: false, allowEscapeKey: false, showCloseButton: false,
  });
  await render();
}


export function input(name, value, type = 'text', attrs = '') {
  return `<input name="${escapeHtml(name)}" type="${escapeHtml(type)}" value="${escapeHtml(value ?? '')}" ${attrs} />`;
}

export function normalizeHexColor(value, fallback = '#000000') {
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

export function scheduleImagePreview(field, delay = 400) {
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

export function syncRangeInput(target) {
  const field = target.closest?.('[data-range-field]');
  if (!field) return;
  const slider = field.querySelector('[data-range-slider]');
  const value = field.querySelector('[data-range-number]');
  if (target === slider) value.value = slider.value;
  else if (target === value && value.value.trim() !== '' && Number.isFinite(Number(value.value))) slider.value = value.value;
}

export async function adminDashboardSettingsPage() {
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
