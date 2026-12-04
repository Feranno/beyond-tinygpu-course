// =====================================================================
// Scheduler: one per core.                          >>> EXERCISE 3 <<<
// Full walkthrough: docs/exercises/03-scheduler.md
// =====================================================================
//
// Steps the whole block of threads through the six stages, one
// instruction at a time, like your breadboard's microcode step counter:
//
//   CORE_IDLE ─start─▶ FETCH ─fetched─▶ DECODE ─▶ REQUEST ─▶ WAIT ─LSUs done─▶ EXECUTE ─▶ UPDATE
//                        ▲                                                                  │
//                        └────────────── not RET: current_pc <= next_pc ────────────────────┤
//                                                                  RET: ─▶ CORE_DONE, done=1
//
// FETCH and WAIT can last many clocks (waiting on memory); every other
// stage lasts exactly one clock.
//
// Run the tests: make test-scheduler   (or Run tests in the playground)
module scheduler
  import gpu_pkg::*;    // shared definitions: CORE_IDLE .. CORE_DONE, FETCH_FETCHED
#(
  parameter int THREADS_PER_BLOCK = 4,  // threads in this core
  parameter int PROGRAM_ADDR_BITS = 8   // width of an instruction address
) (
  input  logic                         clk,            // clock
  input  logic                         reset,          // 1 = back to CORE_IDLE, pc 0, done 0
  input  logic                         start,          // from the dispatcher: 1 = run the block

  input  fetcher_state_t               fetcher_state,  // from the fetcher: FETCH_FETCHED = instruction ready
  input  logic [THREADS_PER_BLOCK-1:0] lsu_busy,       // bit i = 1: thread i's LSU still waiting on memory
  input  logic                         decoded_ret,    // from the decoder: 1 = this instruction is RET
  input  logic [PROGRAM_ADDR_BITS-1:0] next_pc,        // from thread 0's PC: where to go next

  output core_state_t                  core_state,     // which stage the core is in now
  output logic [PROGRAM_ADDR_BITS-1:0] current_pc,     // address of the instruction being run
  output logic                         done            // 1 = block finished (every thread hit RET)
);

  // One always_ff @(posedge clk) block:
  //   Step 1. reset; CORE_IDLE waits for start
  //   Step 2. a case on core_state: the stages that always take one clock,
  //           FETCH waiting for the fetcher, WAIT waiting for the LSUs
  //   Step 3. UPDATE: RET finishes the block, anything else moves to next_pc

endmodule
