# Tapeout, part 1: from code to a chip, and the pins you get

## Where this fits

Your GPU runs `matadd` in a simulator. This step turns that same SystemVerilog into a chip you can order. You'll write one new module, the **wrapper**, in three parts:

1. **Now:** the pins Tiny Tapeout gives you, reset, and your GPU inside.
2. Memory through the pins: instructions and loads arrive one byte at a time.
3. Stores, the whole of `matadd`, and sending it to the factory.

Open the full picture of the process: [code to chip, step by step](/end/tapeout-flow.html).

## From code to a chip, in plain words

Your code says **what** the GPU does. A chip needs **where**: where each transistor sits and where each wire runs, drawn as coloured shapes, one colour per layer of material. Free tools turn one into the other:

| # | Step | What happens | Tool |
|---|---|---|---|
| 1 | Simplify | Your SystemVerilog is rewritten as plain Verilog, which every chip tool reads. | sv2v |
| 2 | Synthesize | The code becomes a list of tiny ready-made parts, called **standard cells** (AND gates, flip-flops, adders), and the wires between them. | Yosys |
| 3 | Floorplan | The chip's size is fixed, the pins go round the edge, and power lines are laid down. | OpenROAD |
| 4 | Place | Every cell gets a spot, in rows, close to the cells it talks to. | OpenROAD |
| 5 | Clock tree | The clock is wired so its tick reaches every flip-flop at the same moment. | OpenROAD |
| 6 | Route | Metal wires are drawn between the cells, on up to 5 stacked layers. | OpenROAD |
| 7 | Check | The drawing must obey the factory's rules (DRC) and still match your code (LVS). | Magic, Netgen |
| 8 | Layout file | Out comes a `.gds` file: hundreds of thousands of rectangles, each on a layer. | |

Steps 2 to 7 run as one command, **LibreLane** (it used to be called OpenLane). The factory's rules come from the **PDK** (process design kit) for SkyWater's 130 nm process, **sky130**: the first one anybody could download for free, in 2020.

GPUs from this course have been through exactly this. The second picture in the end state above is the first one: tiny-gpu's 1-core design from step 12, laid out at 0.51 × 0.23 mm, 8,798 cells and 249 mm of wire. Your step 16 core needs the largest size, 8x2 tiles (1.38 × 0.23 mm); part 3 has its numbers. Up close it's rows of cells, criss-crossed by metal. The original tiny-gpu went through the same tools; its layout is 0.3 mm on a side.

## Why a wrapper?

A chip costs a lot to make: a full set of masks, even for an old process like sky130, runs to hundreds of thousands of dollars. **Tiny Tapeout** shares one chip among hundreds of designs, so each pays for a few tiles; check the current price at tinytapeout.com. The price is that every design gets the same small box:

- **Area:** a grid of **tiles**, each about 167 × 108 µm. You can buy 1×1 up to 8×2.
- **Pins:** 8 inputs, 8 outputs, 8 that can be either, plus a clock and a reset. 24 in all.

Your GPU's ports don't fit that. Its program memory alone is 256 × 16 bits, and the memory interface is about 60 wires wide. So the wrapper does two things:

1. Keeps memory **off** the chip. The **host** (the small microcontroller on the Tiny Tapeout demo board, or the test) holds program and data memory, and answers the GPU's requests through the pins, one byte at a time. That's part 2.
2. Shrinks the GPU: **1 core** of 4 threads instead of 2, and one memory channel of each kind. `matadd`'s 8 threads still run: 2 blocks, one after the other on the same core.

Why not put the memory on the chip? 256 × 16 + 256 × 8 = 6,144 bits. Each bit is a flip-flop of about 21 µm², so that's about 130,000 µm² before the circuits that pick one out. The whole one-core GPU synthesizes to about 64,000 µm²: 5,385 cells, 1,027 of them flip-flops. The memory alone would be twice the GPU. Real GPUs face the same trade: memory sits off the chip and the bus between them is the bottleneck.

## New words

- **Tapeout:** sending the finished layout to the factory. The name is from the days when the layout went on magnetic tape.
- **Standard cell:** a ready-made, pre-drawn circuit (a gate, a flip-flop) from the PDK. Synthesis builds your design out of them.
- **Tile:** Tiny Tapeout's unit of area, about 167 × 108 µm. You pay per tile.
- **Host:** whatever sits outside the chip and drives its pins. Here it keeps the memory.
- **Active-low:** a signal that means "yes" when it's 0. Tiny Tapeout's reset, `rst_n`, is active-low: `_n` is the usual mark for this.
- **Synchronizer:** two flip-flops in a row on a pin that comes from outside. See below.

## The pins

Tiny Tapeout fixes the names. Every design's top module looks like this:

```systemverilog
module tt_um_beyond_tinygpu (
  input  wire [7:0] ui_in,    // 8 inputs
  output wire [7:0] uo_out,   // 8 outputs
  input  wire [7:0] uio_in,   // the 8 two-way pins, as inputs
  output wire [7:0] uio_out,  // the 8 two-way pins, as outputs
  output wire [7:0] uio_oe,   // 1 = this two-way pin is an output
  input  wire       ena,      // 1 = your design is selected (you can ignore it)
  input  wire       clk,
  input  wire       rst_n     // 0 = reset
);
```

