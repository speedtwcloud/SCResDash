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
sudo apt install -y curl
curl -fsSL https://deb.nodesource.com/setup_24.x | sudo bash -
sudo apt install -y nodejs
node --version
```

Create an account that only runs Dash, and the folder of the site. Only this account can read `data/`:

```bash
sudo useradd -r -U -d /var/www/scresdash/data -s /usr/sbin/nologin dash
sudo mkdir -p /var/www/scresdash/data
sudo chown -R dash:dash /var/www/scresdash
sudo chmod 750 /var/www/scresdash/data
```

Download the latest release and install its dependencies. If you already have a site, [update it](#updates) instead.

```bash
cd /var/www/scresdash
sudo -u dash curl -fLO https://github.com/speedtwcloud/SCResDash/releases/latest/download/dash.tar.gz
sudo -u dash tar -xzf dash.tar.gz
sudo -u dash npm ci --omit=dev
```

Run every later `npm` command in this folder and with `sudo -u dash` in front, so that the files belong to the account that runs Dash.

## 2. Configure

One command asks about ten questions. Choose English at the first one.

```bash
cd /var/www/scresdash
sudo -u dash npm run setup
```

Every answer is checked before it is saved, and a wrong one is explained and asked again. You can stop with Ctrl+C and run the same command later to continue.

- **Website.** The public address, starting with `https://`. DNS and the web server can follow later.
- **Discord sign-in.** The setup shows what to do in the [Discord Developer Portal](https://discord.com/developers/applications) and asks who may sign in. If you let in any Discord account, one person can use several accounts to claim resources again.
- **Database.** SQLite is right for most sites and needs no preparation. MySQL must be 8.0.19 or newer. **Do not install `mysql-server` on a server that runs MariaDB.** It removes MariaDB, and a Pterodactyl or Pelican panel that uses it stops working. See [MySQL](setup/configuration.md#mysql) for the commands.
- **Hosting panel.** The address of the panel and an Application API key. The key must read and write users and servers, and read nodes, allocations and Eggs. Pterodactyl also needs to read nests and locations.

The setup ends with a check. Continue when it shows no `✗`. The `○` lines are the next steps.

## 3. Start Dash as a service

```bash
cd /var/www/scresdash
sudo -u dash npm run setup:service
```

The command shows the service it wrote. `User=` should be `dash`, and `WorkingDirectory=` and `ExecStart=` should point to the folder of Dash. Then copy it and start Dash:

```bash
sudo cp data/dash.service /etc/systemd/system/
sudo systemctl enable --now dash
sudo systemctl status dash
```

It should say `active (running)`. Run `sudo systemctl restart dash` after every change to `.env`.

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

If the web server runs on another machine or in a container, run `sudo -u dash npm run environment:app`, set **Listen address** to the internal address of the Dash server, and let the firewall admit only the web server to port 3000.

## 5. Sign in and open the site

1. Open `https://dash.example.com` and sign in with your Discord account.
2. Make yourself an administrator. Choose **Add admin** and pick your name from the list.

   ```bash
   cd /var/www/scresdash
   sudo -u dash npm run admin
   ```

3. Reload Dash and open the admin console. Test the connection in the panel settings, then sync the nodes and Eggs. **Synced nodes and Eggs are open to members right away.** Switch off the ones you do not want to offer.
4. Set the name of the site, the default resources of new members and the prices.
5. Create a server with a test account and check in the panel that it installs and starts.
6. From another network, make sure that the site opens over HTTPS and that port 3000 cannot be reached.

## Check the site

This lists the state of every setting and the command for whatever is missing. It changes nothing, so you can run it at any time.

```bash
cd /var/www/scresdash
sudo -u dash npm run setup:check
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
