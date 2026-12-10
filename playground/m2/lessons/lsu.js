// Lesson 5: the LSU, course/solutions/lsu.sv in beyond-tinygpu (its first comment line dropped).
// Checked against guide/lsu-1.md, lsu-2.md, lsu-3.md.
export const ID = "lsu";
export const TITLE = "The LSU";
export const TASK = "lsu";
export const TESTS = "lsu_1,lsu_2,lsu_3";
export const END = "A load or store that waits as long as memory takes: ask with valid, hold the address steady, catch the answer on ready.";
export const ANCHOR = "Your PC works out the next address within one clock. Memory can't answer that fast; this unit asks, then waits.";

export const CODE = `module lsu (
  input  logic       clk,
  input  logic       reset,
  input  logic       enable,            // 1 = this thread is in use
  input  logic       request,           // 1 = the core is in REQUEST
  input  logic       update,            // 1 = the core is in UPDATE
  input  logic       mem_read_enable,   // from the decoder: LDR
  input  logic       mem_write_enable,  // from the decoder: STR
  output logic [1:0] lsu_state,         // 0 IDLE, 1 REQUESTING, 2 WAITING, 3 DONE

  // Part 2: loads
  input  logic [7:0] rs_data,           // the address
  output logic       mem_read_valid,
  output logic [7:0] mem_read_address,
  input  logic       mem_read_ready,
  input  logic [7:0] mem_read_data,
  output logic [7:0] lsu_out,           // the loaded value

  // Part 3: stores
  input  logic [7:0] rt_data,           // the value to store
  output logic       mem_write_valid,
  output logic [7:0] mem_write_address,
  output logic [7:0] mem_write_data,
  input  logic       mem_write_ready
);
  localparam IDLE = 2'd0, REQUESTING = 2'd1, WAITING = 2'd2, DONE = 2'd3;

  always_ff @(posedge clk) begin
    if (reset) begin
      lsu_state <= IDLE;
      lsu_out <= 0;
      mem_read_valid <= 0;
      mem_read_address <= 0;
      mem_write_valid <= 0;
      mem_write_address <= 0;
      mem_write_data <= 0;
    end else if (enable) begin
      case (lsu_state)
        IDLE:
          if (request && (mem_read_enable || mem_write_enable)) lsu_state <= REQUESTING;
        REQUESTING: begin
          if (mem_read_enable) begin
            mem_read_valid   <= 1;
            mem_read_address <= rs_data;
          end else begin
            mem_write_valid   <= 1;
            mem_write_address <= rs_data;
            mem_write_data    <= rt_data;
          end
          lsu_state <= WAITING;
        end
        WAITING:
          if (mem_read_valid && mem_read_ready) begin
            mem_read_valid <= 0;
            lsu_out        <= mem_read_data;
            lsu_state      <= DONE;
          end else if (mem_write_valid && mem_write_ready) begin
            mem_write_valid <= 0;
            lsu_state       <= DONE;
          end
        DONE:
          if (update) lsu_state <= IDLE;
      endcase
    end
  end
endmodule`;

export const TERMS = {
  lsu:        { word: "load-store unit (LSU)", full: "The per-thread unit that runs LDR and STR: it sends the request to memory, waits as long as memory takes, and keeps the answer.", short: "asks memory, then waits" },
  state:      { word: "state", full: "Which step a circuit is on, kept in a register across clock edges. Here 2 bits: IDLE, REQUESTING, WAITING, DONE.", short: "which step it's on" },
  fsm:        { word: "state machine", full: "A circuit that, on each clock edge, looks at its state and its inputs and picks its next state.", short: "state + inputs pick the next state" },
  handshake:  { word: "valid/ready handshake", full: "One side raises valid and holds it, with the request steady; the other side raises ready for one clock when it's done. Every memory port in this GPU works this way.", short: "valid held until ready" },
  localparam: { word: "localparam", full: "A named constant inside a module. It never changes and never leaves the module.", short: "a named constant" },
};

