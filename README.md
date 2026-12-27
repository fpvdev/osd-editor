<img src=".github/banner.svg" alt="FPVdev OSD Editor" width="100%">

A browser app for FPV OSD. It edits fonts for Walksnail Avatar, HDZero and wtfos goggles with Betaflight, INAV and ArduPilot, arranges their OSD screens for HD goggles and analog video, converts them from one firmware to another, and edits ArduPilot parameters. Everything runs locally, so your files are never uploaded.

**[Open the app](https://fpvdev.github.io/osd-editor/)**

## Features

### OSD Font Editor

- **Open** a font from a file or a ZIP archive, by drag and drop, or from a link
- **Continue** later: fonts are saved in your browser as you edit, with undo and redo
- **Preview** it on OSD screens that are drawn as the firmware draws them in flight and cover every symbol
- **Replace any icon** with your own PNG or SVG, or with an icon from the built-in library in any of the styles
- **Change the typeface** of all characters and of the words in icons, such as units and captions, with a search over 2,300 open-source typefaces from [Fontsource](https://fontsource.org) or your own TTF, OTF or WOFF
- **Change the icon style** in one step: outline, bold, solid, two-tone, color, pixel, 3D or 3D color
- **Pick a crosshair, a horizon line and a compass** from ready styles, in any color
- **Ask AI** for a style of your own: copy the prompt into any assistant and open the file it makes. The app itself sends nothing
- **Set your logo** from text or an image
- **Copy glyphs** from another font, one by one or in groups, even between firmwares
- **Create a font from scratch** with a complete set of text and icons
- **Export** to Walksnail Avatar, HDZero, wtfos and HaloOS
- **Write to the goggles** with wtfos or HaloOS over USB, or straight to the SD card of Walksnail, HDZero and wtfos goggles
- Search glyphs by name, code or firmware constant
- Share a font with `?url=<link to font>`

### OSD Editor

- **Convert** a layout between ArduPilot, INAV and Betaflight, or to other goggles. Elements move to the new grid, and the app lists the ones that the other firmware does not have
- **Open** a `dump` or `diff` from the CLI of Betaflight or INAV or a parameter file of ArduPilot, or start a new layout
- **See the screens** exactly as Betaflight 2026.12, INAV 9.1 and ArduPilot 4.7 draw them, on the grid of your goggles or on analog video, in flight, with warnings and on the ground
- **Drag elements** with the mouse or move them with the arrow keys, one by one or in groups, with undo and redo
- **Align** an element with the screen, or several elements with each other, over an optional grid and center lines
- **Find problems**: elements that overlap or do not fit the goggles
- **Copy** elements or a whole screen to another screen, or fit a screen to another grid
- **Import** screens into the open layout from a recent layout, a file or a flight controller
- **Change** units, warnings, symbols and other OSD settings
- **Preview with your font** from a file, a link or the recent fonts, and with the analog fonts of the firmware or your own MCM file
- **Export** only the OSD, only the changes, or the whole file. Betaflight and INAV get a text to paste into the CLI
- **Connect a flight controller** with ArduPilot, INAV or Betaflight over USB to read its screens and write only what is different, with a check of each value and an optional backup
- **Continue** later: layouts are saved in your browser as you edit

| Goggles                     | ArduPilot                                      | INAV, `osd_video_system`                           | Betaflight, `vcd_video_system`                     |
| --------------------------- | ---------------------------------------------- | -------------------------------------------------- | -------------------------------------------------- |
| DJI O3 / O4                 | 53 × 20 for any `OSDn_TXT_RES`                 | 53 × 20, `DJI_NATIVE` or `BFHDCOMPAT`              | 53 × 20, `HD`                                      |
| DJI O3 / O4 with a UHD font | 60 × 22                                        |                                                    |                                                    |
| HD goggles with 30 × 16     |                                                | `BF43COMPAT`                                       | Not `HD`, with `osd_displayport_device = MSP`      |
| Walksnail Avatar            | 53 × 20 for any `OSDn_TXT_RES`                 | 53 × 20, `AVATAR`                                  | 53 × 20, `HD`                                      |
| HDZero                      | 30 × 16 or 50 × 18, by `OSDn_TXT_RES`          | 50 × 18, `HDZERO`                                  | 50 × 18, `HD`                                      |
| wtfos                       | 30 × 15, 50 × 18 or 60 × 22, by `OSDn_TXT_RES` | 60 × 22, `DJIWTF`                                  | 60 × 22, `HD`                                      |
| Analog video, MAX7456       | 30 × 16 with PAL, 30 × 13 with NTSC            | 30 × 16 with `PAL` and `AUTO`, 30 × 13 with `NTSC` | 30 × 16 with `PAL` and `AUTO`, 30 × 13 with `NTSC` |

### ArduPilot Parameter Editor

- **Open** a parameter file or read all parameters from a flight controller over USB
- **Search** by name and description, with ArduPilot 4.7 descriptions, ranges and units built in
- **Pick values** from lists and options from checkboxes instead of numbers
- **Compare** with a file, a flight controller or a recent file, see only the differences, and take the values you select
- **See what is not default**: a flight controller also sends the default values
- **Write** only the parameters you select, with a check of each value and an optional backup. Calibration of another vehicle is not selected
- **Move between versions**: names and units from ArduPilot 4.4 to 4.7 are converted, and parameters that the firmware does not have are skipped
- **Export** everything, only the changes, or only what is not default
- **Continue** later: files are saved in your browser as you edit, with undo and redo

### USB connection

USB works in Chrome, Edge and Firefox 151 or newer on a computer. Close Mission Planner, the configurator and other programs that use the port, and remove the propellers. Nothing is written while the vehicle is armed.

INAV and Betaflight are read and written through their CLI, so the flight controller restarts after reading and after writing. If it does not accept one of the settings, nothing is saved.

## Installing a font on the goggles

Export writes a ZIP with both the 720p and the 1080p version. Unpack it into the root of the goggles SD card.

| System                    | Files                                                                                              |
| ------------------------- | -------------------------------------------------------------------------------------------------- |
| Walksnail Avatar          | `userfont/<name>_24.png`, `userfont/<name>_36.png`, `userfont/font_update.ini`                     |
| HDZero                    | `resource/OSD/FC/BTFL_000.bmp`, `BTFL_FHD_000.bmp` (or `INAV`, `ARDU`)                             |
| wtfos                     | `font_btfl_hd.png`, `font_btfl.png` (or `font_inav`, `font_ardu`)                                  |
| wtfos, msp-osd 0.7 – 0.11 | `font_bf_hd.bin`, `font_bf_hd_2.bin`, `font_bf.bin`, `font_bf_2.bin` (or `font_inav`, `font_ardu`) |

- **Walksnail:** in Chrome and Edge, Export can also write the font to the card itself. It keeps the other fonts and adds the new one to `font_update.ini`, up to the 16 that the goggles show. Then open Settings › Display › Font Update in the goggles and choose the custom font. If you unpack the ZIP onto a card with fonts, add the entry to the existing file yourself.
- **HDZero:** the goggles read two pages and cannot show half-transparent pixels, so soft edges and shadows look sharper. The glyph table in Export shows the result. In Chrome and Edge, Export can also write the font to the card itself. It replaces the font of the chosen firmware on the card. Delete the file to get the built-in font back.
- **wtfos:** in Chrome and Edge, Export can also write the font to the card, or over USB into the goggles, where it works without a card. USB needs msp-osd 0.12 or newer. Close DJI Assistant 2 and the wtfos configurator, and restart the goggles after writing. A font on the card goes before the one in the goggles.
- **HaloOS:** Export writes the font over USB, without a card. It needs HaloOS 0.9.147 or newer and Chrome or Edge. Choose a mode with ADB under HaloOS › USB Mode, close DJI Assistant 2, and after writing choose Custom under Settings › Display › OSD font. Windows needs the WinUSB driver once.
- **Another font on the screen:** the goggles keep a font for each firmware. If they show the INAV font with ArduPilot, choose INAV under "Use for" in Export.
- **wtfos and HaloOS:** message colors in Betaflight need `set displayport_msp_fonts = 0,1,2,3`.

## Supported formats

| System                                  | File | Glyph size   | Layout                                                         |
| --------------------------------------- | ---- | ------------ | -------------------------------------------------------------- |
| Walksnail Avatar, wtfos (msp-osd 0.12+) | PNG  | 24×36, 36×54 | 256 rows, 1 to 4 pages side by side or stacked                 |
| HDZero                                  | BMP  | 24×36, 36×54 | 16×32 grid, 0 or 6 px gap, `rgb(127, 127, 127)` is transparent |
| wtfos (before msp-osd 0.12)             | BIN  | 24×36, 36×54 | Raw RGBA, 256 glyphs per file                                  |

To open a two-page BIN font, select both files at once, for example `font_hd.bin` and `font_hd_2.bin`.

Links must point to a host that allows cross-origin requests. GitHub file links work as they are.

## Development

Requires Node.js 22 or newer.

```bash
npm install
npm run dev
```

| Command                                                       | Description                                                                                  |
| ------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `npm run build`                                               | Type-check and build to `dist`                                                               |
| `npm test`                                                    | Run the tests                                                                                |
| `npm run lint`                                                | Run the linter                                                                               |
| `npm run format`                                              | Format the code with Prettier                                                                |
| `npm run update-icons`                                        | Rebuild the icon packs from the icon libraries                                               |
| `npm run update-symbols`                                      | Refresh symbol codes from the firmware sources on GitHub                                     |
| `npm run update-betaflight-reference -- <path to Betaflight>` | Draw test frames with the original Betaflight code, needs clang                              |
| `npm run update-inav-reference -- <path to INAV>`             | Draw test frames with the original INAV code, needs clang and Ruby                           |
| `npm run update-osd-reference -- <path to ArduPilot>`         | Draw test frames with the original ArduPilot code, needs a C++ compiler                      |
| `npm run update-param-docs -- <path to ArduPilot>`            | Rebuild the parameter descriptions and show which names and units have changed, needs Python |

After an update of ArduPilot, add the renamed parameters from the report to `src/lib/ardupilot/versions.ts`, so that files still move between versions.

Symbol codes come from [Betaflight](https://github.com/betaflight/betaflight/blob/master/src/main/drivers/osd_symbols.h), [INAV](https://github.com/iNavFlight/inav/blob/master/src/main/drivers/osd_symbols.h) and [ArduPilot](https://github.com/ArduPilot/ardupilot/blob/master/libraries/AP_OSD/AP_OSD_Backend.h). If ArduPilot is set to use Betaflight or INAV symbols in `MSP_OPTIONS`, pick that firmware in the editor.

Pushes to `main` are deployed to GitHub Pages. In the repository settings, set **Pages → Source** to **GitHub Actions**.

## Contributing

Issues and pull requests are welcome. If a font does not open, please attach the file or a link to it.

## Acknowledgements

- [ArduPilot](https://github.com/ArduPilot/ardupilot), whose OSD code and parameter descriptions are used here (GPL-3.0)
- [Betaflight](https://github.com/betaflight/betaflight) and [INAV](https://github.com/iNavFlight/inav), whose OSD code is used here (GPL-3.0)
- [msp-osd](https://github.com/fpv-wtf/msp-osd)
- [hd_fpv_osd_font_tool](https://github.com/shellixyz/hd_fpv_osd_font_tool)
- [hdzero-osd-font-library](https://github.com/hd-zero/hdzero-osd-font-library)
- Icons by [Lucide](https://lucide.dev) (ISC), [Phosphor](https://phosphoricons.com) (MIT) and [Pixelarticons](https://pixelarticons.com) (MIT), typefaces by [Fontsource](https://fontsource.org) (OFL)

Fonts opened in the app belong to their authors and keep their own licenses.

## License

[GPL-3.0-or-later](LICENSE)
