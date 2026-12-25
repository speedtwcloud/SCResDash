// The sign-in rules form on the admin Discord page: switches, save checks and confirmations.

import { root, icon, escapeHtml } from './core.js';
import { t } from './i18n.js';
import { api } from './api.js';
import { dialog, notify } from './dialogs.js';
import { adminPanel } from './admin-common.js';
import { render } from './router.js';

const SWITCHES = ['requireGuild', 'autoJoin', 'requireRole'];

const listItems = texts => texts.map(text => `<li>${escapeHtml(text)}</li>`).join('');
const problemText = (group, { code, variable = '' }) => t(`admin.discord.rules.${group}.${code}`, { variable });

// What decides who may sign in, where each answer comes from and what to fix.
export function adminLoginRules(rules) {
  const saved = SWITCHES.some(name => rules.stored[name] !== null);
  const unreadable = SWITCHES.filter(name => rules.errors.some(({ code, setting }) => code === 'SWITCH_INVALID' && setting === name));
  const rows = SWITCHES.map((name) => {
    const { enabled, source, variable } = rules[name];
    const note = t(unreadable.includes(name) ? 'admin.discord.rules.source.unreadable' : `admin.discord.rules.source.${source}`, { variable });
    return `<label class="admin-switch">
      <span class="admin-switch-text">
        <strong id="login-rule-${name}">${escapeHtml(t(`admin.discord.rules.${name}`))}</strong>
        <small id="login-rule-${name}-note" data-switch-note="${escapeHtml(note)}"${unreadable.includes(name) ? ' data-tone="danger"' : ''}>${escapeHtml(note)}</small>
      </span>
      <input type="checkbox" role="switch" name="${name}" aria-labelledby="login-rule-${name}" aria-describedby="login-rule-${name}-note" ${enabled ? 'checked' : ''} />
    </label>`;
  }).join('');
  const warnings = [...rules.warnings.map(item => problemText('warning', item)),
    ...(!rules.blocked && !rules.requireGuild.enabled ? [t('admin.discord.rules.openRisk')] : [])];
  return adminPanel(t('admin.discord.rules.title'), `
    ${rules.blocked ? `<div class="admin-notice" data-tone="danger" role="alert">
      <strong>${icon('alert')}${escapeHtml(t('admin.discord.rules.blockedTitle'))}</strong>
      <ul>${listItems(rules.errors.map(item => problemText('error', item)))}</ul>
      <p>${escapeHtml(t('admin.discord.rules.blockedHelp'))}</p>
    </div>` : ''}
    <form id="admin-login-rules-form" data-path="${escapeHtml(location.pathname + location.search)}"
      data-stored="${escapeHtml(JSON.stringify(rules.stored))}" data-fallback="${escapeHtml(JSON.stringify(rules.fallback))}" ${rules.blocked ? 'data-blocked' : ''}>
      ${rows}
      ${warnings.length ? `<div class="admin-notice" role="note"><strong>${icon('alert')}${escapeHtml(t('admin.discord.rules.warningTitle'))}</strong><ul>${listItems(warnings)}</ul></div>` : ''}
      <div class="admin-notice" data-tone="danger" role="alert" data-login-rules-error hidden></div>
      <p class="admin-form-note muted">${escapeHtml(t('admin.discord.rules.timing'))}</p>
      ${saved ? `<div class="admin-block-actions admin-login-rules-saved">
        <p class="muted">${escapeHtml(t('admin.discord.rules.savedNote'))}</p>
        <button type="button" data-login-rules-restore>${escapeHtml(t('admin.discord.rules.restore'))}</button>
      </div>` : ''}
      <footer class="admin-form-actions">
        <p role="status" data-login-rules-status></p>
        <button type="reset" class="ghost" disabled>${escapeHtml(t('admin.dashboardSettings.discard'))}</button>
        <button type="submit" class="primary" ${rules.blocked ? '' : 'disabled'}>${escapeHtml(t('admin.discord.rules.save'))}</button>
      </footer>
    </form>`, 'shield');
}

export const loginRulesForm = () => root.querySelector('#admin-login-rules-form');

// A switch that is only off because membership is off still counts as the choice it had.
export function loginRulesEdits(form) {
  return Object.fromEntries(SWITCHES.map(name => form.elements.namedItem(name))
    .map(field => [field, field.checked || Boolean(field.dataset.wanted)])
    .filter(([field, value]) => value !== field.defaultChecked).map(([field, value]) => [field.name, value]));
}

