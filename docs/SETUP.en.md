# SCResDash setup guide

[繁體中文](SETUP.md) · [All documents](README.md)

> **This guide installs the latest code from `main`, including changes that are not released yet.** The current release, v1.0.0, does not have `npm run setup`. To install that release, follow the [setup guide for v1.0.0](https://github.com/speedtwcloud/SCResDash/blob/v1.0.0/docs/SETUP.md) (in Traditional Chinese).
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

Install Node.js 24. Ubuntu Server already has `curl`. If your server does not, run `sudo apt install curl` first.

```bash
curl -fsSL https://deb.nodesource.com/setup_24.x | sudo bash -
sudo apt install -y nodejs
```

Create an account that only runs Dash, and the folder of the site. Only this account can read `data/`:

```bash
sudo useradd -r -m -d /var/www/scresdash/data -s /usr/sbin/nologin dash
sudo chown dash:dash /var/www/scresdash
```

Download the latest code from `main` and install its dependencies. If you already have a site, [update it](#updates) instead.

```bash
cd /var/www/scresdash
sudo -u dash curl -fLO https://github.com/speedtwcloud/SCResDash/archive/main.tar.gz
sudo -u dash tar -xzf main.tar.gz --strip-components=1
sudo -u dash npm ci --omit=dev
```

Run every later `npm` command in this folder and with `sudo -u dash` in front, so that the files belong to the account that runs Dash.

If `npm run setup` later says `Missing script: "setup"`, the folder holds v1.0.0. Repeat this download to replace it with the code from `main`.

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
sudo cp data/dash.service /etc/systemd/system/
sudo systemctl enable --now dash
```

The `npm` command writes the service for this server and shows it. `User=` should be `dash`. The other two install and start it.

Run `sudo systemctl restart dash` after every change to `.env`.

## 4. Set up HTTPS

Dash only accepts connections from its own server, so a web server or a Cloudflare Tunnel passes the visitors on.

For a web server, point the DNS record of your domain to the server and let TCP 80 and 443 through the firewall.

With [Caddy](https://caddyserver.com/docs/automatic-https), add this to `/etc/caddy/Caddyfile`. Caddy gets the certificate by itself. On a new server, install it first with `sudo apt install -y caddy`.

```caddyfile
dash.example.com {
	reverse_proxy 127.0.0.1:3000
}
```

```bash
sudo systemctl reload caddy
```

If the server already runs another web server, for example for your panel, add a site to that one. The reference page has examples for [Nginx](setup/webserver.md#nginx) and [Apache](setup/webserver.md#apache).

A [Cloudflare Tunnel](setup/webserver.md#cloudflare-tunnel) needs no web server and no open ports. Set its service URL to `http://127.0.0.1:3000`.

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

A site installed with this guide is newer than v1.0.0. Wait for the next release before you update it, because updating by hand now would put v1.0.0 back.

## Get help

Open an [issue](https://github.com/speedtwcloud/SCResDash/issues) in English or Chinese. Say which version, database and panel you use, and add the output of `setup:check`. Issues are public. The output contains no keys or passwords, but it does name your domain, your panel and your Discord server, so replace those if you want to keep them private. Never post `.env`.

Report security problems [privately](SECURITY.md#reporting-a-vulnerability) instead.
