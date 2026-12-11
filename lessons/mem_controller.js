// Lesson 7: the memory controller, course/solutions/mem_controller.sv in beyond-tinygpu (its first comment line dropped).
// Checked against guide/mem_controller-1.md, -2.md, -3.md.
export const ID = "mem_controller";
export const TITLE = "The memory controller";
export const TASK = "mem_controller";
export const TESTS = "mem_controller_1,mem_controller_2,mem_controller_3";
export const END = "Many units sharing a few memory channels: the lowest-numbered waiting one goes first, and each answer goes back to whoever asked.";
export const ANCHOR = "Your LSU and fetcher each speak the valid/ready handshake to memory. There are 10 of them and memory has a few channels; this sits between.";

export const CODE = `module mem_controller #(
  parameter NUM_CONSUMERS = 4,   // units that ask for memory (LSUs or fetchers)
  parameter NUM_CHANNELS  = 2,   // requests memory can work on at once
  parameter ADDR_BITS     = 8,
  parameter DATA_BITS     = 8
) (
  input  logic clk,
  input  logic reset,

  // Consumer side: one of each per consumer
  input  logic [NUM_CONSUMERS-1:0]                consumer_read_valid,
  input  logic [NUM_CONSUMERS-1:0][ADDR_BITS-1:0] consumer_read_address,
  output logic [NUM_CONSUMERS-1:0]                consumer_read_ready,
  output logic [NUM_CONSUMERS-1:0][DATA_BITS-1:0] consumer_read_data,
  input  logic [NUM_CONSUMERS-1:0]                consumer_write_valid,    // part 3
  input  logic [NUM_CONSUMERS-1:0][ADDR_BITS-1:0] consumer_write_address,
  input  logic [NUM_CONSUMERS-1:0][DATA_BITS-1:0] consumer_write_data,
  output logic [NUM_CONSUMERS-1:0]                consumer_write_ready,

  // Memory side: one of each per channel
  output logic [NUM_CHANNELS-1:0]                 mem_read_valid,
  output logic [NUM_CHANNELS-1:0][ADDR_BITS-1:0]  mem_read_address,
  input  logic [NUM_CHANNELS-1:0]                 mem_read_ready,
  input  logic [NUM_CHANNELS-1:0][DATA_BITS-1:0]  mem_read_data,
  output logic [NUM_CHANNELS-1:0]                 mem_write_valid,         // part 3
  output logic [NUM_CHANNELS-1:0][ADDR_BITS-1:0]  mem_write_address,
  output logic [NUM_CHANNELS-1:0][DATA_BITS-1:0]  mem_write_data,
  input  logic [NUM_CHANNELS-1:0]                 mem_write_ready
);
  localparam IDLE = 2'd0, WAITING = 2'd1, ANSWERED = 2'd2;

  logic [1:0] state    [NUM_CHANNELS];   // what each channel is doing
  int         serving  [NUM_CHANNELS];   // which consumer it's doing it for
  logic       is_write [NUM_CHANNELS];

  always_ff @(posedge clk) begin
    logic [NUM_CONSUMERS-1:0] taken;     // consumers a channel already has (a temporary: \`=\`)
    logic found;
    if (reset) begin
      consumer_read_ready <= 0;  consumer_read_data <= 0;  consumer_write_ready <= 0;
      mem_read_valid <= 0;  mem_read_address <= 0;
      mem_write_valid <= 0; mem_write_address <= 0; mem_write_data <= 0;
      for (int ch = 0; ch < NUM_CHANNELS; ch++) begin
        state[ch] <= IDLE; serving[ch] <= 0; is_write[ch] <= 0;
      end
    end else begin
      taken = 0;
      for (int ch = 0; ch < NUM_CHANNELS; ch++)
        if (state[ch] != IDLE) taken[serving[ch]] = 1;

      for (int ch = 0; ch < NUM_CHANNELS; ch++) begin
        case (state[ch])
          IDLE: begin
            found = 0;
            for (int c = 0; c < NUM_CONSUMERS; c++)
              if (!found && !taken[c] && (consumer_read_valid[c] || consumer_write_valid[c])) begin
                found = 1;
                taken[c] = 1;
                serving[ch] <= c;
                state[ch] <= WAITING;
                if (consumer_read_valid[c]) begin
                  is_write[ch] <= 0;
                  mem_read_valid[ch]   <= 1;
                  mem_read_address[ch] <= consumer_read_address[c];
                end else begin
                  is_write[ch] <= 1;
                  mem_write_valid[ch]   <= 1;
                  mem_write_address[ch] <= consumer_write_address[c];
                  mem_write_data[ch]    <= consumer_write_data[c];
                end
              end
          end
          WAITING:
            if (!is_write[ch] && mem_read_ready[ch]) begin
              mem_read_valid[ch] <= 0;
              consumer_read_ready[serving[ch]] <= 1;
              consumer_read_data[serving[ch]]  <= mem_read_data[ch];
              state[ch] <= ANSWERED;
            end else if (is_write[ch] && mem_write_ready[ch]) begin
              mem_write_valid[ch] <= 0;
              consumer_write_ready[serving[ch]] <= 1;
              state[ch] <= ANSWERED;
            end
          ANSWERED: begin                // ready was high for one clock; the consumer has dropped valid
            consumer_read_ready[serving[ch]]  <= 0;
            consumer_write_ready[serving[ch]] <= 0;
            state[ch] <= IDLE;
          end
          default: state[ch] <= IDLE;
        endcase
      end
    end
  end
endmodule`;

