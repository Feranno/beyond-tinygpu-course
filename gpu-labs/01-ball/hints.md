# Lab 1 hints

Read one level, try again, and only then read the next.

## Pixels still hold 7 (nobody wrote them)
1. Which threads write? Count how many you launch against how many pixels there are.
2. Is there a path through your kernel where a thread returns before it stores?

## Wrong only inside the ball, only at 4096
1. Go back to the question in the README: the largest value `5 * d * 256` reaches.
2. What type holds `d` while you multiply? What happens to a 32-bit `int` past 2,147,483,647?

## Wrong everywhere, or the ball is shifted
1. Print row and column for pixel 17 at n = 16 by hand: you should get row 1, column 1.
2. Compare your centre with the rule: it uses h - 1 and h, not h and h + 1.

## Wrong by 1 at a few pixels
1. The rule divides last, in whole numbers. Does your code divide earlier, or in floating point?
