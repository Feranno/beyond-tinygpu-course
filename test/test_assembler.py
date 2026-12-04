"""Pure-Python tests for asm/assembler.py (no simulator). Run: python3 -m pytest test/test_assembler.py"""
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "asm"))
from assembler import AsmError, assemble  # noqa: E402


def test_encodings():
    assert assemble("ADD R1, R2, R3") == [0x3123]
    assert assemble("CONST R4, 200") == [0x94C8]
    assert assemble("LDR R1, R2") == [0x7120]
    assert assemble("STR R2, R3") == [0x8023]
    assert assemble("CMP R1, R2") == [0x2012]
    assert assemble("NOP\nRET") == [0x0000, 0xF000]
    assert assemble("ADD R0, %blockIdx, %threadIdx") == [0x30DF]


def test_branches_and_labels():
    prog = assemble("start:\nNOP\nBRnp start\nBRz end\nend: RET")
    assert prog == [0x0000, 0x1A00, 0x1403, 0xF000]
    assert assemble("BR 7") == [0x1E07]       # no flags = always


def test_errors():
    for bad in ("ADD R1, R2", "FOO R1", "CONST R1, 300", "ADD R16, R0, R0", "BRx 3"):
        with pytest.raises(AsmError):
            assemble(bad)
