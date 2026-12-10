// Lesson 6: the fetcher, course/solutions/fetcher.sv in beyond-tinygpu (its first comment line dropped).
// Checked against guide/fetcher-1.md, fetcher-2.md.
export const ID = "fetcher";
export const TITLE = "The fetcher";
export const TASK = "fetcher";
export const TESTS = "fetcher_1,fetcher_2";
export const END = "The instruction at the current PC, brought from program memory once per instruction and held until DECODE takes it.";
export const ANCHOR = "Your LSU asks memory and waits. The fetcher is a smaller LSU: read only, one per core, started by FETCH.";

export const CODE = `module fetcher (
  input  logic        clk,
  input  logic        reset,
  input  logic        fetch,             // 1 = the core is in FETCH
  input  logic        decode,            // 1 = the core is in DECODE
  input  logic [7:0]  current_pc,
  output logic        mem_read_valid,
  output logic [7:0]  mem_read_address,
  input  logic        mem_read_ready,
  input  logic [15:0] mem_read_data,
  output logic [1:0]  fetcher_state,     // 0 IDLE, 1 FETCHING, 2 FETCHED
  output logic [15:0] instruction        // part 2
);
  localparam IDLE = 2'd0, FETCHING = 2'd1, FETCHED = 2'd2;

  always_ff @(posedge clk) begin
    if (reset) begin
      fetcher_state <= IDLE;
      mem_read_valid <= 0;
      mem_read_address <= 0;
      instruction <= 0;
    end else begin
      case (fetcher_state)
        IDLE:
          if (fetch) begin
            mem_read_valid   <= 1;
            mem_read_address <= current_pc;
            fetcher_state    <= FETCHING;
          end
        FETCHING:
          if (mem_read_ready) begin
            mem_read_valid <= 0;
            instruction    <= mem_read_data;
            fetcher_state  <= FETCHED;
          end
        FETCHED:
          if (decode) fetcher_state <= IDLE;
        default: fetcher_state <= IDLE;
      endcase
    end
  end
endmodule`;

export const TERMS = {
  fetcher: { word: "fetcher", full: "The unit that brings the instruction at the current PC from program memory. One per core: all its threads run the same instruction, so it's fetched once.", short: "gets the next instruction" },
  progmem: { word: "program memory", full: "The memory that holds the program, 16 bits per address. Read only, and as slow as data memory: it answers with the same valid/ready handshake.", short: "the memory holding the program" },
};

export const STRIPS = [
  {"lines": [[1, 11], [13, 20], [22, 32], [34, 42]], "title": "Asking for the next instruction", "parts": [1], "guide": "fetcher-1.md", "md": "## Where this fits\n\nYour PC says which address comes next. Your decoder turns a 16-bit instruction into control wires. Between them, something has to go to **program memory**, the memory that holds the program, and bring back the instruction at that address. That's the **fetcher**. There's one per core: all four threads run the same instruction, so it only needs fetching once ([Fetcher](https://github.com/adam-maj/tiny-gpu#fetcher)).\n\nProgram memory is memory like any other. It takes an unknown number of clocks and uses the same valid/ready handshake as your LSU. So the fetcher is a smaller LSU: one direction only (it never writes), and a different stage to start in.\n\nTwo parts:\n\n1. **Now:** ask for the instruction in FETCH, wait, and hold until DECODE takes it.\n2. Keep the instruction itself.\n\n## Three states\n\n| # | Name | Moves on when | What happens on the way |\n|---|---|---|---|\n| 0 | IDLE | `fetch` is 1 (the core is in FETCH) | raise `mem_read_valid`, save `current_pc` as `mem_read_address` |\n| 1 | FETCHING | `mem_read_ready` is 1 | drop `mem_read_valid` |\n| 2 | FETCHED | `decode` is 1 (the core is in DECODE) | back to IDLE |\n\nThe scheduler (step 9) watches `fetcher_state`. It stays in FETCH until it sees 2, then moves on to DECODE.\n\nCompared with your LSU: the request goes out on the same edge the fetcher leaves IDLE, with no separate REQUESTING step. Either works. The LSU needed the extra step because it only gets the address (`rs_data`) a stage after `request`. The fetcher already has `current_pc` when `fetch` arrives.\n\n## Your task\n\nMake `module fetcher` in `fetcher.sv`:\n\n| Port | Direction | Width |\n|---|---|---|\n| `clk`, `reset` | input | 1 each |\n| `fetch`, `decode` | input | 1 each |\n| `current_pc` | input | 8 |\n| `mem_read_valid` | output | 1 |\n| `mem_read_address` | output | 8 |\n| `mem_read_ready` | input | 1 |\n| `fetcher_state` | output | 2 |\n\nReset: state 0, `valid` 0, address 0.\n\n## How the test checks it\n\n- FETCH with `current_pc = 6`: state 1, `valid` 1, address 6. The address holds at 6 while waiting, even when the test changes `current_pc` to 99.\n- `mem_read_ready`: state 2, `valid` 0.\n- FETCHED holds while `fetch` is still 1, and goes to 0 on `decode`.\n\n## Common mistakes\n\n- **From FETCHED straight back to FETCHING** because `fetch` is still 1. The core is only in FETCH for a moment longer; wait for `decode`.\n- **`assign mem_read_address = current_pc`.**", "terms": ["fetcher", "progmem"], "predict": ["`current_pc` = 6 in FETCH. Which address does the fetcher ask for?", "6."], "pick": {"q": "How does the fetcher differ from the LSU?", "options": [["It only reads, and starts in FETCH", "The one in the code.", true], ["It doesn't use valid/ready", "Program memory uses the same handshake."], ["It writes the instruction back", "Programs aren't changed while they run."]]}},
  {"lines": [[12, 12], [21, 21], [33, 33]], "title": "Keeping the instruction", "parts": [2], "guide": "fetcher-2.md", "md": "## Where this fits\n\nProgram memory shows the instruction on `mem_read_data` for one clock, the one with `mem_read_ready`. Your decoder reads it a stage later, in DECODE. So the fetcher keeps it, exactly as your LSU kept `lsu_out`.\n\n## Your task\n\nAdd `mem_read_data` (input, 16 bits) and `instruction` (output, 16 bits). Save the data on the `ready` clock. Reset clears it.\n\n## How the test checks it\n\n- Program memory answers `16'h50DE` (`MUL R0, R13, R14`); `instruction` shows it, and keeps it after the data goes away.\n- A second fetch answers `16'h300F`; `instruction` shows that.\n- Part 1's tests run again.", "terms": [], "predict": ["Ready on clock 3 with `16'h50DE`, then data changes. What does `instruction` show on clock 4?", "16'h50DE."], "pick": {"q": "Why not wire mem_read_data straight to the decoder?", "options": [["It's only valid on the ready clock; DECODE comes later", "The one in the code.", true], ["It's too wide", "Both are 16 bits."], ["The decoder can't read memory", "It could; the timing is the issue."]]}},
];

export const RECALL = [
  ["Why is there one fetcher per core, not per thread?", "All the core's threads run the same instruction, so it's fetched once."],
  ["Why does the fetcher need no REQUESTING state?", "It already has current_pc when fetch arrives; the LSU gets its address a stage later."],
  ["Why does FETCHED wait for decode instead of fetch?", "fetch is still 1 just after; it would fetch the same instruction again."],
];

export const CLOZE = [[10, "[15:0]"], [14, "FETCHED = 2'd2"], [25, "fetch"], [27, "current_pc"], [31, "mem_read_ready"], [33, "mem_read_data"], [37, "decode"]];
