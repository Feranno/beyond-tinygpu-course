"""The instruction set in Python: what each thread should compute, with every thread on its own.

Used as the right answer for kernels with branches. Eight-bit registers and memory, unsigned compares,
as the ALU does. R13 is %blockIdx, R14 %blockDim (4), R15 %threadIdx."""


def run(program, data, threads, block_dim=4, max_steps=10000):
    mem = list(data) + [0] * (256 - len(data))
    for t in range(threads):
        r = [0] * 16
        r[13], r[14], r[15] = t // block_dim, block_dim, t % block_dim
        pc, flags = 0, 0
        for _ in range(max_steps):
            w = program[pc] if pc < len(program) else 0
            op, rd, rs, rt, imm = w >> 12, w >> 8 & 15, w >> 4 & 15, w & 15, w & 255
            a, b = r[rs], r[rt]
            pc += 1
            if op == 1:
                if (w >> 9) & 7 & flags: pc = imm
            elif op == 2: flags = 4 * (a < b) + 2 * (a == b) + (a > b)
            elif op == 3: r[rd] = (a + b) & 255
            elif op == 4: r[rd] = (a - b) & 255
            elif op == 5: r[rd] = (a * b) & 255
            elif op == 6: r[rd] = a // b if b else 0
            elif op == 7: r[rd] = mem[a]
            elif op == 8: mem[a] = b
            elif op == 9: r[rd] = imm
            elif op == 15: break
            if rd >= 13 and op in (3, 4, 5, 6, 7, 9): r[13], r[14], r[15] = t // block_dim, block_dim, t % block_dim
        else:
            raise RuntimeError(f"thread {t} never reached RET")
    return mem
