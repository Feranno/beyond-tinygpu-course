// Lesson 9: the scheduler, course/solutions/scheduler.sv in beyond-tinygpu (its first comment line dropped).
// Checked against guide/scheduler-1.md, -2.md, -3.md.
export const ID = "scheduler";
export const TITLE = "The scheduler";
export const TASK = "scheduler";
export const TESTS = "scheduler_1,scheduler_2,scheduler_3";
export const END = "A core that steps through FETCH to UPDATE once per instruction, waits for every LSU, and stops at RET.";
export const ANCHOR = "Every unit you've built waits for its stage: fetch, decode, request, execute, update. This is what says which stage it is.";

export const CODE = `module scheduler (
  input  logic       clk,
  input  logic       reset,
  input  logic       start,           // from the dispatcher: run the block
  input  logic [1:0] fetcher_state,   // 2 = FETCHED: the instruction is ready
  input  logic [7:0] next_pc,         // from thread 0's PC
  output logic [2:0] core_state,
  output logic [7:0] current_pc,
  input  logic [3:0] lsu_busy,        // part 2: bit i = 1 while thread i's LSU waits on memory
  input  logic       decoded_ret,     // part 3: from the decoder
  output logic       done             // part 3
);
  localparam IDLE = 3'd0, FETCH = 3'd1, DECODE = 3'd2, REQUEST = 3'd3,
             WAIT = 3'd4, EXECUTE = 3'd5, UPDATE = 3'd6, DONE = 3'd7;

  always_ff @(posedge clk) begin
    if (reset) begin
      core_state <= IDLE;
      current_pc <= 0;
      done <= 0;
    end else begin
      case (core_state)
        IDLE:    if (start) core_state <= FETCH;
        FETCH:   if (fetcher_state == 2) core_state <= DECODE;
        DECODE:  core_state <= REQUEST;
        REQUEST: core_state <= WAIT;
        WAIT:    if (lsu_busy == 0) core_state <= EXECUTE;
        EXECUTE: core_state <= UPDATE;
        UPDATE:
          if (decoded_ret) begin
            done <= 1;
            core_state <= DONE;
          end else begin
            current_pc <= next_pc;
            core_state <= FETCH;
          end
        DONE: ;
      endcase
    end
  end
endmodule`;

export const TERMS = {
  scheduler: { word: "scheduler", full: "One per core. A state machine whose state is the core's stage; it also keeps current_pc, the address every unit is working on.", short: "says which stage the core is in" },
  ret:       { word: "RET", full: "The instruction that ends a program. The decoder turns it into ret = 1.", short: "ends the program" },
};

