# SpeedCloud brand assets

These eight SVG files are the default images of the interface, taken from the
user-provided brand kit. No other image belongs in `public/assets`: `.gitignore`
skips new ones and a test checks the list. A site keeps its own images in `data/images`,
served as `/images/<file>` by `src/lib/siteImages.js`, because an update replaces `public/`.

- `speedcloud-avatar.svg`: compact menu and membership icons.
- `speedcloud-header-light.svg` / `speedcloud-header-dark.svg`: outlined gradient
  wordmarks from the supplied `SVG/Website` kit, used in the login navigation,
  dashboard masthead, and mobile top bar. The variant follows the actual surface.
- `speedcloud-stacked-light.svg` / `speedcloud-stacked-dark.svg`: original 4:3
  artwork for the loading screen, following the active background.
- `speedcloud-favicon.svg`: dedicated small browser icon from `SVG/Icons`, used when no site icon is configured.
- `speedcloud-mark.svg`: the cloud from `speedcloud-logo.svg` cropped to its artwork, shown beside the site name.
- `speedcloud-logo.svg`: transparent smiling cloud for hero and empty-state illustrations.

`../brand.js` exposes `SpeedCloudBrand.resolve(value, role, surfaceColor)`,
`SpeedCloudBrand.isLight(color)`, and `SpeedCloudBrand.composite(foreground, background)`.
Roles are `icon`, `favicon`, `lockup`, `stacked`, `mascot`, and `mark`.
The bundled wordmarks spell SpeedCloud, so they appear only on a site with that name.
Other sites show their icon and name (`brandLockup` in `../app/branding.js`) unless an
administrator chooses a logo image. `usesSiteName(value, siteName)` and `markRole(icon)` decide this.
The resolver uses the supplied URL as-is, including custom URLs. An empty URL selects a default. The new built-in `speedcloud-header-light.svg`
path adapts to the rendered surface; choosing another path uses that exact image.
On first startup after the branding settings update, the database migrates known
old default image paths and palette colors to the current assets once. Custom
paths and colors are preserved, and later choices are never rewritten by that
migration. A second one-time update changes settings that still point at an image that
no longer ships to the closest default (`replaceRemovedImages` in `src/db.js`).

`isLight` accepts hex and RGB colors and compares linear relative luminance;
pass the actual opaque surface color after any compositing. An unknown color uses
the pale blue/purple gradient variant.
`composite` accepts hex/RGB/RGBA surfaces and returns an opaque RGB color suitable
for contrast decisions. It composites a translucent background over navy `#101d37`;
missing or unrecognized foreground colors leave the background unchanged.
