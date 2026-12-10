// Lesson 1: the ALU. Strips, terms and recall live in ../alu-content.js (shared with drafts A, B, C).
export { CODE, STRIPS, RECALL, TERMS } from "../alu-content.js";
export const ID = "alu";
export const TITLE = "The ALU";
export const TASK = "alu";
export const TESTS = "alu_1,alu_2,alu_3";
export const END = "Two 8-bit numbers in; their sum, difference, product or quotient out, picked by a 2-bit op; plus a 3-bit comparison a branch can use later.";
export const ANCHOR = "Your breadboard computer's ALU added and subtracted, picked by one control wire. This one does four operations and compares, in 18 lines.";

// A1: change the spec
export const CHALLENGE = {
  q: "The kernel needs a fifth operation: AND (rs & rt, bit by bit). Which lines of the ALU change, and what else in the GPU has to change with them?",
  hints: ["How many patterns can op make right now?", "What does default catch once op has more patterns than there are operations?"],
  answer: `input  logic [2:0] op,            // 3 bits: 4 operations no longer fit
...
case (op)
  3'b000:  result = rs + rt;          // every literal grows to 3 bits
  3'b001:  result = rs - rt;
  3'b010:  result = rs * rt;
  3'b011:  result = (rt == 0) ? 8'hFF : rs / rt;   // DIV must be named now
  3'b100:  result = rs & rt;
  default: result = 8'h00;           // 101, 110, 111: unused, but still set
endcase`,
  checks: ["op is 3 bits: 2 bits make only 4 patterns.", "DIV gets its own line: as default it would also catch 101, 110 and 111.",
           "default still sets result, so no latch.", "Outside the ALU: the decoder's alu_op widens to 3 bits, and the instruction needs a new opcode for AND."],
};
// A2: blanks in the full file, as [line, token]
export const CLOZE = [[2, "[1:0]"], [4, "[7:0]"], [8, "always_comb"], [10, "2'b00"], [13, "default"], [13, "8'hFF"], [17, "assign"]];
