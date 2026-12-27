// Click, submit, change and input handling for the whole page.

import { root, state, icon, escapeHtml } from './core.js';
import { t, loadLocale } from './i18n.js';
import { localizeApiMessage } from './messages.js';
import { getSwal, dialog, confirmDialog, notify } from './dialogs.js';
import { applyTheme, revealTheme, isHexColor, applyDashboardConfig } from './branding.js';
import { refreshBootstrap, api, navigate } from './api.js';
import { number, clientRandomCode } from './format.js';
import { syncShellState, loadingState } from './shell.js';
import {
  hydrateDashboardServers, closeEggPickers, applyEggMinimums, updateCreateServerCost, updateResourceSubtotal,
  resourceQuoteRows, buyResources,
} from './member.js';
import { updateAdminCollection, selectAdminTab } from './admin-common.js';
import { refreshUpdatePage, startAdminUpdate } from './admin-update.js';
import { pluginText, pluginView, showPluginDetails, updatePlugin } from './admin-plugins.js';
import { showAdminApiKeyCreate, showCreatedApiKey, normalizeHexColor, syncRangeInput, hydrateDiscordCheck } from './admin-settings.js';
import { adminNodeDrafts, setNodeInputsPending, syncNodeDraft } from './admin-catalog.js';
import { showAdminOrphanServers } from './admin-servers.js';
import {
  syncAdminResourceForm, adminEditForm, currentAdminEditForm, adminFormEdits, syncAdminDashboardForm, confirmAdminEdits,
  saveAdminResources,
} from './admin-users.js';
import { adminCodeRecords } from './admin-codes.js';
import { render } from './router.js';
import {
  rowPayload, postAndRefresh, showAdminUserServers, showAdminBanDialog, showAdminServerSuspendDialog,
  showAdminCodeDialog,
} from './admin-dialogs.js';
import { theme } from './theme.js';
import { saveLoginRules, syncLoginRulesForm } from './admin-login-rules.js';

export let dashboardSettingsSaving = false;

async function signOut() {
  const request = () => api('/auth/logout', { method: 'POST' });
  try {
    await request();
  } catch (error) {
    // Signing in again in another tab replaces the token this page holds.
    if (error.code !== 'CSRF_TOKEN_INVALID') throw error;
    await refreshBootstrap();
    await request();
  }
}

