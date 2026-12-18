// A script theme returns only the parts it changes. Omitted views use the basic layout,
// whose CSS is loaded because plugin.json sets "baseStyles": true.
(function registerStarterTheme() {
  'use strict';
  window.SCResDashTheme = function createStarterTheme(ui) {
    const { state, t, escapeHtml } = ui;
    const messages = {
      'zh-TW': { 'starter.greeting': '{name}，歡迎回來。' },
      'en-US': { 'starter.greeting': 'Welcome back, {name}.' },
    };
    // renderPage runs for every route. Return admin content unchanged so the console keeps its layout.
    function renderPage(path, content) {
      if (path.startsWith('/admin')) return content;
      const name = escapeHtml(state.bootstrap.user?.discord_name || '');
      return `<p class="starter-greeting">${t('starter.greeting', { name })}</p>${content}`;
    }
    return { messages, renderPage };
  };
})();
