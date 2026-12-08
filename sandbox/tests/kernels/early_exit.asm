; Early exit: threads whose A[i] is 50 or more stop at once and store nothing.
; The rest store C[i] = A[i] + 1. Threads leave at different RETs.
; Data memory: A at 0.., C at 16...

    MUL   R0, %blockIdx, %blockDim
    ADD   R0, R0, %threadIdx         ; i
    LDR   R1, R0                     ; x = A[i]
    CONST R2, 50
    CMP   R1, R2
    BRn   keep                       ; x < 50: go on
    RET                              ; x >= 50: this thread is done
keep:
    CONST R4, 1
    ADD   R1, R1, R4                 ; x + 1
    CONST R3, 16
    ADD   R3, R3, R0
    STR   R3, R1
    RET
