"""Daily Midi crossword maker (9x9). Fills grids around two 9-letter NFL / college football theme answers.

  python3 scripts/xw_make.py            -> data/crossword/drafts.json (grids + answers, no clues yet)

Clues are written by hand in data/crossword/clues.json (one entry per puzzle, keyed by its theme), and
scripts/xw_build.py merges both into public/data/crosswords.json for the site.
Vocabulary: data/crossword/sports.txt (preferred) + data/crossword/words.txt (common English, wordfreq),
minus data/crossword/reject.txt (words we don't want in a grid)."""
import itertools, json, os, random, sys

ROOT = os.path.join(os.path.dirname(__file__), "..")
D = os.path.join(ROOT, "data", "crossword")
N = 9
# Each puzzle: title, then two 9-letter theme answers that go in rows 3 and 7
THEMES = [
    ("Class of '83", "JOHNELWAY", "DANMARINO"), ("Sideline Legends", "NICKSABAN", "BILLWALSH"),
    ("Bowl Season", "SUGARBOWL", "PEACHBOWL"), ("Sunshine State", "SEMINOLES", "HURRICANE"),
    ("Moving the Chains", "FIRSTDOWN", "THIRDDOWN"), ("Ways to Score", "TOUCHDOWN", "FIELDGOAL"),
    ("Wideouts", "JERRYRICE", "RANDYMOSS"), ("War Eagle", "CAMNEWTON", "BOJACKSON"),
    ("AFC Passers", "JOEBURROW", "JOSHALLEN"), ("Cradle of Quarterbacks", "DREWBREES", "BOBGRIESE"),
    ("Coaching Legends", "MIKEDITKA", "TOMLANDRY"), ("SEC Singular", "RAZORBACK", "VOLUNTEER"),
    ("Campus Critters", "GAMECOCKS", "TERRAPINS"), ("January to February", "WILDCARDS", "SUPERBOWL"),
    ("Special Teams", "FAIRCATCH", "SQUIBKICK"), ("Roster Building", "DRAFTPICK", "FREEAGENT"),
    ("Game Day", "TAILGATES", "HOMEFIELD"), ("College Rosters", "REDSHIRTS", "TRANSFERS"),
    ("Defense Wins", "ZONEBLITZ", "INTERCEPT"), ("Play Time", "TRICKPLAY", "PLAYCLOCK"),
    ("Position Groups", "TIGHTENDS", "FULLBACKS"), ("Field Work", "GOALPOSTS", "SIDELINES"),
    ("Horns Up", "LONGHORNS", "HORNFROGS"), ("Packers and Rams", "BARTSTARR", "JAREDGOFF"),
    ("Sides of the Ball", "OFFENSIVE", "DEFENSIVE"), ("Ball Carrier Moves", "STIFFARMS", "SPINMOVES"),
    ("Famous Venues", "ARROWHEAD", "HORSESHOE"), ("Passes, Short and Long", "SHOVEPASS", "HAILMARYS"),
    ("Flag on the Play", "TARGETING", "FACEMASKS"), ("Summer Break", "OFFSEASON", "MINICAMPS"),
]
MIN_ZIPF = {3: 2.6, 4: 2.6, 5: 2.6, 6: 2.6, 7: 2.6, 8: 2.6, 9: 2.6}

def vocab():
    sports = {}
    for line in open(os.path.join(D, "sports.txt")):
        if line.strip() and not line.startswith("#"):
            w, clue = line.strip().split("|", 1); sports.setdefault(w, clue)
    reject = set()
    if os.path.exists(os.path.join(D, "reject.txt")):
        reject = {l.strip().upper() for l in open(os.path.join(D, "reject.txt")) if l.strip() and not l.startswith("#")}
    score = {}
    for line in open(os.path.join(D, "words.txt")):
        w, z = line.split(); z = float(z)
        if z >= MIN_ZIPF.get(len(w), 9) and w not in reject: score[w] = z
    for w in sports:
        if w not in reject and 3 <= len(w) <= N: score[w] = max(score.get(w, 0), 9.5)   # football fill first
    return score, sports

PATTERNS = None

def all_patterns():
    """Every 180-degree-symmetric 9x9 block pattern with rows 3 and 7 fully open, built column by column
    (columns 6-9 mirror 4-1), that passes ok(): across runs 3+, down runs 3-7, 12-20 blocks, connected."""
    cols = []
    for m in range(1 << N):
        c = [(m >> i) & 1 for i in range(N)]
        if c[2] or c[6] or any(n < 3 or n > 7 for n in runs(c)): continue
        cols.append(c)
    pal = [c for c in cols if c == c[::-1]]
    out = []
    for c0, c1, c2, c3 in itertools.product(cols, repeat=4):
        for c4 in pal:
            C = [c0, c1, c2, c3, c4, c3[::-1], c2[::-1], c1[::-1], c0[::-1]]
            g = [[C[x][y] for x in range(N)] for y in range(N)]
            if ok(g): out.append(g)
    return out

def pattern(r):
    global PATTERNS
    if PATTERNS is None:
        cache = os.path.join(D, "patterns.json")
        if os.path.exists(cache): PATTERNS = json.load(open(cache))
        else: PATTERNS = all_patterns(); json.dump(PATTERNS, open(cache, "w"))
        # down answers that cross both theme rows are the hard ones: keep patterns with few of them
        both = lambda g: sum(1 for s in slots(g) if s[0] == "D" and s[1] <= 2 and s[1] + len(s[3]) - 1 >= 6)
        PATTERNS = [g for g in PATTERNS if both(g) <= 3]
    return [list(row) for row in r.choice(PATTERNS)]

