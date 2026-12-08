# Core, part 2: four threads

## Where this fits

One thread works. A core has four, and each needs its own registers, ALU, LSU and PC. You could copy the thread 0 block three times. Instead, SystemVerilog can write the copies for you:

```systemverilog
for (genvar i = 0; i < 4; i++) begin : thread
  logic [7:0] rs_data, rt_data;      // each copy gets its own wires
  registers registers_inst ( ... .thread_idx (8'(i)) ... );
  ...
end
```

This is a **generate loop**. Like the `for` in your registers, it doesn't run over time: it stamps out 4 copies of everything inside, each with its own `i`. `genvar` is the loop variable for copies. `: thread` names the block, so the copies are called `thread[0]`, `thread[1]`, ….

Wires declared inside the loop are per thread. Wires the threads share (the decoder's outputs, the stage strobes) stay outside. A thread's LSU connects to element `[i]` of the `data_mem_*` ports, and its busy bit is `lsu_busy[i]`.

`8'(i)` turns the loop number into 8 bits, for R15.

Thread i's `next_pc` goes into an array, `logic [7:0] next_pc [4];`, and the scheduler takes `next_pc[0]`. All four agree in tiny-gpu; step 16 is about what happens when they don't.

## Your task

Wire all four threads. Every thread is still enabled.

## How the test checks it

`matadd` with `block_id` 0 must produce C[0..3]; with `block_id` 1, C[4..7], and leave C[0..3] alone. All four threads run every instruction together: one fetch and one decode, four of everything else.

Part 1's tests run again.
