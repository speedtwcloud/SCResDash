# SpeedCloud brand assets

The ten `speedcloud-avatar`, `speedcloud-lockup`, `speedcloud-lockup-dark`,
`speedcloud-lockup-dark-preview`, and `speedcloud-logo` SVG/PNG assets are unchanged
copies of the user-provided brand kit.

- `speedcloud-avatar.svg`: compact menu and membership icons.
- `speedcloud-header-light.svg` / `speedcloud-header-dark.svg`: outlined gradient
  wordmarks from the supplied `SVG/Website` kit, used in the login navigation,
  dashboard masthead, and mobile top bar. The variant follows the actual surface.
- `speedcloud-stacked-light.svg` / `speedcloud-stacked-dark.svg`: original 4:3
  artwork for the loading screen, following the active background.
- `speedcloud-favicon.svg`: dedicated small browser icon from `SVG/Icons`, used when no site icon is configured.
- `speedcloud-mark.svg`: the cloud from `speedcloud-logo.svg` cropped to its artwork, shown beside the site name.
- `speedcloud-lockup.svg`: transparent logo with dark lettering for light surfaces.
- `speedcloud-lockup-dark.svg`: transparent logo with white lettering for dark surfaces.
- `speedcloud-logo.svg`: transparent smiling cloud for hero and empty-state illustrations.
- `speedcloud-lockup-dark-preview.*`: preview with a baked dark background; retained for reference, not used in the interface.

`../brand.js` exposes `SpeedCloudBrand.resolve(value, role, surfaceColor)`,
`SpeedCloudBrand.isLight(color)`, and `SpeedCloudBrand.composite(foreground, background)`.
Roles are `icon`, `favicon`, `lockup`, `stacked`, `mascot`, and `mark`.
The bundled wordmarks spell SpeedCloud, so they appear only on a site with that name.
Other sites show their icon and name (`brandLockup` in `../app/branding.js`) unless an
administrator chooses a logo image. `usesSiteName(value, siteName)` and `markRole(icon)` decide this.
The resolver uses the supplied URL as-is, including older bundled assets and custom
URLs. An empty URL selects a default. The new built-in `speedcloud-header-light.svg`
path adapts to the rendered surface; choosing another path uses that exact image.
On first startup after the branding settings update, the database migrates known
old default image paths and palette colors to the current assets once. Custom
paths and colors are preserved, and later choices are never rewritten by that
migration.

`isLight` accepts hex and RGB colors and compares linear relative luminance;
pass the actual opaque surface color after any compositing. An unknown color uses
the pale blue/purple gradient variant. Legacy files remain available for existing external links.
`composite` accepts hex/RGB/RGBA surfaces and returns an opaque RGB color suitable
for contrast decisions. It composites a translucent background over navy `#101d37`;
missing or unrecognized foreground colors leave the background unchanged.
