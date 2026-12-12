# Third-party code and data

This repository (the THUG2 content pipeline, MIT - LICENSE) contains, is derived in part from, or downloads the
following. Their licences apply to those parts. The level converters and thug2-level-converter-core (its
CPython-derived helpers) have their own THIRD_PARTY_NOTICES.md.

| Component | Where | Licence |
|---|---|---|
| Anton (The Anton Project Authors), IBM Plex Mono and IBM Plex Sans (IBM Corp.) - from https://github.com/google/fonts (ofl/anton, ofl/ibmplexmono, ofl/ibmplexsans) | `fonts/*.ttf`, copied into the data overlay's frontend\fonts by `menu_level/make_menu_level.ts` (`IBMPlexSans-Regular.ttf` is the variable IBMPlexSans[wdth,wght].ttf renamed) | SIL Open Font License 1.1 - `fonts/OFL-*.txt` |
| PartyMod v1.0.4 (PARTYMANX) - https://github.com/PARTYMANX/partymod-thug2: its `patches/keyboard.bps` (the on-screen keyboard's keys on PC) | `menu_level/partymod_keyboard.bps`, applied by `menu_level/make_menu_level.ts` (`keyboard_qwerty.ts`) to the user's own keyboard script for the data overlay's | MIT - below |
| NeverScript (byxor; THUG2 fork by violetvandal) - https://github.com/violetvandal/NeverScript | **not in this repository**: the tools run the `ns.exe` the THUG2 decomp builds (its `tools\build_neverscript.ps1` downloads it) | no licence; its author's permission - the decomp's THIRD_PARTY_NOTICES.md |

Format references read as documentation only (no code copied): thps-formats (Morten1337, MIT - the decomp's
THIRD_PARTY_NOTICES.md) and io_thps_scene (denetii, no licence).

## PartyMod v1.0.4 (PARTYMANX) (MIT)

Source: https://github.com/PARTYMANX/partymod-thug2 (v1.0.4)

```
MIT License

Copyright (c) 2024 PARTYMANX

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