def runs(line):
    out, n = [], 0
    for c in line + [1]:
        if c: (out.append(n) if n else None); n = 0
        else: n += 1
    return out

def ok(g):
    for i in range(N):
        if any(n < 3 for n in runs(g[i])) or any(n < 3 or n > 7 for n in runs([g[y][i] for y in range(N)])): return False
    blocks = sum(map(sum, g))
    if not 12 <= blocks <= 20: return False
    for row in g:   # no walls of black: at most 3 blocks in a row
        if "1111" in "".join(map(str, row)): return False
    # connected white cells
    cells = [(y, x) for y in range(N) for x in range(N) if not g[y][x]]
    seen, st = {cells[0]}, [cells[0]]
    while st:
        y, x = st.pop()
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            a, b = y + dy, x + dx
            if 0 <= a < N and 0 <= b < N and not g[a][b] and (a, b) not in seen: seen.add((a, b)); st.append((a, b))
    return len(seen) == len(cells)

def slots(g):
    out = []
    for y in range(N):
        x = 0
        while x < N:
            if g[y][x]: x += 1; continue
            s = x
            while x < N and not g[y][x]: x += 1
            out.append(("A", y, s, [(y, c) for c in range(s, x)]))
    for x in range(N):
        y = 0
        while y < N:
            if g[y][x]: y += 1; continue
            s = y
            while y < N and not g[y][x]: y += 1
            out.append(("D", s, x, [(c, x) for c in range(s, y)]))
    return out

class Index:
    """Per length: words, and a bitmask of word indexes for every (position, letter)."""
    def __init__(self, score):
        self.words, self.masks, self.full = {}, {}, {}
        for w in score: self.words.setdefault(len(w), []).append(w)
        for L, ws in self.words.items():
            m = [dict() for _ in range(L)]
            for i, w in enumerate(ws):
                for p, ch in enumerate(w): m[p][ch] = m[p].get(ch, 0) | (1 << i)
            self.masks[L], self.full[L] = m, (1 << len(ws)) - 1
    def mask(self, pat):
        L = len(pat); m = self.full.get(L, 0)
        for p, ch in enumerate(pat):
            if ch: m &= self.masks[L][p].get(ch, 0)
            if not m: break
        return m
    def list(self, L, m):
        ws, out = self.words[L], []
        while m:
            low = m & -m; out.append(ws[low.bit_length() - 1]); m ^= low
        return out

def fill(g, themes, score, r, index, budget=25000):
    S = slots(g)
    grid = {}
    for (d, y, x, cells) in S:
        if d == "A" and y in (2, 6) and len(cells) == N:
            for (cy, cx), ch in zip(cells, themes[0] if y == 2 else themes[1]): grid[(cy, cx)] = ch
    cross = {c: [] for s in S for c in s[3]}
    for s in S:
        for c in s[3]: cross[c].append(s)
    noise = {}
    steps = [0]
    pat = lambda s: [grid.get(c) for c in s[3]]
    def word(s): return "".join(grid[c] for c in s[3])
    used = set(themes)

    def solve():
        steps[0] += 1
        if steps[0] > budget: return False
        best, bm, bn = None, 0, None
        for s in S:
            p = pat(s)
            if all(p): continue
            m = index.mask(p)
            n = m.bit_count()
            if n == 0: return False
            if bn is None or n < bn: best, bm, bn = s, m, n
        if best is None:
            ws = [word(s) for s in S]
            return len(set(ws)) == len(ws)
        ws = index.list(len(best[3]), bm)
        for w in ws:
            if w not in noise: noise[w] = r.random()
        ws = sorted((w for w in ws if w not in used), key=lambda w: -(score.get(w, 0) + 2.5 * noise[w]))[:60]
        for w in ws:
            placed = [c for c in best[3] if c not in grid]
            for c, ch in zip(best[3], w): grid[c] = ch
            used.add(w)
            okk = all(index.mask(pat(t)) for c in placed for t in cross[c])
            if okk and solve(): return True
            used.discard(w)
            for c in placed: del grid[c]
        return False

    # theme rows must leave every crossing slot possible
    if not all(index.mask(pat(s)) for s in S): return None
    return grid if solve() else None

def main():
    score, sports = vocab()
    index = Index({w: z for w, z in score.items()} | {t: 9 for th in THEMES for t in th[1:]})
    out = []
    only = sys.argv[1:]   # optional: theme titles to (re)make
    old = {p["title"]: p for p in json.load(open(os.path.join(D, "drafts.json")))} if os.path.exists(os.path.join(D, "drafts.json")) else {}
    for n, (title, a, b) in enumerate(THEMES):
        if only and title not in only and title in old: out.append(old[title]); continue
        if not only and title in old: out.append(old[title]); continue
        r = random.Random(f"{title}-{len(only)}")
        for attempt in range(len(PATTERNS or []) or 400):
            g = pattern(r)
            grid = fill(g, (a, b) if attempt % 2 == 0 else (b, a), score, r, index)
            if grid: break
        else:
            print("FAILED", title); continue
        rows = ["".join("#" if g[y][x] else grid[(y, x)] for x in range(N)) for y in range(N)]
        words = [("".join(grid[c] for c in s[3]), s[0], s[1], s[2]) for s in slots(g)]
        nsp = sum(1 for w in words if w[0] in sports or w[0] in (a, b))
        print(f"{title}: attempt {attempt}, {len(words)} answers, {nsp} football")
        print("   " + "\n   ".join(rows))
        out.append({"title": title, "theme": [rows[2], rows[6]], "rows": rows})
    json.dump(out, open(os.path.join(D, "drafts.json"), "w"), indent=1)

if __name__ == "__main__":
    main()
