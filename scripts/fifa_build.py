"""Ultimate XI: build public/data/ultimate-xi.json from the launch ratings in data/fifa/raw/ (see fifa_fetch.py).

Output: {"editions": [15, ..., 27],
         "players": [[name, group, rollable, {edition: [overall, club]}], ...]}
group is GK / DEF / MID / FWD from the player's position in his best edition (wingers count as MID in a 4-4-2).
SoFIFA and EA share player ids, so FIFA 15-24, FC 26 and FC 27 join on id; FC 25 (no ids) joins on name + age."""
import json, os, re, unicodedata
import pandas as pd

ROOT = os.path.join(os.path.dirname(__file__), "..")
RAW = os.path.join(ROOT, "data", "fifa", "raw")
OUT = os.path.join(ROOT, "public", "data", "ultimate-xi.json")
EDITIONS = list(range(15, 28))
GROUP = {"GK": "GK", "CB": "DEF", "LB": "DEF", "RB": "DEF", "LWB": "DEF", "RWB": "DEF",
         "CDM": "MID", "CM": "MID", "CAM": "MID", "LM": "MID", "RM": "MID", "LW": "MID", "RW": "MID", "ST": "FWD", "CF": "FWD"}
ROLL_MIN = 83          # rolls only show players who peaked at 83+ (recognisable names)
KEEP_MIN = 80          # players who never reached 80 aren't needed at all
ALIAS = {"heung min son": "son heung min"}   # FC 25 name -> how the other editions write it

def norm(s):
    s = unicodedata.normalize("NFKD", str(s)).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z ]", " ", s).split()

def display(short, full):
    """'L. Messi' + 'Lionel Andrés Messi Cuccittini' -> 'Lionel Messi'."""
    m = re.match(r"^([A-Z])\. (.+)$", str(short))
    if m and isinstance(full, str):
        first = next((w for w in full.split() if w[0] == m.group(1)), None)
        if first: return f"{first} {m.group(2)}"
    # 'Sancet' + 'Oihan Sancet Tirapu' -> 'Oihan Sancet' (but 'Rodri', 'Pedri', 'Alisson' stay as they are)
    w = str(short).split()
    if len(w) == 1 and isinstance(full, str):
        fw = full.split()
        if len(fw) > 1 and w[0] in fw[1:]: return f"{fw[0]} {w[0]}"
    return str(short)

def first_pos(p): return str(p).replace(",", " ").split()[0] if isinstance(p, str) and p.strip() else None

def main():
    players = {}   # id -> {"name", "dob", "eds": {ed: [ovr, club, pos]}}
    def add(pid, ed, ovr, club, pos, name=None, dob=None, ea_name=False, full=None):
        p = players.setdefault(pid, {"name": None, "ea": False, "dob": None, "eds": {}, "full": None})
        if isinstance(full, str): p["full"] = full
        if name and (not p["name"] or ea_name or (not p["ea"])):
            if ea_name or not p["ea"]: p["name"], p["ea"] = name, p["ea"] or ea_name
        if dob and isinstance(dob, str): p["dob"] = dob[:10]
        p["eds"][ed] = [int(ovr), "" if pd.isna(club) else str(club), first_pos(pos)]

    for ed in EDITIONS:
        if ed == 25: continue
        df = pd.read_csv(os.path.join(RAW, f"{ed}.csv"))
        for r in df.itertuples():
            if ed == 27:
                nm = r.name if isinstance(r.name, str) and r.name.strip() else f"{r.first} {r.last}".strip()
                add(int(r.id), ed, r.ovr, r.club, r.pos, nm, r.dob, ea_name=True)
            else:
                add(int(r.id), ed, r.ovr, r.club, r.pos, display(r.name, r.full), r.dob, full=r.full)

    # FC 25: match on the EA display name (+ age), falling back to surname + age + nation
    by_name, by_last = {}, {}
    for pid, p in players.items():
        by_name.setdefault(" ".join(norm(p["name"])), []).append(pid)
        toks = set(norm(p["name"])) | set(norm(p["full"] or ""))
        for t in toks: by_last.setdefault(t, []).append(pid)
    born = lambda pid: int(players[pid]["dob"][:4]) if players[pid]["dob"] else None
    df = pd.read_csv(os.path.join(RAW, "25.csv"))
    miss, new_id = [], 10**9
    for r in df.itertuples():
        yob = 2024 - int(r.age)            # age at launch (Sept 2024): born that year or the one before
        ok = lambda pid: born(pid) is None or yob - 1 <= born(pid) <= yob
        key = " ".join(norm(r.name)); key = ALIAS.get(key, key)
        cands = [c for c in by_name.get(key, []) if ok(c)]
        if len(cands) != 1:
            last = norm(r.name)[-1] if norm(r.name) else ""
            # surname match, same age, and in FC 24 or FC 26 with the same nation's club pool is too loose; require the
            # surname plus a first-name initial match
            first = norm(r.name)[0] if len(norm(r.name)) > 1 else None
            cands = [c for c in (cands or by_last.get(last, [])) if ok(c) and (24 in players[c]["eds"] or 26 in players[c]["eds"])
                     and (first is None or first in norm(players[c]["full"] or players[c]["name"]))]
        if len(cands) > 1:   # two players with the same name and age (Vitinha, Danilo): the one rated closest in FC 24/26
            near = lambda c: min(abs(players[c]["eds"][e][0] - r.ovr) for e in (24, 26) if e in players[c]["eds"])
            cands = sorted(cands, key=near)[:1] if near(sorted(cands, key=near)[0]) < near(sorted(cands, key=near)[1]) else cands
        if len(cands) == 1:
            add(cands[0], 25, r.ovr, r.club, r.pos, r.name, ea_name=True)
        else:
            if r.ovr >= 80: miss.append(f"{r.name} {r.ovr} ({len(cands)})")
            new_id += 1; add(new_id, 25, r.ovr, r.club, r.pos, r.name, ea_name=True)
    print("FC 25 unmatched 80+:", ", ".join(miss) or "none")

    out = []
    for pid, p in players.items():
        best = max(p["eds"].items(), key=lambda kv: (kv[1][0], kv[0]))
        grp = GROUP.get(best[1][2])
        if not grp or not p["name"]: continue
        peak = best[1][0]
        if peak < KEEP_MIN: continue
        out.append([p["name"], grp, peak >= ROLL_MIN, {str(e): v[:2] for e, v in sorted(p["eds"].items())}, peak])
    # Same display name twice (two "Rodri"s): add the club from their best edition to the lesser one
    seen = {}
    for row in sorted(out, key=lambda r: -r[4]):
        if row[0] in seen: row[0] = f"{row[0]} ({max(row[3].items(), key=lambda kv: kv[1][0])[1][1]})"
        seen[row[0]] = 1
    out.sort(key=lambda r: -r[4])
    data = {"editions": EDITIONS, "players": [r[:4] for r in out]}
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "w") as f: json.dump(data, f, separators=(",", ":"), ensure_ascii=False)
    roll = [r for r in out if r[2]]
    print(f"{len(out)} players, {len(roll)} rollable:", {g: sum(1 for r in roll if r[1] == g) for g in ("GK", "DEF", "MID", "FWD")},
          f"{os.path.getsize(OUT) // 1024} KB")

if __name__ == "__main__":
    main()
