"""Rebuild site/routes.js from WhatFliesWhere's routes.csv (CC BY-NC 4.0).
Usage: python3 make_routes.py path/to/routes.csv"""
import csv, sys
rows = list(csv.DictReader(open(sys.argv[1], encoding="utf-8")))
pairs = sorted({"".join(sorted((r["from_iata"], r["to_iata"]))) for r in rows})
assert all(len(p) == 6 and p.isalnum() for p in pairs)
as_of = max(r["as_of"] for r in rows)
open("routes.js", "w").write(
    f"// Nonstop airport pairs as of {as_of}, from WhatFliesWhere, https://whatflieswhere.com/data/routes\n"
    "// License CC BY-NC 4.0, https://creativecommons.org/licenses/by-nc/4.0/ (reduced here to airport pairs only)\n"
    f'const ROUTE_PAIRS="{"".join(pairs)}";\n')
print(len(pairs), "pairs as of", as_of)
