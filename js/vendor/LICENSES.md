# Vendored Third-Party Browser Libraries (`js/vendor/`)

All libraries in `js/vendor/` are self-contained, zero-CDN, permissively licensed (Apache-2.0 or MIT) browser ES modules & AudioWorklet bundles verified safe for offline web and Android WebView distribution.

---

## 1. SpessaSynth (`js/vendor/spessasynth/`)

- **Files:**
  - `spessasynth_lib.js` — from `spessasynth_lib@4.4.12` (bare specifier `"spessasynth_core"` rewritten to `"./spessasynth_core.js"`; trailing `sourceMappingURL` stripped)
  - `spessasynth_processor.min.js` — from `spessasynth_lib@4.4.12` (self-contained AudioWorklet processor; `logFunctions` and `AudioWorkletProcessor`/`registerProcessor` guarded for headless `jsc` module validation; trailing `sourceMappingURL` stripped)
  - `spessasynth_core.js` — from `spessasynth_core@4.4.15` (bare specifiers `"fflate"` / `"stb-vorbis"` rewritten to `"./fflate.js"` / `"./stb_vorbis.js"`; `SpessaLog` guarded with `typeof console !== "undefined"` for headless `jsc` module validation; trailing `sourceMappingURL` stripped)
  - `stb_vorbis.js` — from `stb-vorbis@0.0.8` (Ogg Vorbis WASM decoder for SF3 SoundFonts)
  - `fflate.js` — from `fflate@0.8.3` (`esm/browser.js`)

### Licenses

#### `spessasynth_lib` & `spessasynth_core` — Apache License 2.0
- Copyright © 2026 Spessasus
- Source: https://github.com/spessasus/spessasynth_lib and https://github.com/spessasus/spessasynth_core
- Licensed under the Apache License, Version 2.0 (the "License"); you may not use these files except in compliance with the License. You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0.

#### `stb-vorbis` (`0.0.8`) — Apache License 2.0
- Source: https://www.npmjs.com/package/stb-vorbis (wrapping Sean Barrett's public-domain/MIT `stb_vorbis.c`)
- Licensed under the Apache License, Version 2.0.

#### `fflate` (`0.8.3`) — MIT License
- Copyright © 2023 Arjun Barrett
- Source: https://github.com/101arrowz/fflate
- Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions: The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software. THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED.

---

## 2. Signalsmith Stretch (`js/vendor/signalsmith_stretch/`)

- **Files:**
  - `SignalsmithStretch.mjs` — from `signalsmith-stretch@1.3.2` (self-contained ES module with embedded WASM phase vocoder & AudioWorklet)

### License — MIT License
- Copyright © Geraint Luff / Signalsmith Audio Ltd.
- Source: https://github.com/Signalsmith-Audio/signalsmith-stretch
- Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions: The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software. THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT.
