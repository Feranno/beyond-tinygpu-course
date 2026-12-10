// Lesson 13: branch divergence, course/solutions/divergence.sv in beyond-tinygpu (its first comment line dropped).
// Checked against guide/divergence-1.md, -2.md, -3.md.
export const ID = "divergence";
export const TITLE = "Branch divergence";
export const TASK = "divergence";
export const TESTS = "divergence_1,divergence_2,divergence_3";
export const END = "A core whose threads can disagree at a branch: each keeps its own PC, the lowest runs first, the rest wait. On the ball kernel: 46 wrong pixels to 0, for 3% more clocks.";
export const ANCHOR = "Your core follows thread 0's next_pc, so when thread 0 branches, all four do. Each thread already works out its own next_pc; this uses them.";

export const CODE = `// Your core, with a PC kept per thread. The core runs the lowest PC among the threads still
// running; threads at another PC sit out (masked) and catch up later.
module divergence (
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

  // ----------------------------------------------------- per-thread PCs
  logic [7:0] tpc [4];          // where each thread is
  logic [3:0] live;             // threads that haven't hit RET
  logic [3:0] active;           // threads running this instruction
  logic [7:0] new_tpc [4];
  logic [3:0] new_live;
  logic [7:0] lowest;
  logic       finish;

  always_comb begin
    lowest = 8'hFF;
    for (int i = 0; i < 4; i++) begin
      active[i]   = live[i] && tpc[i] == current_pc;
      new_tpc[i]  = active[i] ? next_pc[i] : tpc[i];
      new_live[i] = live[i] && !(active[i] && ret);           // part 2: a thread leaves at its own RET
      if (new_live[i] && new_tpc[i] < lowest) lowest = new_tpc[i];
    end
    finish = new_live == 0;
  end

  always_ff @(posedge clk) begin
    if (reset) begin
      live <= 0;
      for (int i = 0; i < 4; i++) tpc[i] <= 0;
    end else if (core_state == 0 && start) begin
      for (int i = 0; i < 4; i++) begin
        live[i] <= i < thread_count;
        tpc[i] <= 0;
      end
    end else if (update_stage) begin
      live <= new_live;
      for (int i = 0; i < 4; i++) tpc[i] <= new_tpc[i];
    end
  end

  scheduler scheduler_inst (
    .clk, .reset, .start, .fetcher_state, .next_pc (lowest),
    .core_state, .current_pc, .lsu_busy, .decoded_ret (finish), .done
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

    assign enable      = active[i];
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
  diverge: { word: "divergence", full: "Threads of one block taking different sides of a branch. The core can run only one address at a time, so it runs one side, then the other.", short: "threads disagreeing at a branch" },
  active:  { word: "active mask", full: "One bit per thread: 1 if that thread runs this instruction. Here: live and at current_pc. The others are switched off with enable.", short: "which threads run this instruction" },
  live:    { word: "live", full: "One bit per thread: 0 once it has run RET. The block is done when no thread is live.", short: "hasn't run RET yet" },
};

export const STRIPS = [
  {"lines": [[1, 2], [48, 61], [63, 64], [66, 77], [79, 81], [84, 84], [109, 109]], "title": "A program counter per thread", "parts": [1], "guide": "divergence-1.md", "md": "## Where this fits\n\nHere's a kernel that clamps each number to at most 50 (it's in `course/tests/kernels/clamp.asm`):\n\n```\n 2  LDR   R1, R0          ; x = A[i]\n 3  CONST R2, 50\n 4  CMP   R1, R2\n 5  BRn   small           ; x < 50: skip to 7\n 6  CONST R1, 50          ;   otherwise x = 50\n 7  small: CONST R3, 16\n …  store x at C[i]\n```\n\nRun it on your step 12 GPU with A = 10, 60, 20, 70, …: thread 0 has 10, so its BRn jumps. Your core follows thread 0's `next_pc` (core part 2), so all four threads jump. Threads 1 and 3 skip the clamp and store 60 and 70. Wrong. tiny-gpu has the same problem: its threads can't disagree at a branch.\n\nEvery thread already has its own PC, and each one works out the right `next_pc`. They just aren't used. The fix:\n\n- Each thread **remembers where it is**: a per-thread PC register, `tpc[i]`, updated in UPDATE to its own `next_pc`.\n- The core runs **the lowest** `tpc` among the threads. Threads at that address are **active**; the others sit out, switched off with `enable`, as if they weren't there.\n- They catch up later. In `clamp`, threads 0 and 2 wait at 7 while 1 and 3 run 6. Then all four are at 7, and run together again.\n\nRunning the lowest PC first works because programs mostly jump forward, and the threads meet again further down. Real GPUs keep a stack of masks instead, to also handle loops where threads leave at different times.\n\nThree parts:\n\n1. **Now:** per-thread PCs and the active mask.\n2. Threads leaving at different RETs.\n3. Measure.\n\n## Your task\n\nMake `module divergence` in `divergence.sv`: a copy of your core with the same ports, renamed, plus:\n\n- `tpc[4]` (8 bits each), set to 0 when the block starts (IDLE and `start`), and in UPDATE: an active thread's `tpc` becomes its `next_pc`; others keep theirs.\n- `active[i] = (i < thread_count) && tpc[i] == current_pc`. Use it as each thread's `enable`, everywhere you used `i < thread_count`.\n- The scheduler's `next_pc` is the lowest new `tpc` (after this UPDATE), not thread 0's.\n\n## How the test checks it\n\nThe test runs your `divergence` module like a core.\n\n- `clamp` with A = 10, 60, 20, 70: C = 10, 50, 20, 50.\n- With thread 0 the big one (90, 5, 70, 6): C = 50, 5, 50, 6.\n- `matadd`, which never diverges, still right.\n\n## Common mistakes\n\n- **`enable` still `i < thread_count`.** Masked threads would write.", "terms": ["active", "diverge", "live"], "predict": ["`clamp`, after BRn: where are threads 0 to 3?", "7, 6, 7, 6."], "pick": {"q": "Which threads update tpc in UPDATE?", "options": [["Only the active ones", "The one in the code: the others didn't run.", true], ["All of them", "Threads that sat out would skip an instruction."], ["Only thread 0", "That's the bug being fixed."]]}},
  {"lines": [[53, 53], [55, 55], [62, 62], [65, 65], [78, 78], [85, 85]], "title": "Leaving at your own RET", "parts": [2], "guide": "divergence-2.md", "md": "## Where this fits\n\nIn `early_exit` (in `course/tests/kernels/`), threads with a big number return straight away, and the rest go on:\n\n```\n 5  BRn   keep            ; x < 50: go on at 7\n 6  RET                   ; x >= 50: done\n 7  keep: …\n```\n\nWith part 1, the threads with big numbers run RET at 6. Your scheduler sees `ret` and ends the block, before the others have run 7 onwards.\n\nNow a thread that runs RET leaves: a per-thread **live** bit goes to 0, and it's never active again. The block is done only when no thread is live. Until then, the scheduler goes on with the lowest `tpc` among the live threads.\n\n## Your task\n\nAdd `live[4]`: set to `i < thread_count` when the block starts; in UPDATE, an active thread that runs RET clears its bit. Active now means live and at `current_pc`. The scheduler's `decoded_ret` is \"no thread is live after this UPDATE\", and its `next_pc` is the lowest `tpc` among the live ones.\n\n## How the test checks it\n\n- `early_exit` with A = 60, 10, 70, 20: C = 0, 11, 0, 21.\n- 3 threads: thread 3 never runs.\n- Part 1 runs again.", "terms": [], "predict": ["Threads 1 and 3 run RET at 6. Is the core done?", "No: threads 0 and 2 are still live."], "pick": {"q": "When is the block finished?", "options": [["When every thread has run its RET", "The one in the code.", true], ["At the first RET", "That was the step 12 bug."], ["When thread 0 returns", "Others may still be running."]]}},
  {"lines": [], "title": "Measure: the ball", "parts": [3], "guide": "divergence-3.md", "md": "## Where this fits\n\nFrom here to step 16 every step is measured the same way, on the kernel the GPU card measures: the **ball**. 255 threads each work out one pixel of a 16 × 16 picture: how far the pixel is from the centre, then a brightness (`course/tests/kernels/ball.asm`). Pixels near the ball's edge are where threads of one block disagree at `BRzp`.\n\nThe test bench builds two one-core GPUs (the chip has one core) from your parts:\n\n- **before**: your step 11 core;\n- **after**: your divergence core.\n\nBoth run on memory that answers every request in exactly 10 clocks. Those are the rules the card's numbers were measured with, so you can put your numbers next to the card's.\n\n## What the worked solution measures\n\n| | Clock cycles | Wrong pixels |\n|---|---|---|\n| Your step 11 core | 30,849 | 46 of 256 |\n| With divergence | 31,809 (+3%) | 0 |\n\nRight answers cost 3% more clocks: where threads disagree, the core runs both sides, one after the other, with some threads masked off.\n\nLook at where the clocks go, though. Of the 31,809, the core spends 23,040 (72%) in FETCH: each of the 1,536 instructions it runs waits about 15 clocks for program memory. The ALUs do arithmetic in under 3% of lane-clocks. Step 14 goes after that 72%.\n\n## How the test checks it\n\n- No wrong pixels with your divergence core (the right answer comes from running each thread on its own in Python, `tests/isa.py`).\n- At most 10% over the worked solution's 31,809 clocks.\n- The log shows both GPUs' clocks and wrong pixels next to the card's numbers.", "terms": [], "predict": ["`clamp`, after BRn: where are threads 0 to 3?", "7, 6, 7, 6."], "pick": {"q": "Which threads update tpc in UPDATE?", "options": [["Only the active ones", "The one in the code: the others didn't run.", true], ["All of them", "Threads that sat out would skip an instruction."], ["Only thread 0", "That's the bug being fixed."]]}},
];

export const RECALL = [
  ["Why does the step 12 core get clamp wrong?", "It follows thread 0's next_pc, so when thread 0 jumps, all four do."],
  ["Which address runs next, and why the lowest?", "The lowest live tpc: programs mostly jump forward, so the threads meet again."],
  ["When does a divergent block end?", "When no thread is live."],
  ["What did divergence cost on the ball kernel?", "+3% clocks: 30,849 to 31,809. Wrong pixels: 46 to 0."],
];

export const CLOZE = [[60, "live[i] && tpc[i] == current_pc"], [61, "active[i] ? next_pc[i] : tpc[i]"], [63, "new_tpc[i] < lowest"], [84, ".next_pc (lowest)"], [109, "active[i]"]];
