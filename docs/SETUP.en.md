# SCResDash setup guide

[繁體中文](SETUP.md) · [All documents](README.md)

> **The current release is v1.0.0. To install it, follow the [setup guide for v1.0.0](https://github.com/speedtwcloud/SCResDash/blob/v1.0.0/docs/SETUP.md) (in Traditional Chinese).** This page is for versions after v1.0.0, which does not have `npm run setup` yet.
>
> **Before you follow the v1.0.0 guide:** installing `mysql-server` on a server that runs MariaDB removes MariaDB, and a panel on that server stops working. Choose SQLite there, or use MySQL on another server.

Start with an empty Linux server and follow the five steps in order. The commands are written for Ubuntu Server 24.04 LTS. Dash needs Node.js 24 or newer.

This page covers the usual setup. The linked reference pages are in Traditional Chinese, but their commands and configuration examples work in any language.

## Before you start

| You need | For |
| --- | --- |
| A Linux server and an account with `sudo` | Running Dash. It may be the server that runs your panel |
| A domain for Dash, for example `dash.example.com` | The address your members open. Discord sign-in needs HTTPS |
| A working Pterodactyl or Pelican panel and its administrator account | Creating an Application API key. The nodes need free allocations |
| A Discord account, and permission to manage your Discord server if members have to join it | Creating the application and bot for signing in |

The examples use `https://dash.example.com`, the folder `/var/www/scresdash`, the account `dash` and port `3000`. If you change one of them, change it in every command.

## 1. Install

Install Node.js 24:

```bash
sudo apt update
sudo apt install -y apt-transport-https ca-certificates curl gnupg git tar gzip
curl -fsSL https://deb.nodesource.com/setup_24.x -o nodesource_setup.sh &&
  sudo bash nodesource_setup.sh &&
  sudo apt install -y nodejs
node --version
```

Create an account that only runs Dash:

```bash
sudo useradd --system --user-group \
  --home-dir /var/www/scresdash/data --shell /usr/sbin/nologin dash &&
  sudo install -d -m 0750 -o dash -g dash /var/www/scresdash /var/www/scresdash/data /var/www/scresdash/data/images
```

Download the latest release, check it and install its dependencies:

```bash
sudo -u dash -H bash -c '
  set -e
  cd /var/www/scresdash
  if [ -e package.json ]; then echo "Dash is already installed here. Update it instead." >&2; exit 1; fi
  url=https://github.com/speedtwcloud/SCResDash/releases/latest/download
  curl -fLO "$url/dash.tar.gz"
  curl -fLO "$url/dash.tar.gz.sha256"
  sha256sum -c dash.tar.gz.sha256
  tar -xzf dash.tar.gz
  rm dash.tar.gz dash.tar.gz.sha256
  npm ci --omit=dev
'
```

You should see `dash.tar.gz: OK`.

## 2. Configure

One command asks about ten questions. Choose English at the first one.

```bash
sudo -u dash -H bash -c 'cd /var/www/scresdash && npm --silent run setup'
```

Every answer is checked before it is saved, and a wrong one is explained and asked again. You can stop with Ctrl+C and run the same command later to continue.

- **Website.** The public address, starting with `https://`. DNS and the web server can follow later.
- **Discord sign-in.** The setup shows what to do in the [Discord Developer Portal](https://discord.com/developers/applications) and asks who may sign in. If you let in any Discord account, one person can use several accounts to claim resources again.
- **Database.** SQLite is right for most sites and needs no preparation. MySQL must be 8.0.19 or newer. **Do not install `mysql-server` on a server that runs MariaDB.** It removes MariaDB, and a Pterodactyl or Pelican panel that uses it stops working. See [MySQL](setup/configuration.md#mysql) for the commands.
- **Hosting panel.** The address of the panel and an Application API key. The key must read and write users and servers, and read nodes, allocations and Eggs. Pterodactyl also needs to read nests and locations.

The setup ends with a check. Continue when it shows no `✗`. The `○` lines are the next steps.

## 3. Start Dash as a service

```bash
sudo -u dash -H bash -c 'cd /var/www/scresdash && npm --silent run setup:service' |
  sudo tee /etc/systemd/system/dash.service
```

The command shows the service it wrote. `User=` should be `dash`, and `WorkingDirectory=` and `ExecStart=` should point to the folder of Dash. If you only see an error, fix it and run the command again.

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now dash.service
sudo journalctl -u dash.service -n 50 --no-pager
```

Run `sudo systemctl restart dash.service` after every change to `.env`.

## 4. Set up HTTPS

Dash only accepts connections from its own server, so a web server passes the visitors on. Point the DNS record of your domain to the server and let TCP 80 and 443 through the firewall.

With [Caddy](https://caddyserver.com/docs/automatic-https), add this to `/etc/caddy/Caddyfile`. Caddy gets the certificate by itself. On a new server, install it first with `sudo apt install -y caddy`.

```caddyfile
dash.example.com {
	reverse_proxy 127.0.0.1:3000
}
```

```bash
sudo caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
sudo systemctl enable --now caddy
sudo systemctl reload caddy
```

If the server already runs another web server, for example for your panel, add a site to that one. The reference page has examples for [Nginx](setup/webserver.md#nginx), [Apache](setup/webserver.md#apache) and [Cloudflare Tunnel](setup/webserver.md#cloudflare-tunnel).

If the web server runs on another machine or in a container, run `npm --silent run environment:app` as `dash`, set **Listen address** to the internal address of the Dash server, and let the firewall admit only the web server to port 3000.

## 5. Sign in and open the site

1. Open `https://dash.example.com` and sign in with your Discord account.
2. Make yourself an administrator. Choose **Add admin** and pick your name from the list.

   ```bash
   sudo -u dash -H bash -c 'cd /var/www/scresdash && npm --silent run admin'
   ```

3. Reload Dash and open the admin console. Test the connection in the panel settings, then sync the nodes and Eggs. **Synced nodes and Eggs are open to members right away.** Switch off the ones you do not want to offer.
4. Set the name of the site, the default resources of new members and the prices.
5. Create a server with a test account and check in the panel that it installs and starts.
6. From another network, make sure that the site opens over HTTPS and that port 3000 cannot be reached.

## Check the site

This lists the state of every setting and the command for whatever is missing. It changes nothing, so you can run it at any time.

```bash
sudo -u dash -H bash -c 'cd /var/www/scresdash && npm --silent run setup:check'
```

| Symbol | Meaning |
| --- | --- |
| `✓` | Works |
| `✗` | Wrong or not set yet. Fix it |
| `!` | Works, but make sure that you want it this way |
| `?` | The other side did not answer, so this could not be checked |
| `○` | A step that is still to do |

The last line says "Everything is ready." when you can open the site to members.

## Updates

Administrators can install new versions in the admin console. Back up `.env` and `data/` before an update by hand. Details: [one-click updates](UPDATES.md), [updating by hand](RELEASE.md).

## Get help

Open an [issue](https://github.com/speedtwcloud/SCResDash/issues) in English or Chinese. Say which version, database and panel you use, and add the output of `setup:check`. Issues are public. The output contains no keys or passwords, but it does name your domain, your panel and your Discord server, so replace those if you want to keep them private. Never post `.env`.

Report security problems [privately](SECURITY.md#reporting-a-vulnerability) instead.
