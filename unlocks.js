// The reward for finishing a step (draft D): stat boxes, "Your GPU can now", then Downstream / Words / History.
// Gate counts: the worked solution, Yosys synth -flatten, generic gates, all worked files read together
// (warps.sv through sv2v first). The first box shows your own count instead once /api/m3/cells answers.
// Every outside fact has a link; a step with no sourced history has no History tab.

const U = {
  hop: ["NVIDIA, Hopper in depth", "https://developer.nvidia.com/blog/nvidia-hopper-architecture-in-depth/"],
  dlp: ["NVIDIA, GPU performance background", "https://docs.nvidia.com/deeplearning/performance/dl-performance-gpu-background/"],
  tune: ["NVIDIA, Hopper tuning guide", "https://docs.nvidia.com/cuda/hopper-tuning-guide/index.html"],
  part: ["arXiv 2309.01906", "https://arxiv.org/pdf/2309.01906"],
  h100: ["NVIDIA, H100 product page", "https://www.nvidia.com/en-us/data-center/h100/"],
  cuda: ["NVIDIA, CUDA programming guide", "https://docs.nvidia.com/cuda/cuda-programming-guide/01-introduction/programming-model.html"],
  volta: ["NVIDIA, Volta tuning guide", "https://docs.nvidia.com/cuda/archive/9.0/volta-tuning-guide/index.html"],
  ser: ["NVIDIA, Shader Execution Reordering", "https://developer.nvidia.com/blog/improve-shader-performance-and-in-game-frame-rates-with-shader-execution-reordering"],
  fermi: ["Rochester, the Fermi block scheduler", "https://www.cs.rochester.edu/~sree/fermi-tbs/fermi-tbs.html"],
  gap: ["arXiv 2503.08311, Mind the Memory Gap", "https://arxiv.org/html/2503.08311v2"],
  fp: ["Wikipedia, single-precision format", "https://en.wikipedia.org/wiki/Single-precision_floating-point_format"],
  r181: ["righto.com, Inside the 74181", "https://www.righto.com/2017/03/inside-vintage-74181-alu-chip-how-it.html"],
  w181: ["Wikipedia, 74181", "https://en.wikipedia.org/wiki/74181"],
  edvac: ["Wikipedia, EDVAC report", "https://en.wikipedia.org/wiki/First_Draft_of_a_Report_on_the_EDVAC"],
  baby: ["Wikipedia, Manchester Baby", "https://en.wikipedia.org/wiki/Manchester_Baby"],
  stretch: ["Wikipedia, IBM 7030 Stretch", "https://en.wikipedia.org/wiki/IBM_7030_Stretch"],
  cdc: ["Wikipedia, CDC 6600", "https://en.wikipedia.org/wiki/CDC_6600"],
  barrel: ["Wikipedia, barrel processor", "https://en.wikipedia.org/wiki/Barrel_processor"],
  m85: ["Wikipedia, System/360 Model 85", "https://en.wikipedia.org/wiki/IBM_System/360_Model_85"],
  tiny: ["github.com/adam-maj/tiny-gpu", "https://github.com/adam-maj/tiny-gpu"],
  toms: ["Tom's Hardware, 2024", "https://www.tomshardware.com/pc-components/gpus/engineer-builds-a-gpu-from-scratch-in-two-weeks-process-much-harder-than-he-expected"],
  gemv: ["your repo, tools/gemv/README.md", null],
  card: ["the worked solution on the course bench", null],
  ys: ["Yosys on the worked solution", null],
  zero: ["module 0", "./zero.html"],
};

const W = {
  gate: ["Gate", "A circuit for one tiny logic step, such as AND or OR on two wires. Yosys turns SystemVerilog into these and counts them."],
  ff: ["Flip-flop", "One bit of memory: it takes a new value only on the clock's rising edge and holds it until the next."],
  sm: ["SM (streaming multiprocessor)", "NVIDIA's word for what this course calls a core: threads sharing one instruction stream's scheduler. An H100 SM has four, one per quarter."],
  fp32: ["FP32", "A 32-bit number whose decimal point can move: 1 bit for the sign, 8 for where the point is, 23 for the digits, about 7 decimal digits in all."],
  unit: ["FP32 unit (NVIDIA: CUDA core)", "The ALU in a real GPU: it computes a × b + c on FP32 numbers, once per clock."],
  warp: ["Warp", "Threads that run one instruction together. Yours has 4; NVIDIA's has 32."],
  block: ["Block", "A group of threads handed to one core together. In CUDA, every thread of a block runs on the same SM."],
};

