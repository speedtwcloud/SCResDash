// Startup: the first render, page-wide listeners and the startup error screen.

import { root, state, escapeHtml } from './core.js';
import { translated } from './i18n.js';
import { showRootAdminProfileReview, showInitialPanelCredentials, notify, preloadSwal } from './dialogs.js';
import { applyTheme } from './branding.js';
import { refreshBootstrap } from './api.js';
import { syncShellState, handleKeydown, feedbackKind } from './shell.js';
import { selectAdminTab } from './admin-common.js';
import { updateView } from './admin-update.js';
import {
  syncAdminResourceForm, currentAdminEditForm, adminFormEdits, syncAdminDashboardForm, revealDashboardField,
  confirmAdminEdits,
} from './admin-users.js';
import { render } from './router.js';
import { handleClick, handleSubmit, handleChange, handleInput, handleScroll } from './events.js';
import { theme, attachNavigation, unmountTheme } from './theme.js';
import { resetLoginRulesForm } from './admin-login-rules.js';
import { loadMotion } from './motion.js';

export async function start() {
  document.body.classList.toggle('motion-paused', document.hidden);
  applyTheme();
  const motion = loadMotion();
  await refreshBootstrap();
  // GSAP usually arrives with the data. A slow connection shows the page first, with its CSS animations.
  await Promise.race([motion, new Promise((resolve) => { setTimeout(resolve, 250); })]);
  await render();
  preloadSwal();
  document.addEventListener('click', handleClick);
  document.addEventListener('toggle', (event) => {
    if (event.target.matches?.('.admin-update-log')) updateView.logOpen = event.target.open;
  }, true);
  document.addEventListener('submit', handleSubmit);
  document.addEventListener('change', handleChange);
  document.addEventListener('input', handleInput);
  document.addEventListener('keydown', handleKeydown);
  // Scrolling doesn't bubble.
  document.addEventListener('scroll', handleScroll, { capture: true, passive: true });
  document.addEventListener('focusin', event => {
    if (event.target.closest('#admin-dashboard-settings-form')) revealDashboardField(event.target);
  });
  document.addEventListener('invalid', event => {
    const section = event.target.closest('#admin-dashboard-settings-form [data-admin-tab-panel][hidden]');
    const firstInvalid = section && [...event.target.form.elements].find(field => field.willValidate && !field.validity.valid);
    if (event.target !== firstInvalid) return;
    selectAdminTab(document.getElementById(section.getAttribute('aria-labelledby')));
  }, true);
  attachNavigation();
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
    if (form.id === 'admin-login-rules-form') {
      event.preventDefault();
      resetLoginRulesForm(form);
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

export function showStartupError(error) {
  unmountTheme();
  const retryText = translated('dashboard.retry', String(state.lang).startsWith('zh') ? '再試一次' : 'Try again');
  const art = theme.feedbackArt ? `<span class="feedback-visual feedback-hero" aria-hidden="true">${theme.feedbackArt(feedbackKind(error))}</span>` : theme.startupArt?.() || '';
  root.innerHTML = `<main class="boot-screen">${art}<p role="alert">${escapeHtml(error.message)}</p><button id="locale-retry" type="button" class="primary">${retryText}</button></main>`;
  document.getElementById('locale-retry').addEventListener('click', (event) => {
    event.currentTarget.disabled = true;
    // Without a theme there is nothing to start with; loading the page again fetches it.
    if (!theme.renderShell) return location.reload();
    start().catch(showStartupError);
  }, { once: true });
}
