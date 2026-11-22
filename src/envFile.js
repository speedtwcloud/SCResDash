function parseEnv(text) {
  const values = Object.create(null);
  for (const rawLine of text.split(/\r?\n/)) {
    const match = rawLine.trim().match(/^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/);
    if (!match) continue;
    const [, key, rawValue] = match;
    if (Object.hasOwn(values, key)) continue;
    const value = rawValue.trim();
    const quoted = (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"));
    values[key] = quoted ? value.slice(1, -1) : value;
  }
  return values;
}

module.exports = { parseEnv };
