const http = require('node:http');
const path = require('node:path');
const env = require('./env');
const db = require('./db');
const auth = require('./services/auth');
const discord = require('./services/discord');
const discordCheck = require('./services/discordCheck');
const loginRules = require('./services/loginRules');
const loginSettings = require('./services/loginSettings');
const pterodactyl = require('./services/pterodactyl');
const panelAccounts = require('./services/panelAccounts');
const { rootAdminProfileSuggestions } = require('./services/panelIdentity');
const { handleApi } = require('./api');
const plugins = require('./services/plugins');
const { updater, TRIAL_ENV } = require('./services/update');
const { redirect, send, sendFile, sendJson, serveStatic } = require('./lib/http');
const { version: DASH_VERSION } = require('../package.json');

// Set only when an update starts this release once on a loopback port to check it boots.
const trialNonce = process.env[TRIAL_ENV] || '';
delete process.env[TRIAL_ENV];

const PUBLIC_ROOT = path.resolve(process.cwd(), 'public');
const INDEX_HTML = path.join(PUBLIC_ROOT, 'index.html');
const { contentSecurityPolicy, sendError } = require('./lib/http');

const assets = require('./lib/assets');
const { prepareSiteImages, serveSiteImage } = require('./lib/siteImages');

const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`);

// The page still opens when the database is slow or down; the app then explains the failure.
async function siteBrand() {
  let timer;
  const timeout = new Promise((resolve) => { timer = setTimeout(resolve, 1000); });
  const config = await Promise.race([db.getConfig().catch(() => null), timeout]);
  clearTimeout(timer);
  return { name: config?.name || env.branding.name, ico: config?.ico || '' };
}

async function sendIndex(res, useDefaultTheme) {
  const theme = plugins.publicTheme(useDefaultTheme);
  const site = await siteBrand();
  const files = await plugins.themeAssets(theme);
  // A switched-off stylesheet is not downloaded until the page turns it on, which it does when the theme fails.
  const baseStyle = theme.baseStyles === false ? 'data-theme-base disabled' : 'data-theme-base';
  const styles = files.styles.map(({ base, url }) => `<link rel="stylesheet" ${base ? baseStyle : 'data-theme-asset'} href="${url}" />`);
  const scripts = files.scripts.map(({ base, url }) => `<script ${base ? '' : 'data-theme-entry '}src="${url}" defer></script>`);
  if (theme.credit) {
    const url = theme.credit.url ? ` data-url="${escapeHtml(theme.credit.url)}"` : '';
    styles.push(`<meta name="dash-credit" data-theme-asset content="${escapeHtml(theme.credit.text)}"${url} />`);
  }
  const name = escapeHtml(site.name);
  const customIcon = !/^(?:\/assets\/brand\/speedcloud-(?:avatar|favicon)\.svg)?$/.test(site.ico);
  const brand = `<title>${name}</title>\n    <link rel="icon" href="${escapeHtml(site.ico || '/assets/brand/speedcloud-avatar.svg')}" />`;
  const loading = `<img class="boot-mark" src="${escapeHtml(customIcon ? site.ico : '/assets/brand/speedcloud-mark.svg')}" alt="" /><strong class="boot-name">${name}</strong>`;
  const modules = await assets.appModules();
  const motion = await assets.motionAssets();
  const html = (await assets.indexTemplate(INDEX_HTML))
    .replace('<!-- dash-motion-assets -->', motion)
    .replace('<!-- dash-app-modules -->', modules.html)
    .replace('<!-- dash-color-mode -->', assets.colorMode.html)
    .replace('<!-- dash-theme-brand -->', () => brand)
    .replace('<!-- dash-theme-styles -->', () => styles.join('\n    '))
    .replace('<!-- dash-theme-script -->', scripts.join('\n    '))
    .replace('<!-- dash-theme-loading -->', () => loading)
    .replace('data-site-theme="default"', `data-site-theme="${theme.id}"`);
  send(res, 200, await assets.withAssetVersions(html), {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
    'Content-Security-Policy': contentSecurityPolicy({ scriptHashes: [modules.scriptHash, assets.colorMode.scriptHash] }),
  });
}

function loginUrl(params = {}) {
  const search = new URLSearchParams(params);
  return `/auth/login${search.toString() ? `?${search}` : ''}`;
}

function redirectAuthError(res, code, params = {}) {
  redirect(res, loginUrl({ auth_error: code, ...params }));
}

function devProfile() {
  return {
    discord_id: '000000000000000001',
    discord_name: 'Demo User',
    discord_username: 'demo.user',
    email: 'demo@example.com',
    avatar_url: '',
  };
}

async function completeLogin(profile, rules, member, session, res, options = {}) {
  const known = await db.getUser(profile.discord_id);
  const decision = loginRules.decide(rules, { member, banned: Boolean(known && db.isBanActive(known)) });
  let user = await db.upsertUserFromDiscord(profile, decision.flags);
  let reviewPanelProfile = false;

  const refuse = async (reason) => {
    await auth.clearSessionUser(session);
    redirectAuthError(res, reason, reason === 'banned'
      ? { reason: user.ban_reason || '未提供', expiry: user.ban_expiry || 'never' }
      : {});
  };
  if (!decision.allowed) return refuse(decision.reason);

  if (pterodactyl.isConfigured() && !options.skipPanelSync) {
    try {
      const panelUser = await panelAccounts.ensurePanelUser(user);
      reviewPanelProfile = Boolean(rootAdminProfileSuggestions(panelUser, user, env.panelProvider));
    } catch (error) {
      console.error('Panel user sync failed:', error);
      return refuse('panel_sync_failed');
    }
    // The panel can take a while. An administrator may have banned the member in the meantime.
    user = await db.getUser(user.discord_id);
    if (db.isBanActive(user)) return refuse('banned');
  }

  await auth.loginSession(session, user.discord_id, res);
  await db.logUserAction(user.discord_id, 'login', '登入 Dash');
  redirect(res, reviewPanelProfile ? '/dashboard?review-panel-profile=1' : '/dashboard');
}

// A check that was asked for but cannot run refuses everyone, administrators included.
function refuseBlockedRules(rules, res) {
  if (!rules.blocked) return false;
  loginSettings.logBlocked(rules);
  redirectAuthError(res, 'login_rules_invalid');
  return true;
}

async function handleAuthStart(req, res) {
  const session = await auth.getOrCreateSession(req, res);
  const current = session.discord_id ? await db.getUser(session.discord_id) : null;
  if (current && !db.isBanActive(current)) {
    redirect(res, '/dashboard');
    return;
  }

  const rules = await loginSettings.current();
  if (refuseBlockedRules(rules, res)) return;

  if (!discord.isConfigured()) {
    // The shared demo account is for trying Dash out on this computer, never for a public address.
    if (!env.allowDevLogin || env.isProduction || !isLocalAppUrl()) {
      redirectAuthError(res, 'oauth_not_configured');
      return;
    }
    // Development sign-in never asks Discord, so no membership rule applies to it.
    await completeLogin(devProfile(), loginRules.resolveRules(), null, session, res, { skipPanelSync: true });
    return;
  }

  const state = auth.randomToken(24);
  await auth.setOAuthState(session, state);
  redirect(res, discord.authorizationUrl(state, rules));
}

async function handleAuthCallback(req, res, url) {
  const session = await auth.getOrCreateSession(req, res);
  const oauthError = url.searchParams.get('error') || '';
  if (oauthError) {
    redirectAuthError(res, oauthError === 'access_denied' ? 'oauth_denied' : 'discord_oauth_failed');
    return;
  }

  const state = url.searchParams.get('state') || '';
  const code = url.searchParams.get('code') || '';
  if (!code || !state || state !== session.oauth_state) {
    redirectAuthError(res, 'oauth_state');
    return;
  }

  // The rules may have changed since this sign-in started.
  const rules = await loginSettings.current();
  if (refuseBlockedRules(rules, res)) return;

  let token;
  try {
    token = await discord.exchangeCode(code);
  } catch (error) {
    console.error('Discord OAuth token exchange failed:', error);
    redirectAuthError(res, 'discord_oauth_failed');
    return;
  }

  let profile;
  try {
    profile = await discord.fetchCurrentUser(token.access_token);
  } catch (error) {
    console.error('Discord user fetch failed:', error);
    redirectAuthError(res, 'discord_oauth_failed');
    return;
  }

  let member = null;
  if (rules.requireGuild) {
    try {
      member = await discord.fetchGuildMember(profile.discord_id);
    } catch (error) {
      console.error('Discord guild member check failed:', error);
      redirectAuthError(res, 'discord_check_failed');
      return;
    }
  }

  if (rules.autoJoin && !member) {
    try {
      await discord.addGuildMember(profile.discord_id, token.access_token);
      member = await discord.fetchGuildMember(profile.discord_id);
    } catch (error) {
      console.error('Discord guild auto-join failed:', error);
      redirectAuthError(res, 'discord_join_failed');
      return;
    }
  }

  await completeLogin(profile, rules, member, session, res);
}

// Only a page of this site can send the CSRF header, so another site cannot sign anyone out.
// A request whose session is already gone leaves the cookies alone: a cross-site POST arrives
// without the session cookie and looks the same.
async function handleLogout(req, res) {
  const session = await auth.getSession(req);
  if (session) {
    if (!auth.verifyCsrf(req, res, session)) return;
    await auth.destroySession(req, res);
  }
  sendJson(res, 200, { ok: true });
}

async function router(req, res) {
  const url = new URL(req.url, env.appUrl);
  const maintenance = updater().maintenance;
  if (maintenance.active && !maintenance.allows(req, url)) {
    maintenance.respond(req, res, url);
    return;
  }
  if (!maintenance.allows(req, url)) maintenance.track(res);

  try {
    if (url.pathname.startsWith('/api/')) {
      await handleApi(req, res, url);
      return;
    }

    if (req.method === 'GET' && url.pathname === '/auth/discord') {
      await handleAuthStart(req, res);
      return;
    }

    if (req.method === 'GET' && url.pathname === '/auth/discord/callback') {
      await handleAuthCallback(req, res, url);
      return;
    }

    if (url.pathname === '/auth/logout' && req.method === 'POST') {
      await handleLogout(req, res);
      return;
    }

    if (url.pathname === '/auth/logout' && req.method === 'GET') {
      // Old bookmarks land on a page that shows whether they are still signed in.
      redirect(res, '/dashboard');
      return;
    }

    if (req.method !== 'GET' && req.method !== 'HEAD') {
      sendJson(res, 405, { error: 'METHOD_NOT_ALLOWED' });
      return;
    }

    if (url.pathname.startsWith('/_dash-theme/')) return await plugins.serveAsset(res, url.pathname, req);
    if (url.pathname.startsWith('/_dash-language/')) return plugins.serveLanguage(res, url.pathname);
    if (await serveSiteImage(req, res, url.pathname)) return;
    if (url.pathname === '/index.html') return await sendIndex(res, url.searchParams.get('theme') === 'default');

    const motionFile = assets.motionFile(url.pathname);
    if (motionFile && await assets.assetVersion(url.pathname)) {
      await sendFile(req, res, motionFile, { cacheControl: await assets.cacheControl(url.pathname, url.searchParams.get('v')) });
      return;
    }

    const servedStatic = await serveStatic(req, res, PUBLIC_ROOT, url.pathname, {
      cacheControl: (urlPath) => assets.cacheControl(urlPath, url.searchParams.get('v')),
    });
    if (servedStatic) return;

    if (url.pathname === '/') {
      redirect(res, '/dashboard');
      return;
    }

    await sendIndex(res, url.searchParams.get('theme') === 'default');
  } catch (error) {
    sendError(res, error);
  }
}

function isLocalAppUrl() {
  try {
    return ['localhost', '127.0.0.1', '[::1]'].includes(new URL(env.appUrl).hostname.toLowerCase());
  } catch {
    return false;
  }
}

function panelCheckFailure(error) {
  if (Number.isInteger(error?.statusCode)) return `HTTP ${error.statusCode}`;
  if (error?.name === 'TimeoutError' || error?.cause?.name === 'TimeoutError') return 'timeout';
  const code = error?.cause?.code;
  if (typeof code === 'string' && /^[A-Z][A-Z0-9_]+$/.test(code)) return code;
  return 'request failed';
}

const server = http.createServer(router);

// Opens the database, then listens. A database that cannot be opened stops the process.
async function start() {
  if (!URL.canParse('/', env.appUrl)) throw new Error(`APP_URL must be a full web address such as https://dash.example.com, not "${env.appUrl}".`);
  await db.init();
  if (trialNonce) {
    // An update is checking that this release starts. Answer the updating process and stay off the public port.
    const stop = () => server.close(() => {
      db.close().catch(() => {}).finally(() => process.exit(0));
    });
    process.once('SIGTERM', stop);
    process.once('disconnect', stop);
    server.listen(0, '127.0.0.1', () => {
      process.send?.({ type: 'scresdash:trial-ready', nonce: trialNonce, version: DASH_VERSION, port: server.address().port });
    });
    return;
  }
  const host = env.listenHost.includes(':') ? `[${env.listenHost}]` : env.listenHost;
  const address = host ? `${host}:` : 'port ';
  server.once('error', (error) => {
    const reason = { EADDRINUSE: 'another program already uses it', EADDRNOTAVAIL: 'this computer does not have that address (LISTEN_HOST)' }[error.code];
    console.error(`[Dash] HTTP: cannot listen on ${address}${env.port}: ${reason || error.message}`);
    process.exit(1);
  });
  server.listen({ port: env.port, ...(env.listenHost ? { host: env.listenHost } : {}) }, async () => {
    prepareSiteImages();
    const provider = env.panelProvider === 'pelican' ? 'Pelican' : 'Pterodactyl';
    const name = String((await db.getConfig())?.name || env.branding.name).replace(/[\x00-\x1f\x7f]/g, ' ').trim() || 'Dash';
    console.log(`[Dash] Service: ${name} (${provider} panel)`);
    console.log(`[Dash] HTTP: listening on ${address}${server.address().port} (NODE_ENV=${env.nodeEnv})`);
    console.log(`[Dash] APP_URL: ${env.appUrl} (configured; external access not checked)`);
    console.log(`[Dash] ${env.database.driver === 'mysql' ? 'MySQL' : 'SQLite'}: connected`);
    if (!env.isProduction && !isLocalAppUrl()) {
      console.warn('[Dash] WARNING: APP_URL is not local while NODE_ENV is not production; set NODE_ENV=production before deployment.');
    }
    if (discord.isConfigured()) {
      console.log('[Dash] Discord OAuth: configured (sign-in not checked)');
    } else if (env.isProduction || !env.allowDevLogin || !isLocalAppUrl()) {
      console.warn('[Dash] WARNING: Discord OAuth is not configured; sign-in is unavailable.');
    } else {
      console.warn('[Dash] WARNING: Discord OAuth is not configured; development login is enabled.');
    }
    const rules = await loginSettings.current();
    await loginSettings.logRules(rules);
    if (rules.requireGuild && !rules.blocked) {
      console.log('[Dash] Discord: checking the sign-in setup...');
      void discordCheck.check(rules).then(discordCheck.logResult).catch(() => {
        console.warn('[Dash] WARNING: The Discord sign-in setup could not be checked.');
      });
    }
    if (pterodactyl.isConfigured()) {
      console.log(`[Dash] Panel: checking ${provider} Application API...`);
      void pterodactyl.testConnection().then(() => {
        console.log(`[Dash] Panel: ${provider} Application API reachable`);
      }).catch((error) => {
        console.warn(`[Dash] WARNING: ${provider} Application API check failed (${panelCheckFailure(error)}); panel features may fail.`);
      });
    } else {
      console.warn(`[Dash] WARNING: Panel mock mode (${provider} URL or API key is missing).`);
    }
    try {
      const update = updater().finalizeBoot();
      if (update?.state === 'succeeded') console.log(`[Dash] Update: now running v${DASH_VERSION} (from v${update.from})`);
      else if (update?.state === 'interrupted') console.warn('[Dash] WARNING: The last update was interrupted. Check Admin Console -> Settings -> System update.');
    } catch (error) {
      console.warn('[Dash] WARNING: Could not read the update status:', error.message);
    }
  });
}

start().catch((error) => {
  console.error(error);
  process.exit(1);
});
