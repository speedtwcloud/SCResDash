// Reads releases of the configured GitHub repository and downloads their
// assets. Requests only go to GitHub over HTTPS, follow redirects by hand and
// send the optional token to api.github.com alone.
const crypto = require('node:crypto');

const API_BASE = 'https://api.github.com';
const DOWNLOAD_HOSTS = ['api.github.com', 'github.com', 'objects.githubusercontent.com', 'release-assets.githubusercontent.com'];
const REPOSITORY = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})\/[A-Za-z0-9._-]{1,100}$/;
const TAG = /^v((0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5}))$/;
const MAX_JSON_BYTES = 2 * 1024 * 1024;
const MAX_NOTES_CHARS = 20000;
const REDIRECTS = 5;

function fail(code, detail = '', extra = {}) {
  return Object.assign(new Error(detail ? `${code}: ${detail}` : code), { code, ...extra });
}

function createSource({ repository, token = '', fetchImpl = globalThis.fetch, apiBase = API_BASE, allowedHosts = DOWNLOAD_HOSTS, allowHttp = false } = {}) {
  if (!REPOSITORY.test(String(repository))) throw fail('UPDATE_REPOSITORY_INVALID');
  const hosts = new Set(allowedHosts);

  function checkUrl(value) {
    const url = new URL(value);
    if ((url.protocol !== 'https:' && !(allowHttp && url.protocol === 'http:')) || !hosts.has(url.host) || url.username || url.password) {
      throw fail('UPDATE_SOURCE_UNTRUSTED', url.host);
    }
    return url;
  }
  const api = checkUrl(apiBase);

  async function request(target, { accept, maxBytes, timeoutMs, exactBytes = null }) {
    let url = checkUrl(target);
    for (let hop = 0; hop <= REDIRECTS; hop += 1) {
      const headers = { Accept: accept, 'User-Agent': 'SCResDash-Updater', 'X-GitHub-Api-Version': '2022-11-28' };
      if (token && url.host === api.host) headers.Authorization = `Bearer ${token}`;
      let response;
      try {
        response = await fetchImpl(url, { headers, redirect: 'manual', signal: AbortSignal.timeout(timeoutMs) });
      } catch (error) {
        throw fail('UPDATE_SOURCE_UNREACHABLE', error?.cause?.code || error?.name || 'request failed');
      }
      if ([301, 302, 303, 307, 308].includes(response.status)) {
        await response.body?.cancel().catch(() => {});
        const location = response.headers.get('location');
        if (!location) throw fail('UPDATE_SOURCE_UNREACHABLE', 'redirect without location');
        url = checkUrl(new URL(location, url).toString());
        continue;
      }
      if (!response.ok) {
        await response.body?.cancel().catch(() => {});
        const code = response.status === 404 ? 'UPDATE_RELEASE_NOT_FOUND'
          : response.status === 401 || response.status === 403 ? 'UPDATE_SOURCE_FORBIDDEN' : 'UPDATE_SOURCE_UNREACHABLE';
        throw fail(code, `HTTP ${response.status}`, { status: response.status });
      }
      const declared = Number(response.headers.get('content-length'));
      if (Number.isFinite(declared) && declared > maxBytes) throw fail('UPDATE_ARCHIVE_TOO_LARGE');
      const hash = crypto.createHash('sha256');
      const chunks = [];
      let received = 0;
      for await (const chunk of response.body) {
        received += chunk.length;
        if (received > maxBytes) throw fail('UPDATE_ARCHIVE_TOO_LARGE');
        hash.update(chunk);
        chunks.push(Buffer.from(chunk));
      }
      if (exactBytes !== null && received !== exactBytes) throw fail('UPDATE_DOWNLOAD_INCOMPLETE');
      return { body: Buffer.concat(chunks, received), sha256: hash.digest('hex') };
    }
    throw fail('UPDATE_SOURCE_UNREACHABLE', 'too many redirects');
  }

  async function json(pathname) {
    const { body } = await request(new URL(pathname, api).toString(), {
      accept: 'application/vnd.github+json', maxBytes: MAX_JSON_BYTES, timeoutMs: 15000,
    });
    try {
      return JSON.parse(body.toString('utf8'));
    } catch {
      throw fail('UPDATE_SOURCE_UNREACHABLE', 'invalid JSON');
    }
  }

  function releaseUrl(value, tag) {
    const expected = `https://github.com/${repository}/releases/tag/${tag}`;
    return typeof value === 'string' && value.toLowerCase() === expected.toLowerCase() ? value : expected;
  }

  // Drafts, prereleases and tags that are not vX.Y.Z are not offered as updates.
  function normalizeRelease(data) {
    const match = TAG.exec(String(data?.tag_name || ''));
    if (!match || data.draft || data.prerelease) return null;
    const version = match[1];
    const archiveName = `dash-v${version}.tar.gz`;
    const assets = Array.isArray(data.assets) ? data.assets : [];
    const archive = assets.find(asset => asset?.name === archiveName);
    const signature = assets.find(asset => asset?.name === `${archiveName}.sig`);
    const digest = /^sha256:([0-9a-f]{64})$/i.exec(String(archive?.digest || ''));
    const asset = (item) => Number.isSafeInteger(item?.id) && Number.isSafeInteger(item?.size) && item.size > 0
      ? { id: item.id, name: item.name, size: item.size } : null;
    return {
      version,
      tag: match[0],
      name: String(data.name || match[0]).slice(0, 200),
      notes: String(data.body || '').slice(0, MAX_NOTES_CHARS),
      url: releaseUrl(data.html_url, match[0]),
      publishedAt: typeof data.published_at === 'string' ? data.published_at : null,
      archive: asset(archive) && digest ? { ...asset(archive), sha256: digest[1].toLowerCase() } : null,
      signature: asset(signature),
    };
  }

  return {
    repository,
    async latestRelease() {
      return normalizeRelease(await json(`/repos/${repository}/releases/latest`));
    },
    async release(version) {
      return normalizeRelease(await json(`/repos/${repository}/releases/tags/v${version}`));
    },
    async download(asset, maxBytes) {
      if (!asset || asset.size > maxBytes) throw fail('UPDATE_ARCHIVE_TOO_LARGE');
      return request(new URL(`/repos/${repository}/releases/assets/${asset.id}`, api).toString(), {
        accept: 'application/octet-stream', maxBytes, timeoutMs: 10 * 60 * 1000, exactBytes: asset.size,
      });
    },
  };
}

module.exports = { API_BASE, DOWNLOAD_HOSTS, REPOSITORY, createSource };
