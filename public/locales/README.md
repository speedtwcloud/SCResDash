# SpeedCloud Locale Packs

SpeedCloud loads language packs from folders under `public/locales/`. Each language folder has one `manifest.json` plus multiple JSON files grouped by area, so admin pages, user pages, dialogs, and error messages can grow without turning into one giant file.

## Folder Layout

```text
public/locales/
  zh-TW/
    manifest.json
    common.json
    community.json
    auth/
      login.json
    dash/
      shell.json
      dashboard.json
      create.json
      resources.json
      redeem.json
      servers.json
      logs.json
    admin/
      admin.json
      servers.json
      settings/
        settings.json
        dashboard.json
        discord.json
        api.json
        pterodactyl/
          pterodactyl.json
          nodes.json
          nests.json
      users.json
      codes.json
      logs.json
    errors/
      app.json
      auth.json
      pterodactyl.json
    dialogs/
      common.json
```

`en-US` mirrors the same file list and keys. The `manifest.json` files are the source of truth for what the app loads; keep the tree above in sync when adding files. `npm run check` compares both manifests, keys and interpolation variables.

## manifest.json

```json
{
  "code": "zh-TW",
  "name": "繁體中文",
  "nativeName": "繁體中文",
  "englishName": "Traditional Chinese",
  "locale": "zh-Hant-TW",
  "direction": "ltr",
  "version": 1,
  "fallback": null,
  "files": ["common.json", "auth/login.json"]
}
```

- `code`: language code used by user settings and localStorage.
- `name` / `nativeName`: label shown in the language selector.
- `fallback`: optional language to load first when a key is missing.
- `files`: JSON files loaded for this language, relative to the language folder.

## Key Style

Use flat keys grouped by feature:

```json
{
  "dashboard.title": "儀表板",
  "dashboard.subtitle": "查看目前資源使用量、伺服器列表與帳戶資訊。"
}
```

Recommended prefixes:

- `common.*`: shared buttons, status words, and resource names.
- `nav.*`: sidebar and navigation labels.
- `login.*`: login page.
- `dashboard.*`, `create.*`, `upgrade.*`, `redeem.*`, `logs.*`, `manage.*`: user pages.
- `admin.*`: admin pages.
- `dialogs.*`: SweetAlert2 dialogs.
- `errors.*`: user-facing error explanations.

## When Adding Text

1. Add the key to `zh-TW`.
2. Add the same key to `en-US`.
3. If you create a new JSON file, add it to every `manifest.json`.
4. Prefer short user-facing text. Avoid implementation words like API, Dash, or Panel on normal user pages unless the user truly needs to know.
