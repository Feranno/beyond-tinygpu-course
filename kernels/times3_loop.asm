; Multiply by repeated addition: C[i] = A[i] * 3, using a loop.
; Data memory: A at 0.., C at 16... Exercises CMP and BRn.

    MUL   R0, %blockIdx, %blockDim
    ADD   R0, R0, %threadIdx         ; i
    LDR   R1, R0                     ; x = A[i]
    CONST R2, 0                      ; sum = 0
    CONST R3, 0                      ; count = 0
    CONST R4, 1
    CONST R5, 3                      ; how many times to add
loop:
    ADD   R2, R2, R1                 ; sum += x
    ADD   R3, R3, R4                 ; count += 1
    CMP   R3, R5
    BRn   loop                       ; repeat while count < 3
    CONST R6, 16
    ADD   R6, R6, R0                 ; address of C[i]
    STR   R6, R2
    RET