// What a click does. Entries are tried in order: the first selector that matches the
// clicked element or one of its ancestors runs its handler with that element, and the
// click stops there. A plain function entry runs for every click that reaches it, to
// close menus the click landed outside of, and lets the click go on.
const clickActions = [
  ['[data-admin-tab]', (adminTab) => {
    selectAdminTab(adminTab);
  }],
  ['[data-admin-page]', (adminPageButton) => {
    const step = adminPageButton.dataset.adminPage;
    updateAdminCollection(adminPageButton, view => { view.page += Number(step); }, `[data-admin-page="${step}"]`);
  }],
  ['[data-admin-text]', async (adminText) => {
    await dialog({ titleText: adminText.dataset.adminTextTitle, text: adminText.dataset.adminText, confirmButtonText: t('common.done') });
  }],
  ['[data-admin-copy]', async (copy) => {
    try {
      await navigator.clipboard.writeText(copy.dataset.adminCopy);
      notify(t('admin.api.copied'));
    } catch {
      await dialog({ titleText: t('admin.ui.copy'), html: `<textarea class="admin-copy-field" aria-label="${escapeHtml(t('admin.ui.copy'))}" readonly>${escapeHtml(copy.dataset.adminCopy)}</textarea>`, confirmButtonText: t('common.done') });
    }
  }],
  ['[data-page-retry]', async (pageRetry) => {
    // Show the loader where the failure stood, so a slow retry still answers the click.
    const host = pageRetry.closest('.feedback-page, .admin-table-panel');
    if (host) host.innerHTML = loadingState(host.matches('.admin-table-panel') ? 'admin' : 'member');
    await render();
  }],
  // Clicks outside the user dock or an open "more" menu close it, then go on.
  (event) => {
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
  },
  ['[data-update-check]', async (button) => {
    await refreshUpdatePage(() => api('/api/admin/update/check', { method: 'POST' }), button);
  }],
  ['[data-update-install]:not(:disabled)', async (updateInstall) => {
    await startAdminUpdate(updateInstall);
  }],
  ['[data-update-reload]', () => {
    location.reload();
  }],
  ['[data-update-dismiss]', async (updateDismiss) => {
    const confirm = updateDismiss.dataset.updateDismiss === 'confirm';
    if (confirm && !(await confirmDialog(t('admin.update.progress.resolve'), t('admin.update.progress.resolveConfirm'), t('admin.update.progress.resolve'), true)).isConfirmed) return;
    await refreshUpdatePage(() => api('/api/admin/update/dismiss', { method: 'POST', body: JSON.stringify({ confirm }) }), updateDismiss);
  }],
  ['[data-plugin-upload]', () => {
    document.getElementById('plugin-archive')?.click();
  }],
  ['[data-plugin-details]', async (detailsButton) => {
    const item = pluginView.catalog?.items.find(item => item.id === detailsButton.dataset.pluginDetails);
    if (item) await showPluginDetails(item);
  }],
  ['[data-plugin-retry]', async () => {
    await render();
  }],
  ['[data-plugin-action]', async (pluginButton) => {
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
  }],
  ['[data-copy-api-key]', async () => {
    const field = document.getElementById('created-api-key');
    try {
      await navigator.clipboard.writeText(field.value);
      document.getElementById('api-key-copy-status').textContent = t('admin.api.copied');
    } catch {
      field.focus(); field.select();
      document.getElementById('api-key-copy-status').textContent = t('admin.api.copyManually');
    }
  }],
  ['[data-admin-api-key-create]', async () => {
    await showAdminApiKeyCreate();
  }],
  ['[data-api-key-revoke], [data-api-key-rotate]', async (keyAction) => {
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
  }],
  // Clicks outside the open sidebar close it, then go on.
  (event) => {
    if (state.sidebarOpen && !event.target.closest('.sidebar, [data-sidebar-toggle]')) {
      state.sidebarOpen = false;
      syncShellState();
    }
  },
  ['[data-dashboard-retry]', async () => {
    await hydrateDashboardServers(state.renderId);
  }],
  ['[data-log-filter-clear]', async () => {
    if (location.pathname === '/admin/logs') { await navigate(location.pathname); return; }
    history.pushState(null, '', location.pathname);
    render();
  }],
  ['[data-admin-server-filter-clear]', async () => {
    await navigate(location.pathname);
  }],
  ['[data-egg-picker-toggle]', (eggPickerToggle) => {
    const picker = eggPickerToggle.closest('[data-egg-picker]');
    const willOpen = !picker.classList.contains('open');
    closeEggPickers(picker);
    picker.classList.toggle('open', willOpen);
    eggPickerToggle.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
  }],
  ['[data-egg-option]', (eggOption) => {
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
  }],
  ['[data-node-picker-toggle]', (nodePickerToggle) => {
    const picker = nodePickerToggle.closest('[data-node-picker]');
    const willOpen = !picker.classList.contains('open');
    closeEggPickers(picker);
    picker.classList.toggle('open', willOpen);
    nodePickerToggle.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
  }],
  ['[data-node-option]', (nodeOption) => {
    const picker = nodeOption.closest('[data-node-picker]');
    const input = picker.querySelector('[data-node-input]');
    const label = picker.querySelector('[data-node-picker-label]');
    if (input) input.value = nodeOption.dataset.nodeOption;
    if (label) label.textContent = nodeOption.textContent.trim();
    picker.querySelectorAll('[data-node-option]').forEach((option) => option.classList.toggle('active', option === nodeOption));
    closeEggPickers();
  }],
  // Clicks outside the server type and node pickers close them, then go on.
  (event) => {
    if (!event.target.closest('[data-egg-picker], [data-node-picker]')) closeEggPickers();
  },
  ['[data-random-code]', (_, event) => {
    event.preventDefault();
    const input = document.querySelector('#admin-code-form input[name="code"]');
    if (input) input.value = clientRandomCode();
  }],
  ['[data-nav]', async (nav, event) => {
    if (nav.matches('a[href]') && (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)) return;
    event.preventDefault();
    if (!theme.navigateFromMenu?.(nav)) {
      theme.cancelNavigation?.();
      if (nav.closest('.plugin-categories')) {
        await navigate(nav.dataset.nav);
        root.querySelector('.plugin-categories a[aria-current="page"]')?.focus({ preventScroll: true });
      } else navigate(nav.dataset.nav);
    }
  }],
  ['[data-sidebar-toggle]', () => {
    if (state.sidebarOpen) { state.sidebarOpen = false; syncShellState(); }
    else if (theme.openNavigation) theme.openNavigation();
    else { state.sidebarOpen = true; syncShellState(); }
  }],
  ['[data-orbit-step]', (orbitStep) => {
    theme.stepNavigation?.(Number(orbitStep.dataset.orbitStep));
  }],
  ['[data-sidebar-close]', () => {
    state.sidebarOpen = false;
    syncShellState();
  }],
  ['[data-user-toggle]', (toggle, event) => {
    state.userDockOpen = !state.userDockOpen;
    state.languageMenuOpen = false;
    const dock = event.target.closest('.user-dock');
    const area = event.target.closest('.sidebar-user-area');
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
  }],
  ['[data-language-menu]', (languageMenu) => {
    state.languageMenuOpen = !state.languageMenuOpen;
    const control = languageMenu.closest('.language-control');
    if (control) control.classList.toggle('open', state.languageMenuOpen);
    languageMenu.setAttribute('aria-expanded', state.languageMenuOpen ? 'true' : 'false');
    const popover = control?.querySelector('.language-popover');
    if (popover) popover.inert = !state.languageMenuOpen;
  }],
  ['[data-language-option]', async (languageOption) => {
    try {
      await api('/api/preferences', { method: 'POST', body: JSON.stringify({ language: languageOption.dataset.languageOption }) });
      state.languageMenuOpen = false;
      await loadLocale(languageOption.dataset.languageOption);
      await refreshBootstrap();
      render();
    } catch (error) {
      notify(error.message, 'error');
    }
  }],
  // Clicks outside the open language menu close it, then go on.
  (event) => {
    if (!event.target.closest('.language-control') && state.languageMenuOpen) {
      state.languageMenuOpen = false;
      const control = document.querySelector('.language-control.open');
      const trigger = document.querySelector('[data-language-menu]');
      if (control) control.classList.remove('open');
      if (trigger) trigger.setAttribute('aria-expanded', 'false');
      const popover = control?.querySelector('.language-popover');
      if (popover) popover.inert = true;
    }
  },
  // Themes written before sign-out became a POST still link to /auth/logout.
  ['[data-logout], a[href="/auth/logout"]', async (control, event) => {
    event.preventDefault();
    if (control.disabled || !await confirmAdminEdits()) return;
    control.disabled = true;
    try {
      await signOut();
      currentAdminEditForm()?.reset();
      location.assign('/auth/login');
    } catch (error) {
      control.disabled = false;
      notify(error.message, 'error');
    }
  }],
  ['[data-theme-toggle]', (toggle) => {
    state.theme = state.theme === 'dark' ? 'light' : 'dark';
    localStorage.setItem('dash.theme', state.theme);
    revealTheme(toggle, () => {
      applyTheme();
      root.querySelectorAll('[data-theme-toggle]').forEach(button => {
        const themeIcon = icon(state.theme === 'dark' ? 'sun' : 'moon');
        button.innerHTML = button.closest('.sidebar-user-area')
          ? `${themeIcon}<span>${state.theme === 'dark' ? t('shell.lightTheme') : t('shell.darkTheme')}</span>`
          : themeIcon;
      });
    });
  }],
  ['[data-admin-user-servers]', async (adminUserServers) => {
    await showAdminUserServers(adminUserServers.dataset.adminUserServers);
  }],
  ['[data-admin-user-ban]', async (adminUserBan) => {
    adminUserBan.disabled = true;
    try {
      await showAdminBanDialog(adminUserBan.dataset.adminUserBan, adminUserBan.dataset.banned === '1');
    } catch (error) {
      if (error.message !== 'AUTH_REQUIRED') notify(error.message, 'error');
    } finally {
      adminUserBan.disabled = false;
    }
  }],
  ['[data-admin-user-delete]', async (adminUserDelete) => {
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
  }],
  ['[data-admin-code-create]', async () => {
    await showAdminCodeDialog();
  }],
  ['[data-admin-code-edit]', async (adminCodeEdit) => {
    const code = adminCodeRecords.get(adminCodeEdit.dataset.code);
    if (code) await showAdminCodeDialog(code);
    else await render();
  }],
  ['[data-admin-orphan-servers]', async () => {
    await showAdminOrphanServers();
  }],
  ['[data-admin-orphan-settings]', async (_, event) => {
    event.preventDefault();
    getSwal()?.close();
    await navigate('/admin/settings/panel');
  }],
  ['[data-admin-claim-server]', async (adminClaimServer) => {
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
  }],
  ['[data-admin-server-action]', async (adminServerAction) => {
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
  }],
  ['[data-admin-code-toggle]', async (adminCodeToggle) => {
    const nextActive = adminCodeToggle.dataset.active !== '1';
    await postAndRefresh(`/api/admin/codes/${encodeURIComponent(adminCodeToggle.dataset.code)}/active`, { is_active: nextActive }, t(nextActive ? 'admin.codes.enabled' : 'admin.codes.disabled'), adminCodeToggle);
  }],
  ['[data-admin-code-delete]', async (adminCodeDelete) => {
    const confirmed = await confirmDialog(t('admin.codes.deleteConfirmTitle'), t('admin.codes.deleteConfirmBody', { code: adminCodeDelete.dataset.code }), t('admin.codes.delete'), true);
    if (!confirmed.isConfirmed) return;
    await postAndRefresh(`/api/admin/codes/${encodeURIComponent(adminCodeDelete.dataset.code)}/delete`, {}, t('admin.codes.deleted'), adminCodeDelete);
  }],
  ['[data-ptero-test]', async (pteroTest) => {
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
  }],
  ['[data-discord-check]', () => hydrateDiscordCheck({ fresh: true })],
  ['[data-login-rules-restore]', control => saveLoginRules(control.form, { restore: true })],
  ['[data-sync-nodes]', async (syncNodes) => {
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
  }],
  ['[data-admin-node-save]', async (nodeSave) => {
    const row = nodeSave.closest('[data-node-id]');
    const payload = rowPayload(row);
    payload.is_active = payload.is_active === '1';
    setNodeInputsPending(row, true);
    try {
      await postAndRefresh(`/api/admin/settings/pterodactyl/nodes/${row.dataset.nodeId}`, payload, t('admin.nodes.saved'), nodeSave, () => adminNodeDrafts.delete(row.dataset.nodeId));
    } finally {
      setNodeInputsPending(row, false);
    }
  }],
  ['[data-admin-node-toggle]', async (nodeToggle) => {
    const row = nodeToggle.closest('[data-node-id]');
    const payload = Object.fromEntries([...row.querySelectorAll('input[data-original]')].map(field => [field.name, field.dataset.original]));
    payload.is_active = nodeToggle.dataset.active !== '1';
    await postAndRefresh(`/api/admin/settings/pterodactyl/nodes/${row.dataset.nodeId}`, payload, payload.is_active ? t('admin.nodes.enabled') : t('admin.nodes.disabled'), nodeToggle);
  }],
  ['[data-admin-node-delete]', async (nodeDelete) => {
    const row = nodeDelete.closest('[data-node-id]');
    const confirmed = await confirmDialog(t('admin.nodes.deleteConfirmTitle'), t('admin.nodes.deleteConfirmBody'), t('admin.nodes.delete'), true);
    if (!confirmed.isConfirmed) return;
    await postAndRefresh(`/api/admin/settings/pterodactyl/nodes/${row.dataset.nodeId}/delete`, {}, t('admin.nodes.deleted'), nodeDelete, () => adminNodeDrafts.delete(row.dataset.nodeId));
  }],
  ['[data-sync-eggs]', async (syncEggs) => {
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
  }],
  ['[data-admin-egg-toggle]', async (eggToggle) => {
    const row = eggToggle.closest('[data-egg-id]');
    const payload = rowPayload(row);
    payload.is_active = eggToggle.dataset.active !== '1';
    await postAndRefresh(`/api/admin/settings/pterodactyl/eggs/${row.dataset.eggId}`, payload, payload.is_active ? t('admin.nests.enabled') : t('admin.nests.disabled'), eggToggle);
  }],
  ['[data-admin-egg-delete]', async (eggDelete) => {
    const row = eggDelete.closest('[data-egg-id]');
    const confirmed = await confirmDialog(t('admin.nests.deleteConfirmTitle'), t('admin.nests.deleteConfirmBody'), t('admin.nests.delete'), true);
    if (!confirmed.isConfirmed) return;
    await postAndRefresh(`/api/admin/settings/pterodactyl/eggs/${row.dataset.eggId}/delete`, {}, t('admin.nests.deleted'), eggDelete);
  }],
  ['[data-reset-password]', async (resetButton) => {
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
  }],
  ['[data-resource-buy]', async (resourceBuy) => {
    resourceBuy.disabled = true;
    try {
      await buyResources();
    } catch (error) {
      notify(error.message, 'error');
    } finally {
      resourceBuy.disabled = false;
    }
  }],
  ['[data-server-detail-save]', async (serverDetailSave) => {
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
  }],
  ['[data-reward-more]', (more) => {
    const list = more.parentElement.querySelector('.reward-list');
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    list.scrollBy({ top: list.clientHeight, behavior: still ? 'instant' : 'smooth' });
  }],
  ['[data-redeem-again]', async () => {
    state.redeemed = null;
    await render();
    root.querySelector('#redeem-form [name="code"]')?.focus();
  }],
  ['[data-server-action]', async (action) => {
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
  }],
];

