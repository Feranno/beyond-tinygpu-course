// Lesson 15: pipelining, course/solutions/pipeline.sv in beyond-tinygpu (its first comment line dropped).
// Checked against guide/pipeline-1.md, -2.md, -3.md.
export const ID = "pipeline";
export const TITLE = "Pipelining";
export const TASK = "pipeline";
export const TESTS = "pipeline_1,pipeline_2,pipeline_3";
export const END = "A core that fetches pc + 1 while this instruction runs, and skips FETCH when it guessed right. On the ball: 15,238 clocks to 9,416, FETCH from 42% to 7%.";
export const ANCHOR = "With your cache, FETCH is still 42% of clocks: the core only asks when it reaches FETCH. This asks earlier, while the last instruction runs.";

export const CODE = `// Your divergence core, fetching the next instruction (pc + 1) while this one waits and executes.
// If pc + 1 is where the core goes next, UPDATE goes straight to DECODE and FETCH is skipped.
module pipeline (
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

  // ----------------------------------------------------- the prefetch (part 1)
  // pf_state 0: nothing held, 1: fetching pf_pc, 2: holding pf_instr, the word at pf_pc.
  localparam IDLE = 3'd0, FETCH = 3'd1, DECODE = 3'd2, REQUEST = 3'd3,
             WAIT = 3'd4, EXECUTE = 3'd5, UPDATE = 3'd6, DONE = 3'd7;
  logic [1:0]  pf_state;
  logic [7:0]  pf_pc;
  logic [15:0] pf_instr, f_instr;
  logic        pf_valid, use_pf;
  logic        f_valid;
  logic [7:0]  f_address;

  // One port to program memory, shared by the fetcher and the prefetch (never both at once).
  assign program_mem_read_valid   = f_valid || pf_valid;
  assign program_mem_read_address = pf_valid ? pf_pc : f_address;
  assign instruction = use_pf ? pf_instr : f_instr;

  // ----------------------------------------------------- the stages (part 2: your scheduler, inline)
  always_ff @(posedge clk) begin
    if (reset) begin
      core_state <= IDLE; current_pc <= 0; done <= 0;
      use_pf <= 0; pf_state <= 0; pf_pc <= 0; pf_instr <= 0; pf_valid <= 0;
    end else begin
      if (pf_state == 1 && program_mem_read_ready) begin       // the prefetch's answer
        pf_valid <= 0; pf_instr <= program_mem_read_data; pf_state <= 2;
      end
      case (core_state)
        IDLE:    if (start) core_state <= FETCH;
        FETCH:
          if (pf_state == 2 && pf_pc == current_pc) begin use_pf <= 1; core_state <= DECODE; end
          else if (pf_state == 2) pf_state <= 0;                // held the wrong one: drop it
          else if (fetcher_state == 2) begin use_pf <= 0; core_state <= DECODE; end
        DECODE: begin
          core_state <= REQUEST;
          if (use_pf) pf_state <= 0;                            // used: the slot is free again
        end
        REQUEST: begin
          core_state <= WAIT;
          if (!ret && pf_state == 0) begin                      // part 3: never after RET
            pf_state <= 1; pf_valid <= 1; pf_pc <= current_pc + 1;
          end
        end
        WAIT:    if (lsu_busy == 0) core_state <= EXECUTE;
        EXECUTE: core_state <= UPDATE;
        UPDATE:
          if (finish) begin
            done <= 1; core_state <= DONE;
          end else begin
            current_pc <= lowest;
            if (pf_state == 2 && pf_pc == lowest) begin use_pf <= 1; core_state <= DECODE; end
            else core_state <= FETCH;
          end
        DONE: ;
        default: core_state <= IDLE;
      endcase
    end
  end

  fetcher fetcher_inst (
    .clk, .reset, .fetch (fetch_stage && pf_state == 0), .decode (decode_stage), .current_pc,
    .mem_read_valid (f_valid), .mem_read_address (f_address),
    .mem_read_ready (program_mem_read_ready && pf_state != 1), .mem_read_data (program_mem_read_data),
    .fetcher_state, .instruction (f_instr)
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
  prefetch: { word: "prefetch", full: "Fetching the instruction you expect next (here pc + 1) before it's needed, and holding it. If the core went elsewhere, the held word is dropped.", short: "fetching ahead" },
  pipeline: { word: "pipelining", full: "Overlapping the stages of different instructions. CPUs overlap all their stages; this core overlaps only fetch.", short: "overlapping instructions' stages" },
};

export const STRIPS = [
  {"lines": [[1, 2], [83, 130], [133, 145]], "title": "Fetching ahead", "parts": [1], "guide": "pipeline-1.md", "md": "## Where this fits\n\nWith the cache, the ball takes 15,238 clocks, and 6,469 of them (42%) are still FETCH. Look at what the core's instruction port does during one instruction:\n\n```\nstage     FETCH   DECODE  REQUEST  WAIT  EXECUTE  UPDATE  FETCH ...\nport      busy     idle    idle    idle   idle     idle   busy\n```\n\nThe port waits for FETCH, and FETCH waits for the port. But the next instruction is nearly always `pc + 1`: in the ball, 24 of the 25 instructions are followed by the next one. The core could ask for it while this one is still running.\n\nThe fix: in REQUEST, when the decoder has said what this instruction is, start fetching `pc + 1` on the same port, and hold the answer. In the next FETCH, if the word held is for `current_pc`, use it at once. If the core jumped somewhere else (a branch), the word is the wrong one: drop it and fetch as before. This is **fetching ahead** (a **prefetch**). Overlapping the stages of different instructions like this is **pipelining**; CPUs overlap all their stages, this core only fetch.\n\nThree parts:\n\n1. **Now:** fetch ahead, and use the word in FETCH.\n2. Skip FETCH altogether when the word is already there.\n3. Measure.\n\n## Your task\n\n`pipeline.sv` starts as a copy of your `divergence.sv`, with the module renamed `pipeline`. Same ports.\n\n1. **Write the stages in the core.** Part 2 needs a stage change your scheduler module can't make, so copy its `case` statement into `pipeline` (with `current_pc` and `done`) and remove the scheduler instance. Run the tests: nothing should change yet.\n2. **Hold a word.** Add `pf_state` (0: nothing, 1: fetching, 2: holding), `pf_pc` (8 bits), `pf_instr` (16 bits) and `pf_valid` (1 bit).\n3. **Start it in REQUEST:** if this instruction isn't `ret` and `pf_state` is 0, set `pf_state` to 1, `pf_valid` to 1 and `pf_pc` to `current_pc + 1`.\n4. **Catch the answer:** when `pf_state` is 1 and the port's ready comes, `pf_instr` takes the data, `pf_valid` goes to 0, `pf_state` to 2. Do this before the `case`, in any stage.\n5. **One port, two askers.** The port's valid is the fetcher's valid or `pf_valid`; its address is `pf_pc` while `pf_valid`, else the fetcher's. Keep the fetcher out of the way while the prefetch is out: its `fetch` input is `fetch_stage && pf_state == 0`, and its ready is the port's ready only when `pf_state != 1`.\n6. **Use it in FETCH:**\n   - holding (`pf_state == 2`) and `pf_pc == current_pc`: go to DECODE with the held word, and remember that (`use_pf <= 1`);\n   - holding the wrong word: `pf_state <= 0`, and the fetcher starts on the next clock;\n   - otherwise as before: the fetcher's FETCHED takes you to DECODE (`use_pf <= 0`).\n7. The decoder's `instruction` is `pf_instr` when `use_pf`, else the fetcher's. In DECODE, if `use_pf`, free the slot: `pf_state <= 0`.\n\n## How the test checks it\n\nThe test runs your `pipeline` module like a core, on memory that takes a random 0 to 3 clocks.\n\n- `matadd`, block 1: right results, and program memory answers exactly 13 fetches, one per instruction.\n- `clamp`, twice: once with threads on both sides of the branch, and once with every thread jumping, so the next instruction the core runs is the target, not `pc + 1`. Right results mean a word fetched ahead is never used after a jump.\n- `early_exit`: your divergence still works.\n\n## Common mistakes\n\n- **Fetching ahead after RET.** One fetch too many; there's no next instruction. (In step 16 it would also steal the port from the other warp.)\n- **Letting the fetcher see the prefetch's ready.** The fetcher thinks its own answer came, and decodes the wrong word.\n- **Using the held word without checking `pf_pc`.** After a branch, the core runs `pc + 1` instead of the target.", "terms": ["pipeline", "prefetch"], "predict": ["In which stages is the instruction port busy, before this step?", "Only FETCH."], "pick": {"q": "What should the idle port do during DECODE to UPDATE?", "options": [["Fetch pc + 1", "Nearly always the next instruction. The one in this design.", true], ["Fetch the branch target", "Most instructions aren't branches."], ["Nothing; it saves power", "And costs 42% of clocks."]]}},
  {"lines": [[131, 132]], "title": "Skipping FETCH", "parts": [2], "guide": "pipeline-2.md", "md": "## Where this fits\n\nIn part 1, an instruction whose next word is already held still goes UPDATE → FETCH → DECODE: one clock in FETCH just to notice the word is there. The ball runs 1,536 instructions, so that's about 1,500 clocks.\n\nUPDATE already knows where the core goes next: it's computing `lowest`, the new `current_pc`. If the held word is for `lowest`, go from UPDATE straight to DECODE.\n\n## Your task\n\nIn UPDATE, when the block isn't finished: set `current_pc` to `lowest` as before, then\n\n- holding (`pf_state == 2`) and `pf_pc == lowest`: `use_pf <= 1`, and go to DECODE;\n- otherwise, to FETCH.\n\nCompare with `lowest`, not `current_pc`: `current_pc` only takes the new value on this edge.\n\n## How the test checks it\n\n`matadd`, block 0, on memory that answers at once: right results, in at most 75 clocks (the worked solution's count). Going through FETCH every time takes 87: about one clock per instruction more.\n\nPart 1's tests run again.\n\n## Common mistakes\n\n- **Comparing `pf_pc` with `current_pc` in UPDATE.** It's still the old pc, so the check fails and nothing is skipped (or the wrong word is used).\n- **Forgetting `use_pf <= 1`** on this path. DECODE then reads the fetcher's old word.", "terms": [], "predict": ["Why compare `pf_pc` with `lowest`, not `current_pc`?", "current_pc is still the old one until this edge."], "pick": {"q": "In UPDATE, what should pf_pc be compared with?", "options": [["lowest", "The next PC. The one in the code.", true], ["current_pc", "Still the old one."], ["current_pc + 1", "Wrong after a branch."]]}},
  {"lines": [], "title": "Measure: the ball", "parts": [3], "guide": "pipeline-3.md", "md": "## Where this fits\n\nThe bench runs the ball on two one-core GPUs with your cache, on memory that answers in 10 clocks:\n\n- **before**: your divergence core;\n- **after**: your pipelined core.\n\n## What the worked solution measures\n\n| | Clock cycles | Clocks in FETCH | ALUs busy |\n|---|---|---|---|\n| Divergence core and cache | 15,238 | 6,469 (42%) | 5.9% |\n| Pipelined core and cache | 9,416 (−38%) | 647 (7%) | 9.5% |\n\nFETCH has nearly gone. What's left? Each instruction still takes DECODE, REQUEST, WAIT, EXECUTE and UPDATE, and the ALUs work in only one of those, EXECUTE. Four lanes, busy in 9.5% of their clocks. Step 16 gives them a second block to work on in the other clocks.\n\n## How the test checks it\n\n- No wrong pixels.\n- Fewer clocks than without pipelining, and at most 10% over the worked solution's 9,416.", "terms": [], "predict": ["In which stages is the instruction port busy, before this step?", "Only FETCH."], "pick": {"q": "What should the idle port do during DECODE to UPDATE?", "options": [["Fetch pc + 1", "Nearly always the next instruction. The one in this design.", true], ["Fetch the branch target", "Most instructions aren't branches."], ["Nothing; it saves power", "And costs 42% of clocks."]]}},
];

export const RECALL = [
  ["What does the prefetch fetch, and when?", "current_pc + 1, in REQUEST, unless this is a RET."],
  ["When is the held word dropped?", "When it isn't for the address the core goes to: after a branch."],
  ["Why compare pf_pc with lowest in UPDATE?", "current_pc only takes the new value on this edge."],
  ["What did pipelining save on the ball?", "15,238 clocks to 9,416 (−38%); FETCH from 42% to 7%."],
];

export const CLOZE = [[96, "pf_valid ? pf_pc : f_address"], [111, "pf_state == 2 && pf_pc == current_pc"], [120, "!ret && pf_state == 0"], [121, "pf_pc <= current_pc + 1"], [131, "pf_pc == lowest"], [143, "pf_state != 1"]];
