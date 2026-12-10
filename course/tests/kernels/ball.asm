; A shaded ball on a 16 x 16 picture, the kernel the GPU card measures. Thread i writes pixel i.
MUL R0, %blockIdx, %blockDim   ; R0 = the first thread of my block
ADD R0, R0, %threadIdx         ; R0 = which pixel I am, i
CONST R1, 16                   ; 16 pixels in a row
DIV R2, R0, R1                 ; R2 = my row
MUL R3, R2, R1
SUB R3, R0, R3                 ; R3 = my column
CONST R4, 7
CONST R5, 8                    ; the centre is between 7 and 8
SUB R6, R3, R4
SUB R7, R3, R5
MUL R6, R6, R7                 ; (column - 7) x (column - 8)
SUB R8, R2, R4
SUB R9, R2, R5
MUL R8, R8, R9                 ; the same for the row
ADD R6, R6, R8                 ; R6 = how far from the centre
CONST R10, 43                  ; the ball's edge
CONST R11, 0                   ; black, unless inside the ball
CMP R6, R10
BRzp DONE                      ; 43 or more: outside, stay black
CONST R11, 250                 ; inside: start almost white
CONST R12, 5
MUL R6, R6, R12
SUB R11, R11, R6               ; dimmer towards the edge
DONE: STR R0, R11
RET