export const STRIPS = [
  {"lines": [[1, 8], [12, 19], [21, 26], [28, 29], [33, 36], [38, 41]], "title": "Walking through the stages", "parts": [1], "guide": "scheduler-1.md", "md": "## Where this fits\n\nYou've built every unit that does an instruction's work. Each one waits for its stage: the fetcher for `fetch`, the decoder for `decode`, the LSU for `request` and `update`, the PC for `execute` and `update`. Something has to say which stage it is. That's the **scheduler**, one per core ([Scheduler](https://github.com/adam-maj/tiny-gpu#scheduler)).\n\nIt's a state machine, like your LSU, with the core's stage as its state:\n\n| # | Stage | Moves on when |\n|---|---|---|\n| 0 | IDLE | `start` (from the dispatcher, step 10) |\n| 1 | FETCH | the fetcher says FETCHED: `fetcher_state == 2` |\n| 2 | DECODE | next edge |\n| 3 | REQUEST | next edge |\n| 4 | WAIT | every LSU is done (part 2); for now, next edge |\n| 5 | EXECUTE | next edge |\n| 6 | UPDATE | next edge: back to FETCH, with `current_pc` set to `next_pc` |\n| 7 | DONE | never (part 3) |\n\nThe scheduler also keeps `current_pc`, the address every unit is working on. It changes once per instruction, in UPDATE, to the `next_pc` your PC worked out in EXECUTE. The core's 4 threads each have a PC, but in tiny-gpu they always agree, so the scheduler takes thread 0's.\n\nThree parts:\n\n1. **Now:** the loop of stages, and `current_pc`.\n2. WAIT until every LSU is done.\n3. RET ends the block.\n\n## Your task\n\nMake `module scheduler` in `scheduler.sv`:\n\n| Port | Direction | Width | Meaning |\n|---|---|---|---|\n| `clk`, `reset` | input | 1 each | reset: stage 0, `current_pc` 0 |\n| `start` | input | 1 | run the block |\n| `fetcher_state` | input | 2 | from the fetcher |\n| `next_pc` | input | 8 | from thread 0's PC |\n| `core_state` | output | 3 | the stage, 0 to 7 |\n| `current_pc` | output | 8 | |\n\nName the stages with `localparam`, as in the LSU.\n\n## How the test checks it\n\n- IDLE without `start`, FETCH after it; FETCH while the fetcher is still fetching.\n- Then DECODE, REQUEST, WAIT, EXECUTE, UPDATE one per tick, and FETCH again with `current_pc` = `next_pc`.\n- `current_pc` doesn't change in any other stage.\n\n## Common mistakes\n\n- **Updating `current_pc` in EXECUTE.** The PC only writes `next_pc` at the end of EXECUTE; it isn't there yet.", "terms": ["scheduler"], "predict": ["`core_state` is UPDATE and `next_pc` is 6. What are `core_state` and `current_pc` one clock later?", "FETCH and 6."], "pick": {"q": "Why does the scheduler take thread 0's next_pc?", "options": [["All four threads run the same instruction, so their PCs agree", "The one in the code (until branch divergence in step 13).", true], ["Thread 0 is the fastest", "They run in lockstep."], ["The other PCs are unused", "Each thread still computes one."]]}},
  {"lines": [[9, 9], [27, 27]], "title": "Waiting for every thread", "parts": [2], "guide": "scheduler-2.md", "md": "## Where this fits\n\nIn `matadd`, all four threads run `LDR R4, R4` together. Each LSU asks memory, and each gets its answer whenever memory gets to it: thread 0 after 2 clocks, thread 3 after 7, say. The core can't move to EXECUTE until **all four** have their numbers: the four threads go through every stage together, and UPDATE writes each thread's loaded number into its R4.\n\nSo WAIT holds while any LSU is busy. Each thread's LSU is busy while its state is REQUESTING (1) or WAITING (2). The core will give you one bit per thread:\n\n```\nlsu_busy = 4'b0100     thread 2 is still waiting\n```\n\n## Your task\n\nAdd `lsu_busy` (input, 4 bits). Stay in WAIT until it's all zeros.\n\n## How the test checks it\n\n- With `lsu_busy` = `1111`, `0100`, `1000`, `0001` in turn, WAIT holds; at `0000`, EXECUTE.\n- Part 1's tests run again (with `lsu_busy` at 0).\n\n## Common mistakes\n\n- **Checking only `lsu_busy[0]`.** Thread 0 might finish first.", "terms": [], "predict": ["`lsu_busy` = 4'b0100 in WAIT. Does the core move on?", "No: thread 2 is still waiting."], "pick": {"q": "When does WAIT move to EXECUTE?", "options": [["When lsu_busy is 0", "The one in the code: no thread waiting.", true], ["When thread 0's LSU is done", "Threads 1 to 3 might still be waiting."], ["After a fixed number of clocks", "Memory takes an unknown time."]]}},
  {"lines": [[10, 11], [20, 20], [30, 32], [37, 37]], "title": "The end of the block", "parts": [3], "guide": "scheduler-3.md", "md": "## Where this fits\n\nEvery program ends with `RET`. Your decoder turns it into `ret = 1`. When the scheduler reaches UPDATE of a RET, the block is finished: go to DONE (7), raise `done` for the dispatcher, and stay there. Only a reset (the dispatcher's, in step 10) starts the core again.\n\n## Your task\n\nAdd `decoded_ret` (input, 1) and `done` (output, 1). In UPDATE: a RET goes to DONE with `done = 1` and doesn't change `current_pc`; anything else goes to FETCH as before. Reset clears `done`.\n\n## How the test checks it\n\n- `done` stays 0 until UPDATE of the RET; then stage 7, `done` 1, `current_pc` unchanged.\n- DONE holds; reset clears it.\n- Parts 1 and 2 run again.", "terms": ["ret"], "predict": ["UPDATE of RET. What is `core_state` 10 clocks later?", "DONE (7), until a reset."], "pick": {"q": "What leaves DONE?", "options": [["Only a reset", "The one in the code.", true], ["start going high again", "DONE ignores start."], ["The next instruction", "There isn't one: RET ended the program."]]}},
];

export const RECALL = [
  ["Why does the scheduler read only thread 0's next_pc?", "In tiny-gpu every thread's PC agrees."],
  ["Which stages can take more than one clock?", "IDLE, FETCH and WAIT: they wait on start, program memory and data memory."],
  ["Why is current_pc set in UPDATE, not EXECUTE?", "The PC writes next_pc at the end of EXECUTE."],
];

export const CLOZE = [[13, "3'd0"], [24, "fetcher_state == 2"], [27, "lsu_busy == 0"], [30, "decoded_ret"], [34, "current_pc <= next_pc"]];
