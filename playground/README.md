# SV Playground

One window to write SystemVerilog, run the tests, and see what happened.
It uses the same tools as the terminal (Icarus Verilog + cocotb), so a pass
here is a pass with `make`.

## Start it

From the repo folder:

```sh
make playground
```

Your browser opens at http://127.0.0.1:8765. Leave the terminal open while you
work; press Ctrl+C there to stop.

On a Mac, you can make it an app instead. Run this once:

```sh
./playground/make-app.sh
```

Then press Command-Space and type `SV Playground`. If it's already running, that
only opens the browser. It keeps running in the background until you restart your
Mac or run `pkill -f playground/server.py`.

## What's on screen

- **Map** (top left): every exercise and design problem, in the order to do them.
  It follows the Keep the ALUs busy guide. To change both, edit
  `docs/map.json`, then run `python3 docs/sync_guide.py`.
- **Left:** every lesson task, exercise and finished module. The square turns
  green or red after you run it, with how many tests pass.
- **Middle:** your code. Errors are underlined *as you type* (hover the red line
  number for an explanation). The **Test file** tab shows the test,
  and you can add your own.
- **Right:**
  - **Guide**: the lesson or exercise text, scrolled to your task.
  - **Results**: each test, what your chip gave vs. what was expected, and a
    plain-English hint. Click a test line to jump to it in the test file.
  - **Waves**: every signal over time, like a logic analyser on your
    breadboard. Hover to read values; failed tests are marked in red.

## Keys

| Key | Does |
|---|---|
| ⌘ Enter | save and run the tests |
| ⌘ S | save |
| Tab / Shift Tab | indent / unindent (works on several lines) |
| ⌘ / | comment or uncomment lines |
| ⌘ Z | undo (also undoes Revert) |

Files are saved to the repo as normal, so `git diff` shows your work.
The button at the top switches between dark and light.
**Revert** puts back the last committed version of the file.

## How it works (if you're curious)

`server.py` is a small web server (Python standard library only). The page
sends your code to it; it saves the file, runs `make`, then reads back
`results.xml` (test results), the compiler output, and a waveform file.
`explain.py` holds the plain-English rules for common errors: add your own
when you meet a new one. `app.js` is the page itself.
