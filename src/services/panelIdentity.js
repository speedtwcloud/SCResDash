// Discord IDs are stable identities; usernames and display names must never establish ownership.
// Pterodactyl's own username rule (app/Rules/Username.php).
const PTERODACTYL_USERNAME = /^[a-z0-9]([\w.-]+)[a-z0-9]$/;

function canonical(value) {
  return String(value || '').trim().toLowerCase();
}

// Panel usernames Dash accepts for this user, preferred name first, then the fallback used when
// another panel account already holds it. Empty while the Discord username is still unknown.
function usernameCandidates(user, provider) {
  const name = canonical(user.discord_username);
  if (!name) return [];
  const suffix = String(user.discord_id).slice(-4);
  if (provider === 'pelican') return [name, `${name}-${suffix}`].map((value) => value.slice(0, 255));
  const trimmed = name.replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, '');
  const candidates = [trimmed, trimmed && `${trimmed}-${suffix}`].filter((value) => PTERODACTYL_USERNAME.test(value));
  return candidates.length ? candidates : [String(user.discord_id)];
}

function usernameAccepted(panelUser, user, provider) {
  const candidates = usernameCandidates(user, provider);
  return !candidates.length || candidates.includes(canonical(panelUser?.username));
}

// Usernames to try in order: an acceptable current name is kept, so renames and repeated
// logins never move an account off its fallback name. New accounts without a known Discord
// username use the Discord ID.
function usernameOptions(user, provider, current = null) {
  if (current?.username && usernameAccepted(current, user, provider)) return [String(current.username)];
  const candidates = usernameCandidates(user, provider);
  return candidates.length ? candidates : [String(user.discord_id)];
}

function samePanelIdentity(panelUser, user) {
  if (!panelUser) return false;
  const externalId = String(panelUser.external_id || '');
  if (externalId) return externalId === String(user.discord_id);
  return String(panelUser.username) === String(user.discord_id) ||
    Boolean(canonical(panelUser.email) && canonical(panelUser.email) === canonical(user.email));
}

function isRootAdmin(panelUser) {
  return panelUser?.root_admin === true;
}

function userPayload(user, provider, brandingName, current = {}, username = usernameOptions(user, provider, current)[0]) {
  if (!String(username || '').trim()) throw new Error('Panel username is empty.');
  return {
    email: user.email || current.email,
    username: String(username).trim(),
    external_id: String(user.discord_id),
    ...(provider === 'pelican'
      ? { is_managed_externally: true }
      // Pterodactyl requires name fields; last_name keeps the Discord ID visible in the panel.
      : { first_name: brandingName, last_name: String(user.discord_id) }),
    language: current.language || 'en',
  };
}

function needsUserUpdate(panelUser, user, provider, brandingName) {
  if (isRootAdmin(panelUser)) return false;
  return canonical(panelUser.email) !== canonical(user.email) ||
    !usernameAccepted(panelUser, user, provider) ||
    String(panelUser.external_id || '') !== String(user.discord_id) ||
    (provider === 'pelican'
      ? panelUser.is_managed_externally !== true
      : panelUser.first_name !== brandingName || String(panelUser.last_name || '') !== String(user.discord_id));
}

function rootAdminProfileSuggestions(panelUser, user, provider) {
  if (!isRootAdmin(panelUser) || !samePanelIdentity(panelUser, user)) return null;

  const suggestions = {};
  if (!panelUser.external_id) suggestions.externalId = String(user.discord_id);
  if (!usernameAccepted(panelUser, user, provider)) suggestions.username = usernameCandidates(user, provider)[0];
  return Object.keys(suggestions).length ? suggestions : null;
}

module.exports = {
  canonical, usernameCandidates, usernameAccepted, usernameOptions,
  samePanelIdentity, isRootAdmin, userPayload, needsUserUpdate, rootAdminProfileSuggestions,
};
