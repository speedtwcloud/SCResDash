// A theme returns only the parts it changes. Everything it leaves out comes from SpeedCloud,
// the basic layout, so this one keeps every page and swaps the slogans and the mascot.
(function registerStarterTheme() {
  'use strict';
  const mascot = new URL('assets/mascot.svg', document.currentScript.src).pathname;

  // The keys and their original text are in src/themes/speedcloud/theme.js. Keys left out keep that text.
  const messages = {
    'zh-TW': {
      'login.communityLabel': '自己的港口 × 自己的船',
      'login.heroLineOne': '把點子裝上船，',
      'login.heroLineTwo': '今天就出航。',
      'login.heroCopy': '開一台伺服器，找幾個朋友，剩下的路上再說。',
      'club.posterBrand': '{name} / 小船塢',
      'club.sceneWordOne': '出航',
      'club.sceneWordTwo': '日。',
      'community.footer': '每一次出航都算數',
      'login.footerNote': '風起了，走吧。',
      'dashboard.welcomeCopy': '船都停好了，今天要開哪一艘？',
    },
    'en-US': {
      'login.communityLabel': 'YOUR HARBOR × YOUR BOAT',
      'login.heroLineOne': 'Load up an idea.',
      'login.heroLineTwo': 'Set sail today.',
      'login.heroCopy': 'Start a server, bring a few friends, and work out the rest on the way.',
      'club.posterBrand': '{name} / THE BOATHOUSE',
      'club.sceneWordOne': 'SET',
      'club.sceneWordTwo': 'SAIL.',
      'community.footer': 'Every trip counts',
      'login.footerNote': 'The wind is up. Let’s go.',
      'dashboard.welcomeCopy': 'The boats are in. Which one goes out today?',
    },
  };

  window.SCResDashTheme = function createStarterTheme() {
    return {
      messages,
      // Returning undefined for the other images keeps the site's own logo and icon.
      brandAsset: (resolved, role) => role === 'mascot' ? mascot : undefined,
    };
  };
})();
