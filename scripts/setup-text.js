// What the setup commands say, and to whom. The English text is the key, so a script stays readable
// and a missing translation shows English instead of a code.

const chinese = {
  // setup.js
  'Every part is saved when it is finished. Press Ctrl+C to stop, and run the same command to continue.': '每完成一段就會存檔。可按 Ctrl+C 離開，之後執行同一個指令會接著做。',
  Website: '網站',
  'Discord sign-in': 'Discord 登入',
  Database: '資料庫',
  'Hosting panel': '託管面板',
  'Going live': '上線',
  'Already set: {value}': '已設定：{value}',
  'Already set.': '已設定。',
  'Saved.': '已儲存。',
  'Saved. Production mode is on and a session key was generated.': '已儲存。已啟用正式模式並產生登入金鑰。',
  'Public address of the site, for example https://dash.example.com': '網站的公開網址，例如 https://dash.example.com',
  'Use an https:// address. Discord sign-in does not work without HTTPS.': '請輸入 https:// 開頭的網址。沒有 HTTPS 時無法用 Discord 登入。',
  'Port {port} is already in use. If that is Dash itself, stop it first. Otherwise choose another port.': '連接埠 {port} 已被占用。如果占用的就是 Dash，請先停止它；否則請換一個連接埠。',
  'The system does not let Dash use port {port}. Choose one from 1024 to 65535.': '系統不允許 Dash 使用連接埠 {port}，請改用 1024 到 65535 的連接埠。',
  'Port for Dash': 'Dash 使用的連接埠',
  '1. Create an application at https://discord.com/developers/applications\n2. Under OAuth2, add this address to Redirects and save:\n   {url}\n3. Copy the Client ID and Client Secret from the same page.':
    '1. 到 https://discord.com/developers/applications 建立 Application\n2. 在 OAuth2 頁的 Redirects 加入這個網址並儲存：\n   {url}\n3. 從同一頁複製 Client ID 和 Client Secret',
  'Who may sign in?': '誰可以登入？',
  'Everyone, and Dash adds them to your Discord server (needs a bot)': '所有人，登入時自動加入你的 Discord 社群（需要 Bot）',
  'Only people who are already in your Discord server (needs a bot)': '只限已經在你的 Discord 社群裡的人（需要 Bot）',
  'Any Discord account, without a server. One person can use several accounts to claim resources again': '任何 Discord 帳號，不檢查社群。同一個人可能用多個帳號重複領取資源',
  '1. Open this address and invite the bot to your server:\n   {url}\n2. On the Bot page of the same application, choose Reset Token and copy the token.':
    '1. 開啟這個網址，把 Bot 邀請到你的社群：\n   {url}\n2. 到同一個 Application 的 Bot 頁，按 Reset Token 並複製 Token',
  'Discord does not accept this bot token. Reset it on the Bot page and copy the new one.': 'Discord 不接受這個 Bot Token。請到 Bot 頁重設並複製新的 Token。',
  'The bot’s servers could not be read: {reason}. Press Enter to try again.': '讀不到 Bot 加入的社群：{reason}。請按 Enter 再試一次。',
  'The bot is not in any Discord server yet. Invite it with the address above and press Enter.': 'Bot 還沒加入任何 Discord 社群。請用上面的網址邀請它，再按 Enter。',
  'Which Discord server?': '使用哪一個 Discord 社群？',
  'Using the Discord server “{name}”, the only one the bot is in.': '使用 Discord 社群「{name}」，Bot 只加入了這一個。',
  'Name or ID of a role people must have, for example for accepting your terms (optional)': '必須擁有的身分組名稱或 ID，例如同意條款的身分組（可留空）',
  'The server’s roles could not be read: {reason}. Enter the role again.': '讀不到社群的身分組：{reason}。請再輸入一次。',
  'The bot token no longer works. Press Enter to leave this empty, then enter the new token.': 'Bot Token 已經失效。這一題請直接按 Enter，之後再輸入新的 Token。',
  'The server “{name}” has no such role. To use another server, invite the bot there, press Ctrl+C and run the setup again.':
    '社群「{name}」裡沒有這個身分組。要改用別的社群時，請先邀請 Bot 加入，再按 Ctrl+C 並重新執行 npm run setup。',
  'This role belongs to a bot or to everyone in the server, so it cannot be required.': '這個身分組屬於 Bot 或社群的所有人，不能設為必要身分組。',
  'Several roles have this name. Enter the ID of the role instead.': '有多個同名的身分組，請改輸入身分組 ID。',
  'Fix this in Discord and press Enter to keep an answer, or enter it again.': '請到 Discord 修正後按 Enter 沿用原本的答案，或重新輸入。',
  'Which database?': '使用哪一種資料庫？',
  'SQLite, a file on this computer. Right for most sites': 'SQLite，存成這台主機上的一個檔案，適合大多數站點',
  'MySQL 8.0.19 or MariaDB 10.6, or newer': 'MySQL 8.0.19 以上，或 MariaDB 10.6 以上',
  'Discord invite link for people who are not in the server yet (optional)': '給還沒加入的人看的 Discord 邀請連結（可留空）',
  'A MySQL server on another computer needs TLS with a certificate for its host name.': '連到其他主機的 MySQL 需要 TLS，憑證要與主機名稱相符。',
  'Back up this database, then run npm run db:init and start the setup again.': '請先備份這個資料庫，執行 npm run db:init，再重新開始設定。',
  'This database already holds a Dash site. Its data was kept.': '這個資料庫已有 Dash 的資料，會保留並沿用。',
  'The database could not be created. Fix the reason above, then choose again.': '無法建立資料庫。請先排除上面列出的原因，再重新選擇。',
  'The database was created.': '資料庫已建立。',
  'Create an Application API key in the admin area of Pterodactyl or Pelican. It must read nodes, allocations and Eggs, and read and write users and servers. Pterodactyl also needs to read locations, and version 1.x nests as well.':
    '在 Pterodactyl 或 Pelican 的管理後台建立 Application API Key。需要的權限：讀取節點、Allocation、Egg，以及讀寫使用者與伺服器。Pterodactyl 另需讀取 Locations，1.x 還需要 Nests。',
  'Connected to {provider}: {url}': '已連接 {provider}：{url}',
  'Your choice': '請選擇',
  'Choose a listed number.': '請輸入清單中的編號。',
  'Run this again at any time to see what is left to do:': '隨時可以執行這個指令，查看還有什麼沒完成：',

  // Questions and answers from the settings wizard
  saved: '已儲存',
  hidden: '輸入時不顯示',
  'A value is required.': '這一項必填。',
  'Enter a single-line value.': '請輸入單行內容。',
  'Enter an HTTP(S) URL without credentials.': '請輸入完整網址，例如 https://dash.example.com，不含帳號密碼。',
  'Enter an HTTP(S) origin without a path, query, fragment or wildcard.': '只要輸入網域部分，例如 https://dash.example.com，後面不加路徑。',
  'Enter a numeric Discord ID.': '請輸入純數字的 Discord ID。',
  'The settings could not be checked.': '無法檢查設定。',
  '.env is locked. Close other setup scripts before retrying. If one stopped unexpectedly, remove the stale .env.lock.': '.env 正被另一個設定程式使用，請先關閉它。如果它是意外中斷的，請刪除留下的 .env.lock 再重新執行。',
  '.env changed during setup. Run the wizard again.': '設定期間 .env 被改過，請重新執行。',
  'Enter a whole number from 1 to 65535.': '請輸入 1 到 65535 的整數。',
  'OAuth client ID': 'Client ID',
  'OAuth client secret': 'Client Secret',
  'Bot token': 'Bot Token',
  'MySQL host': 'MySQL 主機',
  'MySQL port': 'MySQL 連接埠',
  'Database name': '資料庫名稱',
  'Database user': '資料庫帳號',
  'Database password': '資料庫密碼',
  'TLS CA file (optional)': 'TLS CA 憑證檔（可留空）',

  // migrate-panel.js
  'Panel address': '面板網址',
  'Application API Key': 'Application API Key',
  'An Application API key is required.': '請輸入 Application API Key。',
  'Enter a panel address such as https://panel.example.com.': '請輸入面板網址，例如 https://panel.example.com。',
  'Enter a valid panel address such as https://panel.example.com.': '請輸入正確的面板網址，例如 https://panel.example.com。',
  'Use the HTTP(S) panel root address without credentials, path, query or fragment.': '請輸入面板的首頁網址，例如 https://panel.example.com，後面不加路徑。',
  'Default Location ID': '建立伺服器時使用的 Location ID',
  'Choose one of the listed Location IDs.': '請輸入清單中的 Location ID。',
  'Save the panel settings?': '儲存面板設定？',
  'Stop ALL Dash processes before continuing. Back up, migrate and save panel settings?': '繼續前請先停止所有 Dash 程序。要備份、遷移並儲存面板設定嗎？',
  'Cancelled. No settings or data were changed.': '已取消，沒有變更任何設定或資料。',

  // Problems with the panel
  'The panel did not accept this key. Create an Application API key in the admin area and copy all of it.': '面板不接受這把金鑰。請在管理後台建立 Application API Key，並完整複製。',
  'The key may not read everything Dash needs. Check its permissions.': '這把金鑰的權限不足，請檢查它能讀取的項目。',
  'Something in front of the panel blocked the request, for example a Cloudflare challenge. Let this server through.': '面板前方的防護擋下了請求，例如 Cloudflare 的驗證頁。請放行這台主機。',
  'The panel is limiting requests. Continuing in {seconds} seconds.': '面板暫時限制了請求次數，{seconds} 秒後繼續。',
  'The panel is limiting requests. Try again in {seconds} seconds.': '面板暫時限制了請求次數，請等 {seconds} 秒再試。',
  'The panel is limiting requests. Wait a minute and try again.': '面板暫時限制了請求次數，請等一分鐘再試。',
  'The panel or the web server in front of it has a problem (HTTP {status}). Try again when the panel opens in a browser.': '面板或它前面的網頁伺服器發生問題（HTTP {status}）。請先確認瀏覽器能開啟面板，再試一次。',
  'The panel did not answer in time. Check the address and the firewall.': '面板沒有在時限內回應，請檢查網址和防火牆。',
  'The panel could not be reached ({code}). Check the address.': '連不上面板（{code}），請檢查網址。',
  'This address leads to another one. Enter the final https:// address of the panel.': '這個網址會轉向別處，請輸入面板最後的 https:// 網址。',
  'This address does not answer like a Pterodactyl or Pelican panel. Check it.': '這個網址的回應不像 Pterodactyl 或 Pelican 面板，請檢查是否正確。',
  'The panel could not be used: {reason}': '無法使用這個面板：{reason}',
  'Pterodactyl has no available Locations. Create one in the panel first.': 'Pterodactyl 沒有可用的 Location，請先在面板建立。',

  // setup-check.js
  'Production mode': '正式模式',
  'NODE_ENV is {mode}, not production.': 'NODE_ENV 是 {mode}，不是 production。',
  'The shared demo sign-in is switched on (ALLOW_DEV_LOGIN).': '共用的示範登入是開啟的（ALLOW_DEV_LOGIN）。',
  'Public address: {url}': '公開網址：{url}',
  'The address {url} only works on this computer.': '{url} 只能在這台主機上使用。',
  'The public address {url} must start with https://. Signing in does not work without it.': '公開網址 {url} 必須以 https:// 開頭，否則無法登入。',
  'SESSION_SECRET is missing or too short, so a restart signs everyone out.': 'SESSION_SECRET 沒有設定或太短，重新啟動後所有人都要重新登入。',
  'Port {port} only accepts connections from this computer.': '連接埠 {port} 只接受這台主機的連線。',
  'Port {port} only accepts connections from this computer and its containers.': '連接埠 {port} 只接受這台主機和它的容器連線。',
  'Port {port} accepts connections from other computers. Block it in the firewall, or set LISTEN_HOST to 127.0.0.1 when the web server runs here and not in a container.': '其他電腦可以直接連到連接埠 {port}。請用防火牆擋住；網頁伺服器直接裝在這台主機、不在容器裡時，也可以把 LISTEN_HOST 設為 127.0.0.1。',
  'Other accounts on this computer can read .env.': '這台主機的其他帳號可以讀取 .env。',
  'The bot token works.': 'Bot Token 有效。',
  'The bot belongs to the same application as the client ID.': 'Bot 與 Client ID 屬於同一個 Application。',
  'The bot is in the Discord server “{name}”.': 'Bot 已在 Discord 社群「{name}」。',
  'The terms role “{name}” exists.': '找到必要的身分組「{name}」。',
  'The bot may add people to the server.': 'Bot 有權限讓使用者加入社群。',
  'This address is not among the application’s Redirects, so Discord will refuse to sign anyone in. Add it in the Developer Portal under OAuth2: {url}': 'Application 的 Redirects 裡沒有這個網址，Discord 會拒絕登入。請到 Developer Portal 的 OAuth2 頁加入：{url}',
  'The Discord client ID or secret is missing, so nobody can sign in.': '還沒設定 Discord Client ID 或 Client Secret，沒有人能登入。',
  'Discord accepts the client ID and secret.': 'Discord 接受這組 Client ID 和 Client Secret。',
  'Discord does not accept the client ID and secret. Copy both again from OAuth2 in the Developer Portal.': 'Discord 不接受這組 Client ID 和 Client Secret。請從 Developer Portal 的 OAuth2 頁重新複製。',
  'Discord gave no usable answer, so the client ID and secret were not checked.': 'Discord 沒有正常回應，還沒檢查 Client ID 和 Client Secret。',
  'The Redirects were not checked: {reason}.': '還沒檢查 Redirects：{reason}。',
  'Nobody can sign in until this is fixed: {reason}.': '修正前沒有人能登入：{reason}。',
  'Any Discord account can sign in and receive the default resources.': '任何 Discord 帳號都能登入並領取預設資源。',
  'Discord sign-in problem: {reason}.': 'Discord 登入設定有問題：{reason}。',
  'Not checked: {reason}.': '尚未檢查：{reason}。',
  '{name} is ready.': '{name} 可以使用。',
  '{name} does not exist yet.': '{name} 還沒建立。',
  '{name} was not created completely.': '{name} 沒有建立完成。',
  '{name} is empty.': '{name} 是空的。',
  '{name} cannot be used by this version: {reason}': '這個版本不能直接使用 {name}：{reason}',
  '{name} belongs to another panel than the one in .env: {reason}': '{name} 綁定的面板與 .env 不同：{reason}',
  '{name} holds tables, but is not a complete Dash database. Give Dash a database of its own. If this was your site, restore its backup.': '{name} 裡已有資料表，但不是完整的 Dash 資料庫。請為 Dash 準備專用的資料庫；如果這是你原本的網站，請先還原備份。',
  '{name} runs {reason}. Dash needs MySQL 8.0.19, MariaDB 10.6 or newer, or SQLite.': '{name} 的版本是 {reason}。Dash 需要 MySQL 8.0.19 以上或 MariaDB 10.6 以上，也可以使用 SQLite。',
  '{name} cannot be opened: {reason}': '無法開啟 {name}：{reason}',
  'MySQL does not accept this user and password': 'MySQL 不接受這組帳號密碼',
  'this MySQL user may not use the database': '這個 MySQL 帳號沒有使用該資料庫的權限',
  'no MySQL server answers at this address': '這個位址沒有 MySQL 回應',
  'No hosting panel is connected yet.': '還沒連接託管面板。',
  'The panel address uses http://, so the API key can be read on the way. Use https:// unless this is a private network.': '面板網址使用 http://，API Key 在傳送途中可能被讀取。除非是私人網路，否則請改用 https://。',
  '{provider} ({url}): {reason}': '{provider}（{url}）：{reason}',
  'The {provider} API key may not read {list}. Create a key with these permissions.': '{provider} 的 API Key 不能讀取 {list}，請建立有這些權限的金鑰。',
  'The settings say Pelican, but this panel is Pterodactyl. Stop Dash and connect the panel again.': '設定寫的是 Pelican，但這個面板是 Pterodactyl。請停止 Dash，再重新連接面板。',
  '{provider} answers and the API key can read everything Dash needs.': '{provider} 有回應，API Key 能讀取 Dash 需要的資料。',
  '{provider} has no nodes yet. Create one with Wings running and free allocations.': '{provider} 還沒有節點。請建立節點、啟動 Wings，並準備可用的 Allocation。',
  'Saved as {file}. Start Dash with these commands:': '已存成 {file}。執行以下指令啟動 Dash：',
  'Dash is not running on port {port} yet ({reason}). Set up its service.': 'Dash 還沒在連接埠 {port} 執行（{reason}）。請設定系統服務。',
  'Another program answers on port {port} ({reason}), so Dash cannot start. Stop that program or choose another port.': '連接埠 {port} 有其他程式在回應（{reason}），Dash 無法啟動。請停止那個程式，或改用其他連接埠。',
  'Dash is running on port {port}.': 'Dash 正在連接埠 {port} 執行。',
  '{url} does not lead to Dash yet, as seen from this computer ({reason}). Set up DNS, HTTPS and the web server.': '從這台主機連 {url} 還到不了 Dash（{reason}）。請設定 DNS、HTTPS 與網頁伺服器。',
  '{url} leads to Dash.': '{url} 可以連到 Dash。',
  'Nginx Proxy Manager uses port {port} on this computer, so Dash cannot start. Choose another port for Dash and enter it in Nginx Proxy Manager as the Forward Port.': '這台主機的連接埠 {port} 由 Nginx Proxy Manager 使用，Dash 無法啟動。請為 Dash 改用其他連接埠，再把它填進 Nginx Proxy Manager 的 Forward Port。',
  '{url} leads to Nginx Proxy Manager itself, not to Dash.': '{url} 連到的是 Nginx Proxy Manager 自己，不是 Dash。',
  '{url} leads to Nginx Proxy Manager itself, not to Dash. Change where it forwards to:': '{url} 連到的是 Nginx Proxy Manager 自己，不是 Dash。請修改它的轉送位址：',
  '{url} leads to Nginx Proxy Manager itself, not to Dash. It usually runs in a container, where 127.0.0.1 is the container and not this computer. Change Dash and Nginx Proxy Manager:': '{url} 連到的是 Nginx Proxy Manager 自己，不是 Dash。它通常在容器裡執行，那裡的 127.0.0.1 是容器，不是這台主機。Dash 和 Nginx Proxy Manager 兩邊都要改：',
  'For Listen address, enter {address}. Press Enter at the other questions and answer y to save.': 'Listen address 填 {address}，其他題直接按 Enter，最後輸入 y 儲存。',
  'Nginx Proxy Manager: set Forward Hostname / IP to {address} and Forward Port to {port}.': 'Nginx Proxy Manager 的 Forward Hostname / IP 填 {address}，Forward Port 填 {port}。',
  'If Nginx Proxy Manager is on another computer, use the internal address of this computer instead:': 'Nginx Proxy Manager 在其他主機時，改填這台主機的內部網路位址：',
  'the internal address of this computer': '這台主機的內部網路位址',
  'The web server of {url} answers, but does not reach Dash (HTTP 502). If it runs directly on this computer, it has to forward to {address}. From a container or another computer that address does not work, so change the listen address of Dash first.': '{url} 的網頁伺服器有回應，但連不到 Dash（HTTP 502）。它直接裝在這台主機時，要轉送到 {address}。它在容器或其他主機時連不到這個位址，請先修改 Dash 的 Listen address。',
  'For a container on this computer, use {address} as the listen address and as the address to forward to.': '網頁伺服器在這台主機的容器裡時，Listen address 和轉送位址都填 {address}。',
  'Administrators: {count}': '管理員：{count} 位',
  'There is no administrator yet. Sign in to Dash once, then run this and choose Add admin.': '還沒有管理員。請先登入 Dash 一次，再執行這個指令並選 Add admin。',
  'Open to members: {nodes} nodes, {eggs} Eggs': '已開放給會員：{nodes} 個節點、{eggs} 個 Egg',
  'Members cannot create servers yet. Sync the nodes and Eggs in the admin console.': '會員還不能建立伺服器。請到管理員控制台同步節點與 Egg。',
  'To fix: {count}': '需要修正：{count} 項',
  'The settings are complete. Still to do: {count}': '設定已完成，還有 {count} 項待辦。',
  'Not everything could be checked ({count}). Run this again later.': '有 {count} 項暫時無法檢查，請稍後再執行一次。',
  'Everything is ready.': '全部完成，可以開放使用。',
  'Dash is not set up yet. Start with:': 'Dash 還沒設定，請先執行：',

  // From the sign-in rules and the Discord check
  'DISCORD_REQUIRE_ROLE is on while DISCORD_REQUIRE_GUILD is off; the role can only be checked for server members': '開啟了 DISCORD_REQUIRE_ROLE，但關閉了 DISCORD_REQUIRE_GUILD；身分組只能檢查社群成員',
  'server membership is required but DISCORD_GUILD_ID is empty': '要求加入社群，但沒有填 DISCORD_GUILD_ID',
  'server membership is required but DISCORD_BOT_TOKEN is empty': '要求加入社群，但沒有填 DISCORD_BOT_TOKEN',
  'the role is required but DISCORD_TERMS_ROLE_ID is empty': '要求身分組，但沒有填 DISCORD_TERMS_ROLE_ID',
  'the bot token is not valid': 'Bot Token 無效',
  'the bot belongs to a different application than DISCORD_CLIENT_ID, so it cannot add users': 'Bot 和 Client ID 不是同一個 Application，無法讓使用者加入社群',
  'the bot is not in the configured server': 'Bot 不在這個社群裡',
  'DISCORD_GUILD_ID is not a valid server ID': '社群 ID 不正確',
  'the role in DISCORD_TERMS_ROLE_ID does not exist in the server': '社群裡沒有這個身分組',
  'the role in DISCORD_TERMS_ROLE_ID belongs to a bot or is @everyone, so nobody would pass the check': '必要的身分組屬於 Bot 或 @everyone，沒有人能通過檢查',
  'the bot lacks the Create Invite permission needed to add users': 'Bot 缺少「建立邀請」權限，無法讓使用者加入社群',
  'Discord did not answer in time': 'Discord 沒有在時限內回應',
  'Discord could not be reached': '連不上 Discord',
  'Discord is limiting requests': 'Discord 暫時限制了請求次數',
  'Discord returned an unexpected answer': 'Discord 的回應無法辨識',
};

