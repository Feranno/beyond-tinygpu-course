"""Copy the exercises in map.json into the Keep the ALUs busy guide, so the two always match.

    python3 docs/sync_guide.py           update the guide
    python3 docs/sync_guide.py --check   only say whether they match

The guide marks each place with <!-- map:step --> ... <!-- /map -->.
"""
import html
import json
import re
import sys
from pathlib import Path

DOCS = Path(__file__).resolve().parent
GUIDE = DOCS.parent.parent / "feranno.github.io" / "build-a-gpu" / "index.html"


def line(task):
    text = re.sub(r"`([^`]+)`", r"<code>\1</code>", html.escape(task["text"].replace("the guide's", "the"), quote=False))
    text = text if text.endswith((".", "?")) else text + "."
    if "unit" in task:
        text = f"<code>{task['unit'].split('/')[-1]}.sv</code>: {text[0].lower() + text[1:]}"
    return text


def block(step):
    out = "\n<ol>\n" + "".join(f"<li>{line(t)}</li>\n" for t in step["do"]) + "</ol>\n"
    if step["problem"]:
        out += f"<p><strong>Design problem.</strong> {line(step['problem'])}</p>\n"
    return out


steps = {s["id"]: s for s in json.loads((DOCS / "map.json").read_text())["nodes"]}
old = GUIDE.read_text()
found = re.findall(r"<!-- map:(\w+) -->", old)
if sorted(found) != sorted(steps):
    sys.exit(f"The guide and the map have different steps: {sorted(set(found) ^ set(steps))}")
new = re.sub(r"(<!-- map:(\w+) -->).*?(<!-- /map -->)", lambda m: m[1] + block(steps[m[2]]) + m[3], old, flags=re.S)

if "--check" in sys.argv:
    sys.exit(0 if new == old else "The guide is out of date. Run: python3 docs/sync_guide.py")
GUIDE.write_text(new)
print("Updated." if new != old else "Already up to date.")
