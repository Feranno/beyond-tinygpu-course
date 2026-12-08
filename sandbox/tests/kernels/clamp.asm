; Clamp: C[i] = A[i], but at most 50. Threads disagree at the branch when
; some of their numbers are under 50 and some aren't.
; Data memory: A at 0.., C at 16...

    MUL   R0, %blockIdx, %blockDim
    ADD   R0, R0, %threadIdx         ; i
    LDR   R1, R0                     ; x = A[i]
    CONST R2, 50
    CMP   R1, R2
    BRn   small                      ; x < 50: keep x
    CONST R1, 50                     ; otherwise x = 50
small:
    CONST R3, 16
    ADD   R3, R3, R0                 ; address of C[i]
    STR   R3, R1
    RET
