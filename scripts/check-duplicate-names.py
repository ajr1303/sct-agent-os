#!/usr/bin/env python3
"""Fail if a Python file defines the same top-level function or class twice.

Python lets a second `def` quietly replace the first. In the connectors service that once
broke reading mail for every agent: a new helper was given the name of an existing one, and
every caller of the old one started failing. This check catches that before it ships.
"""
import ast
import collections
import glob
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
bad = []
for path in sorted(glob.glob(os.path.join(ROOT, "connectors", "*.py")) + glob.glob(os.path.join(ROOT, "voice", "*.py"))
                   + glob.glob(os.path.join(ROOT, "renderer", "*.py"))):
    tree = ast.parse(open(path, encoding="utf-8").read())
    seen = collections.defaultdict(list)
    for node in tree.body:
        if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)):
            seen[node.name].append(node.lineno)
    for name, lines in seen.items():
        if len(lines) > 1:
            bad.append("%s: %s is defined %d times (lines %s)" % (os.path.relpath(path, ROOT), name, len(lines), ", ".join(map(str, lines))))
if bad:
    print("\n".join(bad))
    sys.exit(1)
print("no name is defined twice")
