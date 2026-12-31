# SCResDash Language Files

The built-in interface text lives here, one folder per language. Each folder has a `manifest.json` and several JSON files grouped by area, so pages, dialogs and error messages stay easy to find.

- To change or add text in Dash itself, follow [Adding or Changing Text](#adding-or-changing-text).
- To add a language to one site, build a language package instead. See [the plugin guide](https://github.com/speedtwcloud/SCResDash/blob/v1.1.1/docs/PLUGINS.md#語言包) (Traditional Chinese). It can translate only part of the text and does not change these files.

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
        update.json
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
```

`en-US` has the same files and keys. The app loads the files listed in `manifest.json`, so a new JSON file has no effect until it is listed there.

## Adding or Changing Text

1. Add or change the key in `zh-TW`.
2. Make the same change in `en-US`. Use the same variables, such as `{count}`; their order in the sentence may differ.
3. If you create a new JSON file, add it to both `manifest.json` files and to the tree above.
4. Run `npm run check`. It fails when the two languages differ in files, keys or variables, or when the browser code calls `t()` with a literal key that does not exist. It cannot check keys built at run time or the wording, so look at the page as well.

Keep user-facing text short. Avoid implementation words such as API, Dash or Panel on member pages unless the member needs them.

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
- `errors.*`: user-facing error explanations.

## manifest.json

This example is shortened. The real file lists every JSON file in the folder.

```json
{
  "code": "en-US",
  "name": "English",
  "nativeName": "English",
  "englishName": "English",
  "locale": "en-US",
  "direction": "ltr",
  "version": 1,
  "fallback": "zh-TW",
  "files": ["common.json", "auth/login.json"]
}
```

- `code`: language code used by user settings and localStorage.
- `name`: label in the language menu. `nativeName` is used when `name` is missing.
- `locale` / `direction`: set on the page as its language and text direction.
- `fallback`: language loaded together with this one. Its text is used for keys this language does not have. `zh-TW` uses `null`.
- `files`: JSON files to load, relative to the language folder. Use `/` between folders, end with `.json`, and do not use absolute paths or `..`.

Every listed file must load. If one is missing or is not valid JSON, Dash shows another built-in language instead.