export function syncLoginRulesForm(form) {
  const saving = form.dataset.saving === 'true';
  const guild = form.elements.namedItem('requireGuild');
  for (const name of SWITCHES) {
    const field = form.elements.namedItem(name);
    // The other checks only work on members of the server. Their choice comes back with it.
    const locked = field !== guild && !guild.checked;
    if (locked && field.checked) {
      field.checked = false;
      field.dataset.wanted = 'true';
    } else if (!locked && field.dataset.wanted) {
      field.checked = true;
      delete field.dataset.wanted;
    }
    field.disabled = saving || locked;
  }
  const edits = loginRulesEdits(form);
  for (const name of SWITCHES) {
    const locked = name !== 'requireGuild' && !guild.checked;
    const note = document.getElementById(`login-rule-${name}-note`);
    const text = locked ? t('admin.discord.rules.locked') : Object.hasOwn(edits, name) ? t('admin.discord.rules.edited') : note.dataset.switchNote;
    if (note.textContent !== text) note.textContent = text;
  }
  const changed = Object.keys(edits).length > 0;
  // Rules that refuse everyone can be saved as shown, which stores a readable answer.
  form.querySelector('[type="submit"]').disabled = saving || (!changed && !('blocked' in form.dataset));
  form.querySelector('[type="reset"]').disabled = saving || !changed;
  const restore = form.querySelector('[data-login-rules-restore]');
  if (restore) restore.disabled = saving;
  const status = form.querySelector('[data-login-rules-status]');
  const message = saving ? t('admin.discord.rules.saving') : changed ? t('admin.users.unsaved') : '';
  if (status.textContent !== message) status.textContent = message;
}

export function resetLoginRulesForm(form) {
  for (const name of SWITCHES) {
    const field = form.elements.namedItem(name);
    delete field.dataset.wanted;
    field.checked = field.defaultChecked;
  }
  showError(form);
  syncLoginRulesForm(form);
}

function showError(form, error) {
  const box = form.querySelector('[data-login-rules-error]');
  box.hidden = !error;
  if (!error) { box.innerHTML = ''; return; }
  const { errors = [], check } = error.params || {};
  const details = [
    ...errors.map(item => problemText('error', item)),
    ...(check?.items || []).filter(item => item.reason).map(({ key, reason }) => t('admin.discord.rules.checkProblem', {
      item: t(`admin.discord.check.item.${key}`), reason: t(`admin.discord.check.reason.${reason}`),
    })),
  ];
  box.innerHTML = `<strong>${icon('alert')}${escapeHtml(error.message)}</strong>${details.length ? `<ul>${listItems(details)}</ul>` : ''}`;
}

async function confirmConsequences(items) {
  const list = items.map(item => t(`admin.discord.rules.confirm.${item}`));
  if (items.some(item => item.startsWith('self_'))) list.push(t('admin.discord.rules.confirm.rescue'));
  return (await dialog({
    icon: 'warning',
    titleText: t(`admin.discord.rules.confirm.${items.includes('open') ? 'openTitle' : items.includes('self_unknown') ? 'unknownTitle' : 'selfTitle'}`),
    html: list.map(text => `<p>${escapeHtml(text)}</p>`).join(''),
    showCancelButton: true,
    confirmButtonText: t('admin.discord.rules.confirm.save'),
    customClass: { popup: 'speedcloud-modal admin-confirm-danger' },
  })).isConfirmed;
}

// The server names the consequences that apply; the change is sent again once they are accepted.
async function send(rules, stored) {
  const confirmed = [];
  for (;;) {
    try {
      await api('/api/admin/settings/discord/rules', { method: 'POST', body: JSON.stringify({ rules, stored, confirmed }) });
      return true;
    } catch (error) {
      const items = error.code === 'LOGIN_RULES_CONFIRM_REQUIRED' ? error.params.confirm.filter(item => !confirmed.includes(item)) : [];
      if (!items.length) throw error;
      if (!await confirmConsequences(items)) return false;
      confirmed.push(...items);
    }
  }
}

export async function saveLoginRules(form, { restore = false } = {}) {
  if (form.dataset.saving === 'true') return;
  if (restore) {
    const fallback = JSON.parse(form.dataset.fallback);
    const values = SWITCHES.map(name => `${t(`admin.discord.rules.${name}`)}：${t(fallback[name] ? 'admin.discord.rules.on' : 'admin.discord.rules.off')}`);
    const { isConfirmed } = await dialog({
      icon: 'question', titleText: t('admin.discord.rules.restoreTitle'), showCancelButton: true, confirmButtonText: t('admin.discord.rules.restore'),
      html: `<p>${escapeHtml(t('admin.discord.rules.restoreHelp'))}</p><ul class="admin-dialog-list">${listItems(values)}</ul>`,
    });
    if (!isConfirmed || !form.isConnected) return;
  }
  const rules = restore ? null : Object.fromEntries(SWITCHES.map(name => [name, form.elements.namedItem(name).checked]));
  const button = form.querySelector(restore ? '[data-login-rules-restore]' : '[type="submit"]');
  showError(form);
  form.dataset.saving = 'true';
  syncLoginRulesForm(form);
  let failure;
  let saved = false;
  try {
    saved = await send(rules, JSON.parse(form.dataset.stored));
  } catch (error) {
    if (error.message === 'AUTH_REQUIRED') return;
    failure = error;
  }
  delete form.dataset.saving;
  if (saved) notify(t('admin.discord.rules.saved'));
  if (!form.isConnected) return;
  if (saved || failure?.code === 'LOGIN_RULES_CHANGED') {
    // Show what is stored now instead of keeping choices that were made on older rules.
    resetLoginRulesForm(form);
    await render();
    const current = loginRulesForm();
    if (current && failure) showError(current, failure);
    return;
  }
  syncLoginRulesForm(form);
  if (failure) showError(form, failure);
  button.focus();
}
