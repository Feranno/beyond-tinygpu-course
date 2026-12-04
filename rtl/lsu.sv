// =====================================================================
// Load/store unit (LSU): one per thread.            >>> EXERCISE 2 <<<
// Full walkthrough: docs/exercises/02-lsu.md
// =====================================================================
//
// Reads and writes data memory for LDR and STR. Memory takes an unknown
// number of clocks to answer, so the LSU is a 4-step state machine:
//
//   LSU_IDLE ──request on LDR/STR──▶ LSU_REQUESTING ──▶ LSU_WAITING
//      ▲                                                    │ ready
//      └────────────── update ────────── LSU_DONE ◀─────────┘
//
// Handshake with memory ("valid/ready"), like ordering at a counter:
//   1. LSU sets valid=1 and the address, and holds both steady.
//   2. Memory sets ready=1 for exactly one clock when it's done
//      (for a read, the data is on mem_read_data in that same clock).
//   3. On that clock the LSU takes the data, sets valid=0, goes to DONE.
//
// The scheduler waits until no LSU is REQUESTING or WAITING.
//
// Run the tests: make test-lsu   (or Run tests in the playground)
module lsu
  import gpu_pkg::*;    // shared definitions, e.g. LSU_IDLE (rtl/gpu_pkg.sv)
#(
  parameter int DATA_BITS      = 8,   // width of a data value, in bits
  parameter int DATA_ADDR_BITS = 8    // width of a memory address (8 → 256 addresses)
) (
  input  logic                      clk,              // clock
  input  logic                      reset,            // 1 = go back to starting values
  input  logic                      enable,           // 1 = this thread is in use

  input  logic                      request,          // 1 for one clock in REQUEST: start the access
  input  logic                      update,           // 1 for one clock in UPDATE: instruction finishing

  // From the decoder (steady for the whole instruction)
  input  logic                      mem_read_enable,  // 1 = this instruction is LDR (load)
  input  logic                      mem_write_enable, // 1 = this instruction is STR (store)

  // From this thread's register file
  input  logic [DATA_BITS-1:0]      rs_data,          // the memory address to read or write
  input  logic [DATA_BITS-1:0]      rt_data,          // the value to store (STR only)

  // Read side, to/from the data memory controller
  output logic                      mem_read_valid,   // 1 = "please serve my read"; hold until ready
  output logic [DATA_ADDR_BITS-1:0] mem_read_address, // address to read; steady while valid
  input  logic                      mem_read_ready,   // memory: "done", for exactly one clock
  input  logic [DATA_BITS-1:0]      mem_read_data,    // the value read; valid when ready is 1

  // Write side, to/from the data memory controller
  output logic                      mem_write_valid,  // 1 = "please do my write"; hold until ready
  output logic [DATA_ADDR_BITS-1:0] mem_write_address,// address to write
  output logic [DATA_BITS-1:0]      mem_write_data,   // value to write
  input  logic                      mem_write_ready,  // memory: "written", for exactly one clock

  // To the scheduler and register file
  output lsu_state_t                lsu_state,        // which step we're on: LSU_IDLE .. LSU_DONE
  output logic [DATA_BITS-1:0]      lsu_out           // the loaded value (LDR)
);

  // One always_ff @(posedge clk) block:
  //   Step 1. if (reset): state to LSU_IDLE, every output to 0
  //           else if (enable): case (lsu_state) with four branches
  //   Step 2. IDLE -> REQUESTING; in REQUESTING set valid + address (+ data)
  //   Step 3. in WAITING, on ready: take data, valid to 0, go to DONE
  //   Step 4. in DONE, on update: back to IDLE

endmodule
