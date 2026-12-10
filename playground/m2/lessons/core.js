// Lesson 11: the core, course/solutions/core.sv in beyond-tinygpu (its first comment line dropped).
// Checked against guide/core-1.md, -2.md, -3.md.
export const ID = "core";
export const TITLE = "The core";
export const TASK = "core";
export const TESTS = "core_1,core_2,core_3";
export const END = "One core that runs matadd end to end: your scheduler, fetcher and decoder, and four threads of registers, ALU, LSU and PC.";
export const ANCHOR = "Every part of a core has passed its own test. Nothing new happens inside them here; this step is all wires.";

export const CODE = `// Wires your scheduler, fetcher and decoder (one each) to four threads,
// each with its own registers, ALU, LSU and PC.
module core (
  input  logic             clk,
  input  logic             reset,
  input  logic             start,          // from the dispatcher
  output logic             done,           // to the dispatcher
  input  logic [7:0]       block_id,       // part 2: every thread's R13
  input  logic [2:0]       thread_count,   // part 3: how many of the 4 threads are in use

  // Program memory: one port for the core's fetcher
  output logic             program_mem_read_valid,
  output logic [7:0]       program_mem_read_address,
  input  logic             program_mem_read_ready,
  input  logic [15:0]      program_mem_read_data,

  // Data memory: one port per thread
  output logic [3:0]       data_mem_read_valid,
  output logic [3:0][7:0]  data_mem_read_address,
  input  logic [3:0]       data_mem_read_ready,
  input  logic [3:0][7:0]  data_mem_read_data,
  output logic [3:0]       data_mem_write_valid,
  output logic [3:0][7:0]  data_mem_write_address,
  output logic [3:0][7:0]  data_mem_write_data,
  input  logic [3:0]       data_mem_write_ready
);
  // ----------------------------------------------------- shared by the threads
  logic [2:0]  core_state;
  logic [7:0]  current_pc;
  logic [1:0]  fetcher_state;
  logic [15:0] instruction;
  logic [3:0]  lsu_busy;
  logic [7:0]  next_pc [4];

  logic fetch_stage, decode_stage, request_stage, execute_stage, update_stage;
  assign fetch_stage   = core_state == 1;
  assign decode_stage  = core_state == 2;
  assign request_stage = core_state == 3;
  assign execute_stage = core_state == 5;
  assign update_stage  = core_state == 6;

  logic [3:0] rd_addr, rs_addr, rt_addr;
  logic [7:0] immediate;
  logic [2:0] nzp;
  logic       reg_write_enable, mem_read_enable, mem_write_enable, nzp_write_enable, branch, ret;
  logic [1:0] reg_src, alu_op;

  scheduler scheduler_inst (
    .clk, .reset, .start, .fetcher_state, .next_pc (next_pc[0]),
    .core_state, .current_pc, .lsu_busy, .decoded_ret (ret), .done
  );

  fetcher fetcher_inst (
    .clk, .reset, .fetch (fetch_stage), .decode (decode_stage), .current_pc,
    .mem_read_valid (program_mem_read_valid), .mem_read_address (program_mem_read_address),
    .mem_read_ready (program_mem_read_ready), .mem_read_data (program_mem_read_data),
    .fetcher_state, .instruction
  );

  decoder decoder_inst (
    .clk, .reset, .decode (decode_stage), .instruction,
    .rd_addr, .rs_addr, .rt_addr, .immediate, .nzp,
    .reg_write_enable, .reg_src, .mem_read_enable, .mem_write_enable,
    .nzp_write_enable, .alu_op, .branch, .ret
  );

  // ----------------------------------------------------- one copy per thread
  for (genvar i = 0; i < 4; i++) begin : thread
    logic       enable;
    logic [7:0] rs_data, rt_data, result, lsu_out, write_data;
    logic [2:0] alu_nzp;
    logic [1:0] lsu_state;

    assign enable      = i < thread_count;
    assign lsu_busy[i] = lsu_state == 1 || lsu_state == 2;
    assign write_data  = reg_src == 1 ? lsu_out : reg_src == 2 ? immediate : result;

    registers registers_inst (
      .clk, .reset,
      .write_en (update_stage && reg_write_enable && enable),
      .rd (rd_addr), .write_data, .rs (rs_addr), .rs_data, .rt (rt_addr), .rt_data,
      .block_idx (block_id), .block_dim (8'd4), .thread_idx (8'(i))
    );

    alu alu_inst (.op (alu_op), .rs (rs_data), .rt (rt_data), .result, .nzp (alu_nzp));

    lsu lsu_inst (
      .clk, .reset, .enable, .request (request_stage), .update (update_stage),
      .mem_read_enable, .mem_write_enable, .lsu_state,
      .rs_data, .rt_data, .lsu_out,
      .mem_read_valid (data_mem_read_valid[i]), .mem_read_address (data_mem_read_address[i]),
      .mem_read_ready (data_mem_read_ready[i]), .mem_read_data (data_mem_read_data[i]),
      .mem_write_valid (data_mem_write_valid[i]), .mem_write_address (data_mem_write_address[i]),
      .mem_write_data (data_mem_write_data[i]), .mem_write_ready (data_mem_write_ready[i])
    );

    pc pc_inst (
      .clk, .reset, .enable, .execute (execute_stage), .update (update_stage),
      .current_pc, .next_pc (next_pc[i]),
      .nzp_write_enable, .alu_nzp, .flags (),
      .branch, .nzp, .target (immediate)
    );
  end
endmodule`;

