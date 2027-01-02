// The system update page.

import { root, icon, escapeHtml } from './core.js';
import { t, translated } from './i18n.js';
import { dialog, notify } from './dialogs.js';
import { api } from './api.js';
import { formatDate } from './format.js';
import { adminHead, adminStatus, adminBack, adminPanel } from './admin-common.js';
import { redraw } from './motion.js';

// System update: version check, verification facts, one-click install and live progress.
export const updateView = { timer: null, logOpen: false, sawRestart: false, offline: false };
const UPDATE_ACTIVE = ['running', 'restarting'];
// The guide of the installed version, so it matches what this site runs.
const updateGuide = version => `https://github.com/speedtwcloud/SCResDash/blob/v${version}/docs/UPDATES.md`;

export function adminUpdateNotice(update) {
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
  const keepsDatabase = data.preflight.warnings.some(item => item.code === 'UPDATE_MYSQL_NO_RESTORE');
  const version = (label, value) => `<div class="admin-update-version"><span>${escapeHtml(label)}</span><strong>v${escapeHtml(value)}</strong></div>`;
  const versions = `${version(t('admin.update.version.current'), data.current)}${data.available
    ? `<span class="admin-update-arrow" aria-hidden="true">${icon('arrowRight')}</span>${version(t('admin.update.version.latest'), data.latest.version)}`
    : ''}`;
  const meta = data.mode === 'off'
    ? t('admin.update.offHint')
    : data.checkedAt ? t('admin.update.checkedAt', { time: formatDate(data.checkedAt) }) : t('admin.update.version.never');
  const actions = data.mode === 'off' ? '' : `<div class="admin-update-actions">
    <button type="button" class="button ghost" data-update-check ${active ? 'disabled' : ''}>${icon('refresh')}${escapeHtml(t('admin.update.check'))}</button>
    ${canInstall ? `<button type="button" class="primary" data-update-install="${escapeHtml(data.latest.version)}" data-update-from="${escapeHtml(data.current)}" ${keepsDatabase ? 'data-update-keeps-database' : ''}>${icon('download')}${escapeHtml(t('admin.update.installTo', { version: data.latest.version }))}</button>` : ''}
  </div>`;
  const checkError = data.mode !== 'off' && data.checkError
    ? `<p class="admin-update-reason">${escapeHtml(data.checkRetryAt
      ? t('admin.update.rateLimited', { time: formatDate(data.checkRetryAt) })
      : translated(`errors.api.${data.checkError}`, data.checkError))}</p>`
    : '';
  const reasons = blocked.length ? `<div class="admin-update-blocked" role="note">
    <strong>${icon('lock')}${escapeHtml(t('admin.update.blocked.title'))}</strong>
    <ul>${blocked.map(item => `<li>${escapeHtml(updateErrorText(item))}</li>`).join('')}</ul>
    <a href="${escapeHtml(updateGuide(data.current))}" target="_blank" rel="noopener noreferrer">${escapeHtml(t('admin.update.blocked.guide'))}${icon('external')}</a>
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
  redraw(live, () => { live.innerHTML = adminUpdateBody(data); });
  if (data.status?.state === 'succeeded' && updateView.sawRestart) notify(t('admin.update.done', { version: data.current }));
  scheduleUpdatePoll(data);
}

export async function adminUpdatePage() {
  const data = await api('/api/admin/update');
  updateView.offline = false;
  if (!UPDATE_ACTIVE.includes(data.status?.state) && data.status?.state !== 'succeeded') updateView.sawRestart = false;
  scheduleUpdatePoll(data);
  return `${adminHead(t('admin.update.title'), t('admin.update.subtitle'), adminBack('/admin/settings'))}
    <div id="admin-update-live" class="admin-update">${adminUpdateBody(data)}</div>`;
}

export async function refreshUpdatePage(request, button) {
  if (button) button.disabled = true;
  try {
    const data = await request();
    const live = root.querySelector('#admin-update-live');
    if (live) redraw(live, () => { live.innerHTML = adminUpdateBody(data); });
    scheduleUpdatePoll(data);
    return data;
  } catch (error) {
    notify(error.message, 'error');
    if (button?.isConnected) button.disabled = false;
    return null;
  }
}

export async function startAdminUpdate(button) {
  const version = button.dataset.updateInstall;
  const current = button.dataset.updateFrom || '';
  // MySQL is not restored after a failed update, only the program files are.
  const rollback = 'updateKeepsDatabase' in button.dataset ? 'admin.update.confirm.rollbackMysql' : 'admin.update.confirm.rollback';
  const result = await dialog({
    icon: 'warning',
    titleText: t('admin.update.confirm.title', { version }),
    html: `<p>${escapeHtml(t('admin.update.confirm.body', { from: current, to: version }))}</p><p>${escapeHtml(t(rollback, { from: current }))}</p>`,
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
