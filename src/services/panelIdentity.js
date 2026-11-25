// Discord IDs are stable identities; display names must never establish ownership.
function panelUsername(user, provider) {
  const value = provider === 'pelican' ? user.discord_name : user.discord_id;
  if (!String(value || '').trim()) throw new Error('Panel username is empty.');
  return String(value).trim();
}

function canonical(value) {
  return String(value || '').trim().toLowerCase();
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

function userPayload(user, provider, brandingName, current = {}) {
  return {
    email: user.email || current.email,
    username: panelUsername(user, provider),
    external_id: String(user.discord_id),
    ...(provider === 'pelican'
      ? { is_managed_externally: true }
      : { first_name: brandingName, last_name: user.discord_name || current.last_name }),
    language: current.language || 'en',
  };
}

function needsUserUpdate(panelUser, user, provider, brandingName) {
  if (isRootAdmin(panelUser)) return false;
  return canonical(panelUser.email) !== canonical(user.email) ||
    canonical(panelUser.username) !== canonical(panelUsername(user, provider)) ||
    String(panelUser.external_id || '') !== String(user.discord_id) ||
    (provider === 'pelican'
      ? panelUser.is_managed_externally !== true
      : panelUser.first_name !== brandingName || panelUser.last_name !== user.discord_name);
}

function rootAdminProfileSuggestions(panelUser, user, provider) {
  if (!isRootAdmin(panelUser) || !samePanelIdentity(panelUser, user)) return null;

  const suggestions = {};
  if (!panelUser.external_id) suggestions.externalId = String(user.discord_id);
  const username = provider === 'pelican' && !canonical(user.discord_name) ? '' : panelUsername(user, provider);
  if (username && canonical(panelUser.username) !== canonical(username)) {
    suggestions.username = provider === 'pelican' ? canonical(username) : username;
  }
  return Object.keys(suggestions).length ? suggestions : null;
}

module.exports = { canonical, panelUsername, samePanelIdentity, isRootAdmin, userPayload, needsUserUpdate, rootAdminProfileSuggestions };
