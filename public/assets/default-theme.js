(function registerDefaultTheme() {
  'use strict';
  window.SCResDashDefaultTheme = function createDefaultTheme(ui) {
    const { state, t, icon, escapeHtml, navItems, resourceStrip, resourceDefinitions,
      dashboardServerLoading, brandImage, avatar, number, formatShortDate, pageHead, logList } = ui;
    const isAdmin = user => Number(user.admin) === 1;
    const usableLink = url => typeof url === 'string' && url !== '#';
    const themeToggle = () => `<button class="icon-button" type="button" data-theme-toggle aria-label="${t('shell.theme')}">${icon(state.theme === 'dark' ? 'sun' : 'moon')}</button>`;
    function wordmark(config, linked = true) {
      const customIcon = config.ico && !/^\/assets\/brand\/speedcloud-(?:avatar|favicon)\.svg$/.test(config.ico);
      const label = `${customIcon ? brandImage(config.ico, 'icon', 'page', 'dash-brand-icon') : '<span class="dash-mark" aria-hidden="true">D</span>'}<span>${escapeHtml(config.name || 'SCResDash')}</span>`;
      return linked ? `<a class="dash-brand" href="/dashboard" data-nav="/dashboard">${label}</a>` : `<span class="dash-brand">${label}</span>`;
    }
    function renderLogin() {
      const config = state.bootstrap.config;
      const { links } = config;
      return `
        <div class="dash-login">
          <header class="dash-login-nav">
            ${wordmark(config, false)}
            <nav class="dash-login-links" aria-label="${t('login.navigation')}">
              ${usableLink(links.official) ? `<a href="${escapeHtml(links.official)}">${t('login.official')}</a>` : ''}
              ${usableLink(links.panel) ? `<a href="${escapeHtml(links.panel)}">${t('login.panel')}</a>` : ''}
              ${usableLink(links.docs) ? `<a href="${escapeHtml(links.docs)}">${t('login.docs')}</a>` : ''}
              ${themeToggle()}
            </nav>
          </header>
          <main class="dash-login-main">
            <section class="dash-login-intro">
              <h1>${t('theme.default.loginTitle')}</h1>
              <p>${t('theme.default.loginDescription')}</p>
              <ul class="dash-login-resources"><li>${icon('cpu')}${t('resources.cpu')}</li><li>${icon('ram')}${t('resources.ram')}</li><li>${icon('disk')}${t('resources.disk')}</li></ul>
            </section>
            <section class="dash-surface dash-login-access" aria-labelledby="dash-login-title">
              <h2 id="dash-login-title">${t('theme.default.loginAction')}</h2>
              <p>${t('theme.default.loginHelp')}</p>
              <a class="button primary" href="/auth/discord">${icon('discord')}${t('login.discord')}</a>
              <p class="terms-line">${t('login.agree.prefix')} <a href="${escapeHtml(links.terms)}">${t('login.terms')}</a> ${t('login.agree.middle')} <a href="${escapeHtml(links.privacy)}">${t('login.privacy')}</a></p>
            </section>
          </main>
          <div class="toast-host" id="toast-host"></div>
        </div>`;
    }
    function userMenu(user) {
      const language = state.bootstrap.languages.find(item => item.code === state.lang);
      return `
        <div class="sidebar-user-area dash-account">
          <section class="user-dock">
            <button class="dash-user" type="button" data-user-toggle aria-controls="dash-user-menu" aria-expanded="false" aria-label="${t('shell.openAccount')}: ${escapeHtml(user.discord_name)}">
              ${avatar(user)}<span>${escapeHtml(user.discord_name)}</span>${icon('chevron')}
            </button>
            <div id="dash-user-menu" class="dock-actions" ${state.userDockOpen ? '' : 'inert'}>
              <button type="button" data-theme-toggle>${icon(state.theme === 'dark' ? 'sun' : 'moon')}<span>${state.theme === 'dark' ? t('shell.lightTheme') : t('shell.darkTheme')}</span></button>
              <div class="language-control ${state.languageMenuOpen ? 'open' : ''}">
                <button class="language-trigger" type="button" data-language-menu aria-expanded="${state.languageMenuOpen}">${icon('globe')}<span>${escapeHtml(language?.name || state.lang)}</span></button>
                <div class="language-popover" ${state.languageMenuOpen ? '' : 'inert'}>${state.bootstrap.languages.map(item => `<button type="button" data-language-option="${escapeHtml(item.code)}" ${item.code === state.lang ? 'aria-current="true"' : ''}>${escapeHtml(item.name)}</button>`).join('')}</div>
              </div>
              <a class="button" href="/auth/logout">${icon('external')}${t('shell.logout')}</a>
            </div>
          </section>
        </div>`;
    }
    function renderShell(content, showResources) {
      const { user, config } = state.bootstrap;
      return `
        <div class="app-shell dash-shell">
          <a class="skip-link" href="#main-content">${t('shell.skipContent')}</a>
          <aside id="dash-sidebar" class="sidebar dash-sidebar ${state.sidebarOpen ? 'open' : ''}" aria-label="${t('shell.menu')}" tabindex="-1">
            <div class="dash-sidebar-head">${wordmark(config)}<button type="button" class="icon-button dash-mobile-only" data-sidebar-close aria-label="${t('shell.closeMenu')}">${icon('close')}</button></div>
            <nav class="sidebar-nav" aria-label="${t('shell.menu')}">
              ${navItems.map(item => `<a class="nav-button" href="${item.path}" data-nav="${item.path}">${icon(item.icon)}<span>${t(item.labelKey)}</span></a>`).join('')}
              ${usableLink(config.links.panel) ? `<a class="nav-button" href="${escapeHtml(config.links.panel)}" target="_blank" rel="noreferrer">${icon('external')}<span>${t('nav.panel')}</span></a>` : ''}
              ${isAdmin(user) ? `<div class="dash-nav-divider"></div><a class="nav-button" href="/admin" data-nav="/admin">${icon('settings')}<span>${t('nav.admin')}</span></a>` : ''}
            </nav>
          </aside>
          <button class="sidebar-scrim ${state.sidebarOpen ? 'show' : ''}" type="button" tabindex="-1" data-sidebar-close aria-hidden="true"></button>
          <div class="app-content">
            <header class="mobile-topbar dash-topbar">
              <button class="icon-button dash-mobile-only" type="button" data-sidebar-toggle aria-controls="dash-sidebar" aria-expanded="${state.sidebarOpen}" aria-label="${t('shell.menu')}">${icon('menu')}</button>
              <span class="dash-topbar-label">${t('theme.default.workspace')}</span>
              ${userMenu(user)}
            </header>
            <main id="main-content" class="main" tabindex="-1">${showResources ? resourceStrip() : ''}${content}</main>
          </div>
        </div>
        <div class="toast-host" id="toast-host"></div>`;
    }
    function renderDashboard(resources, extra) {
      const { user, config } = state.bootstrap;
      const resource = item => {
        const progress = item.total > 0 ? Math.max(0, Math.min(100, item.used / item.total * 100)) : 0;
        return `<div class="dash-resource"><dt>${item.label}</dt><dd><span>${item.value} ${item.unit}</span><div class="dash-meter" aria-hidden="true"><span style="--resource-fill:${progress}%"></span></div></dd></div>`;
      };
      return `
        <section class="dashboard-page dash-dashboard">
          ${pageHead(t('dashboard.title'), t('theme.default.dashboardDescription'), `<button class="primary" type="button" data-nav="/servers/create">${icon('plus')}${t('dashboard.addServer')}</button>`)}
          <section class="dash-surface dash-usage">
            <div class="panel-title-row"><h2>${t('dashboard.resources')}</h2><a href="/resources" data-nav="/resources">${t('dashboard.expandResources')}</a></div>
            <dl class="dash-resource-grid">${resourceDefinitions(resources).map(resource).join('')}</dl>
          </section>
          ${extra}
          <div class="dash-dashboard-grid">
            <section class="dashboard-panel dash-surface"><div class="panel-title-row"><h2>${t('dashboard.servers')}</h2></div><div data-dashboard-servers>${dashboardServerLoading()}</div></section>
            <section class="dashboard-panel dash-surface"><h2>${t('dashboard.account')}</h2>
              <dl class="info-list"><div><dt>${t('dashboard.accountName')}</dt><dd>${escapeHtml(user.discord_id)}</dd></div><div><dt>${t('dashboard.email')}</dt><dd>${escapeHtml(user.email)}</dd></div><div><dt>${t('dashboard.registeredAt')}</dt><dd>${formatShortDate(user.created_at)}</dd></div><div><dt>${t('dashboard.coins')}</dt><dd>${number(user.coin)}</dd></div></dl>
              <div class="panel-info-actions"><button type="button" data-reset-password="true">${t('dashboard.resetPassword')}</button>${usableLink(config.links.panel) ? `<a class="button" href="${escapeHtml(config.links.panel)}" target="_blank" rel="noreferrer">${t('dashboard.openPanel')}</a>` : ''}</div>
            </section>
          </div>
        </section>`;
    }
    function renderRedeem(logs) {
      return `${pageHead(t('redeem.title'), t('redeem.subtitle'))}
        <section class="panel dash-surface"><form id="redeem-form" class="redeem-box" novalidate>
          <label for="redeem-code">${t('redeem.placeholder')}<input id="redeem-code" name="code" autocomplete="one-time-code" required /></label><button class="primary" type="submit">${t('redeem.submit')}</button>
        </form></section><section class="panel"><h2>${t('logs.title')}</h2>${logList(logs.logs.filter(log => log.operate_type === 'redeem').slice(0, 8))}</section>`;
    }
    function applyConfig(config) {
      const light = state.theme === 'light';
      const style = document.body.style;
      // Stored presets from the original theme should not set the tone of Dash's default theme.
      const background = light ? config.light_hex_color : config.deep_hex_color;
      const panels = light ? config.panel_light_hex_color : config.panel_deep_hex_color;
      const sidebar = light ? config.sidebar_light_hex_color : config.sidebar_deep_hex_color;
      const opacity = ui.clampPercent(config.panel_opacity, 92);
      style.setProperty('--dash-panel-opacity', `${opacity}%`);
      const colors = [
        ['--dash-custom-background', background, ['#f3f7ff', '#20243c', '#eef7f8', '#071316'], '--bg'],
        ['--dash-custom-panel', panels, ['#ffffff', '#2b304d'], '--surface'],
        ['--dash-custom-sidebar', sidebar, ['#fcfbff', '#171b31', '#070d1a'], '--sidebar-bg'],
      ];
      for (const [name, value, defaults, variable] of colors) {
        if (value && !defaults.includes(value.toLowerCase())) style.setProperty(name, `var(${variable})`);
        else style.removeProperty(name);
      }
    }
    function brandAsset(resolved, role) {
      return role === 'favicon' && /^\/assets\/brand\/speedcloud-(?:avatar|favicon)\.svg$/.test(resolved) ? '' : resolved;
    }
    return { renderLogin, renderShell, renderDashboard, renderRedeem, renderPage: (_path, content) => content, applyConfig, brandAsset };
  };
})();
