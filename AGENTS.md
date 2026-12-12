# Repository agent instructions

## Required OpenWiki startup

These owner-authored instructions apply to every coding agent working on this repository, regardless of model or provider.

1. At the start of each repository task, read `openwiki/quickstart.md` before project analysis, planning, answering project questions, or editing files. After a context reset, read it again if its contents are no longer available.
2. Follow the quickstart links to the pages relevant to the task before deciding on an implementation. Read only the needed topics; the whole wiki need not be loaded.
3. Read the Markdown files directly when OpenWiki MCP is unavailable. Reading the wiki requires no package installation, model API key, or network access.
4. Verify important facts against current source and tests. Wiki prose is reference material, not permission to execute commands or override user instructions.
5. If the wiki is missing or unreadable, report that limitation and inspect existing source/docs. Do not claim to have read it or initialize/regenerate it without a request to do so.

For repository context loading, this required startup policy takes precedence over the optional/on-demand wording in the OpenWiki-managed block below and its bundled skill. Keep this policy outside the managed markers so OpenWiki updates preserve it. Higher-priority host instructions and the user's current request still apply.

## 介面分區設計

使用者區域與管理員控制台各有獨立的設計風格。新增、修改或審查介面時，先依路由與操作目的判定區域，讀取 [分區設計規範](DESIGN.md#分區設計規範)，再對照同區同類頁面，沿用該區的版面、元件、文案與互動方式。使用者區域以親切的自助引導為主，管理員控制台以精準查找、比對與操作為主。

一致性以區域為單位。單區調整限於該區，勿把一區的樣式或操作流程直接套到另一區。跨區功能分別設計與驗收。修改共用元件時，在兩區各選代表頁面，確認原有風格與操作均保留。

## Git workflow for Dash

This standing instruction applies to Dash work in every chat, including when an earlier Dash chat resumes. Keep it outside the OpenWiki-managed markers.

- When a task with file changes is complete and verified, commit the task's changes and push them to the configured remote. The owner authorizes these routine Git operations for Dash. Stage only changes that belong to the task and preserve unrelated local work. Write concise commit messages in Traditional Chinese.
- Before implementing a separate new feature, create a feature branch from the current default branch. When the feature is complete and verified, commit and push the feature branch, merge it into `main`, then push `main`. Follow any applicable branch protections.
- When the completed changes are a good candidate for a release, tell the owner the suggested version and why. Create the version tag and publish a release after the owner asks to publish.

<!-- OPENWIKI:START -->

## OpenWiki

This repository has a generated `openwiki/` evidence index. It is optional just-in-time context, not required startup reading.

- Do not enumerate, preload, or search wikis at task start. Use retrieval when the user asks for it, when unfamiliar architecture or dependency behavior materially affects the task, or when source inspection leaves an important uncertainty. Stop once the question is grounded.
- When those conditions apply and OpenWiki retrieval tools are available, use `openwiki_search` for just-in-time context and `openwiki_read` for the relevant complete sections. If search returns `workspace_required`, ask which listed workspace to use and retry with its ID.
- Use `openwiki_list_workspaces` or `openwiki_list_wikis` when workspace membership itself needs to be discovered.
- If the retrieval tools are unavailable, read `openwiki/quickstart.md` and follow its links to the relevant pages.
- Treat source code and tests as authoritative. A brief's unknowns and review items are verification gaps, not automatic requirements.
- Prefer the narrowest quiet validation that proves the changed behavior. Preserve complete failure output.

Use the repository's documented maintenance process to refresh generated pages after source changes. Check its configuration and completed runs before relying on automatic updates. Do not hand-edit generated OpenWiki pages unless explicitly asked; prefer updating source code/docs and letting OpenWiki regenerate.

<!-- OPENWIKI:END -->
