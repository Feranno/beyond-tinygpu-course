// Lesson 10: the dispatcher, course/solutions/dispatcher.sv in beyond-tinygpu (its first comment line dropped).
// Checked against guide/dispatcher-1.md, -2.md, -3.md.
export const ID = "dispatcher";
export const TITLE = "The dispatcher";
export const TASK = "dispatcher";
export const TESTS = "dispatcher_1,dispatcher_2,dispatcher_3";
export const END = "Any thread count split into blocks of 4 and handed to whichever core is free, each block exactly once, with a reset before each.";
export const ANCHOR = "Your DCR holds how many threads to launch; your scheduler runs one block and raises done. This decides which core runs which block.";

export const CODE = `module dispatcher #(
  parameter NUM_CORES = 2,
  parameter THREADS_PER_BLOCK = 4
) (
  input  logic                          clk,
  input  logic                          reset,
  input  logic                          start,            // from the host
  input  logic [7:0]                    thread_count,     // from the DCR
  input  logic [NUM_CORES-1:0]          core_done,
  output logic [NUM_CORES-1:0]          core_start,
  output logic [NUM_CORES-1:0]          core_reset,       // 1 = this core is idle: hold it in reset
  output logic [NUM_CORES-1:0][7:0]     core_block_id,
  output logic [NUM_CORES-1:0][2:0]     core_thread_count, // part 3: threads in that block
  output logic                          done
);
  logic       running;
  logic [7:0] total_blocks, blocks_sent, blocks_done;
  logic [7:0] sent, finished;    // temporaries for the loop (\`=\`): each core sees the ones before it
  int         left;
  assign total_blocks = (thread_count + THREADS_PER_BLOCK - 1) / THREADS_PER_BLOCK;

  always_ff @(posedge clk) begin
    if (reset) begin
      running <= 0; done <= 0; blocks_sent <= 0; blocks_done <= 0;
      core_start <= 0; core_reset <= '1; core_block_id <= 0; core_thread_count <= 0;
    end else if (start || running) begin
      running <= 1;
      sent = blocks_sent;
      finished = blocks_done;
      for (int i = 0; i < NUM_CORES; i++) begin
        if (core_reset[i]) begin
          core_reset[i] <= 0;                       // out of reset, and maybe a new block
          if (sent < total_blocks) begin
            left = thread_count - sent * THREADS_PER_BLOCK;
            core_start[i] <= 1;
            core_block_id[i] <= sent;
            core_thread_count[i] <= left < THREADS_PER_BLOCK ? left : THREADS_PER_BLOCK;
            sent = sent + 1;
          end
        end else if (core_start[i] && core_done[i]) begin
          core_start[i] <= 0;                       // finished: back into reset for the next block
          core_reset[i] <= 1;
          finished = finished + 1;
        end
      end
      blocks_sent <= sent;
      blocks_done <= finished;
      if (blocks_done == total_blocks) done <= 1;
    end
  end
endmodule`;

export const TERMS = {
  block:      { word: "block", full: "A group of threads that run on one core together. Here 4 threads; block 1 of matadd is threads 4 to 7.", short: "the threads one core runs together" },
  dispatcher: { word: "dispatcher", full: "Splits the threads into blocks, hands each block to a free core, and tells the host when all are done.", short: "hands blocks to cores" },
};

