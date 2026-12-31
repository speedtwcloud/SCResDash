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

For a repository without a wiki, replace `Update` with `Initialize`. Both hosts drive the same OpenWiki lifecycle over the same `openwiki/` pages, Claims and page manifest, so either can continue the wiki the other last updated. Completion metadata records which host finished the run. The integration uses the coding agent's existing session; it does not need a separate model API key. OpenWiki controls its resumable page queue, Claims, source provenance, indexes and completion metadata. Let the integration maintain those files instead of editing them manually. [Keeping the wiki current](#keeping-the-wiki-current) covers when and where to run an update.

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

## Keeping the wiki current

[AGENTS.md](../AGENTS.md#openwiki-維護) decides when the wiki is updated. This section is the procedure. Updates run in a local Codex or Claude Code session through the OpenWiki integration and use that tool's signed-in session. There is no CI generation and no model API key. A completed run records its baseline commit in `openwiki/.last-update.json`; the next run covers every change since that commit, so small changes need no separate backlog.

### Check the status

`npm run wiki:status` compares that baseline with Git history. It calls no model and writes no files.

| State | Meaning | `--strict` |
| --- | --- | --- |
| 已同步 (synced) | The last run completed in zh-TW and nothing outside `openwiki/` and `.openwikiignore` changed since its baseline | passes |
| 有累積變更 (behind) | Source files changed since the baseline. The report lists the commits, the files, new files that no Claim cites yet, and pages whose Claims cite changed files. It recommends an update once the oldest uncovered commit is 7 days old | fails |
| 更新中斷 (interrupted) | The last run is marked interrupted, or a worktree of this repository holds `openwiki/.run.json` | fails |
| 無法判斷 (unknown) | The metadata is missing or invalid, or the baseline commit is not in local history | fails |

The command also resolves every source citation in the Claims with OpenWiki's own check, separately from the Git state. OpenWiki hashes the exact bytes of a file, so the same text with different line endings looks changed to it.

| Citations | Meaning | `--strict` |
| --- | --- | --- |
| 有效 | Every citation resolves to the text it was written from | passes |
| 只有換行不同 | The cited text is the same and only LF or CRLF differs. Do not update the wiki from this checkout, because OpenWiki would treat these Claims as changed | passes |
| 失效 | The cited text changed or cannot be found | fails |
| 無法檢查 | The OpenWiki package is missing or its internal API changed | fails |

When a citation is no longer valid, find out why before touching it: read the cited lines and correct the text or the line range. Never widen a citation to a whole file just to make the check pass, because it then stops pointing at the evidence.

Without `--strict` the command always exits 0. With `--strict` it also fails on any uncommitted change, including generated `openwiki/` files that still need their commit, and when the OpenWiki package is not installed. The report ends with whether this checkout can run an update: it must be clean, at the local `origin/main`, and free of runs in other worktrees.

With `npm ci` done, the command uses the pinned OpenWiki package's `.openwikiignore` matcher and cross-checks a synced result against OpenWiki's own no-op preflight. Without it, the command falls back to Git and labels its counts approximate. `tests/wiki-status.test.js` fails if an OpenWiki upgrade removes the helpers it uses; update `scripts/wiki-status.js` together with the upgrade.

### Run an update

1. Choose a checkout. Use the main folder only when `npm run wiki:status` says it can run an update; files with other line endings than Git checks out make it say no. Otherwise create a dedicated worktree, for example `git worktree add --detach tmp/wiki-update origin/main`, then run `npm ci` and `npm run wiki:setup` there. Start Codex or Claude Code in that checkout so its OpenWiki integration loads.
2. Run `git fetch origin` and `npm run wiki:status`. Continue only when it says this checkout can run an update. Only one session updates at a time; the command sees runs in this repository's worktrees on the same computer.
3. Ask the tool:

   ```text
   Update this repository's OpenWiki for changes since its last successful run.
   Keep the wiki in Traditional Chinese (zh-TW).
   ```

4. If the run stops, for example at a usage limit, resume it later from the same checkout with the same request. Codex and Claude Code can continue each other's run there, and completed pages are kept.
5. Run `npm run check:docs` and `git diff --check`. Commit only `openwiki/` and name the source commit in the message, for example `更新 OpenWiki 知識庫（來源 abc1234）`. Before that commit, `wiki:status` reports the `openwiki/` files waiting to be committed.
6. Run `npm run wiki:status -- --strict` on the commit and push to `main` only when it passes. A dedicated worktree pushes with `git push origin HEAD:main` and can then be removed. Do not rerun the update just to confirm a no-op: even a no-op run rewrites the timestamps in `.last-update.json` and `.page-manifest.json`, so `wiki:status` is the check.

### Resolve a push conflict

Keep finished work and never combine generated files from two runs.

- `main` moved with code only: rebase the wiki commit onto it and push. The new code becomes the next accumulated change.
- `main` also received a wiki update: push your commit to a backup branch first. Compare the two `.last-update.json` baselines with `git merge-base --is-ancestor`, keep the whole `openwiki/` directory from the newer one, then run `npm run wiki:status` and update incrementally if it is still behind.

### Sessions that cannot update

Cloud sessions, tools without the OpenWiki integration and checkouts that are not clean leave `openwiki/` unchanged. When Node is available they run `npm run wiki:status`, then report "Wiki：待更新" with the affected pages. The next session that can update covers those commits from the baseline.
