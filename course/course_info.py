"""Used by the Makefile: print one field of a step in course.json, as words.
   python3 course_info.py core uses   ->  alu registers decoder ..."""
import json
import sys
from pathlib import Path

task, field = sys.argv[1], sys.argv[2]
steps = json.loads((Path(__file__).parent / "course.json").read_text())["steps"]
step = next((s for s in steps if s["file"] == f"{task}.sv"), {})
value = step.get(field)
print(" ".join(value) if isinstance(value, list) else (value if field == "top" and value else ""))