export const STRIPS = [
  {"lines": [[1, 10], [12, 12], [14, 18], [20, 20], [22, 24], [26, 30], [33, 33], [35, 36], [38, 39], [45, 51]], "title": "One block per core", "parts": [1], "guide": "dispatcher-1.md", "md": "## Where this fits\n\n`matadd` runs as 8 threads. A core holds 4. So the 8 threads are split into **blocks** of 4: block 0 is threads 0 to 3, block 1 is threads 4 to 7 (registers part 3). The GPU has 2 cores. The **dispatcher** hands blocks to cores, and tells the host when they're all done ([Dispatcher](https://github.com/adam-maj/tiny-gpu#dispatcher)).\n\nHow many blocks? The thread count from your DCR, divided by 4, rounded **up**: 8 threads are 2 blocks, 10 threads are 3 (4 + 4 + 2).\n\n```\nblocks = (thread_count + 3) / 4        8 → 11/4 = 2      10 → 13/4 = 3\n```\n\nThree parts:\n\n1. **Now:** as many blocks as cores, or fewer. Each core gets one.\n2. More blocks than cores: a core that finishes takes the next one.\n3. The last block can be short.\n\n## Your task\n\nMake `module dispatcher` in `dispatcher.sv`, with parameters `NUM_CORES = 2` and `THREADS_PER_BLOCK = 4`:\n\n| Port | Direction | Width | Meaning |\n|---|---|---|---|\n| `clk`, `reset` | input | 1 each | |\n| `start` | input | 1 | from the host: 1 = run (held at 1) |\n| `thread_count` | input | 8 | from the DCR |\n| `core_done` | input | `[NUM_CORES-1:0]` | bit i: core i finished its block |\n| `core_start` | output | `[NUM_CORES-1:0]` | bit i: core i, run your block |\n| `core_block_id` | output | `[NUM_CORES-1:0][7:0]` | which block core i runs (its R13) |\n| `done` | output | 1 | every block has finished |\n\nWhen `start` is 1: core i gets block i (if there is a block i), with `core_start[i] = 1`. Count the cores that have finished. When every block has finished, `done` goes to 1.\n\n## How the test checks it\n\nPython plays two cores that take a few clocks per block.\n\n- 8 threads: core 0 runs block 0, core 1 block 1; `done` only after both finish.\n- 4 threads: only block 0 runs.\n\n## Common mistakes\n\n- **`thread_count / 4`** rounds down: 10 threads would be 2 blocks.\n- **`done` when the first core finishes.**", "terms": ["block", "dispatcher"], "predict": ["`thread_count` = 10. What is `total_blocks`?", "3: (10 + 3) / 4 = 3."], "pick": {"q": "Why add THREADS_PER_BLOCK - 1 before dividing?", "options": [["To round up", "The one in the code.", true], ["To skip block 0", "Blocks still start at 0."], ["To avoid divide by zero", "The divisor is 4."]]}},
  {"lines": [[1, 1], [4, 7], [9, 12], [14, 16], [18, 18], [22, 33], [35, 36], [38, 51]], "title": "More blocks than cores", "parts": [2], "guide": "dispatcher-2.md", "md": "## Where this fits\n\n16 threads are 4 blocks, and there are 2 cores. When a core finishes its block, it should take the next one, while the other is still busy.\n\nA core that has run a block is in DONE, with its registers full of the last block's numbers and its PC at the RET. Before it runs the next block, it has to start clean. So between blocks the dispatcher holds the core in **reset** for at least one clock. tiny-gpu does the same: a core that isn't running a block is kept in reset.\n\nPer core, per clock:\n\n- **In reset** (`core_reset[i]` is 1): let it out. If a block is left, start it: `core_start[i] = 1`, next block number, and count it as handed out.\n- **Running and finished** (`core_start[i]` and `core_done[i]`): stop it and put it back in reset. Count one more finished.\n\nAfter `reset`, every core is in reset (`core_reset` all ones). `done` once the finished count reaches the number of blocks.\n\nBoth cores might want the next block on the same clock. Keep the \"next block\" counter as a temporary (`=`) inside the loop, as in your memory controller, so core 1 sees what core 0 just took.\n\n## Your task\n\nAdd `core_reset` (output, `[NUM_CORES-1:0]`). Hand out every block exactly once, to whichever core is free, with a reset before each new block.\n\n## How the test checks it\n\n- 16 threads, core 0 faster than core 1: blocks 0 to 3 each run once, core 0 runs more than one, and each core is in reset for at least a clock before its next block.\n- 12 threads: blocks 0, 1, 2.\n- Part 1's tests run again.\n\n## Common mistakes\n\n- **Handing core 0 and core 1 the same block** on the same clock.\n- **Starting the next block without a reset.**", "terms": ["dispatcher"], "predict": ["Core 0 finishes block 0 while core 1 still runs block 1. Which block does core 0 run next?", "Block 2, after one clock in reset."], "pick": {"q": "Why reset a core between blocks?", "options": [["Its state is left over from the last block", "The one in the code.", true], ["To save power", "It's about starting clean."], ["The scheduler can't leave DONE otherwise", "True too, but the leftovers are the real reason."]]}},
  {"lines": [[13, 13], [19, 19], [34, 34], [37, 37]], "title": "A short last block", "parts": [3], "guide": "dispatcher-3.md", "md": "## Where this fits\n\n10 threads are blocks of 4, 4 and 2. The core running block 2 must only use 2 of its 4 threads: threads 2 and 3 would work on elements 10 and 11, which don't exist, and could overwrite memory past the end of C.\n\nSo with each block, the dispatcher sends how many threads it has: 4, except for the last, which gets what's left. The core switches the rest off with their `enable` inputs (step 11).\n\n```\nthreads left = thread_count − block × 4          block 2 of 10: 10 − 8 = 2\nthis block   = smaller of (threads left, 4)\n```\n\n## Your task\n\nAdd `core_thread_count` (output, `[NUM_CORES-1:0][2:0]`: 3 bits hold 0 to 4), set when a block starts.\n\n## How the test checks it\n\n- 10 threads: (block, threads) = (0, 4), (1, 4), (2, 2).\n- 6 threads: (0, 4), (1, 2). 8 threads: (0, 4), (1, 4).\n- Parts 1 and 2 run again.", "terms": [], "predict": ["`thread_count` = 10. What is `core_thread_count` for block 2?", "2: 10 − 2 × 4."], "pick": {"q": "Which threads run in the last block of 10?", "options": [["2 of the 4", "The one in the code.", true], ["All 4", "Two would write past C."], ["None: it's skipped", "Then elements 8 and 9 are missed."]]}},
];

export const RECALL = [
  ["How many blocks for 10 threads, and how?", "3: (10 + 3) / 4, rounded up."],
  ["Why does a core go back into reset between blocks?", "It still holds the last block's registers and PC."],
  ["Why is the next-block counter a temporary?", "So core 1 sees the block core 0 took on the same clock."],
  ["What does block 2 of 10 threads get as its thread count?", "2."],
];

export const CLOZE = [[20, "+ THREADS_PER_BLOCK - 1"], [25, "core_reset <= '1"], [32, "core_reset[i] <= 0"], [37, "left < THREADS_PER_BLOCK ? left : THREADS_PER_BLOCK"], [42, "core_reset[i] <= 1"], [48, "blocks_done == total_blocks"]];
