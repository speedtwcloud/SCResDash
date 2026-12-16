# OpenWiki

Dash uses [OpenWiki](https://github.com/langchain-ai/openwiki) to maintain a linked Markdown wiki from repository source and tests. Start at [the wiki quickstart](../openwiki/quickstart.md) for architecture and task routing. Existing operator guides in `docs/` remain the reference for installation, API usage and releases.

## Install the development tools

Use Node.js 24 or newer, from the repository root:

```sh
npm ci
npm run wiki:setup
```

OpenWiki is pinned in `devDependencies` and `package-lock.json`. The setup command uses OpenWiki's installer to manage the Codex integration (`.agents/skills/openwiki/` and `.codex/config.toml`) and the Claude Code integration (`.claude/skills/openwiki/` and `.mcp.json`). Each MCP server starts the local package with `npx --no-install`, so it needs no global OpenWiki installation and cannot silently download a different version. On native Windows, the Claude Code entry runs `npx` through `cmd /c`. Restart Codex or Claude Code in this repository after setup to load the skill and MCP server; Claude Code asks you to approve the project MCP server the first time.

The generated skill installations and MCP configurations stay local and are ignored by Git; run `wiki:setup` after cloning. Commit the wiki pages, Claims, page manifest and completion metadata so future updates retain their evidence baseline. Active `openwiki/.run.json` checkpoints, attachments, temporary work and `dist/` exports are excluded.

This setup script uses the installer API from the pinned OpenWiki version. When upgrading OpenWiki, verify `wiki:setup` and the MCP lifecycle together. The documentation tools are optional for running Dash; production installs can use `npm ci --omit=dev`.

## Read first in any coding agent

The shared policy in [`AGENTS.md`](../AGENTS.md) requires agents to read `openwiki/quickstart.md` at the start of each repository task, then read the relevant topic pages before project analysis, planning, answers or edits. This owner-authored policy is outside OpenWiki's managed block and explicitly overrides its optional/on-demand startup wording, so regeneration preserves the requirement.

| Coding tool | Repository entrypoint |
| --- | --- |
| [Codex](https://learn.chatgpt.com/docs/agent-configuration/agents-md) | `AGENTS.md` |
| [Claude Code](https://code.claude.com/docs/en/memory) | `CLAUDE.md` imports `AGENTS.md` |
| [Gemini CLI](https://geminicli.com/docs/cli/gemini-md/) | `GEMINI.md` imports `AGENTS.md` |
| [Cursor](https://cursor.com/docs/rules) | Its supported `AGENTS.md` entrypoint |
| [GitHub Copilot](https://docs.github.com/en/copilot/how-tos/configure-custom-instructions/add-repository-instructions) | `.github/copilot-instructions.md` points to `AGENTS.md` and the quickstart |
| [OpenCode](https://opencode.ai/docs/rules/) and other compatible tools | Their supported `AGENTS.md` entrypoint |

This is model-provider independent: the coding tool loads the instructions for whichever model it runs. Reading Markdown requires no MCP setup, npm install or model-provider key. MCP generation and retrieval integration remains a separate, tool-specific setup; `wiki:setup` currently installs that integration for Codex and Claude Code.

Instruction loading and model compliance depend on the host and its settings. These files cannot force a standalone chat, raw API model, disabled custom-instruction feature, or tool without repository access to read local files. In that situation, provide `AGENTS.md` and the wiki files as context, or configure that host to load them. Restart or reload the coding tool's project instructions after changing these files. Verification should ask it which quickstart and topic pages it actually read; this setup does not claim that every vendor's client has been tested.

## Read and update with Codex or Claude Code

After the first initialization, ask Codex or Claude Code:

```text
Update this repository's OpenWiki from the current source and tests.
Keep the wiki in Traditional Chinese (zh-TW).
```

For a repository without a wiki, replace `Update` with `Initialize`. Both hosts drive the same OpenWiki lifecycle over the same `openwiki/` pages, Claims and page manifest, so either can continue the wiki the other last updated. Completion metadata records which host finished the run. The integration uses the coding agent's existing session; it does not need a separate model API key. OpenWiki controls its resumable page queue, Claims, source provenance, indexes and completion metadata. Let the integration maintain those files instead of editing them manually.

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

`npm run wiki -- --help` exposes the standalone CLI. Standalone AI generation has its own model-provider setup; the Codex and Claude Code workflow above uses the host session instead.

## OpenWiki updates after a merge

Feature PRs update the hand-written docs that describe the change. After a merge or other push to `main`, OpenWiki uses the latest `main` and its full Git history to update the Traditional Chinese wiki. It runs one update at a time. A push that changes only `openwiki/` skips generation, so merging a wiki PR does not start another update. [OpenWiki workflow](../.github/workflows/openwiki-update.yml)

The workflow creates or updates a single `openwiki/update` PR when a completed run changes the wiki. The PR contains only files under `openwiki/`. Review the pages, Claims, and source commit before merging. A failed generation or validation leaves any existing PR unchanged.

To enable generation, add an OpenAI API key as the repository Actions secret `OPENAI_API_KEY`. In GitHub **Settings → Actions → General → Workflow permissions**, allow GitHub Actions to create and approve pull requests. The workflow uses that setting to create PRs and leaves approval and merging to maintainers. Repository policy may require a maintainer to approve the CI run on the generated PR. [GitHub Actions settings](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/enabling-features-for-your-repository/managing-github-actions-settings-for-a-repository) · [Workflow-created PRs](https://docs.github.com/en/actions/concepts/security/github_token#when-github_token-triggers-workflow-runs)

The standalone runner uses the OpenAI API with `gpt-5.4-mini` by default. Set the Actions variable `OPENWIKI_MODEL_ID` to choose another model available to the configured key. OpenWiki sends source context needed for generation to the configured model provider. If the key is missing, the run shows a warning and skips generation before installing dependencies. After setting up the key, or to recover from a failed run, select **Actions → OpenWiki Update → Run workflow** on `main`.
