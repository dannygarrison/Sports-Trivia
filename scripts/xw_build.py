"""Builds public/data/crosswords.json (the Daily Midi) from data/crossword/drafts.json + the hand-written clues in
data/crossword/theme_clues.txt and fill_clues.txt. Puzzle n plays on START + n days."""
import json, os

ROOT = os.path.join(os.path.dirname(__file__), "..")
D = os.path.join(ROOT, "data", "crossword")
OUT = os.path.join(ROOT, "public", "data", "crosswords.json")
START = "2026-12-14"
STOP = {"THE", "AND", "FOR", "ARE", "WAS", "ITS", "ONE", "TWO", "ALL", "ANY", "NOT", "OUR", "HAS", "WHO", "THIS", "FROM", "INTO", "ONTO", "UPON", "SOME", "ONLY", "AWAY"}

def clues(name):
    out = {}
    for line in open(os.path.join(D, name)):
        if line.strip() and not line.startswith("#"):
            w, c = line.rstrip("\n").split("|", 1); out[w] = c.split(" || ")   # alternates, in order of preference
    return out

def main():
    # Preference: theme clue, football angle, the football bank's clue, then the plain fill clues
    fill, fb, bank, th = clues("fill_clues.txt"), clues("football_angle.txt"), clues("sports.txt"), clues("theme_clues.txt")
    cl = {}
    for w in set(fill) | set(fb) | set(bank) | set(th):
        seen = []
        for src in (th, fb, bank, fill):
            for c in src.get(w, []):
                if c not in seen: seen.append(c)
        cl[w] = seen
    puzzles, missing, bad = [], set(), []
    for p in json.load(open(os.path.join(D, "drafts.json"))):
        rows = p["rows"]; n = len(rows)
        white = lambda y, x: 0 <= y < n and 0 <= x < n and rows[y][x] != "#"
        across, down, num = [], [], 0
        answers = set()
        for y in range(n):   # every answer in the grid, so a clue never gives one away ("Seminoles' school" next to SEMINOLES)
            for x in range(n):
                for dy, dx in ((0, 1), (1, 0)):
                    if white(y, x) and not white(y - dy, x - dx) and white(y + dy, x + dx):
                        w, k = "", 0
                        while white(y + dy * k, x + dx * k): w += rows[y + dy * k][x + dx * k]; k += 1
                        answers.add(w)
        used = set()
        def pick(w):
            if w not in cl: missing.add(w); return None
            import re
            for c in cl[w]:
                words = set(re.findall(r"[A-Z]+", c.upper()))
                # never clue a word with itself: no clue word inside the answer (BOWL / SUGARBOWL), and the answer
                # not hidden inside a clue word (ATE / tailgate)
                if any(len(cw) >= 3 and cw not in STOP and (cw in w or w in cw) for cw in words): continue
                if c in used or any((a in words and a not in STOP) or (len(a) > 5 and a.lower() in c.lower().replace(" ", ""))
                                    for a in answers - {w}): continue
                used.add(c); return c
            bad.append((p["title"], w)); used.add(cl[w][0]); return cl[w][0]
        for y in range(n):
            for x in range(n):
                if not white(y, x): continue
                a = not white(y, x - 1) and white(y, x + 1)
                d = not white(y - 1, x) and white(y + 1, x)
                if not (a or d): continue
                num += 1
                if a:
                    w = ""
                    while white(y, x + len(w)): w += rows[y][x + len(w)]
                    across.append([num, y, x, len(w), pick(w)])
                if d:
                    w = ""
                    while white(y + len(w), x): w += rows[y + len(w)][x]
                    down.append([num, y, x, len(w), pick(w)])
        puzzles.append({"title": p["title"], "rows": rows, "across": across, "down": down})
    for t, w in bad: print(f"Needs another clue: {w} in {t}")
    if missing: raise SystemExit("No clue for: " + " ".join(sorted(missing)))
    json.dump({"start": START, "puzzles": puzzles}, open(OUT, "w"), separators=(",", ":"))
    print(len(puzzles), "puzzles,", os.path.getsize(OUT) // 1024, "KB")

if __name__ == "__main__":
    main()
