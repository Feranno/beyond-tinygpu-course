"""Tiny instruction encoder for tests (the real assembler comes later)."""
OPS = {"NOP": 0x0, "BRnzp": 0x1, "CMP": 0x2, "ADD": 0x3, "SUB": 0x4, "MUL": 0x5,
       "DIV": 0x6, "LDR": 0x7, "STR": 0x8, "CONST": 0x9, "RET": 0xF}


def enc(op, a=0, b=0, c=0):
    """Pack opcode and three 4-bit fields: | op | a | b | c |."""
    return (OPS[op] << 12) | (a << 8) | (b << 4) | c


def enc_imm(op, a, imm8):
    """Pack opcode, a 4-bit field and an 8-bit immediate: | op | a | imm8 |."""
    return (OPS[op] << 12) | (a << 8) | (imm8 & 0xFF)


def enc_br(n, z, p, target):
    return enc_imm("BRnzp", (n << 3) | (z << 2) | (p << 1), target)
