// =====================================================================
// Register file: one per thread.                    >>> EXERCISE 1 <<<
// Full walkthrough: docs/exercises/01-registers.md
// =====================================================================
//
// 16 registers, like 16 of your breadboard A registers, plus selectors
// that pick which two to read and which one to write by *number*.
//
//                  ┌───────────────────────────────┐
//   rs_addr  ─────▶│ R0 .. R12  general purpose    │──▶ rs_data
//   rt_addr  ─────▶│ R13 %blockIdx  (= block_id)   │──▶ rt_data
//   block_id ─────▶│ R14 %blockDim  (read-only)    │
//                  │ R15 %threadIdx (read-only)    │
//                  └───────────────────────────────┘
//                      ▲ rd_addr picks which register to write,
//                        reg_src picks alu_out / lsu_out / immediate
//
// When things happen (the core's six stages: FETCH, DECODE, REQUEST,
// WAIT, EXECUTE, UPDATE; this module only acts in two of them):
//   REQUEST (request=1): rs_data <= register rs_addr, rt_data <= register rt_addr
//   UPDATE  (update=1):  if reg_write_enable, register rd_addr <= chosen value
//   Every clock:         R13 <= block_id
//   Outputs must not change at any other time.
//   Nothing changes while enable=0.
//
// Run the tests: make test-registers   (or Run tests in the playground)
module registers
  import gpu_pkg::*;    // shared definitions, e.g. REG_SRC_ALU (rtl/gpu_pkg.sv)
#(
  // Parameters: knobs fixed when the chip is built.
  parameter int THREADS_PER_BLOCK = 4,  // threads per core; reset value of R14
  parameter int THREAD_ID         = 0,  // which thread owns this copy (0..3); reset value of R15
  parameter int DATA_BITS         = 8,  // width of each register, in bits
  parameter int NUM_REGS          = 16, // number of registers
  localparam int REG_BITS         = $clog2(NUM_REGS)  // bits in a register number (16 → 4)
) (
  input  logic                 clk,       // clock: changes happen on its rising edge
  input  logic                 reset,     // 1 = go back to starting values
  input  logic                 enable,    // 1 = this thread is in use; 0 = do nothing

  input  logic [DATA_BITS-1:0] block_id,  // which block this core is running; copied into R13

  input  logic                 request,   // 1 for one clock in the REQUEST stage: read now
  input  logic                 update,    // 1 for one clock in the UPDATE stage: write now

  // From the decoder (same values for every thread in the core)
  input  logic [REG_BITS-1:0]  rd_addr,          // number of the register to write ("destination")
  input  logic [REG_BITS-1:0]  rs_addr,          // number of the 1st register to read ("source 1")
  input  logic [REG_BITS-1:0]  rt_addr,          // number of the 2nd register to read ("source 2")
  input  logic                 reg_write_enable, // 1 = this instruction writes a register
  input  reg_src_t             reg_src,          // which value to write: REG_SRC_ALU / _LSU / _CONST
  input  logic [DATA_BITS-1:0] immediate,        // number inside the instruction (CONST R1, 42)

  // Values that can be written back
  input  logic [DATA_BITS-1:0] alu_out,   // this thread's ALU result (ADD, SUB, MUL, DIV)
  input  logic [DATA_BITS-1:0] lsu_out,   // value this thread loaded from memory (LDR)

  // To this thread's ALU and LSU
  output logic [DATA_BITS-1:0] rs_data,   // value of register rs_addr, captured in REQUEST
  output logic [DATA_BITS-1:0] rt_data    // value of register rt_addr, captured in REQUEST
);

  // Step 1: declare the register array (16 registers of DATA_BITS each).
  logic [DATA_BITS:0] mem [16];
  
  // Steps 2-5: one always_ff @(posedge clk) block.
  always_ff @(posedge clk) begin
  //   2. if (reset): all registers to 0, then R14 and R15, then both outputs
    if (reset) 
      for (int i = 0; i <= 13; i++) begin
        mem[i] <= '0;
      end
      mem[NUM_REGS-2] <= DATA_BITS'(THREADS_PER_BLOCK);
      mem[NUM_REGS-3] <= DATA_BITS'(THREAD_ID);
      
  //   3. else if (enable): reads when request is high
  else if (enable) 
  //   4.                   R13 <= block_id every clock
  //   5.                   write when update && reg_write_enable && rd_addr below R13

endmodule
