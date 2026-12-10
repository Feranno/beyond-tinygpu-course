// Lesson 12: the GPU, course/solutions/gpu.sv in beyond-tinygpu (its first comment line dropped).
// Checked against guide/gpu-1.md, -2.md, -3.md.
export const ID = "gpu";
export const TITLE = "The GPU";
export const TASK = "gpu";
export const TESTS = "gpu_1,gpu_2,gpu_3";
export const END = "tiny-gpu's design, built by you: two cores, a DCR, a dispatcher and two memory controllers, and a cycle count to beat.";
export const ANCHOR = "Your core runs one block. This wires two of them to your DCR, dispatcher and memory controllers: wiring again, like the core.";

export const CODE = `module gpu (
  input  logic              clk,
  input  logic              reset,
  input  logic              start,               // host: run the launch
  output logic              done,                // every block finished
  input  logic              dcr_write_enable,    // host: write the thread count
  input  logic [7:0]        dcr_write_data,
  output logic [15:0]       cycles,              // part 3: clocks from start to done

  // Program memory: one channel
  output logic              program_mem_read_valid,
  output logic [7:0]        program_mem_read_address,
  input  logic              program_mem_read_ready,
  input  logic [15:0]       program_mem_read_data,

  // Data memory: four channels
  output logic [3:0]        data_mem_read_valid,
  output logic [3:0][7:0]   data_mem_read_address,
  input  logic [3:0]        data_mem_read_ready,
  input  logic [3:0][7:0]   data_mem_read_data,
  output logic [3:0]        data_mem_write_valid,
  output logic [3:0][7:0]   data_mem_write_address,
  output logic [3:0][7:0]   data_mem_write_data,
  input  logic [3:0]        data_mem_write_ready
);
  logic [7:0] thread_count;
  dcr dcr_inst (.clk, .reset, .write_enable (dcr_write_enable), .write_data (dcr_write_data), .thread_count);

  logic [1:0]      core_start, core_reset, core_done;
  logic [1:0][7:0] core_block_id;
  logic [1:0][2:0] core_thread_count;
  dispatcher dispatcher_inst (
    .clk, .reset, .start, .thread_count,
    .core_done, .core_start, .core_reset, .core_block_id, .core_thread_count, .done
  );

  // Each core's fetcher is a consumer of program memory; each thread's LSU of data memory.
  logic [1:0]       fetch_valid, fetch_ready;
  logic [1:0][7:0]  fetch_address;
  logic [1:0][15:0] fetch_data;
  logic [7:0]       lsu_read_valid, lsu_read_ready, lsu_write_valid, lsu_write_ready;
  logic [7:0][7:0]  lsu_read_address, lsu_read_data, lsu_write_address, lsu_write_data;

  mem_controller #(.NUM_CONSUMERS(2), .NUM_CHANNELS(1), .ADDR_BITS(8), .DATA_BITS(16)) program_mem_controller (
    .clk, .reset,
    .consumer_read_valid (fetch_valid), .consumer_read_address (fetch_address),
    .consumer_read_ready (fetch_ready), .consumer_read_data (fetch_data),
    .consumer_write_valid ('0), .consumer_write_address ('0), .consumer_write_data ('0),
    .consumer_write_ready (),
    .mem_read_valid (program_mem_read_valid), .mem_read_address (program_mem_read_address),
    .mem_read_ready (program_mem_read_ready), .mem_read_data (program_mem_read_data),
    .mem_write_valid (), .mem_write_address (), .mem_write_data (), .mem_write_ready ('0)
  );

  mem_controller #(.NUM_CONSUMERS(8), .NUM_CHANNELS(4), .ADDR_BITS(8), .DATA_BITS(8)) data_mem_controller (
    .clk, .reset,
    .consumer_read_valid (lsu_read_valid), .consumer_read_address (lsu_read_address),
    .consumer_read_ready (lsu_read_ready), .consumer_read_data (lsu_read_data),
    .consumer_write_valid (lsu_write_valid), .consumer_write_address (lsu_write_address),
    .consumer_write_data (lsu_write_data), .consumer_write_ready (lsu_write_ready),
    .mem_read_valid (data_mem_read_valid), .mem_read_address (data_mem_read_address),
    .mem_read_ready (data_mem_read_ready), .mem_read_data (data_mem_read_data),
    .mem_write_valid (data_mem_write_valid), .mem_write_address (data_mem_write_address),
    .mem_write_data (data_mem_write_data), .mem_write_ready (data_mem_write_ready)
  );

  for (genvar c = 0; c < 2; c++) begin : cores
    core core_inst (
      .clk, .reset (reset || core_reset[c]),       // part 2: a fresh core for every block
      .start (core_start[c]), .done (core_done[c]),
      .block_id (core_block_id[c]), .thread_count (core_thread_count[c]),
      .program_mem_read_valid (fetch_valid[c]), .program_mem_read_address (fetch_address[c]),
      .program_mem_read_ready (fetch_ready[c]), .program_mem_read_data (fetch_data[c]),
      .data_mem_read_valid (lsu_read_valid[c*4 +: 4]), .data_mem_read_address (lsu_read_address[c*4 +: 4]),
      .data_mem_read_ready (lsu_read_ready[c*4 +: 4]), .data_mem_read_data (lsu_read_data[c*4 +: 4]),
      .data_mem_write_valid (lsu_write_valid[c*4 +: 4]), .data_mem_write_address (lsu_write_address[c*4 +: 4]),
      .data_mem_write_data (lsu_write_data[c*4 +: 4]), .data_mem_write_ready (lsu_write_ready[c*4 +: 4])
    );
  end

  // Part 3: count clocks while the launch runs.
  logic running;
  always_ff @(posedge clk) begin
    if (reset) begin
      running <= 0;
      cycles <= 0;
    end else if (start && !running && !done) begin
      running <= 1;
      cycles <= 1;
    end else if (running && !done) begin
      cycles <= cycles + 1;
    end
  end
endmodule`;