export const STRIPS = [
  {"lines": [[1, 9], [25, 30], [37, 41], [50, 52], [61, 66]], "title": "Waiting for memory", "parts": [1], "guide": "lsu-1.md", "md": "## Where this fits\n\nTwo instructions in `matadd` touch memory:\n\n```\n 6  LDR R4, R4     ; R4 = memory[R4]      (load A[i])\n11  STR R7, R6     ; memory[R7] = R6      (store C[i])\n```\n\nEverything you've built so far answers within one clock: the ALU at once, the registers and decoder on the next edge. Memory doesn't. It sits outside the chip, and the time it takes isn't fixed: in these tests memory answers after 0 to 3 extra clocks, picked at random, and on a real GPU a trip to memory takes hundreds. A thread can't know in advance how long to wait.\n\nSo the thread asks, then waits until memory says \"done\". The unit that does this is the **LSU** (load-store unit), one per thread ([LSU](https://github.com/adam-maj/tiny-gpu#lsu)). While any thread's LSU is waiting, the whole core waits in its WAIT stage (step 9).\n\nYou'll build it in three parts:\n\n1. **Now:** keeping track of where it is in the wait.\n2. Loads: asking memory for a number and keeping the answer.\n3. Stores: sending memory a number to keep.\n\n## Four steps, remembered\n\nA load goes through four steps, and the LSU has to remember which one it's on, across clock edges:\n\n| # | Name | What's happening | Moves on when |\n|---|---|---|---|\n| 0 | IDLE | nothing | REQUEST of an LDR or STR: `request` and (`mem_read_enable` or `mem_write_enable`) |\n| 1 | REQUESTING | sending the request (part 2) | the next edge, always |\n| 2 | WAITING | memory is working | memory says done: `mem_read_ready` for a load, `mem_write_ready` for a store |\n| 3 | DONE | answer is in; core can go on | UPDATE: `update`, back to IDLE |\n\nThe number of the step it's on is the LSU's **state**, kept in a 2-bit register. A circuit built this way is a **state machine**: on each edge, it looks at its state and its inputs, and picks its next state. You built a tiny one in the decoder (hold, or decode), but there the choice didn't depend on what it had done before. Here it does.\n\nWhy wait for UPDATE before going back to IDLE? DONE tells the core \"this thread's memory access is finished\". The core has to see that, then finish the instruction (UPDATE writes the loaded value into the register). Only then can the LSU take the next one.\n\n## The SystemVerilog you need\n\nName the states, so the code says `WAITING` instead of `2`:\n\n```systemverilog\nlocalparam IDLE = 2'd0, REQUESTING = 2'd1, WAITING = 2'd2, DONE = 2'd3;\n```\n\nA `localparam` is a constant inside the module. Then a `case` on the state, inside `always_ff`:\n\n```systemverilog\ncase (lsu_state)\n  IDLE:       if (...) lsu_state <= REQUESTING;\n  REQUESTING: lsu_state <= WAITING;\n  ...\nendcase\n```\n\n## Your task\n\nMake `module lsu` in `lsu.sv`:\n\n| Port | Direction | Width | Meaning |\n|---|---|---|---|\n| `clk`, `reset` | input | 1 each | as always; reset goes to IDLE |\n| `enable` | input | 1 | 1 = this thread is in use (off: nothing changes) |\n| `request` | input | 1 | 1 = the core is in REQUEST |\n| `update` | input | 1 | 1 = the core is in UPDATE |\n| `mem_read_enable` | input | 1 | from the decoder: LDR |\n| `mem_write_enable` | input | 1 | from the decoder: STR |\n| `mem_read_ready` | input | 1 | from memory: \"your load is done\", for one clock |\n| `mem_write_ready` | input | 1 | from memory: \"your store is done\", for one clock |\n| `lsu_state` | output | 2 `[1:0]` | the state: 0 to 3 as in the table |\n\n## Examples\n\nAn LDR, with memory taking 2 extra clocks:\n\n| Tick | Stage | `request` | `mem_read_ready` | `update` | `lsu_state` after |\n|---|---|---|---|---|---|\n| 1 | REQUEST | 1 | 0 | 0 | 1 REQUESTING |\n| 2 | WAIT | 0 | 0 | 0 | 2 WAITING |\n| 3 | WAIT | 0 | 0 | 0 | 2 WAITING |\n| 4 | WAIT | 0 | 1 | 0 | 3 DONE |\n| 5 | EXECUTE | 0 | 0 | 0 | 3 DONE |\n| 6 | UPDATE | 0 | 0 | 1 | 0 IDLE |\n\nAn `ADD` in the same stages stays at 0 the whole time.\n\n## How the test checks it\n\n- An LDR through every state, waiting 3 extra ticks in WAITING, holding DONE until UPDATE.\n- A store moves on at `mem_write_ready`, not `mem_read_ready`.\n- An ADD in REQUEST stays IDLE. A switched-off thread stays IDLE.\n- Reset in the middle of WAITING goes back to IDLE.\n\n## Common mistakes\n\n- **Leaving IDLE on every `request`.** Most instructions don't touch memory.\n- **DONE → IDLE straight away,** without waiting for `update`.\n- **No `begin`/`end`** around a `case` item that does more than one thing. You'll need them in part 2.", "terms": ["fsm", "localparam", "lsu", "state"], "predict": ["An ADD reaches REQUEST. What does `lsu_state` do?", "Stays IDLE: neither mem_read_enable nor mem_write_enable is on."], "pick": {"q": "Why stay in DONE until UPDATE?", "options": [["So the scheduler sees DONE before the LSU resets", "The one in the code: UPDATE is when the result is used.", true], ["To save power", "It's about the scheduler seeing it."], ["DONE is never left", "UPDATE sends it back to IDLE."]]}},
  {"lines": [[11, 17], [31, 33], [42, 45], [53, 56]], "title": "Loads", "parts": [2], "guide": "lsu-2.md", "md": "## Where this fits\n\n`LDR R4, R4` loads from the address in R4. In REQUEST, the core reads R4 from the thread's registers, and your LSU sees it as `rs_data`. Now the LSU has to tell memory two things, \"I want a number\" and \"from this address\", and then catch the answer.\n\nMemory answers the same way to every unit that uses it, in four wires:\n\n| Wire | From | Meaning |\n|---|---|---|\n| `mem_read_valid` | LSU | 1 = \"please read for me\". Held at 1 until memory answers. |\n| `mem_read_address` | LSU | which address. Must not change while `valid` is 1. |\n| `mem_read_ready` | memory | 1 for exactly one clock: \"done\" |\n| `mem_read_data` | memory | the number, during that one clock only |\n\nThis is a **valid/ready handshake**: one side raises `valid` and holds it, the other raises `ready` once when it's done. Every memory port in this GPU works this way: the fetcher (step 6) and the memory controller (step 7) too.\n\nTwo rules follow from it:\n\n- **Save the address when you raise `valid`.** Memory may take a few clocks, and the registers might change in that time. The address has to be what it was.\n- **Save the data on the clock `ready` is 1.** Memory shows `mem_read_data` only then.\n\nIn your state machine:\n\n- in REQUESTING, raise `mem_read_valid` and save `rs_data` into `mem_read_address`;\n- in WAITING, when `mem_read_ready` is 1: drop `mem_read_valid`, save `mem_read_data` into `lsu_out`, go to DONE.\n\n## Your task\n\nAdd:\n\n| Port | Direction | Width | Meaning |\n|---|---|---|---|\n| `rs_data` | input | 8 | the address to load from |\n| `mem_read_valid` | output | 1 | |\n| `mem_read_address` | output | 8 | |\n| `mem_read_data` | input | 8 | |\n| `lsu_out` | output | 8 | the loaded number; the core writes it into rd in UPDATE |\n\nAll four outputs are flip-flops, set inside your `always_ff`, and cleared by reset.\n\n## Examples\n\n`LDR R4, R4` with R4 = 9, and memory holding 77 at address 9:\n\n| Tick | `lsu_state` after | `mem_read_valid` after | `mem_read_address` after | `mem_read_ready` during | `lsu_out` after |\n|---|---|---|---|---|---|\n| 1 | 1 | 0 | 0 | 0 | 0 |\n| 2 | 2 | 1 | 9 | 0 | 0 |\n| 3 | 2 | 1 | 9 | 0 | 0 |\n| 4 | 3 | 0 | 9 | 1 (data 77) | 77 |\n\n## How the test checks it\n\n- The handshake: `valid` rises in WAITING and stays up until `ready`; the address stays 9 even when the test changes `rs_data` to 123.\n- `lsu_out` is 77 and keeps 77 after memory's data goes away.\n- Two loads in a row, with different waits.\n- An ADD never raises `mem_read_valid`.\n- Part 1's tests run again.\n\n## Common mistakes\n\n- **`assign mem_read_address = rs_data`.** It follows the register instead of keeping the request steady.\n- **`assign lsu_out = mem_read_data`.** It shows the answer for one clock, then 0.\n- **Forgetting to drop `valid`.** Memory would serve the same load again.", "terms": ["handshake"], "predict": ["`mem_read_ready` is 1 on clock 5 with data 42. What is `lsu_out` on clock 9?", "42. It was saved on clock 5 and holds."], "pick": {"q": "When does the LSU drop mem_read_valid?", "options": [["When mem_read_ready is 1", "The one in the code: memory has answered.", true], ["After one clock", "Memory may not have seen it yet."], ["In UPDATE", "Memory would read the same address again."]]}},
  {"lines": [[19, 24], [34, 36], [45, 49], [57, 60]], "title": "Stores", "parts": [3], "guide": "lsu-3.md", "md": "## Where this fits\n\n`STR R7, R6` stores the value in R6 at the address in R7. The decoder puts R7 in `rs_addr` and R6 in `rt_addr` (decoder part 1), so the LSU gets the address as `rs_data` and the value as `rt_data`.\n\nA store uses the same handshake on its own set of wires: `mem_write_valid`, `mem_write_address` and `mem_write_data` out, `mem_write_ready` back. There's no data coming back: `ready` just means \"written\".\n\n## Your task\n\nAdd:\n\n| Port | Direction | Width | Meaning |\n|---|---|---|---|\n| `rt_data` | input | 8 | the value to store |\n| `mem_write_valid` | output | 1 | |\n| `mem_write_address` | output | 8 | from `rs_data` |\n| `mem_write_data` | output | 8 | from `rt_data` |\n| `mem_write_ready` | input | 1 | (already there from part 1) |\n\nIn REQUESTING, a load raises the read side (part 2); a store raises the write side and saves both `rs_data` and `rt_data`. In WAITING, a store finishes on `mem_write_ready`.\n\nNo new syntax and no table this time: it's part 2 again, on the other set of wires.\n\n## How the test checks it\n\n- `rs_data = 20`, `rt_data = 55`: the write side shows address 20, data 55, held through the wait while the test changes both inputs.\n- A store never raises `mem_read_valid`; a load never raises `mem_write_valid`.\n- After `mem_write_ready`: `valid` drops, state is DONE.\n- Parts 1 and 2 run again.\n\n## Common mistakes\n\n- **Raising both `valid`s.** Check which instruction this is.\n- **Address and data swapped:** STR's address is the *first* register.", "terms": [], "predict": ["STR R7, R6 with R7 = 16, R6 = 9. What do `mem_write_address` and `mem_write_data` show?", "16 and 9."], "pick": {"q": "What does mem_write_ready mean?", "options": [["The value is written", "The one in the code.", true], ["Here is the data", "A store gets no data back."], ["Memory is free", "It answers this request."]]}},
];

export const RECALL = [
  ["Why does the LSU save the address when it raises valid?", "Memory may take several clocks, and the registers might change meanwhile."],
  ["How long is mem_read_data good for?", "One clock: the one where mem_read_ready is 1."],
  ["What are the LSU's four states?", "IDLE, REQUESTING, WAITING, DONE."],
  ["STR R7, R6: which register is the address?", "R7, the first. It arrives as rs_data; R6's value as rt_data."],
];

export const CLOZE = [[9, "[1:0]"], [26, "localparam"], [40, "mem_read_enable || mem_write_enable"], [44, "rs_data"], [48, "rt_data"], [53, "mem_read_ready"], [55, "mem_read_data"], [62, "update"]];
