# Fetcher, part 2: keeping the instruction

## Where this fits

Program memory shows the instruction on `mem_read_data` for one clock, the one with `mem_read_ready`. Your decoder reads it a stage later, in DECODE. So the fetcher keeps it, exactly as your LSU kept `lsu_out`.

## Your task

Add `mem_read_data` (input, 16 bits) and `instruction` (output, 16 bits). Save the data on the `ready` clock. Reset clears it.

## How the test checks it

- Program memory answers `16'h50DE` (`MUL R0, R13, R14`); `instruction` shows it, and keeps it after the data goes away.
- A second fetch answers `16'h300F`; `instruction` shows that.
- Part 1's tests run again.