export const TERMS = {
  memctrl:  { word: "memory controller", full: "Sits between many units that want memory and the few channels memory has. To the units it looks like memory; to memory it looks like one unit.", short: "shares a few channels among many askers" },
  consumer: { word: "consumer", full: "A unit that asks for memory: an LSU or a fetcher. tiny-gpu's word.", short: "a unit that asks for memory" },
  channel:  { word: "channel", full: "One request memory can work on at a time. This GPU's data memory has 4, program memory 1.", short: "one request memory works on at a time" },
  param:    { word: "parameter", full: "A number the module is built with, chosen by whoever uses it. The value after = is the default.", short: "a size chosen when the module is used" },
  packed:   { word: "packed array", full: "Several values side by side in one bundle of bits: [3:0][7:0] is 4 values of 8 bits, 32 bits in all. [2] picks the third. It can go through a port.", short: "values side by side in one bundle" },
  blocking: { word: "= (in always_ff)", full: "Sets a temporary at once, so later lines in the same clock see the new value. <= waits until the end of the clock and is for what must last to the next one.", short: "a temporary, seen at once" },
};

export const STRIPS = [
  {"lines": [[1, 14], [20, 24], [29, 30], [32, 33], [36, 36], [39, 41], [43, 46], [51, 53], [59, 60], [63, 64], [73, 78], [84, 85], [87, 94]], "title": "One request through", "parts": [1], "guide": "mem_controller-1.md", "md": "## Where this fits\n\nCount the memory users in the finished GPU: 2 cores × 4 threads = 8 LSUs, plus 2 fetchers. Memory doesn't have 10 doors. Real memory chips serve a few requests at a time, through a few **channels**. Your GPU's data memory will have 4 channels, and program memory 1.\n\nSo between the users and memory sits the **memory controller**: it takes requests from many **consumers** (LSUs or fetchers), sends them to memory a few at a time, and gives each answer back to the consumer that asked ([Memory Controllers](https://github.com/adam-maj/tiny-gpu#memory-controllers)). The GPU has two: one for data, one for the program.\n\nBoth sides speak the handshake you know. To the consumers it looks like memory; to memory it looks like a consumer.\n\nThree parts:\n\n1. **Now:** one consumer, one channel, reads only.\n2. Four consumers taking turns.\n3. Writes, and two channels at once.\n\n## Sizes as parameters\n\nThe data controller has 8 consumers and 4 channels with 8-bit data. The program controller has 2 consumers, 1 channel, 16-bit data. Same circuit, different sizes. A **parameter** is a number the module is built with, chosen by whoever uses it:\n\n```systemverilog\nmodule mem_controller #(\n  parameter NUM_CONSUMERS = 4,\n  parameter NUM_CHANNELS  = 2,\n  parameter ADDR_BITS     = 8,\n  parameter DATA_BITS     = 8\n) (\n  input  logic [NUM_CONSUMERS-1:0]                consumer_read_valid,\n  input  logic [NUM_CONSUMERS-1:0][ADDR_BITS-1:0] consumer_read_address,\n  ...\n```\n\nThe numbers after `=` are the defaults. The tests build it with the defaults; your GPU (step 12) will pick its own.\n\n`[NUM_CONSUMERS-1:0][ADDR_BITS-1:0]` is a **packed array**: 4 addresses of 8 bits each, side by side in one 32-bit bundle. `consumer_read_address[2]` is consumer 2's 8 bits. Packed arrays can go through ports; that's why the ports use them.\n\n## One request, from start to finish\n\nThe controller remembers, per channel, what it's doing: idle, waiting for memory, or answering.\n\n| # | Channel state | Moves on when | On the way |\n|---|---|---|---|\n| 0 | IDLE | consumer 0's `read_valid` is 1 | raise `mem_read_valid[0]`, copy the address |\n| 1 | WAITING | `mem_read_ready[0]` is 1 | drop `mem_read_valid[0]`; raise `consumer_read_ready[0]`, copy `mem_read_data[0]` to `consumer_read_data[0]` |\n| 2 | ANSWERED | the next edge | drop `consumer_read_ready[0]` |\n\nWhy the ANSWERED step? The consumer sees `ready` on one clock and drops its `valid` on the next edge. If the controller went straight back to IDLE, it would still see that consumer's old `valid` at 1 and serve the same load twice.\n\n## Your task\n\nMake `module mem_controller` in `mem_controller.sv` with the four parameters above (defaults 4, 2, 8, 8) and these ports:\n\n| Port | Direction | Width |\n|---|---|---|\n| `clk`, `reset` | input | 1 each |\n| `consumer_read_valid` | input | `[NUM_CONSUMERS-1:0]` |\n| `consumer_read_address` | input | `[NUM_CONSUMERS-1:0][ADDR_BITS-1:0]` |\n| `consumer_read_ready` | output | `[NUM_CONSUMERS-1:0]` |\n| `consumer_read_data` | output | `[NUM_CONSUMERS-1:0][DATA_BITS-1:0]` |\n| `mem_read_valid` | output | `[NUM_CHANNELS-1:0]` |\n| `mem_read_address` | output | `[NUM_CHANNELS-1:0][ADDR_BITS-1:0]` |\n| `mem_read_ready` | input | `[NUM_CHANNELS-1:0]` |\n| `mem_read_data` | input | `[NUM_CHANNELS-1:0][DATA_BITS-1:0]` |\n\nFor now, serve only consumer 0 through channel 0. Reset clears every output.\n\n## How the test checks it\n\nPython plays consumer 0 and memory (which answers after 0 to 3 clocks).\n\n- One read of address 5: the right data comes back, and `consumer_read_ready[0]` is high for exactly one clock.\n- Four reads in a row, one of them repeated.\n\n## Common mistakes\n\n- **Going back to IDLE right after answering.** The consumer gets two `ready` pulses; the test says so.\n- **Packed array sizes in the wrong order.** `[ADDR_BITS-1:0][NUM_CONSUMERS-1:0]` is 8 groups of 4 bits.", "terms": ["channel", "consumer", "memctrl", "packed", "param"], "predict": ["Consumer 2 asks for address 40; memory answers 7. Which `consumer_read_data` gets 7?", "consumer_read_data[2]."], "pick": {"q": "Why the ANSWERED state?", "options": [["To drop ready after one clock, before the channel is free again", "The one in the code.", true], ["To wait for memory", "That's WAITING."], ["To pick the next consumer", "IDLE does that."]]}},
  {"lines": [[38, 38], [54, 58]], "title": "Taking turns", "parts": [2], "guide": "mem_controller-2.md", "md": "## Where this fits\n\nAll four threads of a core reach `LDR R4, R4` at the same moment, so all four LSUs raise `valid` on the same clock. With one channel, the controller has to pick one, serve it, then pick the next.\n\nThe rule: **the lowest-numbered waiting consumer goes first.** tiny-gpu does the same. It's the simplest rule, and fair enough here, because every LSU only waits for the three before it. (A consumer that asked again and again could starve the higher numbers; tiny-gpu's never do, since each thread asks once per instruction.)\n\nWhen the channel is IDLE, look through the consumers, 0 first, and take the first whose `read_valid` is 1. Remember **which** one you took: when memory answers, `ready` and data go back to that consumer only.\n\n## The SystemVerilog you need\n\nA `for` loop that stops at the first match. In hardware a loop can't stop early, so keep a flag:\n\n```systemverilog\nfound = 0;\nfor (int c = 0; c < NUM_CONSUMERS; c++)\n  if (!found && consumer_read_valid[c]) begin\n    found = 1;\n    ... take consumer c ...\n  end\n```\n\n`found` is a temporary: it's set with `=` and only exists while the block runs, so later loop rounds see it. Declare it at the top of the `always_ff` block (`logic found;`). Everything that must survive to the next clock still uses `<=`.\n\nTo remember who you're serving, keep a register per channel: `int serving [NUM_CHANNELS];`, or a few bits wide enough for a consumer number.\n\n## Your task\n\nServe all `NUM_CONSUMERS` consumers through channel 0: lowest waiting number first, the answer back to whoever asked.\n\n## How the test checks it\n\n- All four consumers read different addresses at the same moment; each gets its own address's data.\n- Consumers 3 and 1 ask at the same moment; 1 is answered first. (With part 3's second channel, at the same time also passes.)\n- Part 1's tests run again.\n\n## Common mistakes\n\n- **Sending the answer to the lowest consumer waiting now,** instead of the one you took. By the time memory answers, that may be someone else.\n- **Forgetting `!found`.** The last matching consumer wins instead of the first.", "terms": ["blocking"], "predict": ["Consumers 1 and 3 are waiting, one channel is IDLE. Which is served?", "1."], "pick": {"q": "Why stop at the first one found?", "options": [["A channel can serve one consumer at a time", "The one in the code.", true], ["To be fair", "It's the simplest rule, not the fairest."], ["For speed", "The search runs in one clock either way."]]}},
  {"lines": [[15, 19], [25, 28], [34, 34], [37, 37], [42, 42], [44, 44], [47, 50], [56, 56], [61, 62], [65, 72], [79, 83], [86, 86]], "title": "Writes, and more channels", "parts": [3], "guide": "mem_controller-3.md", "md": "## Where this fits\n\nTwo things are missing for the GPU:\n\n- **Writes.** `STR` goes through the same controller. Add the write wires on both sides; a channel that takes a write sends it on `mem_write_*` and answers with `consumer_write_ready`.\n- **More than one channel.** The data controller will have 4. Every channel runs the part 2 state machine on its own, at the same time.\n\nThe catch with several channels: two IDLE channels on the same clock must not take the same consumer. And a consumer a channel is already serving is still holding `valid` at 1, so a free channel mustn't take it again either. Keep a temporary bit per consumer, \"taken\": set it for consumers that some channel is already serving, then let the channels pick in order, 0 first, each skipping taken consumers and marking the one it takes.\n\n## Your task\n\nAdd, both with the same widths as their read twins:\n\n| Consumer side | Memory side |\n|---|---|\n| `consumer_write_valid` (in) | `mem_write_valid` (out) |\n| `consumer_write_address` (in) | `mem_write_address` (out) |\n| `consumer_write_data` (in) | `mem_write_data` (out) |\n| `consumer_write_ready` (out) | `mem_write_ready` (in) |\n\nThen run every channel, `0` to `NUM_CHANNELS-1`. A channel that takes a consumer remembers whether it's a read or a write, and waits for the matching `ready`.\n\nThe program controller never writes: your GPU will tie its `consumer_write_valid` to 0.\n\n## How the test checks it\n\n- Consumer 2 writes 99 to address 30; memory holds 99, and a read of 30 gives it back.\n- Four consumers read at once: both channels are busy at the same moment at least once, and every answer is right.\n- Two writes and two reads at once, all correct.\n- Parts 1 and 2 run again.\n\n## Common mistakes\n\n- **Two channels serving the same consumer.** That consumer gets two answers and someone else waits forever.\n- **The taken bits as `<=`.** They have to change during this clock's loop, so later channels see them: `=`.", "terms": [], "predict": ["Channel 0 serves consumer 0, which still holds valid. Consumer 1 asks. Which does channel 1 take?", "Consumer 1: 0 is marked taken."], "pick": {"q": "Why is taken set with = and not <=?", "options": [["Later channels in the same clock must see it", "The one in the code.", true], ["It's faster", "Both run in the same clock."], ["<= isn't allowed in a for loop", "It is."]]}},
];

export const RECALL = [
  ["Why is the memory controller built with parameters?", "The same circuit serves data memory (8 consumers, 4 channels) and program memory (2, 1, 16-bit)."],
  ["Which waiting consumer goes first?", "The lowest-numbered, as in tiny-gpu."],
  ["Why does each channel remember serving?", "So the answer goes back to whoever asked, not whoever is waiting when memory answers."],
  ["Why set the taken bits with = and not <=?", "Later channels in the same clock's loop have to see them."],
  ["Why the ANSWERED step?", "The consumer drops valid one edge after ready; without it the same request is served twice."],
];

export const CLOZE = [[12, "[NUM_CONSUMERS-1:0][ADDR_BITS-1:0]"], [49, "taken[serving[ch]] = 1"], [56, "!found && !taken[c]"], [59, "serving[ch] <= c"], [76, "consumer_read_ready[serving[ch]] <= 1"], [87, "state[ch] <= IDLE"]];
