// Lesson 14: the instruction cache, course/solutions/cache.sv in beyond-tinygpu (its first comment line dropped).
// Checked against guide/cache-1.md, -2.md, -3.md.
export const ID = "cache";
export const TITLE = "The instruction cache";
export const TASK = "cache";
export const TESTS = "cache_1,cache_2,cache_3";
export const END = "A 32-line cache between the fetcher and program memory. On the ball kernel: 1,536 trips to program memory become 25, and clocks fall 52%.";
export const ANCHOR = "Your divergence core spends 72% of its clocks in FETCH, re-fetching the same 25 instructions for every block. This keeps a copy next to the core.";

export const CODE = `// Sits between one core's fetcher and the program memory controller. 32 lines, one instruction each.
module cache (
  input  logic        clk,
  input  logic        reset,
  // From the fetcher (the cache plays memory)
  input  logic        f_read_valid,
  input  logic [7:0]  f_read_address,
  output logic        f_read_ready,
  output logic [15:0] f_read_data,
  // To the program memory controller (the cache plays the fetcher)
  output logic        m_read_valid,
  output logic [7:0]  m_read_address,
  input  logic        m_read_ready,
  input  logic [15:0] m_read_data,
  output logic [15:0] hits              // part 2: fetches answered from the cache
);
  localparam IDLE = 2'd0, MISSING = 2'd1, ANSWERED = 2'd2;
  logic [1:0]  state;
  logic [15:0] line  [32];              // the instructions
  logic [7:0]  tag   [32];              // which address each line holds
  logic [31:0] valid;                   // which lines hold anything yet

  logic [4:0] index;
  logic       hit;
  assign index = f_read_address[4:0];
  assign hit   = valid[index] && tag[index] == f_read_address;

  always_ff @(posedge clk) begin
    if (reset) begin
      state <= IDLE; valid <= 0; hits <= 0;
      f_read_ready <= 0; f_read_data <= 0; m_read_valid <= 0; m_read_address <= 0;
    end else begin
      case (state)
        IDLE:
          if (f_read_valid) begin
            if (hit) begin
              f_read_ready <= 1;
              f_read_data  <= line[index];
              hits <= hits + 1;
              state <= ANSWERED;
            end else begin
              m_read_valid   <= 1;
              m_read_address <= f_read_address;
              state <= MISSING;
            end
          end
        MISSING:
          if (m_read_ready) begin
            m_read_valid <= 0;
            line[m_read_address[4:0]]  <= m_read_data;
            tag[m_read_address[4:0]]   <= m_read_address;
            valid[m_read_address[4:0]] <= 1;
            f_read_ready <= 1;
            f_read_data  <= m_read_data;
            state <= ANSWERED;
          end
        ANSWERED: begin
          f_read_ready <= 0;
          state <= IDLE;
        end
        default: state <= IDLE;
      endcase
    end
  end
endmodule`;

export const TERMS = {
  cache:  { word: "cache", full: "A copy of what memory sent, kept next to the core. A repeat request is answered from the copy without going to memory.", short: "a nearby copy of memory" },
  line:   { word: "line", full: "One slot of the cache. Here each holds one instruction.", short: "one slot of the cache" },
  direct: { word: "direct-mapped", full: "Each address has exactly one line it can go in: here line a % 32, the low 5 bits. Address 7 and 39 share line 7.", short: "one possible line per address" },
  tag:    { word: "tag", full: "The address a line holds, kept with it, since several addresses share a line.", short: "which address a line holds" },
  hit:    { word: "hit / miss", full: "A hit: the line is valid and its tag matches, so the cache answers. A miss: go to memory, then fill the line.", short: "answered from the cache, or not" },
};

