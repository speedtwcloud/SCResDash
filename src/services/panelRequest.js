class PterodactylError extends Error {
  constructor(message, statusCode, details) {
    super(message);
    this.name = 'PterodactylError';
    this.statusCode = statusCode;
    this.details = details;
  }
}

async function panelRequest(config, method, path, body, query = {}) {
  const { panelUrl, apiKey, provider } = config;
  if (!panelUrl || !apiKey) throw new PterodactylError(`${provider} API is not configured.`, 500);
  // fetch refuses such a header before anything is sent.
  if (/[^\x20-\x7e]/.test(apiKey)) throw new PterodactylError('The panel API key contains characters that no key has.', 401);
  const url = new URL(`/api/application${path}`, panelUrl);
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && value !== '') url.searchParams.set(key, value);
  }
  const response = await fetch(url.toString(), {
    method,
    headers: {
      Authorization: `Bearer ${apiKey}`,
      Accept: provider === 'pelican' ? 'application/json' : 'Application/vnd.pterodactyl.v1+json',
      'Content-Type': 'application/json',
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(15000),
    redirect: 'error',
  });
  const text = await response.text();
  let payload = null;
  if (text) {
    try { payload = JSON.parse(text); } catch { payload = { raw: text }; }
  }
  if (!response.ok) {
    if (body?.password && payload) {
      payload = JSON.parse(JSON.stringify(payload).replaceAll(body.password, '[redacted]'));
    }
    const error = new PterodactylError(
      payload?.errors?.[0]?.detail || payload?.errors?.[0]?.title || payload?.message || `${provider} API returned ${response.status}.`,
      response.status, payload
    );
    if (response.status === 429) error.retryAfter = Math.ceil(Number(response.headers.get('retry-after'))) || 0;
    throw error;
  }
  return payload;
}

module.exports = { panelRequest, PterodactylError };
