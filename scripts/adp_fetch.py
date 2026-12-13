"""One-time pull of 12-team PPR ADP, 2010-2025, from Fantasy Football Calculator's free API
(https://fantasyfootballcalculator.com, attribution on the Throwback Redraft page).
Past seasons never change, so this only runs when this file changes or on demand.
Writes data/adp/{year}.json: {"meta": {...}, "players": [[name, position, team, adp], ...]}, plus standard-scoring
ADP in data/adp/std/{year}.json to fill in players a thin PPR year (2012, 2022) doesn't list."""
import json, os, time, urllib.request

ROOT = os.path.join(os.path.dirname(__file__), "..", "data", "adp")
for fmt, year in [(f, y) for f in ("ppr", "standard") for y in range(2010, 2026)]:
    OUT = ROOT if fmt == "ppr" else os.path.join(ROOT, "std")
    os.makedirs(OUT, exist_ok=True)
    if os.path.exists(os.path.join(OUT, f"{year}.json")): continue   # already pulled
    url = f"https://fantasyfootballcalculator.com/api/v1/adp/{fmt}?teams=12&year={year}"
    req = urllib.request.Request(url, headers={"User-Agent": "trivialsports.com data build"})
    for attempt in range(3):
        try:
            d = json.load(urllib.request.urlopen(req, timeout=60)); break
        except Exception as e:
            print(year, "retry", e); time.sleep(5)
    else:
        raise SystemExit(f"{year}: failed")
    players = [[p["name"], p["position"], p.get("team"), p["adp"]] for p in d["players"]]
    print(year, len(players), d.get("meta"))
    with open(os.path.join(OUT, f"{year}.json"), "w") as f:
        json.dump({"meta": d.get("meta"), "players": players}, f, separators=(",", ":"))
    time.sleep(2)
