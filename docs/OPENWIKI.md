# OpenWiki

Dash uses [OpenWiki](https://github.com/langchain-ai/openwiki) to maintain a linked Markdown wiki from repository source and tests. Start at [the wiki quickstart](../openwiki/quickstart.md) for architecture and task routing. Existing operator guides in `docs/` remain the reference for installation, API usage and releases.

## Install the development tools

Use Node.js 24 or newer, from the repository root:

```sh
npm ci
npm run wiki:setup
```

OpenWiki is pinned in `devDependencies` and `package-lock.json`. The setup command uses OpenWiki's installer to manage `.agents/skills/openwiki/` and `.codex/config.toml`. The MCP server starts the local package with `npx --no-install`, so it needs no global OpenWiki installation and cannot silently download a different version. Run Codex from this repository and restart it after setup to load the skill and MCP server.

The generated skill installation and MCP configuration stay local and are ignored by Git; run `wiki:setup` after cloning. Commit the wiki pages, Claims, page manifest and completion metadata so future updates retain their evidence baseline. Active `openwiki/.run.json` checkpoints, attachments, temporary work and `dist/` exports are excluded.

This setup script uses the installer API from the pinned OpenWiki version. When upgrading OpenWiki, verify `wiki:setup` and the MCP lifecycle together. The documentation tools are optional for running Dash; production installs can use `npm ci --omit=dev`.

## Read and update with Codex

After the first initialization, ask Codex:

```text
Update this repository's OpenWiki from the current source and tests.
Keep the wiki in Traditional Chinese (zh-TW).
```

For a repository without a wiki, replace `Update` with `Initialize`. The integration uses the coding agent's existing session; it does not need a separate model API key. OpenWiki controls its resumable page queue, Claims, source provenance, indexes and completion metadata. Let the integration maintain those files instead of editing them manually.

To retrieve context, ask a concrete question, for example:

```text
Use OpenWiki to explain how pending server inheritance affects resource usage.
Verify the important details against the current source.
```

Review generated changes before committing. `.openwikiignore` excludes secrets, runtime data, dependencies, temporary files and attachments; `.env.example` remains available as configuration documentation. Wiki content describes source behavior and does not certify a live Discord or hosting-panel connection.

## Browse and export

```sh
npm run wiki:visualize
```

Open the local graph and reader at the URL printed by the command. Stop it with Ctrl+C.

To create a shareable static graph and reader:

```sh
npm run wiki:export
```

The output is written to `dist/openwiki/`, which Git ignores. Static export does not publish the wiki. Review its contents before sharing repository documentation.

`npm run wiki -- --help` exposes the standalone CLI. Standalone AI generation has its own model-provider setup; the Codex workflow above uses the host session instead.

## GitHub Actions template

Initialization creates OpenWiki's managed `.github/workflows/openwiki-update.yml` template. It supports manual runs and a daily schedule at 08:00 UTC (16:00 Asia/Taipei), requests repository and pull-request write permissions, and proposes changes through a pull request. It does not share Codex's login: the standalone runner needs `OPENAI_API_KEY` in repository secrets and GitHub Actions permission to create pull requests. No provider credentials are configured by this integration. Check the generated workflow and complete that setup before relying on scheduled refreshes.
