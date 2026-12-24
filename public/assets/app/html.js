// @ts-check
// HTML templates that escape what they insert.
//
// html`<p>${text}</p>` escapes every value it inserts, so text from users, the server or the
// panel cannot add markup. Results of html`` and raw() go in as they are, arrays are joined,
// and null, undefined and false insert nothing, so `${ready && html`...`}` works.
//
// The result is a SafeHtml. It becomes its markup wherever a string is expected (innerHTML,
// template literals, +, join), so code that still builds strings can use it unchanged. Keep
// attribute values in quotes; a URL from outside still needs its own check.

/**
 * Markup a helper inserts as it is: an html`` result, or a string from code that does not use html`` yet.
 * @typedef {string | SafeHtml} Markup
 */

/** Markup that is safe to insert as it is. */
export class SafeHtml {
  /** @param {string} markup */
  constructor(markup) {
    this.markup = markup;
  }

  toString() {
    return this.markup;
  }
}

/** Escapes text for use in HTML content or a quoted attribute value. */
export function escapeHtml(/** @type {unknown} */ value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

/**
 * Marks markup as trusted: icons, or HTML from code that does not use html`` yet.
 * Never pass text that came from a user, the server or the panel.
 * @param {unknown} markup
 * @returns {SafeHtml}
 */
export function raw(markup) {
  return markup instanceof SafeHtml ? markup : new SafeHtml(String(markup ?? ''));
}

/** @param {unknown} value @returns {string} */
function insert(value) {
  if (value instanceof SafeHtml) return value.markup;
  if (Array.isArray(value)) return value.map(insert).join('');
  if (value === null || value === undefined || value === false) return '';
  return escapeHtml(value);
}

/**
 * @param {TemplateStringsArray} strings
 * @param {...unknown} values
 * @returns {SafeHtml}
 */
export function html(strings, ...values) {
  let markup = strings[0];
  for (let index = 0; index < values.length; index += 1) markup += insert(values[index]) + strings[index + 1];
  return new SafeHtml(markup);
}
