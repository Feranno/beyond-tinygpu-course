// Lesson 16: warp scheduling, course/solutions/warps.sv in beyond-tinygpu (its first comment line dropped).
// Checked against guide/warps-1.md, -2.md, -3.md.
// Note: the solution's section comments say "part 3: the shared cache" and "part 1: the shared ALUs";
// the guide builds the cache in part 1 and the ALUs in part 2. The parts below follow the guide.
export const ID = "warps";
export const TITLE = "Warp scheduling";
export const TASK = "warps";
export const TESTS = "warps_1,warps_2,warps_3";
export const END = "One core holding two blocks at once, sharing its four ALUs and its cache in turns. On the ball: 9,416 clocks to 4,907; ALUs busy 9.5% to 18.3%.";
export const ANCHOR = "With pipelining, your four ALUs work only in EXECUTE: busy 9.5% of their clocks. This gives them a second block to work on in the others.";

export const CODE = `// Your pipelined core with two warps: two blocks live in the core at once, each with its own
// registers, PCs, LSUs, fetcher, decoder and prefetch. They share the core's four ALUs (one warp
// in EXECUTE per clock) and one instruction port, through a 32-line cache that serves them in turn.
module warps (
  input  logic             clk,
  input  logic             reset,              // the whole core, cache included
  input  logic [1:0]       warp_reset,         // from the dispatcher: this warp is idle
  input  logic [1:0]       start,
  output logic [1:0]       done,
  input  logic [1:0][7:0]  block_id,
  input  logic [1:0][2:0]  thread_count,
  output logic [1:0]       in_execute,         // bit w: warp w is in EXECUTE
  output logic [15:0]      hits,               // fetches answered from the cache

  // Program memory: one port for the whole core
  output logic             program_mem_read_valid,
  output logic [7:0]       program_mem_read_address,
  input  logic             program_mem_read_ready,
  input  logic [15:0]      program_mem_read_data,

  // Data memory: one port per thread, warp w's thread i on port w*4 + i
  output logic [7:0]       data_mem_read_valid,
  output logic [7:0][7:0]  data_mem_read_address,
  input  logic [7:0]       data_mem_read_ready,
  input  logic [7:0][7:0]  data_mem_read_data,
  output logic [7:0]       data_mem_write_valid,
  output logic [7:0][7:0]  data_mem_write_address,
  output logic [7:0][7:0]  data_mem_write_data,
  input  logic [7:0]       data_mem_write_ready
);
  localparam IDLE = 3'd0, FETCH = 3'd1, DECODE = 3'd2, REQUEST = 3'd3,
             WAIT = 3'd4, EXECUTE = 3'd5, UPDATE = 3'd6, DONE = 3'd7;

  // First warp at or after \`from\` whose bit is set: {found, which}. A function in a continuous
  // assign, not always_comb: Icarus misses changes to vectors set bit by bit from generate blocks.
  function automatic logic [1:0] first_from(input logic [1:0] want, input logic from);
    first_from = 2'b00;
    if (want[from + 1'b1]) first_from = {1'b1, from + 1'b1};
    if (want[from])        first_from = {1'b1, from};
  endfunction

  // ----------------------------------------------------- part 3: the shared cache, in turns
  logic [1:0]       f_valid, f_ready;
  logic [1:0][7:0]  f_address;
  logic [1:0][15:0] f_data;
  logic        busy, owner, cptr, pick, any, hit;
  logic [15:0] line [32];
  logic [7:0]  tag  [32];
  logic [31:0] valid;
  logic [4:0]  index;
  logic [7:0]  want_address;
  assign {any, pick}  = first_from(f_valid & ~f_ready, cptr);   // waiting, and not being answered now
  assign want_address = f_address[pick];
  assign index = want_address[4:0];
  assign hit   = valid[index] && tag[index] == want_address;

  always_ff @(posedge clk) begin
    if (reset) begin
      busy <= 0; owner <= 0; cptr <= 0; valid <= 0; hits <= 0;
      f_ready <= 0; f_data <= 0; program_mem_read_valid <= 0; program_mem_read_address <= 0;
    end else begin
      f_ready <= 0;                                           // ready is a one-clock pulse
      if (!busy) begin
        if (any) begin
          cptr <= pick + 1'b1;                                // the other warp goes first next time
          if (hit) begin
            f_ready[pick] <= 1; f_data[pick] <= line[index]; hits <= hits + 1;
          end else begin
            busy <= 1; owner <= pick;
            program_mem_read_valid <= 1; program_mem_read_address <= want_address;
          end
        end
      end else if (program_mem_read_ready) begin
        busy <= 0; program_mem_read_valid <= 0;
        f_ready[owner] <= 1; f_data[owner] <= program_mem_read_data;
        line[program_mem_read_address[4:0]]  <= program_mem_read_data;
        tag[program_mem_read_address[4:0]]   <= program_mem_read_address;
        valid[program_mem_read_address[4:0]] <= 1;
      end
    end
  end

  // ----------------------------------------------------- part 1: the shared ALUs, one warp at a time
  logic [1:0]           want_exec, grant;
  logic                 eptr;
  logic [1:0]           g, x;
  logic [1:0][1:0]      w_alu_op;
  logic [1:0][3:0][7:0] w_rs, w_rt;
  assign g     = first_from(want_exec, eptr);
  assign grant = g[1] ? 2'b01 << g[0] : 2'b00;
  always_ff @(posedge clk) begin
    if (reset) eptr <= 0;
    else if (g[1]) eptr <= g[0] + 1'b1;
  end

  assign x = first_from(in_execute, 1'b0);                    // the warp in EXECUTE, if any
  logic [1:0]      x_op;
  logic [3:0][7:0] x_rs, x_rt, alu_result;
  logic [3:0][2:0] alu_nzp;
  assign x_op = w_alu_op[x[0]];
  assign x_rs = w_rs[x[0]];
  assign x_rt = w_rt[x[0]];
  for (genvar i = 0; i < 4; i++) begin : alus
    alu alu_inst (.op (x_op), .rs (x_rs[i]), .rt (x_rt[i]), .result (alu_result[i]), .nzp (alu_nzp[i]));
  end

  // ----------------------------------------------------- one copy of your pipelined core per warp
  for (genvar w = 0; w < 2; w++) begin : warp
    logic        wreset;
    assign wreset = reset || warp_reset[w];

    logic [2:0]  core_state;
    logic [7:0]  current_pc;
    logic [1:0]  fetcher_state;
    logic [15:0] instruction, f_instr, pf_instr;
    logic [3:0]  lsu_busy;
    logic [3:0][7:0] next_pc;
    logic [1:0]  pf_state;
    logic [7:0]  pf_pc, fa;
    logic        pf_valid, use_pf, fv;

    logic fetch_stage, decode_stage, request_stage, execute_stage, update_stage;
    assign fetch_stage   = core_state == FETCH;
    assign decode_stage  = core_state == DECODE;
    assign request_stage = core_state == REQUEST;
    assign execute_stage = core_state == EXECUTE;
    assign update_stage  = core_state == UPDATE;
    assign want_exec[w]  = core_state == WAIT && lsu_busy == 0;
    assign in_execute[w] = execute_stage;

    assign f_valid[w]   = fv || pf_valid;
    assign f_address[w] = pf_valid ? pf_pc : fa;
    assign instruction  = use_pf ? pf_instr : f_instr;

    logic [3:0] rd_addr, rs_addr, rt_addr;
    logic [7:0] immediate;
    logic [2:0] nzp;
    logic       reg_write_enable, mem_read_enable, mem_write_enable, nzp_write_enable, branch, ret;
    logic [1:0] reg_src, alu_op;
    assign w_alu_op[w] = alu_op;

    // Divergence (step 13): a PC per thread; the warp runs the lowest.
    logic [3:0][7:0] tpc, new_tpc;
    logic [3:0]      live, active, new_live;
    logic [7:0]      lowest;
    logic            finish;
    for (genvar i = 0; i < 4; i++) begin : mask
      assign active[i]   = live[i] && tpc[i] == current_pc;
      assign new_tpc[i]  = active[i] ? next_pc[i] : tpc[i];
      assign new_live[i] = live[i] && !(active[i] && ret);
    end
    always_comb begin
      lowest = 8'hFF;
      for (int i = 0; i < 4; i++)
        if (new_live[i] && new_tpc[i] < lowest) lowest = new_tpc[i];
    end
    assign finish = new_live == 0;

    always_ff @(posedge clk) begin
      if (wreset) begin
        core_state <= IDLE; current_pc <= 0; done[w] <= 0; live <= 0; tpc <= 0;
        use_pf <= 0; pf_state <= 0; pf_pc <= 0; pf_instr <= 0; pf_valid <= 0;
      end else begin
        if (pf_state == 1 && f_ready[w]) begin pf_valid <= 0; pf_instr <= f_data[w]; pf_state <= 2; end
        case (core_state)
          IDLE:
            if (start[w]) begin
              core_state <= FETCH; tpc <= 0;
              for (int i = 0; i < 4; i++) live[i] <= i < thread_count[w];
            end
          FETCH:
            if (pf_state == 2 && pf_pc == current_pc) begin use_pf <= 1; core_state <= DECODE; end
            else if (pf_state == 2) pf_state <= 0;
            else if (fetcher_state == 2) begin use_pf <= 0; core_state <= DECODE; end
          DECODE: begin
            core_state <= REQUEST;
            if (use_pf) pf_state <= 0;
          end
          REQUEST: begin
            core_state <= WAIT;
            if (!ret && pf_state == 0) begin pf_state <= 1; pf_valid <= 1; pf_pc <= current_pc + 1; end
          end
          WAIT:    if (grant[w]) core_state <= EXECUTE;       // part 1: wait for the ALUs too
          EXECUTE: core_state <= UPDATE;
          UPDATE: begin
            live <= new_live; tpc <= new_tpc;
            if (finish) begin done[w] <= 1; core_state <= DONE; end
            else begin
              current_pc <= lowest;
              if (pf_state == 2 && pf_pc == lowest) begin use_pf <= 1; core_state <= DECODE; end
              else core_state <= FETCH;
            end
          end
          DONE: ;
          default: core_state <= IDLE;
        endcase
      end
    end

    fetcher fetcher_inst (
      .clk, .reset (wreset), .fetch (fetch_stage && pf_state == 0), .decode (decode_stage), .current_pc,
      .mem_read_valid (fv), .mem_read_address (fa),
      .mem_read_ready (f_ready[w] && pf_state != 1), .mem_read_data (f_data[w]),
      .fetcher_state, .instruction (f_instr)
    );

    decoder decoder_inst (
      .clk, .reset (wreset), .decode (decode_stage), .instruction,
      .rd_addr, .rs_addr, .rt_addr, .immediate, .nzp,
      .reg_write_enable, .reg_src, .mem_read_enable, .mem_write_enable,
      .nzp_write_enable, .alu_op, .branch, .ret
    );

    for (genvar i = 0; i < 4; i++) begin : thread
      localparam int P = w * 4 + i;                           // this thread's data port
      logic       enable;
      logic [7:0] rs_data, rt_data, result, lsu_out, write_data;
      logic [2:0] flags_in;
      logic [1:0] lsu_state;

      // Part 2: the ALUs work for this warp only in its EXECUTE; keep their answer for UPDATE.
      always_ff @(posedge clk) begin
        if (wreset) begin result <= 0; flags_in <= 0; end
        else if (execute_stage) begin result <= alu_result[i]; flags_in <= alu_nzp[i]; end
      end

      assign enable      = active[i];
      assign lsu_busy[i] = lsu_state == 1 || lsu_state == 2;
      assign w_rs[w][i]  = rs_data;
      assign w_rt[w][i]  = rt_data;
      assign write_data  = reg_src == 1 ? lsu_out : reg_src == 2 ? immediate : result;

      registers registers_inst (
        .clk, .reset (wreset),
        .write_en (update_stage && reg_write_enable && enable),
        .rd (rd_addr), .write_data, .rs (rs_addr), .rs_data, .rt (rt_addr), .rt_data,
        .block_idx (block_id[w]), .block_dim (8'd4), .thread_idx (8'(i))
      );

      lsu lsu_inst (
        .clk, .reset (wreset), .enable, .request (request_stage), .update (update_stage),
        .mem_read_enable, .mem_write_enable, .lsu_state,
        .rs_data, .rt_data, .lsu_out,
        .mem_read_valid (data_mem_read_valid[P]), .mem_read_address (data_mem_read_address[P]),
        .mem_read_ready (data_mem_read_ready[P]), .mem_read_data (data_mem_read_data[P]),
        .mem_write_valid (data_mem_write_valid[P]), .mem_write_address (data_mem_write_address[P]),
        .mem_write_data (data_mem_write_data[P]), .mem_write_ready (data_mem_write_ready[P])
      );

      pc pc_inst (
        .clk, .reset (wreset), .enable, .execute (execute_stage), .update (update_stage),
        .current_pc, .next_pc (next_pc[i]),
        .nzp_write_enable, .alu_nzp (flags_in), .flags (),
        .branch, .nzp, .target (immediate)
      );
    end
  end
endmodule`;