export const UNLOCKS = {
  alu: {
    stats: [[481, "gates"], [0, "flip-flops"], [202, "gates for divide alone"]],
    can: "add, subtract, multiply, divide and compare whole numbers from 0 to 255. It can't keep an answer yet: that's the registers, step 2.",
    down: [
      ["In your GPU", "One ALU per thread. At step 12 your GPU has 2 cores of 4 threads: 8 ALUs, 8 copies of the gates above, all adding their pair of `matadd` at the same time."],
      ["In a real GPU", "NVIDIA's H100 has 132 SMs with 128 FP32 units each: 16,896, which is 2,112 times your 8. Each computes a × b + c once per clock on FP32 numbers."],
      ["What yours can't do", "Fractions, and numbers past 255: 200 + 100 gives 44. FP32 is how a real GPU gets around both."],
    ],
    dsrc: ["ys", "hop", "dlp"],
    words: [W.gate, W.sm, W.fp32, W.unit], wsrc: ["fp", "part", "dlp"],
    hist: ["The first complete ALU on one chip was Texas Instruments' 74181, in 1970: 4 bits, later used in the PDP-11, the Xerox Alto and the VAX-11/780. Yours is 8 bits.",
           "The wrap you tested, 200 + 100 = 44, is older: von Neumann's 1945 EDVAC report already specified binary arithmetic in a fixed number of bits."],
    hsrc: ["r181", "w181", "edvac"],
  },
  registers: {
    stats: [[649, "gates"], [128, "flip-flops"], [16, "registers per thread"]],
    can: "keep 13 numbers per thread from one instruction to the next, and every thread knows which thread it is from the 3 it can't write.",
    down: [
      ["In your GPU", "8 threads × 16 registers × 8 bits = 1,024 bits of registers: 128 bytes."],
      ["In a real GPU", "Each H100 SM has 65,536 registers of 32 bits: 256 KB, against the 64 bytes of your 4-thread core. Across 132 SMs that's 33 MB, all of it right next to the ALUs."],
    ],
    dsrc: ["ys", "tune"],
    words: [W.ff, ["Register file", "All of a core's registers together. A real GPU keeps every waiting thread's registers on the chip, which is why it needs so many."], ["%threadIdx", "Register 15: the thread's number in its block, set by the hardware. The same program reads it to work on a different pixel."]],
    wsrc: [],
    hist: ["Manchester's Baby, the first electronic stored-program computer, ran its first program on 21 June 1948. Its whole memory was 32 words of 32 bits: 1,024 bits, the same as your GPU's registers."],
    hsrc: ["baby"],
  },
  decoder: {
    stats: [[41, "gates"], [21, "flip-flops"], [16, "bits per instruction"]],
    can: "read an instruction: which operation, which registers, which constant.",
    down: [
      ["In your GPU", "One decoder per core, shared by its 4 threads: one instruction is read once and done 4 times. That's the saving that makes a GPU a GPU."],
      ["In a real GPU", "The same idea at 32: a warp of 32 threads runs one instruction together, and threads that don't take a branch are switched off."],
    ],
    dsrc: ["ys", "cuda"],
    words: [["Opcode", "The top 4 bits of an instruction: which operation it is."], ["SIMT", "Single instruction, multiple threads: NVIDIA's name for one instruction run by many threads, each on its own registers."], W.warp],
    wsrc: ["cuda"],
    hist: ["Von Neumann's 1945 EDVAC report described a machine that keeps its instructions as numbers in the same memory as its data: the reason an instruction has to be decoded at all."],
    hsrc: ["edvac"],
  },
  pc: {
    stats: [[42, "gates"], [11, "flip-flops"], [3, "NZP bits"]],
    can: "loop and branch: go to the next instruction, or jump when the last compare says so.",
    down: [
      ["In your GPU", "Every thread gets a PC, but at step 12 the core follows thread 0's. On the ball, threads that should branch the other way go along: 46 wrong pixels. Step 13 fixes it."],
      ["In a real GPU", "NVIDIA moved to scheduling state per thread with Volta in 2017, so threads of one warp on different paths can take turns."],
    ],
    dsrc: ["ys", "card", "volta"],
    words: [["PC (program counter)", "The address of the instruction a thread runs next."], ["NZP", "Three bits that remember whether the last compare came out negative, zero or positive. A branch names which of them should make it jump."]],
    wsrc: [], hist: [], hsrc: [],
  },
  lsu: {
    stats: [[73, "gates"], [36, "flip-flops"], [10, "clocks for memory to answer"]],
    can: "load from and store to data memory: ask, wait, carry on.",
    down: [
      ["In your GPU", "On the course bench memory answers in 10 clocks, and a thread waiting on it does nothing else. A weight load in the GEMV kernel costs about 11 clocks."],
      ["In a real GPU", "Generating an LLM's next token mostly waits on memory like this: studies of H100 serving find it stays memory-bound even with large batches."],
    ],
    dsrc: ["card", "gemv", "gap"],
    words: [["Latency", "How long one request takes to come back."], ["Bandwidth", "How many bytes come back per second when many requests are in flight."], ["Memory-bound", "Limited by waiting for data, not by arithmetic."]],
    wsrc: [], hist: [], hsrc: [],
  },
  fetcher: {
    stats: [[41, "gates"], [27, "flip-flops"], [256, "instructions it can reach"]],
    can: "fetch its own program from program memory, one instruction at a time.",
    down: [
      ["In your GPU", "Fetching turns out to be the bottleneck. Running GEMV on the chip as built, program memory is busy 51 to 61% of the clocks, data memory 4 to 24%."],
      ["What fixes it", "Step 14 keeps the last 32 instructions on the chip: the ball goes from 31,809 clocks to 15,238."],
    ],
    dsrc: ["gemv", "card"],
    words: [["Program memory", "Where the kernel's instructions live, outside your chip, reached through the same valid/ready handshake as data."]],
    wsrc: [],
    hist: ["The Manchester Baby of 1948 was the first machine to fetch its program from the same electronic memory it computed in."],
    hsrc: ["baby"],
  },
  mem_controller: {
    stats: [[990, "gates"], [102, "flip-flops"], [4, "memory channels"]],
    can: "share 4 memory channels among all the threads' requests, taking turns.",
    down: [
      ["In your GPU", "The 4 data channels serve one warp's 4 loads at a time, so a batch of loads costs about the memory's latency plus one."],
      ["In a real GPU", "An H100 SXM has 80 GB of HBM3 delivering 3.35 TB/s. Generating an LLM token reads every weight once, so this number, not arithmetic, often decides the speed."],
    ],
    dsrc: ["ys", "gemv", "h100", "gap"],
    words: [["Channel", "One path to memory that carries one request at a time."], ["HBM3", "High-bandwidth memory: DRAM stacked next to the GPU on the same package."]],
    wsrc: [], hist: [], hsrc: [],
  },
  dcr: {
    stats: [[8, "gates"], [8, "flip-flops"], [255, "threads at most"]],
    can: "be told how many threads to launch: 8 for matadd, 255 for the ball.",
    down: [
      ["In a real GPU", "A CUDA launch says how many blocks and how many threads per block. The GPU splits each block into warps of 32."],
    ],
    dsrc: ["cuda"],
    words: [["Kernel launch", "Starting one program on many threads at once."], W.block, W.warp],
    wsrc: ["cuda"], hist: [], hsrc: [],
  },
  scheduler: {
    stats: [[48, "gates"], [12, "flip-flops"], [6, "stages per instruction"]],
    can: "step a core through fetch, decode, request, wait, execute and update.",
    down: [
      ["In your GPU", "Each instruction costs about 6 clocks per warp on the finished design: 4,907 clocks × 2 warps / 1,600 instructions on the ball."],
      ["In a real GPU", "An H100 SM has 4 warp schedulers, one per quarter of the SM, each with its own register file."],
    ],
    dsrc: ["gemv", "part"],
    words: [["Warp scheduler", "The part that picks which warp's instruction goes next. Yours has one warp to pick from until step 16."]],
    wsrc: [], hist: [], hsrc: [],
  },
  dispatcher: {
    stats: [[275, "gates"], [44, "flip-flops"], [2, "cores fed"]],
    can: "hand blocks of threads to cores until every block is done.",
    down: [
      ["In your GPU", "matadd's 8 threads are 2 blocks, one per core. The ball's 255 threads are 64 blocks."],
      ["In a real GPU", "A top-level scheduler, which NVIDIA called the GigaThread engine, hands blocks to SMs, and all of a block's threads run on one SM."],
    ],
    dsrc: ["fermi", "cuda"],
    words: [W.block, ["Grid", "All the blocks of one launch."]],
    wsrc: ["cuda"], hist: [], hsrc: [],
  },
  core: {
    stats: [[5198, "gates"], [750, "flip-flops"], [4, "threads"]],
    can: "run a whole block: 4 threads, one instruction stream, from the first instruction to RET.",
    down: [
      ["In your GPU", "4 ALUs, 4 LSUs, 4 register files, one fetcher, decoder and scheduler."],
      ["In a real GPU", "An H100 SM is the same shape, bigger: 128 FP32 units in 4 quarters, each quarter with its own warp scheduler and registers."],
    ],
    dsrc: ["ys", "hop", "part"],
    words: [W.sm, W.unit],
    wsrc: ["part"], hist: [], hsrc: [],
  },
  gpu: {
    stats: [[14728, "gates"], [1824, "flip-flops"], [8, "threads at once"]],
    can: "run matadd on 2 cores of 4 threads: you've rebuilt tiny-gpu's design.",
    down: [
      ["On the ball", "With one core, it takes 30,849 clocks, gets 46 pixels wrong and keeps its ALUs busy 2.9% of the time. Steps 13 to 16 take it to 4,907 clocks, every pixel right."],
      ["As a chip", "tiny-gpu's design with one core, laid out for Tiny Tapeout: 7,174 cells and 1,027 flip-flops on 3x2 tiles."],
    ],
    dsrc: ["card", "gemv"],
    words: [["Cell", "A gate as the chip's library draws it in silicon, with a fixed size. Cell counts come from the layout; gate counts from Yosys."]],
    wsrc: [],
    hist: ["tiny-gpu is Adam Majmudar's minimal GPU in Verilog, published in April 2024 and built in about two weeks. This course rebuilds its design, then goes past it."],
    hsrc: ["tiny", "toms"],
  },
  divergence: {
    stats: [[46, "wrong pixels before, 0 now"], ["+3%", "clocks on the ball"], [819, "flip-flops, one core"]],
    can: "branch without wrong answers: each thread keeps its own PC, the lowest runs, the rest wait switched off.",
    down: [
      ["In a real GPU", "The same rule: threads of a warp that don't take a branch are masked off until the paths meet again."],
      ["At scale", "Ray tracing is the extreme case: neighbouring rays hit different things and run different code. NVIDIA's Ada GPUs regroup threads doing similar work; NVIDIA reports up to 40% faster ray tracing in one engine."],
      ["Watch it", "Module 0's second race: the ball on both designs."],
    ],
    dsrc: ["card", "cuda", "ser", "zero"],
    words: [["Divergence", "Threads of one warp wanting different next instructions."], ["Mask", "One bit per thread: run this instruction or sit it out."]],
    wsrc: ["cuda"], hist: [], hsrc: [],
  },
  cache: {
    stats: [["−52%", "clocks on the ball"], [32, "instructions kept"], [845, "flip-flops"]],
    can: "fetch from right next to the core: the ball goes from 31,809 clocks to 15,238.",
    down: [
      ["In your GPU", "The cache costs 845 flip-flops, more than the whole core's 750, and halves the time."],
      ["The limit", "GEMV's kernel is 47 to 222 instructions, longer than 32 lines, so it still misses."],
    ],
    dsrc: ["ys", "card", "gemv"],
    words: [["Cache", "A small, fast copy of the memory you used recently."], ["Hit", "The thing you want is already in the cache."], ["Tag", "The part of the address stored with each line, to tell which address it holds."]],
    wsrc: [],
    hist: ["IBM's System/360 Model 85, announced in 1968, was the first commercial computer with a cache: 16 or 32 KB between the processor and main memory."],
    hsrc: ["m85"],
  },
  pipeline: {
    stats: [["−38%", "clocks on the ball"], [9416, "clocks now"], [848, "flip-flops, one core"]],
    can: "fetch the next instruction while this one runs, and skip FETCH when the guess was right.",
    down: [
      ["In your GPU", "15,238 clocks to 9,416. The ALUs still sit idle whenever this warp waits on memory: that's step 16."],
    ],
    dsrc: ["card"],
    words: [["Pipeline", "Starting the next job's first stage while this job is in a later one."], ["Prefetch", "Fetching before you know for sure you'll need it."]],
    wsrc: [],
    hist: ["IBM's Stretch (1961) overlapped fetching, decoding and memory reads with arithmetic. It reached about 30 times the IBM 704 against a goal of 60 to 100, but its pipelining carried into later IBM supercomputers."],
    hsrc: ["stretch"],
  },
  warps: {
    stats: [["−48%", "clocks on the ball"], ["18.3%", "of clocks the ALUs are busy"], [2645, "flip-flops, one core"]],
    can: "hide a wait: while one warp waits on memory, the other uses the ALUs. The ball takes 4,907 clocks; tiny-gpu's design kept its ALUs busy 2.9% of the time, yours 18.3%.",
    down: [
      ["In a real GPU", "An H100 SM holds up to 64 warps, against your core's 2, and keeps all their registers on the chip: the 256 KB per SM from step 2."],
      ["Watch it", "Module 0's third race: one warp against two as memory slows from 10 to 200 clocks."],
    ],
    dsrc: ["card", "tune", "zero"],
    words: [W.warp, ["Latency hiding", "Keeping the ALUs busy with other work while a request is out, instead of making the request faster."]],
    wsrc: [],
    hist: ["Control Data's 6600 (1964) ran 10 peripheral processors on one set of hardware, taking one instruction from each in turn: the same trick as your two warps sharing four ALUs."],
    hsrc: ["cdc", "barrel"],
  },
  tapeout: {
    stats: [[17063, "sky130 cells"], [2873, "flip-flops"], ["8x2", "Tiny Tapeout tiles"]],
    can: "be a chip layout: 1,378 × 226 µm in SkyWater's 130 nm process, the largest Tiny Tapeout size.",
    down: [
      ["Against tiny-gpu's design", "2.4 times the cells (7,174 to 17,063) for 6.3 times the speed on the ball (30,849 to 4,907 clocks) and no wrong pixels."],
      ["What this is not", "A layout, checked by the tools; not a fabricated, measured chip."],
    ],
    dsrc: ["card"],
    words: [["Tapeout", "Handing the finished layout to be made."], ["GDS", "The file format of a chip layout: every shape on every layer."], ["sky130", "SkyWater's open 130 nm manufacturing process, the one Tiny Tapeout uses."]],
    wsrc: [],
    hist: ["tiny-gpu was itself sent to Tiny Tapeout in 2024; reports differ on which shuttle."],
    hsrc: ["toms"],
  },
};

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const md = (s) => esc(s).replace(/`([^`]+)`/g, "<code>$1</code>");
const num = (n) => (typeof n === "number" ? n.toLocaleString() : esc(n));
const src = (keys) => keys.length ? `<p class="src">${keys.map((k) => U[k][1] ? `<a href="${U[k][1]}" target="_blank" rel="noopener">${esc(U[k][0])}</a>` : esc(U[k][0])).join(" · ")}</p>` : "";

export function unlockCard(stepNo, title, partsN, u, animate) {
  const tabs = [["Downstream", u.down.map(([h, p]) => `<h4>${esc(h)}</h4><p>${md(p)}</p>`).join("") + src(u.dsrc)],
    ["Words", `<dl class="words">${u.words.map(([t, d]) => `<dt>${esc(t)}</dt><dd>${md(d)}</dd>`).join("")}</dl>` + src(u.wsrc)]];
  if (u.hist.length) tabs.push(["History", u.hist.map((p) => `<p>${md(p)}</p>`).join("") + src(u.hsrc)]);
  const sec = document.createElement("section");
  sec.className = `unlock${animate ? " go" : " still"}`;
  sec.innerHTML = `<div class="gate"><span>step ${stepNo} · ${esc(title)}</span><span>${partsN} of ${partsN} parts pass</span></div>
    <div class="fill"><div class="fillbar"></div></div>
    <div class="body"><h3>Unlocked: ${esc(title)}</h3>
      <div class="stats">${u.stats.map(([n, l], i) => `<div${i === 0 ? ' class="mine"' : ""}><b>${num(n)}</b><span>${esc(l)}</span></div>`).join("")}</div>
      <p class="can"><b>Your GPU can now</b> ${md(u.can)}</p>
      <div class="tabs" role="tablist">${tabs.map(([t], i) => `<button type="button" role="tab" class="${i ? "" : "on"}">${t}</button>`).join("")}</div>
      ${tabs.map(([, h], i) => `<div class="pane${i ? "" : " on"}">${h}</div>`).join("")}</div>`;
  sec.querySelectorAll(".tabs button").forEach((b, i) => (b.onclick = () => {
    sec.querySelectorAll(".tabs button").forEach((x) => x.classList.toggle("on", x === b));
    sec.querySelectorAll(".pane").forEach((p, j) => p.classList.toggle("on", i === j));
  }));
  return sec;
}