export const STRIPS = [
  {"lines": [[1, 14], [16, 18], [28, 35], [42, 49], [53, 65]], "title": "A middleman", "parts": [1], "guide": "cache-1.md", "md": "## Where this fits\n\nOn the ball, your divergence core spends 23,040 of its 31,809 clocks (72%) in FETCH. Each of the 1,536 instructions it runs is a trip to program memory: about 15 clocks there and back. But the ball is only 25 instructions long. Block 0 fetches all 25; the other 63 blocks fetch the same 25 again.\n\nA **cache** keeps a copy of what memory sent, next to the core. A repeat request is answered from the copy in a clock, without going to memory. Every processor has caches; a GPU core has one for instructions, separate from the ones for data.\n\nThe cache sits on the core's wire to the program memory controller. To the core it looks like memory; to the controller it looks like the core's fetcher. You've built both sides of that handshake already.\n\nThree parts:\n\n1. **Now:** the middleman. Pass every fetch through, and the answer back.\n2. Remember each instruction, and answer repeats.\n3. Measure.\n\n## Your task\n\nMake `module cache` in `cache.sv`:\n\n| Port | Direction | Width | Meaning |\n|---|---|---|---|\n| `clk`, `reset` | input | 1 each | |\n| `f_read_valid`, `f_read_address` | input | 1, 8 | from the fetcher |\n| `f_read_ready`, `f_read_data` | output | 1, 16 | to the fetcher |\n| `m_read_valid`, `m_read_address` | output | 1, 8 | to the program memory controller |\n| `m_read_ready`, `m_read_data` | input | 1, 16 | from it |\n| `hits` | output | 16 | part 2: how many fetches the cache answered itself. 0 for now. |\n\nA state machine with three states, like one channel of your memory controller: IDLE (a fetch arrives: send it on), waiting for memory (it answers: pass it back, `f_read_ready` for one clock), and answered (drop `f_read_ready`).\n\n## How the test checks it\n\nThe test plays the fetcher and program memory. Four fetches, of four different addresses: each answered with the right instruction, `f_read_ready` high for one clock, and four trips to memory.\n\n## Common mistakes\n\n- **Wiring the two sides straight together** (`assign m_read_valid = f_read_valid` …). It passes this part, but leaves nowhere to answer from the cache in part 2.", "terms": ["cache", "line", "tag"], "predict": ["64 blocks, 25 instructions each, each fetched once per run of the block. Roughly how many fetches?", "About 1,536, the count measured (some run more than once, some are skipped)."], "pick": {"q": "Where does the cache sit?", "options": [["Between the fetcher and the program memory controller", "The one in this design.", true], ["Inside the decoder", "The decoder never sees memory."], ["Between the controller and memory", "Then two cores share it, which they don't here."]]}},
  {"lines": [[15, 15], [19, 21], [23, 26], [30, 30], [36, 41], [50, 52]], "title": "Remembering instructions", "parts": [2], "guide": "cache-2.md", "md": "## Where this fits\n\nYour cache will hold 32 instructions, more than the ball's 25, so after the first block every fetch is a hit. Which 32? The simplest rule: address `a` goes in **line** `a % 32`, the low 5 bits of the address. Address 7 goes in line 7, and so does 39. This is a **direct-mapped** cache: each address has exactly one place it can go.\n\nSince lines are shared, a line also remembers which address it holds: its **tag**. And until a line has been filled once, it holds nothing: one **valid** bit per line, cleared by reset.\n\n```\nline   valid   tag    instruction\n  7      1      7     16'h3221     ADD R2, R2, R1\n  8      1      8     16'h3334\n  9      0      -     -            nothing yet\n```\n\nA fetch of address `a` is a **hit** if line `a % 32` is valid and its tag is `a`. Otherwise it's a **miss**: go to memory as in part 1, and when the answer comes, write it into the line, with its tag, and set valid.\n\n## Your task\n\nAdd the 32 lines (arrays for instruction, tag and valid). In IDLE, on a hit, answer from the line: `f_read_ready` and the data on the next edge, and add 1 to `hits`. On a miss, as before, and fill the line when memory answers.\n\nLines aren't cleared by reset; the valid bits are.\n\nIn part 3's GPU the cache is only reset with the whole GPU, not between blocks, so blocks 1 to 63 find the program already there.\n\n## How the test checks it\n\n- Fetch 3, then 3 again: the second one doesn't go to memory, takes at most 2 clocks, and `hits` is 1.\n- Fetch 3, then 35 (same line): 35 must come from memory, not line 3's old instruction. Then 3 again goes to memory: 35 replaced it.\n- Fetch 3, then 19, then 3: all in different lines of a 32-line cache, so the last fetch is a hit.\n- After reset, nothing is a hit.\n- Part 1 runs again.\n\n## Common mistakes\n\n- **Checking valid but not the tag.** 35 gets 3's instruction.\n- **16 lines (the low 4 bits).** 19 then evicts 3, and the ball's 25 instructions don't fit.\n- **Filling the line from `f_read_address`** when memory answers. Use the address you sent to memory.", "terms": ["direct", "hit", "line", "tag"], "predict": ["Line 3 holds address 3. A fetch of 35: hit or miss?", "Miss. Same line, different tag."], "pick": {"q": "Fetch 3, then 35. What must 35 get?", "options": [["Its own instruction, from memory", "The tag doesn't match. The one in the code.", true], ["Line 3's instruction", "That's address 3's."], ["Nothing until 3 is evicted", "35 evicts 3."]]}},
  {"lines": [], "title": "Measure: the ball", "parts": [3], "guide": "cache-3.md", "md": "## Where this fits\n\nThe bench builds two one-core GPUs from your parts and runs the ball on both, on memory that answers in 10 clocks:\n\n- **before**: your divergence core, as in step 13;\n- **after**: the same core with your cache between it and the program memory controller.\n\n## What the worked solution measures\n\n| | Clock cycles | Clocks in FETCH | Trips to program memory |\n|---|---|---|---|\n| Divergence core | 31,809 | 23,040 (72%) | 1,536 |\n| With the cache | 15,238 (−52%) | 6,469 (42%) | 25 |\n\n25 trips: the first block fetches the ball's 25 instructions, and every fetch after that is a hit.\n\nFETCH is still 42% of the clocks. A hit takes about 4 clocks: the core asks in FETCH, the cache answers on the next edge, the fetcher passes it on. And the core asks only when it gets to FETCH, though it nearly always wants pc + 1, which it could have asked for while the last instruction was still running. Step 15 does that.\n\n## How the test checks it\n\n- No wrong pixels with the cache.\n- Fewer clocks than without it, and at most 10% over the worked solution's 15,238.", "terms": [], "predict": ["64 blocks, 25 instructions each, each fetched once per run of the block. Roughly how many fetches?", "About 1,536, the count measured (some run more than once, some are skipped)."], "pick": {"q": "Where does the cache sit?", "options": [["Between the fetcher and the program memory controller", "The one in this design.", true], ["Inside the decoder", "The decoder never sees memory."], ["Between the controller and memory", "Then two cores share it, which they don't here."]]}},
];

export const RECALL = [
  ["Which line does address 39 go in, in a 32-line direct-mapped cache?", "Line 7: the low 5 bits."],
  ["Why does each line keep a tag?", "Several addresses share a line; the tag says which one it holds."],
  ["What did the cache save on the ball kernel?", "Trips to program memory: 1,536 to 25. Clocks: 31,809 to 15,238 (−52%)."],
];

export const CLOZE = [[25, "f_read_address[4:0]"], [26, "valid[index] && tag[index] == f_read_address"], [38, "line[index]"], [50, "m_read_address[4:0]"], [51, "<= m_read_address"]];
