// Colour mode, site colours, brand images and links from the dashboard settings.

import { root, state, icon, escapeHtml } from './core.js';
import { t } from './i18n.js';
import { theme } from './theme.js';

export function applyTheme() {
  document.body.dataset.theme = state.theme;
  if (state.bootstrap) applyDashboardConfig(state.bootstrap.config);
}

let themeReveal = null;

// Shows a colour mode change as a soft circle that grows from the pressed button until it covers the page.
// The browser keeps a picture of the old page underneath, so background, panels, text and logos change together.
// `update` makes the change. Browsers without view transitions, and reduced motion, only run that.
export function revealTheme(button, update) {
  if (!document.startViewTransition || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    update();
    return;
  }
  const page = document.documentElement;
  const bounds = button.getBoundingClientRect();
  const x = bounds.left + bounds.width / 2;
  const y = bounds.top + bounds.height / 2;
  const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  page.style.setProperty('--theme-reveal-x', `${x}px`);
  page.style.setProperty('--theme-reveal-y', `${y}px`);
  page.style.setProperty('--theme-reveal-radius', `${Math.ceil(radius)}px`);
  page.classList.add('theme-reveal');
  const transition = document.startViewTransition(async () => {
    update();
    await brandImagesLoaded();
  });
  themeReveal = transition;
  const endEarly = (event) => {
    if (event.target !== page) return;
    event.preventDefault(); // Keeps the focus where it is, so an open menu does not close.
    transition.skipTransition();
    document.addEventListener('click', passClick, { capture: true, once: true });
  };
  document.addEventListener('mousedown', endEarly, true);
  const finish = () => {
    document.removeEventListener('mousedown', endEarly, true);
    if (themeReveal !== transition) return;
    themeReveal = null;
    page.classList.remove('theme-reveal');
  };
  // Rejects when the animation is cut short, for example because the page is hidden; the new mode still applies.
  transition.ready.catch(() => {});
  transition.finished.then(finish, finish);
}

// During the animation the browser shows pictures of the page, so a press lands on <html> instead of a control.
// The press ends the animation, and its click goes on to what is really there.
function passClick(event) {
  if (event.target !== document.documentElement) return;
  event.stopImmediatePropagation();
  document.elementFromPoint(event.clientX, event.clientY)?.dispatchEvent(new MouseEvent('click', event));
}

// A logo or a theme may have another image for each colour mode. The old page stays visible while they load,
// but not for long.
async function brandImagesLoaded() {
  const loading = [...root.querySelectorAll('img[data-brand-role]')].filter((img) => !img.complete);
  if (!loading.length) return;
  await Promise.race([
    Promise.all(loading.map(async (img) => {
      // A logo without a dark version fails once and then loads the chosen image.
      while (!img.complete) {
        await new Promise((resolve) => {
          img.addEventListener('load', resolve, { once: true });
          img.addEventListener('error', resolve, { once: true });
        });
      }
    })),
    new Promise((resolve) => setTimeout(resolve, 300)),
  ]);
}

export function isHexColor(value) {
  return /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(String(value || '').trim());
}

export function clampPercent(value, fallback = 92) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(Math.max(Math.trunc(parsed), 0), 100);
}