export const TERMS = {
  warp:  { word: "warp", full: "A block living in a core alongside others, with its own registers, PCs, LSUs and stage, sharing the core's ALUs. NVIDIA's word; AMD says wavefront. Real cores hold dozens.", short: "a block sharing a core with others" },
  turns: { word: "taking turns", full: "A pointer says who is asked first; after one is picked, the pointer moves past it, so the other goes first next time.", short: "pick, then the other goes first" },
};

export const STRIPS = [
  {"lines": [[1, 11], [13, 82], [106, 127], [130, 139], [141, 182], [184, 220], [227, 228], [231, 258]], "title": "Two warps, one instruction port", "parts": [1], "guide": "warps-1.md", "md": "## Where this fits\n\nWith pipelining, the ball takes 9,416 clocks. Each instruction still goes DECODE, REQUEST, WAIT, EXECUTE, UPDATE, and the four ALUs work only in EXECUTE: busy in 9.5% of their clocks. Every `STR` adds 10 clocks of WAIT, with the ALUs idle throughout.\n\nWhat if the core held two blocks at once, and while one is in its other stages, the other uses the ALUs? Each block keeps its own state: registers, per-thread PCs, LSUs, and where it is in the program (its own stages, fetcher, prefetch and decoder). The parts that do the work are shared: the ALUs, and the instruction port with its cache.\n\nA block living in a core like this is a **warp** (NVIDIA's word; AMD says wavefront). Real GPU cores hold dozens. The cost is the copied state: a second warp is a second set of 4 × 13 registers, PCs, LSUs and so on, which takes the chip from an estimated 95,000 to 143,000 µm² of cells (synthesis, scaled to sky130).\n\nThree parts:\n\n1. **Now:** two warps in one module, each with its own everything, sharing the instruction port through the cache.\n2. Sharing the four ALUs: one warp in EXECUTE at a time.\n3. Measure.\n\n## Your task\n\n`warps.sv` starts as a copy of your `pipeline.sv`, renamed `warps`. Its ports are the core's, with the per-block ones doubled, plus the cache's `hits`:\n\n| Port | Direction | Width | Meaning |\n|---|---|---|---|\n| `clk`, `reset` | input | 1 each | `reset` resets the whole core, cache included |\n| `warp_reset` | input | `[1:0]` | bit w: hold warp w in reset (from the dispatcher) |\n| `start` | input | `[1:0]` | |\n| `done` | output | `[1:0]` | |\n| `block_id` | input | `[1:0][7:0]` | |\n| `thread_count` | input | `[1:0][2:0]` | |\n| `in_execute` | output | `[1:0]` | bit w: warp w is in EXECUTE |\n| `hits` | output | 16 | fetches the cache answered |\n| `program_mem_read_*` | | as the core's | one port, to program memory |\n| `data_mem_*` | | `[7:0]`, `[7:0][7:0]` | 8 ports: warp w's thread t is port `w*4 + t` |\n\n1. **Two warps.** Put everything per-block in a generate loop over `w = 0, 1`: the stages, prefetch, fetcher, decoder, divergence state and the four threads. Warp w's reset is `reset || warp_reset[w]`. For now each warp can keep its own four ALUs.\n2. **One cache for both.** Each warp now has a fetch request (its fetcher or its prefetch, as in step 15): `f_valid[w]`, `f_address[w]`, and gets `f_ready[w]`, `f_data[w]` back. Bring your cache's logic into `warps` and let it serve both:\n   - A warp is **waiting** if `f_valid[w]` and it isn't being answered this clock (`!f_ready[w]`).\n   - When the cache isn't busy, pick a waiting warp, **taking turns**: start from a pointer and move it past the warp you pick.\n   - A hit answers that warp on the next edge (`f_ready[w]`, `f_data[w]`). A miss goes to memory, and you remember whose it was (`owner`) to answer it.\n\n   The cache can take warp 1's request in the same clock it answers warp 0: that's what \"isn't being answered *this clock*\" allows. Waiting a clock in between costs 20% on the 2-core, 4-warp version of this GPU on the card.\n3. Resetting one warp must not clear the cache: the next block reuses the program.\n\nIcarus can miss changes inside `always_comb` to a vector set bit by bit from a generate loop (`f_valid[w]` from inside the loop). Pick the warp with a function in an `assign` instead; the worked solution's `first_from` does this.\n\n## How the test checks it\n\nThe test runs your `warps` module on its own, with Python as memory.\n\n- `matadd`, warp 0 on block 0 and warp 1 on block 1 at once: all 8 results right, each warp shows up in `in_execute`, program memory answers exactly 13 fetches (the second warp's are all hits), and `hits` counts them.\n- Only warp 1 started: its results right, warp 0's untouched.\n- `early_exit` on both warps: right results, so each warp's divergence works.\n\n## Common mistakes\n\n- **Two threads on the same data port.** Each of the 8 threads needs its own: `w*4 + t`.\n- **Answering the wrong warp after a miss.** The warp picked when the miss went out may not be the one picked when memory answers. Keep `owner`.\n- **Resetting the cache with a warp's reset.** Every new block misses again.", "terms": ["turns", "warp"], "predict": ["Which parts does each warp need its own copy of?", "Registers, PCs, LSUs, stage, fetcher, decoder, prefetch."], "pick": {"q": "What do two warps share?", "options": [["The ALUs and the instruction port with its cache", "The one in this design.", true], ["Registers", "Each block has its own numbers."], ["Nothing", "Then it's just two cores."]]}},
  {"lines": [[12, 12], [83, 105], [128, 129], [140, 140], [183, 183], [221, 226], [229, 230]], "title": "Sharing the ALUs", "parts": [2], "guide": "warps-2.md", "md": "## Where this fits\n\nEach warp still has its own four ALUs, and each set works one clock in six. Share them: four ALUs for the core, used by one warp at a time. That's where the speed-up comes from in a real GPU, where the ALUs are the costly part.\n\n## Your task\n\n1. **Let one warp in.** A warp is ready for EXECUTE when it's in WAIT and its LSUs aren't busy (`want_exec[w]`). Grant one ready warp per clock, taking turns as the cache does, and change WAIT so a warp moves to EXECUTE only when granted.\n2. **Feed the ALUs from the warp in EXECUTE.** Four ALUs, outside the warp loop. Their `op`, `rs` and `rt` come from whichever warp has `in_execute` set (at most one).\n3. **Keep the answer.** Registers are written and flags saved in UPDATE, but by then the ALUs may be working for the other warp. In EXECUTE, each thread copies its ALU's `result` and `nzp` into its own registers; UPDATE uses those copies.\n\nThe same Icarus note applies: pick the granted warp with a function in an `assign`.\n\n## How the test checks it\n\n- `times3_loop` on both warps, memory slow (up to 9 clocks), warp 1 starting 0 to 3 clocks after warp 0: all results right, `in_execute` is never `11`, and both warps get turns.\n- Short blocks (3 and 2 threads): the unused threads write nothing.\n- Part 1's tests run again.\n\n## Common mistakes\n\n- **Both warps in EXECUTE at once.** The ALUs compute one warp's numbers, and both write them.\n- **Writing `result` straight from the ALU in UPDATE.** Right with one warp, wrong as soon as the other warp is in EXECUTE during your UPDATE.\n- **Granting from `core_state == WAIT` alone.** A warp still waiting on a load would take the ALUs with old register values.", "terms": [], "predict": ["Both warps want the ALUs; warp 0 went last. Who goes now?", "Warp 1."], "pick": {"q": "When does a warp want the ALUs?", "options": [["In WAIT, with its LSUs done", "The one in the code.", true], ["In WAIT", "It might still be loading."], ["In EXECUTE", "Then both could be in EXECUTE."]]}},
  {"lines": [], "title": "Measure: the ball", "parts": [3], "guide": "warps-3.md", "md": "## Where this fits\n\nThe bench runs the ball on two one-core GPUs, on memory that answers in 10 clocks:\n\n- **before**: your pipelined core with your cache (step 15);\n- **after**: your warp core. The dispatcher hands it two blocks at a time, one per warp.\n\nThis core is the one on the chip: one core, two warps, a 32-line cache, a program counter per thread and fetching ahead.\n\n## What the worked solution measures\n\n| | Clock cycles | ALUs busy |\n|---|---|---|\n| Pipelined core and cache | 9,416 | 9.5% |\n| Warp core | 4,907 (−48%) | 18.3% |\n\nFrom step 12's core to here: 30,849 clocks with 46 wrong pixels, to 4,907 with none, 84% fewer, on the same four ALUs.\n\nThe card also shows this GPU with 2 cores and 4 warps per core: 1,746 clocks on 2 cores, from the same code in `solutions/rtl` with bigger parameters. That version doesn't fit on a Tiny Tapeout chip.\n\n## How the test checks it\n\n- No wrong pixels.\n- Fewer clocks than the pipelined core, and at most 10% over the worked solution's 4,907.", "terms": [], "predict": ["Which parts does each warp need its own copy of?", "Registers, PCs, LSUs, stage, fetcher, decoder, prefetch."], "pick": {"q": "What do two warps share?", "options": [["The ALUs and the instruction port with its cache", "The one in this design.", true], ["Registers", "Each block has its own numbers."], ["Nothing", "Then it's just two cores."]]}},
];

export const RECALL = [
  ["What does each warp keep, and what do warps share?", "Each keeps registers, PCs, LSUs, stage, fetcher, decoder, prefetch. They share the ALUs and the instruction port with its cache."],
  ["Why does the cache keep owner?", "The warp picked when memory answers may not be the one that missed."],
  ["Why copy the ALU's answer in EXECUTE?", "By UPDATE the ALUs may be working for the other warp."],
  ["What did two warps save on the ball?", "9,416 clocks to 4,907 (−48%)."],
];

export const CLOZE = [[52, "f_valid & ~f_ready"], [69, "owner <= pick"], [75, "f_ready[owner] <= 1"], [128, "core_state == WAIT && lsu_busy == 0"], [183, "grant[w]"], [224, "result <= alu_result[i]"]];
