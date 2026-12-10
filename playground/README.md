# One step

One page to build your GPU in `course/`, one module and one part at a time.

```sh
make playground
```

Your browser opens at http://127.0.0.1:8765. Leave the terminal open; Ctrl+C stops it.
On a Mac, `./playground/make-app.sh` once makes an app you can open with Command-Space.

- **Course page (first screen, or click One step):** the end state, then all 17 steps with what each teaches and which parts pass. Continue opens the first part you haven't finished.
- **Top:** the 17 steps in build order. The next one unlocks when this one passes.
- **Left:** the end state first (the finished module and where it sits in the GPU), then the lesson for this part. Every step, locked or not, shows its end state.
- **Right:** your file. Errors show as you type. With *run as I type* on, the tests run (about 1.5 s) each time you pause and the file compiles; ⌘↵ runs them any time; ⌘S saves.
- **Results:** how many of this part's tests pass, the first failing test in full, the rest folded. After 20 minutes on a part with no new passing test, it says to stop and ask for a hint.

Files:

- `server.py`: the web server (Python standard library only);
- `course.py`: the course logic (steps, parts, progress);
- `explain.py`: plain-English explanations of compiler and test errors;
- `index.html`, `app.js`, `style.css`: the page.
