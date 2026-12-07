# Tapeout, part 2: memory through the pins

## Where this fits

In part 1 the GPU sat inside the wrapper with nothing to read. Now it gets its instructions and its loads from the host, through 8 output pins and 8 input pins.

On a board, the host is the demo board's microcontroller, running a small program. In the tests, it's Python (`sandbox/tests/tt_host.py`). It keeps a 256 × 16-bit program memory and a 256 × 8-bit data memory, just like the memory model your GPU used in step 12.

## How a request works

Your GPU already asks for memory with a **valid/ready handshake** (step 7, the memory controller): it raises `valid` and holds the address; memory raises `ready` for one clock with the data; the GPU drops `valid`. The wrapper sits between that and the pins, as a **bridge**:

```
GPU ── valid, address ──> bridge ── req, address on uo_out ──> host
GPU <── ready, data ───── bridge <── byte on ui_in, strobe ──── host
```

One instruction fetch, clock by clock (the host is slow, so each wait is many clocks):

| Bridge state | `uo_out` | req | is_prog | second | Host does |
|---|---|---|---|---|---|
| IDLE | 0 | 0 | 0 | 0 | waits |
| PROG_LO | address | 1 | 1 | 0 | looks up the instruction, puts its **low** byte on `ui_in`, pulses strobe |
| PROG_HI | address | 1 | 1 | 1 | puts the **high** byte on `ui_in`, pulses strobe |
| ACK | 0 | 0 | 0 | 0 | waits; the bridge has given the GPU `ready` and 16 bits |
| IDLE | | | | | |

A load is the same with one byte: state DATA_RD, is_prog = 0.

Why two bytes for an instruction? Instructions are 16 bits and there are only 8 input pins. The wrapper keeps the low byte in a register, `lo`, until the high one arrives, then hands the GPU `{ui_in, lo}`.

## New words

- **Bridge:** a circuit that translates between two ways of talking. Here: the GPU's wide, fast handshake and the host's narrow, slow pins.
- **State machine:** a register that says which step you're on, and rules for moving to the next. You wrote two already: the scheduler and the LSU.
- **Strobe:** a pulse that says "the data is ready now". Like clapping once when you've put something down.
- **Serializing:** sending something wide over few wires, one piece after another. 16 bits over 8 pins takes 2 turns.

## The SystemVerilog you need

A state type, as in the scheduler:

```systemverilog
typedef enum logic [2:0] {IDLE, PROG_LO, PROG_HI, DATA_RD, WR_ADDR, WR_DATA, ACK} bridge_t;
bridge_t st;
```

Part 3 uses WR_ADDR and WR_DATA; declare them now.

`strobe` is an edge turned into a one-clock pulse, exactly like `dcr_we` in part 1:

```systemverilog
wire strobe = strobe_s[1] && !strobe_q;
```

A state machine that waits for the host:

```systemverilog
always_ff @(posedge clk) begin
  if (reset) begin st <= IDLE; p_rr <= 1'b0; /* ... */ end
  else case (st)
    IDLE:    if (p_rv) st <= PROG_LO;
             else if (d_rv) st <= DATA_RD;
    PROG_LO: if (strobe) begin lo <= ui_in; st <= PROG_HI; end
    // PROG_HI, DATA_RD: your turn
    ACK:     begin p_rr <= 1'b0; d_rr <= 1'b0; st <= IDLE; end
  endcase
end
```

Why ACK? `ready` must be 1 for exactly one clock. The memory controller sees it, drops `valid` on the next tick, and only then may the bridge look for a new request. Without ACK, the bridge would see the old `valid` still high and serve the same request twice.

The outputs are formulas of the state:

```systemverilog
wire fetching = st == PROG_LO || st == PROG_HI;
assign uo_out = fetching ? p_ra : st == DATA_RD ? d_ra : 8'h00;
```

## Your task

1. Synchronize `uio_in[5]` and turn its rising edge into a one-clock `strobe`.
2. Write the bridge with states IDLE, PROG_LO, PROG_HI, DATA_RD and ACK:
   - IDLE → PROG_LO if the GPU wants an instruction (`program_mem_read_valid`), else → DATA_RD if it wants a load. Instructions first.
   - PROG_LO: on strobe, keep `ui_in` as the low byte.
   - PROG_HI: on strobe, give the GPU `{ui_in, lo}` and `ready` = 1, then ACK.
   - DATA_RD: on strobe, give the GPU `ui_in` and `ready` = 1, then ACK.
   - ACK: all readies back to 0, then IDLE.
3. Drive the pins: `uo_out` shows the address while a request waits; `uio_out[0]` (req) is 1 in PROG_LO, PROG_HI and DATA_RD; `uio_out[1]` (is_prog) in PROG_LO and PROG_HI; `uio_out[7]` (second) in PROG_HI.

## Examples

`matadd`'s first instruction, `MUL R0, %blockIdx, %blockDim`, is `0x50DE`. The host sees req = 1, is_prog = 1, `uo_out` = 0, and answers:

| Turn | `ui_in` | Bridge after the strobe |
|---|---|---|
| 1 | `0xDE` (low byte) | `lo` = `0xDE`, state PROG_HI, second = 1 |
| 2 | `0x50` (high byte) | GPU gets `0x50DE`, state ACK, req = 0 |

## How the test checks it

- **First fetches:** it starts 4 threads and waits for req. The first request must be a fetch (is_prog = 1) of address 0; after the low byte, req must still be 1 and second must be 1; after the high byte, the next request must be a fetch of address 1.
- **First load:** it answers fetches until a request with is_prog = 0 arrives. It must not be a store, and the address must be 0 to 3: thread 0 to 3 loading `A[i]`.

## Common mistakes

- **Using the synchronized level, not the edge.** One strobe lasts several clocks; as a level it would take the low byte, then take the same byte again as the high byte.
- **Leaving `ready` at 1.** The memory controller would see a second answer it never asked for. Clear it in ACK.
- **Changing `uo_out` mid-request.** The host may read the address at any moment while req is 1. Take it from the GPU's address, which holds still while `valid` is 1.
- **Forgetting reset.** `st`, `lo` and the readies all need a value in reset, or the first request is x.