export async function handleClick(event) {
  for (const entry of clickActions) {
    if (typeof entry === 'function') {
      entry(event);
      continue;
    }
    const control = event.target.closest(entry[0]);
    if (control) {
      await entry[1](control, event);
      return;
    }
  }
}

/** Keeps the number of rewards still below in step with the scrolled list of the receipt. */
export function handleScroll({ target }) {
  const more = target.parentElement?.querySelector(':scope > [data-reward-more]');
  if (!more) return;
  const edge = target.getBoundingClientRect().bottom;
  const below = [...target.children].filter((item) => {
    const { top, height } = item.getBoundingClientRect();
    return top + height / 2 > edge;
  }).length;
  more.hidden = !below;
  if (below) more.querySelector('span:last-child').textContent = t('redeem.more', { count: number(below) });
}

/** Moves to the receipt that replaced the form. False when the site's theme draws the redeem page without one. */
function openRedeemReceipt() {
  const receipt = root.querySelector('[data-redeem-receipt]');
  if (!receipt) return false;
  receipt.querySelector('h2')?.focus({ preventScroll: true });
  receipt.scrollIntoView({ block: 'nearest' });
  return true;
}

/** For themes without a receipt: points the member to the log on the same page, which lists what they received. */
function showRedeemSuccess() {
  return dialog({
    icon: 'success',
    title: t('redeem.success'),
    text: t('redeem.logHint'),
    confirmButtonText: t('redeem.done'),
    // The page behind was redrawn, so the button that opened the dialog is gone.
    didClose: () => root.querySelector('#redeem-form button[type="submit"]')?.focus({ preventScroll: true }),
  });
}

