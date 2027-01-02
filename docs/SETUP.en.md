# SCResDash setup guide

[繁體中文](SETUP.md) · [All documents](README.md)

Start with an empty Linux server and follow the five steps in order. The commands are written for Ubuntu Server 24.04 LTS. Dash needs Node.js 24 or newer.

This page covers the usual setup. The linked reference pages are in Traditional Chinese, but their commands and configuration examples work in any language.

## Before you start

| You need | For |
| --- | --- |
| A Linux server with root access | Running Dash. It may be the server that runs your panel |
| A domain for Dash, for example `dash.example.com` | The address your members open. Discord sign-in needs HTTPS |
| A working Pterodactyl or Pelican panel and its administrator account | Creating an Application API key. The nodes need free allocations |
| A Discord account, and permission to manage your Discord server if members have to join it | Creating the application and bot for signing in |

Run all commands as root. If you sign in to the server with another account, switch with `sudo -i` first.

The examples use `https://dash.example.com`, the folder `/var/www/scresdash`, the account `dash` and port `3000`. If you change one of them, change it in every command.

## 1. Install

Install Node.js 24. Ubuntu Server already has `curl`. If your server does not, run `apt install curl` first.

```bash
curl -fsSL https://deb.nodesource.com/setup_24.x | bash -
apt install -y nodejs
```

Create an account that only runs Dash, and the folder of the site. Only this account can read `data/`:

```bash
useradd -r -m -d /var/www/scresdash/data -s /usr/sbin/nologin dash
```

Download and extract the latest release, then install its dependencies. If you already have a site, [update it](#updates) instead.

```bash
cd /var/www/scresdash
curl -fLO https://github.com/speedtwcloud/SCResDash/releases/latest/download/dash.tar.gz
tar -xzf dash.tar.gz
npm ci --omit=dev
chown -R dash:dash .
```

The last line gives the files to the `dash` account. Run every later `npm run` command in this folder. It continues as that account by itself, so Dash never runs as root.

If a line shows an error, start again from the `curl` line, even if the lines after it seem to work.

`npm notice New major version of npm available!` is normal. It only says that a newer npm exists. It does not affect the installation, so you can ignore it. The npm that comes with Node.js is all Dash needs.

To check that the publisher signed the package, clone the repository on your own computer, download `dash.tar.gz` and `dash.tar.gz.sig` from the [latest release](https://github.com/speedtwcloud/SCResDash/releases/latest) into its folder, and run `npm run release:verify -- dash.tar.gz`.

## 2. Configure

One command asks about ten questions. Choose English at the first one.

```bash
cd /var/www/scresdash
npm run setup
```

Every answer is checked before it is saved, and a wrong one is explained and asked again. You can stop with Ctrl+C and run the same command later to continue.

- **Website.** The public address, starting with `https://`. DNS and the web server can follow later.
- **Discord sign-in.** The setup shows what to do in the [Discord Developer Portal](https://discord.com/developers/applications) and asks who may sign in. If you let in any Discord account, one person can use several accounts to claim resources again.
- **Database.** SQLite is right for most sites and needs no preparation. Choose it as well if your panel runs in Docker, or if the server has no MySQL and your Dash is older than v1.2.0. Otherwise you can use MySQL 8.0.19 or newer or, from Dash v1.2.0 on, MariaDB 10.6 or newer. Run `mysql` to see whether the server has one of them. Only if the command is not found, install one with `apt install -y --no-remove mariadb-server`. Then create the account as shown in [MySQL](setup/configuration.md#mysql), with a password of your own, made of letters and digits, in place of `換成你的密碼`.
- **Hosting panel.** The address of the panel and an Application API key. The key must read and write users and servers, and read nodes, allocations and Eggs. Pterodactyl also needs to read locations, and version 1.x nests as well.

The setup ends with a check. Continue when it shows no `✗`. The `○` lines are the next steps.

## 3. Start Dash as a service

```bash
cd /var/www/scresdash
npm run setup:service
cp data/dash.service /etc/systemd/system/
systemctl enable --now dash
```

The `npm` command writes the service for this server and shows it. `User=` should be `dash`. The other two install and start it.

Run `systemctl restart dash` after every change to `.env`.

## 4. Set up HTTPS

Dash only accepts connections from its own server, so a web server or a Cloudflare Tunnel passes the visitors on.

For a web server, point the DNS record of your domain to the server and let TCP 80 and 443 through the firewall.

With [Caddy](https://caddyserver.com/docs/automatic-https), add this to `/etc/caddy/Caddyfile`. Caddy gets the certificate by itself. On a new server, install it first with `apt install -y caddy`.

```caddyfile
dash.example.com {
	reverse_proxy 127.0.0.1:3000
}
```

```bash
systemctl reload caddy
```

If the server already runs another web server, for example for your panel, add a site to that one. The reference page has examples for [Nginx](setup/webserver.md#nginx) and [Apache](setup/webserver.md#apache).

A [Cloudflare Tunnel](setup/webserver.md#cloudflare-tunnel) needs no web server and no open ports. Set its service URL to `http://127.0.0.1:3000`.

If the web server runs on another machine or in a container, run `npm run environment:app`, set **Listen address** to the internal address of the Dash server, and let the firewall admit only the web server to port 3000.

## 5. Sign in and open the site

1. Open `https://dash.example.com` and sign in with your Discord account.
2. Make yourself an administrator. Choose **Add admin** and pick your name from the list.

   ```bash
   cd /var/www/scresdash
   npm run admin
   ```

3. Reload Dash and open the panel settings in the admin console. **Synced nodes and Eggs are open to members right away**, so sync the nodes first and switch them all off. Then sync the Eggs, switch off the ones you do not want to offer, and switch on the nodes you offer.
4. Set the name of the site, the default resources of new members and the prices.
5. Create a server with a test account and check in the panel that it installs and starts.
6. From another network, make sure that the site opens over HTTPS and that port 3000 cannot be reached.

## Check the site

This lists the state of every setting and the command for whatever is missing. It changes nothing, so you can run it at any time.

```bash
cd /var/www/scresdash
npm run setup:check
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
