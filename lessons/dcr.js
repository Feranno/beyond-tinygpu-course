// Lesson 8: the DCR, course/solutions/dcr.sv in beyond-tinygpu (its first comment line dropped).
// Checked against guide/dcr-1.md.
export const ID = "dcr";
export const TITLE = "The DCR";
export const TASK = "dcr";
export const TESTS = "dcr_1";
export const END = "How many threads to launch, written by the host before the GPU starts and held until the next launch.";
export const ANCHOR = "Your register file part 1 was one 8-bit register, written on write_en. This is that again, written by the host.";

export const CODE = `module dcr (
  input  logic       clk,
  input  logic       reset,
  input  logic       write_enable,   // from the host: 1 = save write_data
  input  logic [7:0] write_data,
  output logic [7:0] thread_count    // to the dispatcher
);
  always_ff @(posedge clk) begin
    if (reset)
      thread_count <= 0;
    else if (write_enable)
      thread_count <= write_data;
  end
endmodule`;

export const TERMS = {
  host: { word: "host", full: "The computer the GPU is plugged into. It loads the program and data and starts the GPU. In the tests, Python.", short: "the computer driving the GPU" },
  dcr:  { word: "device control register (DCR)", full: "A register the host writes before a launch to set it up. tiny-gpu has one: the thread count. Real GPUs have many (where the program starts, where the data is, how big a block is).", short: "launch settings the host writes" },
};

export const STRIPS = [
  {"lines": [[1, 14]], "title": "How many threads to launch", "parts": [1], "guide": "dcr-1.md", "md": "## Where this fits\n\n`matadd` adds 8 pairs, so it needs 8 threads. Another launch might need 6, or 10. The GPU has to be told before it starts. The **host** (the computer the GPU is plugged into; in the tests, Python) writes that number into the **DCR**, the device control register ([Device Control Register](https://github.com/adam-maj/tiny-gpu#device-control-register)). The dispatcher (step 10) reads it to decide how many blocks to hand out.\n\nIt's one register, like your registers part 1: 8 bits, written when the host says so, held otherwise.\n\n## Your task\n\nMake `module dcr` in `dcr.sv`:\n\n| Port | Direction | Width | Meaning |\n|---|---|---|---|\n| `clk`, `reset` | input | 1 each | reset: `thread_count` to 0 |\n| `write_enable` | input | 1 | from the host: 1 = save `write_data` |\n| `write_data` | input | 8 | the thread count |\n| `thread_count` | output | 8 | to the dispatcher |\n\nOne part, one test: reset gives 0; a write of 8 gives 8; 8 holds while `write_enable` is 0; reset clears it.\n\nReal GPUs have many such registers (where the program starts, where the data is, how big a block is). tiny-gpu keeps one.", "terms": ["dcr", "host"], "predict": ["The host writes 8, then `write_enable` stays 0 for 1000 clocks. What is `thread_count`?", "8."], "pick": {"q": "Who writes the DCR?", "options": [["The host, before launch", "The one in the code.", true], ["The kernel", "The kernel has no instruction for it."], ["The dispatcher", "It only reads it."]]}},
];

export const RECALL = [
  ["Who writes the DCR, and who reads it?", "The host writes it before a launch; the dispatcher reads it."],
];

export const CLOZE = [[11, "write_enable"], [12, "write_data"]];
