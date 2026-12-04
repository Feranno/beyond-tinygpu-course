// =====================================================================
// Dispatcher: one per GPU.                          >>> EXERCISE 4 <<<
// Full walkthrough: docs/exercises/04-dispatcher.md
// =====================================================================
//
// Cuts a launch of thread_count threads into blocks of THREADS_PER_BLOCK
// and hands each block to a free core, until every block has run:
//
//   thread_count = 10, THREADS_PER_BLOCK = 4  →  3 blocks: 4 + 4 + 2 threads
//
//        block 0 ─▶ core 0 ─┐ done ─▶ block 2 ─▶ core 0 ─┐ done
//        block 1 ─▶ core 1 ─┘ done                       │
//                                        all 3 done ─▶ done = 1
//
// A core that isn't running a block is held in reset (core_reset = 1).
// At most one core is started, and one core retired, per clock.
//
// Run the tests: make test-dispatcher   (or Run tests in the playground)
module dispatcher #(
  parameter int NUM_CORES         = 2,  // how many cores the GPU has
  parameter int THREADS_PER_BLOCK = 4,  // threads per core (block size)
  parameter int DATA_BITS         = 8,  // width of thread_count and block ids
  localparam int COUNT_BITS       = $clog2(THREADS_PER_BLOCK) + 1  // bits to hold 0..THREADS_PER_BLOCK
) (
  input  logic                                 clk,               // clock
  input  logic                                 reset,             // 1 = start over: all cores held in reset
  input  logic                                 start,             // from the host: 1 = run the launch
  input  logic [DATA_BITS-1:0]                 thread_count,      // from the DCR: threads in this launch

  input  logic [NUM_CORES-1:0]                 core_done,         // bit i = 1: core i finished its block
  output logic [NUM_CORES-1:0]                 core_start,        // bit i = 1: core i, run your block
  output logic [NUM_CORES-1:0]                 core_reset,        // bit i = 1: core i is idle, hold it in reset
  output logic [NUM_CORES-1:0][DATA_BITS-1:0]  core_block_id,     // [i] = which block core i is running
  output logic [NUM_CORES-1:0][COUNT_BITS-1:0] core_thread_count, // [i] = threads in that block (last may be short)

  output logic                                 done               // 1 = every block has finished
);

  // Step 1. total_blocks (assign), the two counters, and reset values
  // Step 2. each clock: start the first idle core on the next block
  // Step 3. each clock: retire the first finished core; done when all finished

endmodule
