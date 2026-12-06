# Sandbox: your own GPU, one step at a time

Everything in this folder that ends in `.sv` is yours: you write every line.
Open it with `make playground` (it starts on the **One step** page).

- `course.json`: the 12 modules in build order. Each one is split into parts.
- `guide/`: the lesson for each part. Only the next step is written, and the
  rest is written when you get there.
- `tests/`: one test file per part. A run checks every part up to the one you're on.
- `progress.json`: which parts pass. The playground updates it after each run.

From a terminal, the same tests:

```sh
make -C sandbox sim TASK=alu TESTS=alu_1,alu_2
```
