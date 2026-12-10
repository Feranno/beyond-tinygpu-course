# Tapeout, part 3: stores, the whole program, and the factory

## Where this fits

Your bridge answers fetches and loads. `matadd` also **stores**: each thread writes `C[i]`. Add that, and the whole program runs through 24 pins. Then the code goes to the chip tools.

## How a store works

A store sends two bytes the other way: the address, then the data. The host reads both from `uo_out`:

| Bridge state | `uo_out` | req | is_write | second | Host does |
|---|---|---|---|---|---|
| WR_ADDR | address | 1 | 1 | 0 | reads the address, pulses strobe |
| WR_DATA | data | 1 | 1 | 1 | reads the data, writes it into its memory, pulses strobe |
| ACK | 0 | 0 | 0 | 0 | |

The GPU's write channel is `data_mem_write_valid`, `_address`, `_data` and `_ready`. The bridge gives `ready` in WR_DATA, after the host has the data, the same way it does for reads.

## Your task

1. In IDLE, after fetches and loads: → WR_ADDR if `data_mem_write_valid`.
2. WR_ADDR: on strobe → WR_DATA. WR_DATA: on strobe, write `ready` = 1 → ACK. ACK clears it with the others.
3. `uo_out` shows the write address in WR_ADDR and the write data in WR_DATA. `uio_out[2]` (is_write) is 1 in both; req in both; second in WR_DATA.

## How the test checks it

It runs all of `matadd`: 8 threads, random `A` and `B` from 0 to 127, through the pins only. At the end, the host's memory at 16 to 23 must hold `A[i] + B[i]`, after exactly 8 stores. The log shows how many fetches, loads and stores went over the pins: 26, 16 and 8.

## What the tests can't check

Two things a simulator lets you get away with, and the chip tools don't:

- **`initial` and `$readmemh`.** A chip has no "before time 0". Flip-flops start at random values, so every register needs a reset. The FPGA wrapper on branch `fpga-wrapper` loads memory with `$readmemh`; that only works on an FPGA.
- **Timing.** In the simulator, gates take no time. On sky130 each one takes a fraction of a nanosecond, and the longest chain between two flip-flops must fit inside one clock. Tiny Tapeout's default clock is 50 MHz (20 ns). The divider in your ALU is the likeliest chain to be too long; the tools report it as a **setup violation**.

## Sending it to the factory

The repository [tt-beyond-tinygpu](https://github.com/Feranno/tt-beyond-tinygpu) is a complete Tiny Tapeout project, built from the worked answers to steps 1 to 17:

- `src/sv/`: the wrapper from this step, `gpu_chip.sv`, and the modules from steps 1 to 16 (`alu.sv` to `warps.sv`). Copy yours in instead and the same build makes your chip.
- `info.yaml`: the title, the size in tiles and the pin names. The datasheet is made from it and `docs/info.md`.
- `test/`: the same host as these tests, so the tests also run on the finished netlist (the **gate-level test**).

Every push to it runs GitHub Actions:

1. **sv2v** turns `src/sv/*.sv` into `src/project.v`.
2. **LibreLane** runs synthesis, floorplan, placement, clock tree, routing and the checks: steps 2 to 7 from part 1.
3. **Precheck** checks the result against Tiny Tapeout's rules: the right size, the pins in the right places, no shorts.
4. **Gate-level test** runs `test/` against the netlist of standard cells, which is what will really be on the chip.

The run's summary shows the **cell count** and the **utilization**: how full the tiles are. Download the `tt_submission` artifact for the `.gds`, and draw it with `python3 tools/render_gds.py tt_um_beyond_tinygpu.gds chip.png` (needs `pip install pillow numpy`), or open it in KLayout.

## What the first build said

The worked answer has been through this. The end state shows the first chip, tiny-gpu's 1-core design; the last row below is your step 16 core. What happened:

| Try | Size | What the log said |
|---|---|---|
| 1 | 2x2 tiles, 335 × 226 µm | Synthesis: 5,385 cells, 63,900 µm². Placement: `[GPL-0301] Utilization 103.468 % exceeds 100%`. Too full. |
| 2 | 3x2 tiles, 509 × 226 µm | Flow complete in about 25 minutes. That was tiny-gpu's 1-core design, before steps 13 to 16. |
| 3 | 8x2 tiles, 1,378 × 226 µm, the step 16 core | Synthesis: 12,419 cells, 154,334 µm². At the template's 20 ns clock, 77 endpoints missed setup; after placement and repair, diode insertion: `[DPL-0036] Detailed placement failed`. No room left for the antenna diodes. |
| 4 | same, clock 100 ns (the 10 MHz `info.yaml` asks for), density 55% | Setup met. Still `DPL-0036`, on 3 cells. |
| 5 | same, reset through a flip-flop | Flow complete; antenna repair took 117 violations to 0. Precheck and the gate-level test pass. |

Try 5's hold buffers (2,654) were as many as try 4's, so the reset change wasn't what fixed placement: antenna repair converged this time and didn't before. The margin is thin. If a change to your GPU brings `DPL-0036` back, lower `PL_TARGET_DENSITY_PCT` or make the GPU smaller (a 16-line cache saves about 400 flip-flops).

The 8x2 chip, from the run's log:

- **12,419 cells from synthesis**, 2,873 of them flip-flops: 61,110 of the 154,334 µm².
- **The tools added** 1,579 buffers for long, heavily loaded wires and 2,654 hold buffers, which delay paths that are too fast. That's nearly one hold buffer per flip-flop.
- **51% full** after the floorplan, 747 mm of wire.
- **Checks:** precheck passes; the gate-level test runs `matadd`, the diverging threshold kernel and the first fetches on the finished netlist, and passes.

## Reading the result

- **Too full?** Placement fails, or the summary says utilization is over about 70%. Go up a size in `info.yaml` (2x2 → 3x2 → 4x2) or make the GPU smaller.
- **Setup violation?** A path is too slow for the clock. `CLOCK_PERIOD` in `src/config.json` is in ns: tt-beyond-tinygpu uses 100 (10 MHz), the speed `info.yaml` declares. The host is much slower than that.
- **Precheck fails?** Its log says which rule broke.

## Making it real

Tiny Tapeout takes a whole repository. Fork tt-beyond-tinygpu, copy your step 1 to 17 files into `src/sv/`, rename the top module to include your GitHub name, and enter the repository at app.tinytapeout.com before the next shuttle closes. Chips come back on a demo board several months later. The board's microcontroller then plays the host: the same loop as `tt_host.py`, in MicroPython.

## Common mistakes

- **Store data read too early.** The data must be on `uo_out` in WR_DATA, from the GPU's `data_mem_write_data`, not the address again.
- **`ready` in WR_ADDR.** The GPU would think the store was done before the host had the data.
- **Code one tool accepts and another doesn't.** Icarus rejects `inside` (`st inside {A, B}`); write `st == A || st == B`. Yosys rejects loops with no fixed end. The gds run's log names the line.
