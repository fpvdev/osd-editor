<img src=".github/banner.svg" alt="FPVdev OSD Editor" width="100%">

A browser app for HD FPV OSD fonts. It works with Walksnail Avatar, HDZero and wtfos fonts for Betaflight, INAV and ArduPilot. Everything runs locally, so your files are never uploaded.

**[Open the app](https://fpvdev.github.io/osd-editor/)**

## Features

- **Open** a font from a file or a ZIP archive, by drag and drop, or from a link
- **Continue** later: fonts are saved in your browser as you edit, with undo and redo
- **Preview** it on animated OSD screens that cover every symbol of each firmware
- **Replace any icon** with your own PNG or SVG, or with an icon from the built-in library in any of the styles
- **Change the typeface** of all characters and of the words in icons, such as units and captions, with a search over 2,300 open-source typefaces from [Fontsource](https://fontsource.org) or your own TTF, OTF or WOFF
- **Change the icon style** in one step: outline, bold, solid, two-tone, color, pixel, 3D or 3D color
- **Pick a crosshair, a horizon line and a compass** from ready styles, in any color
- **Ask AI** for a style of your own: copy the prompt into any assistant and open the file it makes. The app itself sends nothing
- **Set your logo** from text or an image
- **Copy glyphs** from another font, one by one or in groups, even between firmwares
- **Create a font from scratch** with a complete set of text and icons
- **Export** to Walksnail Avatar, HDZero and wtfos / HaloOS
- Search glyphs by name, code or firmware constant
- Share a font with `?url=<link to font>`

## Installing a font on the goggles

Export writes a ZIP with both the 720p and the 1080p version. Unpack it into the root of the goggles SD card.

| System | Files |
| --- | --- |
| Walksnail Avatar | `userfont/<name>_24.png`, `userfont/<name>_36.png`, `userfont/font_update.ini` |
| HDZero | `resource/OSD/FC/BTFL_000.bmp`, `BTFL_FHD_000.bmp` (or `INAV`, `ARDU`) |
| wtfos / HaloOS | `font_btfl_hd.png`, `font_btfl.png` (or `font_inav`, `font_ardu`) |

- **Walksnail:** if the card already has other fonts, add the new entry to the existing `font_update.ini`.
- **HDZero:** the goggles read two pages and have no translucency. The export preview shows the result.
- **wtfos:** message colors in Betaflight need `set displayport_msp_fonts = 0,1,2,3`.

## Supported formats

| System | File | Glyph size | Layout |
| --- | --- | --- | --- |
| Walksnail Avatar, wtfos (msp-osd 0.12+) | PNG | 24×36, 36×54 | 256 rows, 1 to 4 pages side by side or stacked |
| HDZero | BMP | 24×36, 36×54 | 16×32 grid, 0 or 6 px gap, `rgb(127, 127, 127)` is transparent |
| wtfos (before msp-osd 0.12) | BIN | 24×36, 36×54 | Raw RGBA, 256 glyphs per file |

To open a two-page BIN font, select both files at once, for example `font_hd.bin` and `font_hd_2.bin`.

Links must point to a host that allows cross-origin requests. GitHub file links work as they are.

## Development

Requires Node.js 22 or newer.

```bash
npm install
npm run dev
```

| Command | Description |
| --- | --- |
| `npm run build` | Type-check and build to `dist` |
| `npm test` | Run the tests |
| `npm run lint` | Run the linter |
| `npm run update-icons` | Rebuild the icon packs from the icon libraries |
| `npm run update-symbols` | Refresh symbol codes from the firmware sources on GitHub |

Symbol codes come from [Betaflight](https://github.com/betaflight/betaflight/blob/master/src/main/drivers/osd_symbols.h), [INAV](https://github.com/iNavFlight/inav/blob/master/src/main/drivers/osd_symbols.h) and [ArduPilot](https://github.com/ArduPilot/ardupilot/blob/master/libraries/AP_OSD/AP_OSD_Backend.h). If ArduPilot is set to use Betaflight or INAV symbols in `MSP_OPTIONS`, pick that firmware in the editor.

Pushes to `main` are deployed to GitHub Pages. In the repository settings, set **Pages → Source** to **GitHub Actions**.

## Contributing

Issues and pull requests are welcome. If a font does not open, please attach the file or a link to it.

## Acknowledgements

- [msp-osd](https://github.com/fpv-wtf/msp-osd)
- [hd_fpv_osd_font_tool](https://github.com/shellixyz/hd_fpv_osd_font_tool)
- [hdzero-osd-font-library](https://github.com/hd-zero/hdzero-osd-font-library)
- Icons by [Lucide](https://lucide.dev) (ISC), [Phosphor](https://phosphoricons.com) (MIT) and [Pixelarticons](https://pixelarticons.com) (MIT), typefaces by [Fontsource](https://fontsource.org) (OFL)

Fonts opened in the app belong to their authors and keep their own licenses.

## License

[MIT](LICENSE)