The name must start with `tt_um_`. Before you submit, add your GitHub name to make it unique: `tt_um_yourname_beyond_tinygpu`.

How this design uses them:

| Pin | Direction | Name | Meaning |
|---|---|---|---|
| `ui_in[7:0]` | in | data | the byte the host answers with; before start, the thread count |
| `uo_out[7:0]` | out | address | the address the GPU wants; for a store, then the byte to store |
| `uio[0]` | out | req | the GPU is waiting on the host |
| `uio[1]` | out | is_prog | the request is an instruction fetch |
| `uio[2]` | out | is_write | the request is a store |
| `uio[3]` | out | done | every thread has finished |
| `uio[4]` | in | start | hold at 1 to run |
| `uio[5]` | in | strobe | a 0 → 1 edge: "I put / took the byte" |
| `uio[6]` | in | dcr_we | a 0 → 1 edge: "ui_in is the thread count" |
| `uio[7]` | out | second | 1 = the second byte of a request |

So `uio_oe` is `8'b1000_1111`: bits 7, 3, 2, 1 and 0 are outputs.

## The SystemVerilog you need

**Inverting reset.** Your GPU's `reset` is 1 to reset. Tiny Tapeout's `rst_n` is 0 to reset. It also comes from off the chip, not on your clock, so pass it through one flip-flop: then every flip-flop in the GPU leaves reset on the same clock edge.

```systemverilog
logic reset;
always_ff @(posedge clk) reset <= !rst_n;
```

**Synchronizers.** The host changes its pins whenever it likes, not on your clock. If a pin changes just as the clock ticks, a flip-flop can be caught halfway and hover between 0 and 1 for a moment (**metastability**). Two flip-flops in a row give it a whole clock to settle before anything uses it:

```systemverilog
logic [1:0] start_s;                          // two flip-flops
always_ff @(posedge clk)
  if (reset) start_s <= '0;
  else       start_s <= {start_s[0], uio_in[4]};   // shift the pin in
assign start = start_s[1];                    // use only the second one
```

**An edge becomes one pulse.** The host holds `dcr_we` at 1 for many of your clocks, but the GPU must write the thread count once. Keep the synchronized value from the clock before, and fire when it was 0 and is now 1:

```systemverilog
logic dcr_q;                                  // last clock's dcr_s[1]
always_ff @(posedge clk) dcr_q <= reset ? 1'b0 : dcr_s[1];
assign dcr_we = dcr_s[1] && !dcr_q;           // 1 for exactly one clock
```

**Unused inputs.** The chip tools warn about inputs that go nowhere. The Tiny Tapeout way to say "on purpose":

```systemverilog
wire _unused = &{ena, uio_in[7], uio_in[3:0], 1'b0};
```

## Your task

Write `module tt_um_beyond_tinygpu` with the ports above. Inside:

1. `reset`: `!rst_n` through one flip-flop.
2. Your GPU, named **`gpu_inst`**: the module `gpu_chip` in `tests/bench/gpu_chip.sv`. It is your step 16 warp core with a DCR, a dispatcher and two memory controllers around it, the same as your step 12 GPU but with one core, one program channel and one data channel. It has no parameters; its ports are your step 12 GPU's, one bit or one byte wide. Declare a `logic` for each of its memory wires; parts 2 and 3 use them. For now, tie the readies to 0.
3. `start`: `uio_in[4]` through a synchronizer.
4. `dcr_write_enable`: a one-clock pulse on each rising edge of `uio_in[6]`, synchronized first. `dcr_write_data`: `ui_in`.
5. `uio_out[3]` is the GPU's `done`. Every other output bit is 0 for now, and `uio_oe = 8'b1000_1111`.

The tests compile your file with your own modules from steps 1 to 16 (`alu.sv` through `warps.sv`) and `gpu_chip`. If a test fails inside the GPU rather than at the pins, run that earlier step's tests again.

## How the test checks it

- Every pin exists; `uio_oe` is `8'b1000_1111`; `uo_out` and `uio_out` have no x or z bits after reset; `done` is 0.
- `gpu_inst.reset` is 1 while `rst_n` is 0, and 0 after.
- It puts 8 on `ui_in` and pulses `uio_in[6]` for 3 clocks: the GPU's thread count must be 8. A second pulse must leave it at 8.
- It sets `uio_in[4]` to 1: within 4 clocks the GPU's `start` must be 1.

## Common mistakes

- **Reset the wrong way round.** `reset <= rst_n` holds the GPU in reset forever.
- **Using `dcr_s[1]` directly as the write enable.** It's 1 for several clocks: fine for a thread count, but the same habit breaks `strobe` in part 2, where one edge must mean one byte.
- **A different instance name.** The test looks inside `gpu_inst`.
- **Leaving outputs undriven.** An output nothing drives is z, and the test fails. On a chip it would float.
