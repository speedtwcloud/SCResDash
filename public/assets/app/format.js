// @ts-check
// Number, date and greeting formatting.

import { state, escapeHtml } from './core.js';
import { t } from './i18n.js';

export function greeting() {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 11) return t('greeting.morning');
  if (hour >= 11 && hour < 17) return t('greeting.afternoon');
  if (hour >= 17 && hour < 22) return t('greeting.evening');
  return t('greeting.night');
}

export function formatDate(value) {
  if (!value) return '-';
  return new Intl.DateTimeFormat(state.lang, {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value));
}

export function formatShortDate(value) {
  if (!value) return '-';
  return new Intl.DateTimeFormat(state.lang, {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(value));
}

export function number(value) {
  return Number(value || 0).toLocaleString(state.lang);
}

export function formatMib(value) {
  return `${number(value)} MiB`;
}

export function percent(used, total) {
  if (!total) return 0;
  return Math.max(0, Math.min(100, Math.round((used / total) * 100)));
}

function inputDateTimeValue(value) {
  if (!value || value === 'never') return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
}

export function clientRandomCode() {
  const bytes = new Uint8Array(5);
  crypto.getRandomValues(bytes);
  return `SC-${Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('').toUpperCase()}`;
}

export function avatar(user) {
  if (user.avatar_url) return `<img class="avatar" src="${escapeHtml(user.avatar_url)}" alt="${escapeHtml(user.discord_name)}" />`;
  const initial = escapeHtml((user.discord_name || 'U').slice(0, 1).toUpperCase());
  return `<div class="avatar-fallback">${initial}</div>`;
}
