"""Turn compiler and test output into plain English.

Each rule is (pattern, explanation). The first rule that matches wins. Add your
own as you meet new errors: that's a good way to remember what they mean.
"""

import re
from pathlib import Path

COMPILER_RULES = [
    (r"syntax error",
     "The compiler got confused at this line. The real mistake is often at the end of the "
     "line before: a missing `;`, a missing `end`, or an extra/missing bracket. Check that "
     "every `begin` has an `end` and the file finishes with `endmodule`."),
    (r"Unable to bind wire/reg/memory `([^']+)'",
     "`{0}` is used here but never declared. Check the spelling against your port list, "
     "or declare it with `logic`."),
    (r"Unable to elaborate r-value",
     "The right-hand side of this assignment uses something that doesn't exist (see the error above)."),
    (r"is not a valid l-value|cannot be driven|Cannot assign to input",
     "You're assigning to something that can't be assigned here. Inputs are driven from "
     "outside the chip, so the module can only read them. Only outputs and internal `logic` "
     "signals can be written."),
    (r"Unknown module type: (\w+)",
     "There's no module called `{0}`. Check the spelling, or the file that defines it is missing."),
    (r"is not a port of",
     "You connected a port that the module doesn't have. Compare the names with the module's port list."),
    (r"(\w+) has already been declared|already declared",
     "This name is declared twice. Each signal can only be declared once per module."),
    (r"Variable '?(\w+)'? cannot have multiple drivers|multiple drivers",
     "`{0}` is driven from two places. In hardware that's two chips fighting over one wire. "
     "Drive each signal from exactly one `always_ff`, `always_comb` or `assign`."),
    (r"Malformed statement",
     "This line isn't a complete statement. Look for a missing `;`, `=`/`<=`, or a misplaced `begin`/`end`."),
    (r"Invalid module item",
     "This line can't go directly inside a module. Statements like `if` or `q <= d;` must "
     "live inside an `always_ff` / `always_comb` block."),
    (r"Unknown macro|macro .* is undefined",
     "A `` `name `` macro is used but not defined. Did you mean a parameter or a package constant?"),
    (r"implicit definition of wire '?(\w+)'?",
     "`{0}` was never declared, so the compiler invented a 1-bit wire for it. That's almost "
     "always a typo. Declare it with `logic`."),
    (r"Port \d+ \((\w+)\) of \w+ expects (\d+) bits, got (\d+)",
     "Width mismatch on `{0}`: the port is {1} bits but you connected {2}."),
    (r"(?:Padding|Extra digits|truncated|bits? from|width)",
     "Width mismatch: the two sides have a different number of bits, so some get padded or "
     "cut off. Usually harmless, but check the sizes you meant."),
    (r"always_ff.*(?:timing|not|only)|always_comb",
     "A rule about `always_ff` / `always_comb` was broken. `always_ff` must start with "
     "`@(posedge clk)` and only use `<=`. `always_comb` has no clock and uses `=`."),
    (r"^sorry",
     "Icarus Verilog doesn't support this SystemVerilog feature yet. Try a simpler way to write it."),
]

TIMEOUT = ("The simulation didn't finish in time. Usually a test is waiting for something "
           "that never happens, for example a signal your module never sets, so the test waits forever.")


def _explain(text, rules):
    for pat, msg in rules:
        m = re.search(pat, text, re.I)
        if m:
            try:
                return msg.format(*m.groups())
            except IndexError:
                return msg
    return None


def compiler_messages(out, root):
    """iverilog lines like `path/file.sv:7: error: ...` grouped by line."""
    items, seen = [], {}
    for line in out.splitlines():
        m = re.match(r"^(\S+?\.s?vh?):(\d+):\s*(?:(error|warning|sorry):\s*)?(.*)$", line.strip())
        if not m:
            continue
        path, lineno, sev, msg = m.group(1), int(m.group(2)), m.group(3), m.group(4).strip()
        if "cocotb_iverilog_dump" in path or "sim_build" in path or not msg or msg.startswith(":"):
            continue
        try:
            rel = str(Path(path).resolve().relative_to(root))
        except ValueError:
            rel = path
        if sev is None:
            sev = "error" if "syntax error" in msg or "error" in msg.lower() else "warning"
        if sev == "sorry":
            msg, sev = "sorry: " + msg, "error"
        key = (rel, lineno)
        if key in seen:
            seen[key]["message"] += "\n" + msg
            if sev == "error":
                seen[key]["severity"] = "error"
            continue
        item = {"file": rel, "line": lineno, "severity": sev, "message": msg,
                "explain": _explain(msg, COMPILER_RULES)}
        seen[key] = item
        items.append(item)
    return items


