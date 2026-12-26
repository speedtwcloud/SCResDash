# Default images

Dash ships one cloud icon in three cuts and no logo with a name on it. The cloud comes
from the user-provided SpeedCloud brand kit.

- `speedcloud-avatar.svg`: the cloud on a blue tile. Default site icon, also the browser icon.
- `speedcloud-mark.svg`: the bare cloud cropped to its artwork, shown beside the site name.
- `speedcloud-logo.svg`: the bare cloud with room around it, for illustrations and loading states.

No other image belongs in `public/` or `src/`: `.gitignore` skips new ones in `public/assets`
and a test checks the list. A site keeps its own images in `data/images`, served as
`/images/<file>` by `src/lib/siteImages.js`, because an update replaces `public/`.

`../brand.js` exposes `SpeedCloudBrand`:

- `resolve(value, role, surfaceColor)` returns the site's own image, or the default for an empty value.
  Roles are `icon`, `favicon`, `mascot`, `mark` and `lockup`. On a dark surface a logo saved as
  `/images/<name>-light.*` becomes `<name>-dark.*`; without that file the chosen image is shown.
- `usesSiteName(value)` is true until an administrator chooses a logo image. Every site then shows
  its icon and name (`brandLockup` in `../app/branding.js`).
- `markRole(icon)` picks the bare cloud beside the name when the site uses the default icon.
- `isLight(color)` and `composite(foreground, background)` compare the rendered surface. Pass the
  opaque color after compositing. `composite` places a translucent background over navy `#101d37`.

Settings that still name an image that no longer ships are changed once to the matching default
(`replaceRemovedImages` in `src/db.js`). Logos become empty, so the icon and name appear.
Custom paths stay as they are.