export const TERMS = {
  instance: { word: "instance", full: "One copy of a module inside another. `alu alu_inst (...)`: alu is the module, alu_inst this copy. `.port (wire)` connects its port to a wire here; `.clk` is short for `.clk (clk)`.", short: "one copy of a module, wired in" },
  strobe:   { word: "stage strobe", full: "A 1-bit wire that is 1 during one stage: fetch_stage = core_state == 1. Each unit waits for its own.", short: "1 during one stage" },
  generate: { word: "generate loop", full: "A for loop with a genvar that stamps out copies of everything inside, each with its own i. It doesn't run over time.", short: "stamps out copies" },
};

export const STRIPS = [
  {"lines": [[1, 8], [11, 65], [67, 73], [75, 104]], "title": "One thread, everything connected", "parts": [1], "guide": "core-1.md", "md": "## Where this fits\n\nYou have every part of a core: scheduler, fetcher and decoder (one each), and registers, ALU, LSU and PC (one per thread). Each one passed its own test. Now they go in one module, `core`, wired together. Nothing new happens inside the parts; this step is all wires. tiny-gpu's core is the same: a list of parts and the wires between them ([Core](https://github.com/adam-maj/tiny-gpu#core)).\n\nThe test runs your own files: `core.sv` with your `alu.sv`, `registers.sv`, `decoder.sv`, `pc.sv`, `lsu.sv`, `fetcher.sv` and `scheduler.sv`. If a part has a bug its own test missed, it shows up here.\n\nThree parts:\n\n1. **Now:** one thread. Real programs run end to end.\n2. Four threads.\n3. Switching off threads a block doesn't use.\n\n## The SystemVerilog you need\n\n### Putting one module inside another\n\n```systemverilog\nlogic [7:0] sum;\nalu alu_inst (\n  .op (alu_op),        // the alu's port `op` connects to this module's wire `alu_op`\n  .rs (rs_data),\n  .rt (rt_data),\n  .result (sum),\n  .nzp (alu_nzp)\n);\n```\n\n`alu` is the module, `alu_inst` the name of this copy. `.port (wire)` connects one of its ports to a wire here. When the names match, `.clk` is short for `.clk (clk)`. A port you don't need is left empty: `.flags ()`.\n\nEvery wire between parts needs a `logic` declaration first, with the right width.\n\n### The stage strobes\n\nThe scheduler outputs `core_state`; the parts want one wire each:\n\n```systemverilog\nassign fetch_stage = core_state == 1;\n```\n\nand likewise `decode_stage` (2), `request_stage` (3), `execute_stage` (5), `update_stage` (6).\n\n## Where each wire goes\n\nShared parts:\n\n| Part | Inputs from | Outputs to |\n|---|---|---|\n| scheduler | `start`; fetcher's `fetcher_state`; thread 0's `next_pc`; `lsu_busy`; decoder's `ret` | `core_state`, `current_pc`, `done` (a core port) |\n| fetcher | `fetch_stage`, `decode_stage`, `current_pc`; the `program_mem_*` ports | `instruction` |\n| decoder | `decode_stage`, `instruction` | fields and control wires, to every thread |\n\nPer thread (thread 0 for now):\n\n| Part | Wiring |\n|---|---|\n| registers | `rd`/`rs`/`rt` from the decoder's `rd_addr`/`rs_addr`/`rt_addr`. R13 = `block_id`, R14 = 4, R15 = the thread's number (0). `write_en` and `write_data`: below. |\n| ALU | `op` = `alu_op`; `rs`, `rt` = the registers' `rs_data`, `rt_data` |\n| LSU | `request_stage`, `update_stage`, the decoder's memory enables, `rs_data`, `rt_data`; its memory wires go to element `[0]` of the `data_mem_*` ports |\n| PC | `execute_stage`, `update_stage`, `current_pc`; the decoder's `branch`, `nzp`, `nzp_write_enable`, `immediate` as `target`; the ALU's `nzp` as `alu_nzp` |\n\n`lsu_busy[0]` is 1 while thread 0's LSU is in state 1 or 2. For now, tie `lsu_busy[3:1]` to 0, and the other threads' `data_mem_*_valid` outputs to 0.\n\n### The one piece of logic: what to write\n\nYour registers have one `write_data` input. The decoder's `reg_src` picks what goes in it:\n\n| `reg_src` | Instruction | `write_data` |\n|---|---|---|\n| 0 | ADD, SUB, MUL, DIV | the ALU's `result` |\n| 1 | LDR | the LSU's `lsu_out` |\n| 2 | CONST | the decoder's `immediate` |\n\nAnd the write happens in UPDATE, only for instructions that write: `write_en = update_stage && reg_write_enable`.\n\n## Your task\n\nMake `module core` in `core.sv`:\n\n| Port | Direction | Width |\n|---|---|---|\n| `clk`, `reset`, `start` | input | 1 each |\n| `done` | output | 1 |\n| `block_id` | input | 8 |\n| `program_mem_read_valid` | output | 1 |\n| `program_mem_read_address` | output | 8 |\n| `program_mem_read_ready` | input | 1 |\n| `program_mem_read_data` | input | 16 |\n| `data_mem_read_valid` | output | `[3:0]` |\n| `data_mem_read_address` | output | `[3:0][7:0]` |\n| `data_mem_read_ready` | input | `[3:0]` |\n| `data_mem_read_data` | input | `[3:0][7:0]` |\n| `data_mem_write_valid` | output | `[3:0]` |\n| `data_mem_write_address` | output | `[3:0][7:0]` |\n| `data_mem_write_data` | output | `[3:0][7:0]` |\n| `data_mem_write_ready` | input | `[3:0]` |\n\nThread 0's LSU is enabled (`enable = 1`), and so is its PC.\n\n## How the test checks it\n\nPython plays program memory and data memory, with random delays. Each test resets the core, starts it, and waits for `done`.\n\n- `CONST`, `CONST`, `ADD`, `STR`: 7 + 5 = 12 lands at address 20.\n- A load, doubled, stored: 40 becomes 80.\n- `times3_loop` on thread 0: 14 × 3 = 42, through `CMP` and `BRn`.\n\nIf `done` never comes, the failure says so. Usually a stage is waiting for a wire you haven't connected.\n\n## Common mistakes\n\n- **Writing in every stage:** `write_en = reg_write_enable`. The register changes before the instruction is finished.\n- **A width mismatch** on a wire between parts. The compiler warns: read the warning.\n- **R15 = 1 for thread 0.** Threads count from 0.", "terms": ["generate", "instance", "strobe"], "predict": ["Which unit's output does the fetcher's `current_pc` come from?", "The scheduler."], "pick": {"q": "Why one decoder per core, not per thread?", "options": [["Every thread runs the same instruction", "The one in the code.", true], ["Decoders are expensive", "It's small; it just isn't needed four times."], ["The fetcher can only feed one", "That follows from the same reason."]]}},
  {"lines": [[8, 8], [17, 25], [33, 33], [67, 73], [75, 75], [77, 103]], "title": "Four threads", "parts": [2], "guide": "core-2.md", "md": "## Where this fits\n\nOne thread works. A core has four, and each needs its own registers, ALU, LSU and PC. You could copy the thread 0 block three times. Instead, SystemVerilog can write the copies for you:\n\n```systemverilog\nfor (genvar i = 0; i < 4; i++) begin : thread\n  logic [7:0] rs_data, rt_data;      // each copy gets its own wires\n  registers registers_inst ( ... .thread_idx (8'(i)) ... );\n  ...\nend\n```\n\nThis is a **generate loop**. Like the `for` in your registers, it doesn't run over time: it stamps out 4 copies of everything inside, each with its own `i`. `genvar` is the loop variable for copies. `: thread` names the block, so the copies are called `thread[0]`, `thread[1]`, ….\n\nWires declared inside the loop are per thread. Wires the threads share (the decoder's outputs, the stage strobes) stay outside. A thread's LSU connects to element `[i]` of the `data_mem_*` ports, and its busy bit is `lsu_busy[i]`.\n\n`8'(i)` turns the loop number into 8 bits, for R15.\n\nThread i's `next_pc` goes into an array, `logic [7:0] next_pc [4];`, and the scheduler takes `next_pc[0]`. All four agree in tiny-gpu; step 16 is about what happens when they don't.\n\n## Your task\n\nWire all four threads. Every thread is still enabled.\n\n## How the test checks it\n\n`matadd` with `block_id` 0 must produce C[0..3]; with `block_id` 1, C[4..7], and leave C[0..3] alone. All four threads run every instruction together: one fetch and one decode, four of everything else.\n\nPart 1's tests run again.", "terms": ["generate"], "predict": ["Block 1, thread 2. What do R13, R14 and R15 read?", "1, 4 and 2."], "pick": {"q": "What does the genvar loop do in hardware?", "options": [["Builds 4 copies of the block", "The one in the code.", true], ["Runs the thread 4 times in a row", "The copies run at the same time."], ["Picks one thread per clock", "All 4 run every clock."]]}},
  {"lines": [[9, 9], [74, 74], [80, 80]], "title": "Switching off threads", "parts": [3], "guide": "core-3.md", "md": "## Where this fits\n\nYour dispatcher sends a short last block with fewer than 4 threads. The core gets that number as `thread_count`, and thread i is in use only if `i < thread_count`.\n\nA thread that's off must change nothing anyone can see. Your LSU and PC already have `enable`. Your registers don't, so the write must include it: `write_en = update_stage && reg_write_enable && enable`. (The ALU doesn't matter: nobody uses its answer.)\n\n## Your task\n\nAdd `thread_count` (input, 3 bits). Give each thread `enable = i < thread_count`, and use it for the LSU, the PC and the register write.\n\n## How the test checks it\n\n- `matadd`, block 1, 2 threads: C[4] and C[5] are stored; C[6] and C[7] stay 0.\n- `times3_loop` with 3 threads: three results, and thread 3 stores nothing.\n- Parts 1 and 2 run again (with `thread_count` = 4).", "terms": [], "predict": ["`thread_count` = 2. Which threads write registers?", "Threads 0 and 1."], "pick": {"q": "Why not switch off the ALU too?", "options": [["Nobody uses its answer when the thread is off", "The one in the code.", true], ["It has no enable", "True, but that isn't why it's safe."], ["It would break the other threads", "Each ALU is its own copy."]]}},
];

export const RECALL = [
  ["Which parts does a core have one of, and which one per thread?", "One scheduler, fetcher, decoder; registers, ALU, LSU and PC per thread."],
  ["What does a generate loop do?", "Stamps out copies, each with its own i. It doesn't run over time."],
  ["When does a thread's register get written?", "In UPDATE, if the instruction writes, if the thread is enabled."],
  ["What are R13, R14 and R15 in a core?", "The block number, 4, and the thread number."],
];

export const CLOZE = [[36, "core_state == 1"], [49, ".next_pc (next_pc[0])"], [74, "i < thread_count"], [75, "lsu_state == 1 || lsu_state == 2"], [80, "update_stage && reg_write_enable && enable"], [82, "8'(i)"]];
