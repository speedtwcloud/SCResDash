// @ts-check
// Builds a theme on top of SpeedCloud, the built-in one, so a theme only returns what it changes.

/** @typedef {Record<string, any>} Theme The functions, hooks and messages a theme factory returns. */

// These hooks drive the menu inside SpeedCloud's own shell, so a theme that draws another shell does not get them.
const NAVIGATION_HOOKS = ['attachNavigation', 'syncNavigation', 'openNavigation', 'closeNavigation',
  'stepNavigation', 'cancelNavigation', 'navigateFromMenu', 'onKeydown'];

/**
 * @param {Theme} base
 * @param {Theme} extension
 * @returns {Theme}
 */
export function extendTheme(base, extension) {
  const theme = { ...base, ...extension };
  if (extension.renderShell) for (const hook of NAVIGATION_HOOKS) theme[hook] = extension[hook];

  theme.messages = { ...base.messages };
  for (const [lang, messages] of Object.entries(extension.messages || {})) {
    theme.messages[lang] = { ...base.messages?.[lang], ...messages };
  }
  for (const hook of ['mount', 'unmount']) {
    theme[hook] = (/** @type {unknown} */ scope) => {
      base[hook]?.(scope);
      extension[hook]?.(scope);
    };
  }
  // A theme that replaces one brand image leaves the others to SpeedCloud by returning undefined.
  theme.brandAsset = (/** @type {unknown[]} */ ...args) => extension.brandAsset?.(...args) ?? base.brandAsset?.(...args);
  return theme;
}
