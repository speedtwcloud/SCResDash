(function (global) {
  'use strict';

  const base = '/assets/brand/';
  function parseColor(color) {
    const value = String(color || '').trim();
    if (value.toLowerCase() === 'transparent') return { channels: [0, 0, 0], alpha: 0 };
    const hex = value.match(/^#([a-f\d]{3}|[a-f\d]{4}|[a-f\d]{6}|[a-f\d]{8})$/i);
    if (hex) {
      const raw = hex[1];
      const expanded = raw.length <= 4 ? raw.split('').map((channel) => channel + channel).join('') : raw;
      return {
        channels: [0, 2, 4].map((offset) => Number.parseInt(expanded.slice(offset, offset + 2), 16) / 255),
        alpha: expanded.length === 8 ? Number.parseInt(expanded.slice(6, 8), 16) / 255 : 1,
      };
    }
    const rgb = value.match(/^rgba?\((.*)\)$/i);
    if (!rgb) return null;
    const parts = rgb[1].trim().split(/[\s,/]+/);
    if (![3, 4].includes(parts.length) || parts.some((channel) => !/^[+-]?(?:\d*\.)?\d+%?$/.test(channel))) return null;
    const normalized = (channel, scale) => Math.min(1, Math.max(0, Number.parseFloat(channel) / (channel.endsWith('%') ? 100 : scale)));
    return {
      channels: parts.slice(0, 3).map((channel) => normalized(channel, 255)),
      alpha: parts.length === 4 ? normalized(parts[3], 1) : 1,
    };
  }

  function composite(foreground, background) {
    const fallback = [16 / 255, 29 / 255, 55 / 255];
    const back = parseColor(background);
    const baseColor = back ? back.channels.map((channel, index) => channel * back.alpha + fallback[index] * (1 - back.alpha)) : fallback;
    const front = parseColor(foreground);
    const result = front ? front.channels.map((channel, index) => channel * front.alpha + baseColor[index] * (1 - front.alpha)) : baseColor;
    return `rgb(${result.map((channel) => Math.round(channel * 255)).join(', ')})`;
  }

  // Pass the rendered surface's opaque RGB color. Unknown colors count as dark.
  function isLight(color) {
    const parsed = parseColor(color);
    if (!parsed) return false;
    const { channels } = parsed;
    const linear = channels.map((channel) => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
    const luminance = linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722;
    return luminance > 0.179;
  }

  // Dash ships no logo with a name on it. Until the site chooses one, its icon and name are shown.
  // The old bundled wordmark no longer ships; a database that was not updated may still name it.
  function usesSiteName(value) {
    const url = value == null ? '' : String(value).trim();
    return url === '' || url === `${base}speedcloud-header-light.svg`;
  }

  // The bundled icon has a tile behind the cloud; next to a name the bare cloud reads better.
  function markRole(icon) {
    return /^(?:\/assets\/brand\/speedcloud-(?:avatar|favicon)\.svg)?$/.test(String(icon || '').trim()) ? 'mark' : 'icon';
  }

  // The image a role shows: the site's own choice, or the default cloud icon. A logo the site saved as
  // /images/<name>-light.* is swapped for <name>-dark.* on a dark surface.
  function resolve(value, role, surfaceColor) {
    const url = value == null ? '' : String(value);
    if (role === 'mark' || (role === 'lockup' && usesSiteName(url))) return `${base}speedcloud-mark.svg`;
    if (role === 'lockup' && surfaceColor && !isLight(surfaceColor)) return url.replace(/^(\/images\/.+)-light(\.\w+)$/i, '$1-dark$2');
    if (url.trim() !== '') return url;
    if (role === 'icon' || role === 'favicon') return `${base}speedcloud-avatar.svg`;
    if (role === 'mascot') return `${base}speedcloud-logo.svg`;
    return url;
  }

  global.SpeedCloudBrand = Object.freeze({ resolve, isLight, composite, usesSiteName, markRole });
})(window);
