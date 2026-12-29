<img src=".github/banner.svg" alt="FPVdev OSD Editor" width="100%">

Free browser tools for FPV OSD with Betaflight, INAV and ArduPilot. Your files stay on your computer.

**[Open the app](https://fpvdev.github.io/osd-editor/)**

## Tools

### [OSD Font Editor](https://fpvdev.github.io/osd-editor/font/)

- Edit fonts for Walksnail Avatar, HDZero, wtfos and HaloOS, or create one from scratch
- Change the typeface, icon style, crosshair and logo, or replace any icon with your own
- Preview the font on real OSD screens
- Export it, or write it to the SD card or over USB

### [OSD Editor](https://fpvdev.github.io/osd-editor/osd/)

- Arrange the OSD for HD goggles and analog video, drawn as the firmware draws it
- Convert layouts between ArduPilot, INAV and Betaflight
- Read and write the flight controller over USB, or use a parameter file or a CLI dump

### [OSD Overlay](https://fpvdev.github.io/osd-editor/overlay/)

- Put the OSD from an ArduPilot `.bin` log, or a blackbox log of INAV or Betaflight, over the clean video of the air unit
- Or use the `.osd` file that the goggles saved (Walksnail, DJI with wtfos, OpenIPC), and move or hide its elements
- Match the log with the video automatically by the turns of the aircraft
- Move, add and remove elements, show the sticks of the radio, use your own font and crop the video
- Save an MP4, or only the OSD with a transparent background for a video editor
- Open only the log or the `.osd` file to save its OSD without a video

### [ArduPilot Parameter Editor](https://fpvdev.github.io/osd-editor/params/)

- Search and edit parameters with their descriptions, ranges and units
- Compare with another file or a flight controller, and write only what you select
- Move parameters between ArduPilot 4.4 – 4.7

## Browsers

Chrome or Edge on a computer is recommended: writing to USB goggles and SD cards works only there. Flight controllers can also be connected in Firefox 151 or newer.

Remove the propellers before you connect a flight controller.

## Development

Requires Node.js 22 or newer.

```bash
npm install
npm run dev
```

Before a pull request, run `npm test`, `npm run lint` and `npm run format`.

The `npm run update-*` commands rebuild icons, symbol codes and firmware data. Those that need the firmware sources take a path: `npm run update-osd-reference -- <path to ArduPilot>`.

## Contributing

Issues and pull requests are welcome. If a file does not open, please attach it.

## Donate

All the tools are free. If they help you, you can [donate on Ko-fi](https://ko-fi.com/sorokin0andrey).

## Acknowledgements

- OSD code of [ArduPilot](https://github.com/ArduPilot/ardupilot), [Betaflight](https://github.com/betaflight/betaflight) and [INAV](https://github.com/iNavFlight/inav) (GPL-3.0)
- [msp-osd](https://github.com/fpv-wtf/msp-osd), [hd_fpv_osd_font_tool](https://github.com/shellixyz/hd_fpv_osd_font_tool) and [hdzero-osd-font-library](https://github.com/hd-zero/hdzero-osd-font-library)
- Icons by [Lucide](https://lucide.dev) (ISC), [Phosphor](https://phosphoricons.com) (MIT) and [Pixelarticons](https://pixelarticons.com) (MIT), typefaces by [Fontsource](https://fontsource.org) (OFL)

## License

[GPL-3.0-or-later](LICENSE)