function translator(language) {
  return (text, values = {}) => (language === 'en-US' ? text : chinese[text] || text)
    .replace(/\{(\w+)\}/g, (placeholder, name) => values[name] ?? placeholder);
}

// Whether a request failed because of the panel or the way to it, which says nothing about the settings.
const panelAway = (error) => Boolean(error.statusCode === 429 || error.statusCode >= 500 || error.name === 'TimeoutError' || error.cause);

// Says what to do about a failed panel request. The message never contains the API key.
function panelProblem(error, t) {
  if (error.statusCode === 401) return t('The panel did not accept this key. Create an Application API key in the admin area and copy all of it.');
  if (error.statusCode === 403) return t(error.details?.raw
    ? 'Something in front of the panel blocked the request, for example a Cloudflare challenge. Let this server through.'
    : 'The key may not read everything Dash needs. Check its permissions.');
  if (error.statusCode === 429) return t(error.retryAfter ? 'The panel is limiting requests. Try again in {seconds} seconds.' : 'The panel is limiting requests. Wait a minute and try again.', { seconds: error.retryAfter });
  if (error.statusCode >= 500) return t('The panel or the web server in front of it has a problem (HTTP {status}). Try again when the panel opens in a browser.', { status: error.statusCode });
  if (error.name === 'TimeoutError') return t('The panel did not answer in time. Check the address and the firewall.');
  if (/redirect/i.test(error.cause?.message)) return t('This address leads to another one. Enter the final https:// address of the panel.');
  if (error.cause) return t('The panel could not be reached ({code}). Check the address.', { code: error.cause.code || error.cause.message });
  if (error.statusCode === 404 || /^(?:Panel did not return|Invalid panel|Panel detection)/.test(error.message)) return t('This address does not answer like a Pterodactyl or Pelican panel. Check it.');
  return t('The panel could not be used: {reason}', { reason: t(error.message) });
}

module.exports = { chinese, panelAway, panelProblem, translator };
