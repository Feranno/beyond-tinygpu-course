"""Small helpers shared by the course tests."""
import cocotb
from cocotb.clock import Clock
from cocotb.triggers import FallingEdge, RisingEdge, Timer
import inspect, json, re
from pathlib import Path

COURSE = Path(__file__).resolve().parent.parent

# ---- fix 1: check each port's width against the worked solution, not just its value
def _solution_ports(module):
    f = COURSE / "solutions" / f"{module}.sv"
    if not f.exists():
        return {}
    src = re.sub(r"//.*", "", f.read_text())
    head = src[src.find(f"module {module}"):]
    head = head[:head.find(");")]
    ports = {}
    for m in re.finditer(r"\b(input|output)\s+logic\s*(\[(\d+):(\d+)\])?\s*([\w\s,]+)", head):
        w = int(m.group(3)) - int(m.group(4)) + 1 if m.group(2) else 1
        for name in re.findall(r"\w+", m.group(5)):
            if name not in ("input", "output", "logic"):
                ports[name] = w
    return ports

_checked = set()

def check_widths(dut):
    module = dut._name
    if module in _checked:
        return
    for name, want in _solution_ports(module).items():
        if not hasattr(dut, name):
            continue
        h = getattr(dut, name)
        got = len(h)
        if got == want:
            continue
        rng = getattr(h, "range", None)
        hi, lo = (rng.left, rng.right) if rng is not None else (got - 1, 0)
        msg = (f"`{name}` is {got} wire{'s' if got != 1 else ''} wide, declared [{hi}:{lo}]. "
               f"This part needs {want}: [{want - 1}:0]. ")
        if lo != 0:
            msg += ("The range in a declaration numbers the port's own wires. It doesn't say which "
                    "bits of another signal feed it: the slice on the right of the `assign` does that. "
                    f"With [{hi}:{lo}], `{name}[{want - 1}]` is a wire that doesn't exist, so it reads as x.")
        elif got > want:
            msg += "The extra wires stay 0 here, but anything that connects to this port later expects exactly " + str(want) + "."
        assert False, msg
    _checked.add(module)

# ---- fix 3: record every port on every clock edge, so a failure can be drawn as a timeline
TRACE_DIR = COURSE / "sim_build" / "traces"
_trace = {"name": None, "rows": []}

def _test_name():
    for fr in inspect.stack():
        if fr.function.startswith("test_"):
            return fr.function
    return "test"

def _snapshot(dut):
    row = {}
    for h in dut:
        n = h._name
        if n.startswith("_") or not hasattr(h, "value"):
            continue
        try:
            if len(h) > 16:
                continue
            v = h.value
            row[n] = int(v) if v.is_resolvable else "x"
        except Exception:
            continue
    return row

def _record(dut, note=""):
    if _trace["name"] is None:
        return
    row = _snapshot(dut)
    row["_t"] = len(_trace["rows"])
    if note:
        row["_note"] = note
    _trace["rows"].append(row)
    TRACE_DIR.mkdir(parents=True, exist_ok=True)
    (TRACE_DIR / f"{_trace['name']}.json").write_text(json.dumps({"module": dut._name, "rows": _trace["rows"][-24:]}))


def need(dut, *names):
    """Fail with a clear message if a port the part asks for is missing."""
    missing = [n for n in names if not hasattr(dut, n)]
    assert not missing, ("Your module has no port called " + ", ".join(f"`{n}`" for n in missing)
                         + ". Check the port names in the guide, letter for letter.")
    check_widths(dut)


def read(signal, name):
    v = signal.value
    assert v.is_resolvable, (f"`{name}` is x (unknown) or z (floating): nothing in your circuit "
                             f"drives it yet. Every output needs something connected to it.")
    return int(v)


async def settle(dut, **inputs):
    """Set inputs and give the gates a moment. No clock."""
    check_widths(dut)
    for k, v in inputs.items():
        getattr(dut, k).value = v
    await Timer(1, unit="ns")


async def start_clock(dut):
    _trace["name"], _trace["rows"] = _test_name(), []
    cocotb.start_soon(Clock(dut.clk, 10, unit="ns").start())
    await FallingEdge(dut.clk)


async def tick(dut, **inputs):
    """Set inputs while the clock is low, then let one rising edge happen."""
    for k, v in inputs.items():
        getattr(dut, k).value = v
    await RisingEdge(dut.clk)
    await FallingEdge(dut.clk)
    _record(dut, ", ".join(f"{k}={v}" for k, v in inputs.items()))
