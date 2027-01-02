"""Build airlines.js (IATA airline code -> name) from OpenTravelData (CC BY 4.0).

Download optd_airlines.csv from
https://github.com/opentraveldata/opentraveldata/tree/master/opentraveldata
then run: python3 make_airlines.py optd_airlines.csv
"""
import csv, json, re, sys

best = {}
with open(sys.argv[1], encoding="utf-8") as f:
    for r in csv.DictReader(f, delimiter="^"):
        code, name = r["2char_code"].strip(), r["name"].strip()
        # keep current, non-cargo airlines
        if not re.fullmatch(r"[A-Z0-9]{2}", code) or not name or r["validity_to"] or r["type"] == "C":
            continue
        freq = int(r["flt_freq"] or 0)
        if code not in best or freq > best[code][0]:   # shared code: keep the busier airline
            best[code] = (freq, name[:40])
names = {c: n for c, (_, n) in sorted(best.items(), key=lambda kv: (-kv[1][0], kv[0]))}  # busiest first
with open("airlines.js", "w", encoding="utf-8") as f:
    f.write("// From OpenTravelData (CC BY 4.0), reduced to code and name\nconst AIRLINE_NAMES=")
    json.dump(names, f, ensure_ascii=False, separators=(",", ":"))
    f.write(";\n")
print(len(names), "airlines")