export async function handleSubmit(event) {
  if (event.target.id === 'admin-user-resources-form') {
    event.preventDefault();
    await saveAdminResources(event.target);
    return;
  }
  if (event.target.id === 'admin-login-rules-form') {
    event.preventDefault();
    await saveLoginRules(event.target);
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
      state.redeemed = data.result;
      await render();
      // The member may have opened another page while the code was checked.
      if (location.pathname !== '/redeem') notify(t('redeem.success'));
      else if (!openRedeemReceipt()) await showRedeemSuccess();
    } catch (error) {
      notify(error.message, 'error');
    } finally {
      submit.disabled = false;
    }
  }
}

export async function handleChange(event) {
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
  if (event.target.closest('[data-resource-purchase]')) {
    updateResourceSubtotal();
  }
  if (event.target.closest('#create-server-form')) {
    updateCreateServerCost();
  }
}

export function syncColorInput(target) {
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

export function handleInput(event) {
  const node = event.target.closest('[data-node-id]');
  if (node && event.target.matches('input[data-original]')) { syncNodeDraft(node); return; }
  if ('adminQuery' in event.target.dataset && !event.isComposing) {
    updateAdminCollection(event.target, view => { view.query = event.target.value; view.page = 1; });
    return;
  }
  const rules = event.target.closest('#admin-login-rules-form');
  if (rules) { syncLoginRulesForm(rules); return; }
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