def refine(items, rel, text):
    """Point a syntax error at a missing `;` on the line before, when that's the cause."""
    lines = text.splitlines()
    for e in items:
        if e["file"] != rel or "syntax error" not in e["message"] or e["line"] < 2:
            continue
        i = e["line"] - 2
        while i >= 0 and not re.sub(r"//.*", "", lines[i]).strip():
            i -= 1
        if i < 0:
            continue
        prev = re.sub(r"//.*", "", lines[i]).strip()
        if re.search(r"(<=|=)\s*[^;]+$", prev) and not prev.endswith((";", ",", "(", "begin")):
            e["explain"] = (f"Line {i + 1} is missing a `;` at the end. The compiler only notices "
                            f"when it reaches the next line, so it reports line {e['line']}.")
    return items


# ---------------------------------------------------------------- test failures

def _value(expr):
    """Make cocotb reprs readable: LogicArray('XXXXXXXX', ...) -> xxxxxxxx (unknown)."""
    expr = expr.strip()
    m = re.fullmatch(r"LogicArray\('([01XZxzUuWwLlHh-]+)'.*\)", expr)
    if m:
        bits = m.group(1).lower()
        if set(bits) <= {"0", "1"}:
            return f"{int(bits, 2)}  (binary {bits})"
        if set(bits) <= {"x"}:
            return f"{bits}  (unknown: never set)"
        if set(bits) <= {"z"}:
            return f"{bits}  (floating: not driven)"
        return f"{bits}  (some bits unknown)"
    m = re.fullmatch(r"Logic\('(.)'\)", expr)
    if m:
        return m.group(1).lower()
    return expr


def test_failure(message, text, etype):
    lines = message.splitlines()
    first = lines[0] if lines else ""
    got = expected = None
    for ln in lines:
        m = re.match(r"assert (.+) == (.+)$", ln.strip())
        if m:
            got, expected = _value(m.group(1)), _value(m.group(2))
            break

    # The test line that failed, from the traceback.
    test_line, source = None, None
    for m in re.finditer(r'File "([^"]+test_\w+\.py)", line (\d+), in \w+\n\s*(.+)', text):
        test_line, source = int(m.group(2)), m.group(3).strip()

    hint = None
    if re.search(r"(Can't|Cannot) convert Logic", message):
        names = list(dict.fromkeys(re.findall(r"dut\.(\w+)\.value", source or "")))
        sig = ", ".join(f"`{n}`" for n in names) or "an output"
        first = f"{sig} {'are' if len(names) > 1 else 'is'} x (unknown), so the test can't read a number"
        etype = "AssertionError"
        hint = (f"The test tried to read {sig} as a number, but some bits are x: nothing in your "
                f"module has set {'them' if len(names) > 1 else 'it'} yet, like LEDs wired to nothing. "
                "Open the Waves tab to see which signals are still x (striped).")
    elif got and "unknown" in got:
        hint = ("The value is x, meaning unknown. In hardware terms: nothing has ever loaded "
                "this register or driven this wire, like a chip output that isn't connected yet. "
                "Make sure your code sets it (for example on reset).")
    elif got and "floating" in got:
        hint = "The value is z, a floating wire. Nothing is driving this output."
    elif etype == "AttributeError" or "has no attribute" in message:
        m = re.search(r"attribute '(\w+)'", message)
        name = m.group(1) if m else "a signal"
        hint = (f"The test tried to reach `{name}` inside your module, but there's no port or "
                f"signal with that name. Check the port names match the task.")
    elif etype == "SimTimeoutError" or "Timeout" in etype:
        hint = TIMEOUT
    elif etype == "AssertionError" and got is not None:
        hint = ("Your hardware produced a different value from what the test expected. "
                "Open the Waves tab and look at what happened on the clock edges before this point.")

    if etype == "AssertionError" and first.startswith("assert "):
        title = "Wrong value"
    else:
        title = first if etype == "AssertionError" else f"{etype}: {first}"
    return {"message": title, "got": got, "expected": expected, "hint": hint,
            "test_line": test_line, "source": source, "detail": text.strip()}


def no_results(log):
    if "cocotb-config" in log and ("not found" in log or "No such file" in log):
        return "cocotb isn't installed for this Python. Start the playground with `make playground` from the repo root."
    if re.search(r"Error \d", log):
        return "The build stopped before any test ran. See the log below for the first error."
    return "No test results came back. See the log below."
