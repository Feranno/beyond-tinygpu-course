# beyond-tinygpu-course

Build the GPU from [beyond-tinygpu](https://github.com/Feranno/beyond-tinygpu) yourself, one tested part at a time. A page in your browser runs real tests on your code and says what's wrong.

**[Start here: course/README.md](course/README.md)**

The design you're building toward, its measured results and the chip walkthrough are in [beyond-tinygpu](https://github.com/Feranno/beyond-tinygpu).

| Folder | What's in it |
|---|---|
| `course/` | the steps, their guides and tests, and your files |
| `playground/` | the browser page that runs the tests (`make playground`) |
| `rtl/` | the module exercises; `make test` checks them, `make solutions` checks the worked answers in `solutions/rtl` |
| `gpu-labs/` | the same effects measured on a real NVIDIA GPU, in CUDA |
| `docs/` | the exercise guides and their diagrams |
| `asm/`, `kernels/`, `test/` | the assembler, kernels and unit tests the course uses |