export const TERMS = {
  slice: { word: "[c*4 +: 4]", full: "An indexed part-select: 4 elements starting at c*4. Elements 0 to 3 for c = 0, 4 to 7 for c = 1. Works on packed arrays too.", short: "4 elements starting at c*4" },
  cycles: { word: "cycle count", full: "Clock cycles from the first edge with start to the edge that sets done. The number steps 13 to 16 make smaller.", short: "clocks from start to done" },
};

export const STRIPS = [
  {"lines": [[1, 7], [10, 35], [37, 65], [67, 68], [70, 79], [94, 94]], "title": "Two cores and memory", "parts": [1], "guide": "gpu-1.md", "md": "## Where this fits\n\nThis is the last tiny-gpu step. The `gpu` module holds everything ([GPU](https://github.com/adam-maj/tiny-gpu#gpu)):\n\n```\n                 host: thread count, start         host: done\n                        │                                ▲\n                       DCR ──► dispatcher ───────────────┘\n                                  │ start, block, threads\n                        ┌─────────┴─────────┐\n                      core 0              core 1\n                 fetcher  4 LSUs      fetcher  4 LSUs\n                    │       │            │       │\n             program memory controller   │       │\n              (2 consumers, 1 channel) ◄─┘       │\n                    │     data memory controller ◄┘\n                    │     (8 consumers, 4 channels)\n                    ▼       ▼\n           program memory   data memory   (outside the chip: Python in the tests)\n```\n\nLike the core, it's wiring. Your parts from steps 7, 8 and 10, and two copies of your core.\n\n## Who's consumer number what\n\nThe data controller has 8 consumers: the 4 LSUs of core 0, then the 4 of core 1. Thread t of core c is consumer `c*4 + t`. The core's `data_mem_*` ports are already 4 wide, so core c connects to a 4-wide slice of the controller's consumer wires:\n\n```systemverilog\n.data_mem_read_valid (lsu_read_valid[c*4 +: 4])\n```\n\n`[c*4 +: 4]` means \"4 elements starting at `c*4`\": elements 0 to 3 for core 0, 4 to 7 for core 1. It works on packed arrays too, so `lsu_read_address[c*4 +: 4]` is four 8-bit addresses.\n\nThe program controller has one consumer per core: its fetcher. It never writes: tie its `consumer_write_valid` to `'0` (all zeros, whatever the width) and leave its write outputs empty.\n\nSet each controller's sizes with parameters:\n\n```systemverilog\nmem_controller #(.NUM_CONSUMERS(2), .NUM_CHANNELS(1), .ADDR_BITS(8), .DATA_BITS(16)) program_mem_controller ( ... );\n```\n\n## Your task\n\nMake `module gpu` in `gpu.sv`:\n\n| Port | Direction | Width |\n|---|---|---|\n| `clk`, `reset`, `start` | input | 1 each |\n| `done` | output | 1 (from the dispatcher) |\n| `dcr_write_enable` | input | 1 |\n| `dcr_write_data` | input | 8 |\n| `program_mem_read_valid`, `_address`, `_ready`, `_data` | as the core's, 1 channel | 1, 8, 1, 16 |\n| `data_mem_read_valid` … `data_mem_write_ready` | as the core's, 4 channels | `[3:0]`, `[3:0][7:0]`, … |\n\nInside: one DCR, one dispatcher, two memory controllers, and the two cores in a generate loop. Each core gets `start`, `block_id` and `thread_count` from its slot of the dispatcher's outputs, and its `done` goes back to `core_done[c]`.\n\n## How the test checks it\n\nPython plays the host and both memories. It resets, writes 8 to the DCR, sets `start`, and waits for `done`. Then C[0..7] must equal A + B.\n\nThe log shows the number of clock cycles it took.", "terms": ["slice"], "predict": ["The host writes 8 and says start. Which blocks do cores 0 and 1 run?", "0 and 1."], "pick": {"q": "What does the GPU module add that's new?", "options": [["Nothing inside the parts: only wires between them", "The one in the code (plus the cycle counter in part 3).", true], ["A second scheduler", "Each core has its own already."], ["Its own memory", "Memory is outside the GPU, in the test."]]}},
  {"lines": [[69, 69]], "title": "A core runs more than one block", "parts": [2], "guide": "gpu-2.md", "md": "## Where this fits\n\nWith 10 threads there are 3 blocks and 2 cores, so one core runs two blocks. Your dispatcher holds a core in reset between blocks (`core_reset`). That only helps if the core's reset input sees it: each core's reset is `reset || core_reset[c]`. Then a finished core is wiped, gets its new block and starts again.\n\nWith 8 threads, part 1 passes either way: each core runs one block, and the global `reset` at the start is enough. That's why this is its own part.\n\n## Your task\n\nWire the dispatcher's `core_reset` into each core's reset.\n\n## How the test checks it\n\n- `times3_loop` with 10 threads: 3 blocks, all 10 results right, with memory taking up to 6 clocks.\n- `matadd` with 6 threads: C[0..5] right, C[6] and C[7] untouched (the short block from dispatcher part 3 and core part 3).\n- Part 1 runs again.", "terms": [], "predict": ["Only `.reset (reset)` and 10 threads. What goes wrong?", "The core keeps the last block's state and never leaves DONE for block 2."], "pick": {"q": "Why OR the two resets?", "options": [["The host resets everything; the dispatcher resets one core", "The one in the code.", true], ["To make reset faster", "It's about who can reset."], ["Either one alone is enough", "Each misses a case."]]}},
  {"lines": [[8, 8], [81, 93]], "title": "Counting clock cycles", "parts": [3], "guide": "gpu-3.md", "md": "## Where this fits\n\nYour GPU works. Steps 13 to 16 make it faster, and \"faster\" needs a number: how many clock cycles a launch takes. The tests have been printing one; this part puts the count in the GPU, as a 16-bit output the host can read.\n\nThe count starts on the first rising edge where `start` is 1, and includes the edge that sets `done`. After that it stops, and holds the total until reset.\n\n```\nedge        1    2    3   …   185  186  187\nstart       1    1    1   …   1    1    1\ndone after  0    0    0   …   0    1    1\ncycles      1    2    3   …   185  186  186\n```\n\n(The test drives `start` to 1 just before edge 1, and leaves it there.)\n\n## Your task\n\nAdd `cycles` (output, 16 bits). You'll need one more flip-flop, to remember the launch is running. Reset clears both.\n\n## How the test checks it\n\n- After `matadd`, `cycles` equals the test's own count, and doesn't change for the three clocks after `done`.\n- Parts 1 and 2 run again.\n\n## Your number\n\nWhen this part passes, the log shows `YOUR GPU: matadd, 8 threads, N clock cycles`. The worked solution takes 186, with the test's memory taking 0 to 3 clocks per request. Yours may differ by a few clocks if your parts take a step more or less; that's fine.\n\nWrite it down. It's tiny-gpu's design, built by you, and the number steps 13 to 16 make smaller.", "terms": ["cycles"], "predict": ["start on clock 1, done set on clock 100. What is `cycles`?", "100: both edges count."], "pick": {"q": "When does cycles stop?", "options": [["When done is set", "The one in the code; it holds until reset.", true], ["When start drops", "start is a short pulse."], ["Never", "It would wrap at 65,536."]]}},
];

export const RECALL = [
  ["Thread t of core c: which data consumer?", "c*4 + t."],
  ["Why is each core's reset reset || core_reset[c]?", "So a core is wiped before its next block."],
  ["What does [c*4 +: 4] pick?", "4 elements starting at c*4."],
  ["How many cycles does the worked solution take on matadd?", "186, with memory taking 0 to 3 clocks."],
];

export const CLOZE = [[44, ".NUM_CONSUMERS(2), .NUM_CHANNELS(1)"], [55, ".NUM_CONSUMERS(8), .NUM_CHANNELS(4)"], [69, "reset || core_reset[c]"], [74, "c*4 +: 4"], [87, "start && !running && !done"]];