function rgbaColor(rgb, alpha) {
  return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha})`;
}

function hexToRgb(value) {
  const hex = String(value || '').trim();
  if (!isHexColor(hex)) return null;
  const raw = hex.slice(1);
  const normalized = raw.length === 3 ? raw.split('').map((part) => part + part).join('') : raw;
  return [0, 2, 4].map((index) => Number.parseInt(normalized.slice(index, index + 2), 16));
}

function mixRgb(rgb, target, amount) {
  return rgb.map((channel, index) => Math.round(channel * (1 - amount) + target[index] * amount));
}

function cacheSafeAssetUrl(value) {
  const url = String(value || '').trim();
  if (!url) return '';
  if (/^(data:|blob:)/i.test(url)) return url;
  const separator = url.includes('?') ? '&' : '?';
  return `${url}${separator}v=${encodeURIComponent(state.bootstrap?.config?.updated_at || Date.now())}`;
}

function setFavicon(url) {
  if (!url) return;
  let link = document.querySelector('link[rel~="icon"]');
  if (!link) {
    link = document.createElement('link');
    link.rel = 'icon';
    document.head.appendChild(link);
  }
  link.href = cacheSafeAssetUrl(url);
  link.removeAttribute('type');
}

function brandSurface(surface = 'page') {
  const variable = { page: '--bg', panel: '--surface', sidebar: '--sidebar-bg' }[surface] || '--bg';
  const style = getComputedStyle(document.body);
  const background = style.getPropertyValue('--bg').trim() || (state.theme === 'light' ? '#f8fbff' : '#101d37');
  return window.SpeedCloudBrand.composite(style.getPropertyValue(variable).trim() || background, background);
}

function brandAssetUrl(value, role = 'icon', surface = 'page') {
  const resolved = window.SpeedCloudBrand.resolve(value, role, brandSurface(surface));
  return theme?.brandAsset?.(resolved, role, value) ?? resolved;
}

export function brandImage(value, role, surface, className, alt = '') {
  return `<img class="${className}" data-brand-source="${escapeHtml(value || '')}" data-brand-role="${role}" data-brand-surface="${surface}" src="${escapeHtml(cacheSafeAssetUrl(brandAssetUrl(value, role, surface)))}" alt="${escapeHtml(alt)}" />`;
}

const lockupTone = (surface) => window.SpeedCloudBrand.isLight(brandSurface(surface)) ? 'light' : 'dark';

// The site's logo: the image chosen in the dashboard settings, or the site icon and name when none is set.
export function brandLockup(value, surface, className, config) {
  const name = config.name || 'SCResDash';
  if (!window.SpeedCloudBrand.usesSiteName(value)) return brandImage(value, 'lockup', surface, className, name);
  const mark = brandImage(config.ico, window.SpeedCloudBrand.markRole(config.ico), surface, 'site-lockup-mark');
  return `<span class="${className} site-lockup" data-brand-lockup="${surface}" data-brand-tone="${lockupTone(surface)}">${mark}<span class="site-lockup-name">${escapeHtml(name)}</span></span>`;
}

export function refreshBrandImages() {
  root.querySelectorAll('[data-brand-lockup]').forEach((lockup) => {
    lockup.dataset.brandTone = lockupTone(lockup.dataset.brandLockup);
  });
  root.querySelectorAll('img[data-brand-role]').forEach((img) => {
    const url = cacheSafeAssetUrl(brandAssetUrl(img.dataset.brandSource, img.dataset.brandRole, img.dataset.brandSurface));
    if (img.getAttribute('src') !== url) img.src = url;
  });
}

// A logo may have no dark version. The image the site chose is shown then.
root.addEventListener('error', ({ target }) => {
  if (!(target instanceof HTMLImageElement) || target.dataset.brandRole !== 'lockup') return;
  const chosen = cacheSafeAssetUrl(target.dataset.brandSource);
  if (chosen && target.getAttribute('src') !== chosen) target.src = chosen;
}, true);

export function communityLink(className = 'button ghost') {
  const url = state.bootstrap?.config?.links?.discord;
  if (!url || url === '#') return '';
  return `<a class="${className}" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${icon('discord')} ${t('community.join')} ${icon('external')}</a>`;
}

export function applyDashboardConfig(config = {}) {
  if (!document.body || !config) return;
  document.title = config.name || 'SCResDash';
  setFavicon(brandAssetUrl(config.ico, 'favicon'));

  const lightColor = isHexColor(config.light_hex_color) ? config.light_hex_color.trim() : '';
  const darkColor = isHexColor(config.deep_hex_color) ? config.deep_hex_color.trim() : '';
  const activeBase = state.theme === 'light' ? lightColor : darkColor;
  if (activeBase) {
    document.body.style.setProperty('--bg', activeBase);
    document.body.style.setProperty(
      '--bg-2',
      state.theme === 'light'
        ? `color-mix(in srgb, ${activeBase} 76%, #dbeafe)`
        : `color-mix(in srgb, ${activeBase} 78%, #10284a)`
    );
  } else {
    document.body.style.removeProperty('--bg');
    document.body.style.removeProperty('--bg-2');
  }

  const panelAlpha = clampPercent(config.panel_opacity, 92) / 100;
  const menuAlpha = clampPercent(config.menu_opacity, 98) / 100;
  const palette =
    state.theme === 'light'
      ? {
          surface: [255, 255, 255],
          surfaceSolid: [255, 255, 255],
          surface2: [237, 243, 251],
          surface3: [220, 232, 247],
          sidebar: [10, 16, 32],
          sidebar2: [5, 10, 20],
          panelMix: [237, 243, 251],
          sidebarMix: [237, 233, 252],
        }
      : {
          surface: [12, 22, 40],
          surfaceSolid: [12, 22, 40],
          surface2: [18, 34, 61],
          surface3: [26, 45, 79],
          sidebar: [7, 13, 26],
          sidebar2: [5, 10, 20],
          panelMix: [64, 67, 102],
          sidebarMix: [40, 42, 72],
        };
  const panelColor =
    hexToRgb(state.theme === 'light' ? config.panel_light_hex_color : config.panel_deep_hex_color) || palette.surface;
  const sidebarColor =
    hexToRgb(state.theme === 'light' ? config.sidebar_light_hex_color : config.sidebar_deep_hex_color) || palette.sidebar;
  const userDockColor =
    hexToRgb(state.theme === 'light' ? config.user_dock_light_hex_color : config.user_dock_deep_hex_color) || [12, 36, 54];
  const userDockText =
    hexToRgb(state.theme === 'light' ? config.user_dock_light_text_hex_color : config.user_dock_deep_text_hex_color) ||
    [244, 248, 255];
  const backgroundBlurPercent = clampPercent(config.background_blur, 58);
  const panelBlur = Math.round(backgroundBlurPercent * 0.16);
  const backgroundBlur = Math.round(backgroundBlurPercent * 0.42);
  document.body.style.setProperty('--surface', rgbaColor(panelColor, panelAlpha));
  // Fields and the blocks inside a panel stay readable however transparent the site makes its panels.
  document.body.style.setProperty('--surface-solid', rgbaColor(panelColor, Math.min(Math.max(panelAlpha + 0.04, 0.9), 1)));
  document.body.style.setProperty('--surface-2', rgbaColor(mixRgb(panelColor, palette.panelMix, 0.28), panelAlpha));
  document.body.style.setProperty('--menu-bg', rgbaColor(mixRgb(panelColor, palette.panelMix, 0.08), menuAlpha));
  document.body.style.setProperty('--menu-bg-2', rgbaColor(mixRgb(panelColor, palette.panelMix, 0.24), Math.min(menuAlpha + 0.02, 1)));
  document.body.style.setProperty('--sidebar-bg', rgbaColor(sidebarColor, Math.min(panelAlpha + 0.02, 1)));
  document.body.style.setProperty('--sidebar-bg-2', rgbaColor(mixRgb(sidebarColor, palette.sidebarMix, 0.42), Math.min(panelAlpha + 0.05, 1)));
  const lightSidebar = window.SpeedCloudBrand.isLight(brandSurface('sidebar'));
  document.body.style.setProperty('--sidebar-text', lightSidebar ? '#132544' : '#f8fbff');
  document.body.style.setProperty('--sidebar-muted', lightSidebar ? '#51637d' : '#a8b8d0');
  document.body.style.setProperty('--user-dock-bg', rgbaColor(userDockColor, Math.min(panelAlpha + 0.08, 1)));
  const dockMix = state.theme === 'light' ? [248, 247, 255] : [31, 33, 58];
  document.body.style.setProperty('--user-dock-bg-2', rgbaColor(mixRgb(userDockColor, dockMix, 0.24), Math.min(panelAlpha + 0.1, 1)));
  document.body.style.setProperty('--user-dock-control-bg', rgbaColor(mixRgb(userDockColor, dockMix, 0.16), Math.min(panelAlpha + 0.02, 1)));
  document.body.style.setProperty('--user-dock-popover-bg', rgbaColor(mixRgb(userDockColor, dockMix, 0.42), menuAlpha));
  document.body.style.setProperty('--user-dock-text', rgbaColor(userDockText, 1));
  document.body.style.setProperty('--user-dock-muted', rgbaColor(mixRgb(userDockText, userDockColor, 0.34), 1));
  document.body.style.setProperty('--user-dock-line', rgbaColor(mixRgb(userDockText, [104, 165, 255], 0.36), 0.38));
  document.body.style.setProperty('--panel-blur', `${panelBlur}px`);
  document.body.style.setProperty('--sidebar-blur', `${Math.min(panelBlur + 4, 28)}px`);
  document.body.style.setProperty('--dashboard-background-blur', `${backgroundBlur}px`);

  const background = String(config.background || '').trim();
  if (background) {
    const overlay =
      state.theme === 'light'
        ? ['rgba(239, 245, 251, 0.76)', 'rgba(239, 245, 251, 0.88)']
        : ['rgba(7, 17, 38, 0.72)', 'rgba(7, 17, 38, 0.82)'];
    document.body.style.setProperty('--dashboard-background-overlay', `linear-gradient(${overlay[0]}, ${overlay[1]})`);
    document.body.style.setProperty('--dashboard-background-image', `url(${JSON.stringify(background)})`);
    document.body.style.setProperty('--dashboard-background-opacity', '1');
  } else {
    document.body.style.removeProperty('--dashboard-background-overlay');
    document.body.style.removeProperty('--dashboard-background-image');
    document.body.style.removeProperty('--dashboard-background-opacity');
  }
  theme.applyConfig?.(config);
  refreshBrandImages();
}
