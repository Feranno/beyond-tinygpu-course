# One step

One page to build your GPU in `sandbox/`, one module and one part at a time.

```sh
make playground
```

Your browser opens at http://127.0.0.1:8765. Leave the terminal open; Ctrl+C stops it.
On a Mac, `./playground/make-app.sh` once makes an app you can open with Command-Space.

- **Top:** the 12 modules in build order. The next one unlocks when this one passes.
- **Left:** the end state first (the finished module and where it sits in the GPU), then the lesson for this part. Every step, locked or not, shows its end state.
- **Right:** your file. Errors show as you type. ⌘↵ saves and runs the tests; ⌘S saves.

Files:

- `server.py`: the web server (Python standard library only);
- `sandbox.py`: the course logic (steps, parts, progress);
- `explain.py`: plain-English explanations of compiler and test errors;
- `index.html`, `app.js`, `style.css`: the page.
