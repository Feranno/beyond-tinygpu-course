# Scheduler, part 3: the end of the block

## Where this fits

Every program ends with `RET`. Your decoder turns it into `ret = 1`. When the scheduler reaches UPDATE of a RET, the block is finished: go to DONE (7), raise `done` for the dispatcher, and stay there. Only a reset (the dispatcher's, in step 10) starts the core again.

## Your task

Add `decoded_ret` (input, 1) and `done` (output, 1). In UPDATE: a RET goes to DONE with `done = 1` and doesn't change `current_pc`; anything else goes to FETCH as before. Reset clears `done`.

## How the test checks it

- `done` stays 0 until UPDATE of the RET; then stage 7, `done` 1, `current_pc` unchanged.
- DONE holds; reset clears it.
- Parts 1 and 2 run again.
