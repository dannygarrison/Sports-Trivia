"""Build the NFL player table that powers the site's NFL games.

Downloads nflverse data, then writes public/data/nfl-players.json:
one row per player with every franchise he played a game for and every school he attended.

"Played for" rule, by era:
  - 2013+      : at least one snap in a game (nflverse snap counts)  -- exact
  - 2002-2012  : on the active roster for a game week, or recorded stats in a game for a team
                 whose roster he was on that season                    -- ~92%+ accurate
  - before 2002: listed on the season roster                          -- best available

Run:  python3 scripts/nfl_data.py            (downloads to .nfl-cache/, writes public/data/)
Runs weekly from .github/workflows/update-nfl-data.yml. If the new table looks broken
(too few players, or a big drop from the last one), it exits with an error and nothing is committed.
"""
import datetime, glob, json, os, sys, urllib.request
import pandas as pd

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, ".nfl-cache")
OUT_FILE = os.path.join(ROOT, "public", "data", "nfl-players.json")
BASE = "https://github.com/nflverse/nflverse-data/releases/download"
THIS_YEAR = datetime.date.today().year

def fetch(url, dest, required=True):
    try:
        urllib.request.urlretrieve(url, dest)
        return True
    except Exception as e:
        if required: sys.exit(f"Download failed: {url} ({e})")
        return False  # a season that doesn't exist yet

os.makedirs(DATA, exist_ok=True)
for f in glob.glob(f"{DATA}/*.csv"): os.remove(f)
fetch(f"{BASE}/players/players.csv", f"{DATA}/players.csv")
fetch(f"{BASE}/draft_picks/draft_picks.csv", f"{DATA}/draft_picks.csv")
for y in range(1920, THIS_YEAR + 1):
    fetch(f"{BASE}/rosters/roster_{y}.csv", f"{DATA}/roster_{y}.csv", required=y < THIS_YEAR)
for y in range(2002, THIS_YEAR + 1):
    fetch(f"{BASE}/weekly_rosters/roster_weekly_{y}.csv", f"{DATA}/rw{y}.csv", required=y < THIS_YEAR)
for y in range(2013, THIS_YEAR + 1):
    fetch(f"{BASE}/snap_counts/snap_counts_{y}.csv", f"{DATA}/sc{y}.csv", required=y < THIS_YEAR)
for y in range(2002, 2013):   # weekly stats back up the 2002-2012 rosters (see "stints" below)
    fetch(f"{BASE}/stats_player/stats_player_week_{y}.csv", f"{DATA}/sp{y}.csv")

# ---------- franchise mapping: (code, season) -> franchise ----------
# Modern franchises use the current nflverse abbreviation. Defunct teams keep their own code.
RULES = [  # (code, first_season, last_season, franchise)
    ("DEC", 1920, 1920, "CHI"), ("CHS", 1921, 1921, "CHI"), ("CHB", 1922, 1959, "CHI"), ("CHI", 1960, 2100, "CHI"),
    ("CHC", 1920, 1959, "ARI"), ("STL", 1960, 1987, "ARI"), ("PHO", 1988, 1993, "ARI"), ("ARI", 1994, 2100, "ARI"), ("ARZ", 2002, 2100, "ARI"),
    ("CLE", 1937, 1945, "LAR"), ("RAM", 1946, 1994, "LAR"), ("LA", 1950, 1981, "LAR"), ("STL", 1995, 2015, "LAR"), ("SL", 2002, 2015, "LAR"), ("LA", 2016, 2100, "LAR"),
    ("CLE", 1946, 2100, "CLE"), ("CLV", 2002, 2100, "CLE"),
    ("OAK", 1960, 2019, "LV"), ("RAI", 1982, 1994, "LV"), ("LV", 2020, 2100, "LV"), ("LVR", 2020, 2100, "LV"),
    ("CHR", 1960, 1960, "LAC"), ("SD", 1961, 2016, "LAC"), ("LAC", 2017, 2100, "LAC"),
    ("BAL", 1953, 1983, "IND"), ("IND", 1984, 2100, "IND"),
    ("BAL", 1996, 2100, "BAL"), ("BLT", 2002, 2100, "BAL"),
    ("HOU", 1960, 1996, "TEN"), ("TEN", 1997, 2100, "TEN"),
    ("HST", 2002, 2100, "HOU"), ("HOU", 2002, 2100, "HOU"),
    ("TEX", 1960, 1962, "KC"), ("KC", 1963, 2100, "KC"),
    ("COW", 1960, 1962, "DAL"), ("DAL", 1960, 2100, "DAL"),
    ("NYT", 1960, 1962, "NYJ"), ("NYJ", 1963, 2100, "NYJ"),
    ("BOS", 1960, 1970, "NE"), ("NE", 1971, 2100, "NE"),
    ("BOS", 1932, 1936, "WAS"), ("WAS", 1937, 2100, "WAS"),
    ("POR", 1930, 1933, "DET"), ("DET", 1934, 2100, "DET"),
    ("NY", 1925, 1926, "NYG"), ("NYG", 1927, 1928, "NYG"), ("NY", 1929, 1959, "NYG"), ("NYG", 1946, 1951, "NYG"), ("NYG", 1960, 2100, "NYG"),
    ("BUF", 1960, 2100, "BUF"), ("MIN", 1961, 2100, "MIN"), ("CIN", 1968, 2100, "CIN"), ("MIA", 1966, 2100, "MIA"),
    ("PIT", 1933, 2100, "PIT"), ("PHI", 1933, 2100, "PHI"), ("GB", 1921, 2100, "GB"), ("SF", 1946, 2100, "SF"),
    ("DEN", 1960, 2100, "DEN"), ("ATL", 1966, 2100, "ATL"), ("NO", 1967, 2100, "NO"), ("TB", 1976, 2100, "TB"),
    ("SEA", 1976, 2100, "SEA"), ("CAR", 1995, 2100, "CAR"), ("JAX", 1995, 2100, "JAX"),
]
_cache = {}
def franchise(code, season):
    key = (code, season)
    if key not in _cache:
        hit = [f for c, a, b, f in RULES if c == code and a <= season <= b]
        _cache[key] = hit[0] if hit else f"{code}-{season // 10 * 10}s"  # defunct / unmapped
    return _cache[key]

# ---------- load ----------
p = pd.read_csv(f"{DATA}/players.csv", low_memory=False)
cols = ["season", "team", "full_name", "gsis_id", "birth_date", "college", "position", "jersey_number"]
season = pd.concat([pd.read_csv(f, low_memory=False, usecols=lambda c: c in cols) for f in glob.glob(f"{DATA}/roster_*.csv")])
weekly = pd.concat([pd.read_csv(f, low_memory=False, usecols=lambda c: c in cols + ["status", "week"]) for f in glob.glob(f"{DATA}/rw*.csv")])
snaps = pd.concat([pd.read_csv(f, low_memory=False) for f in glob.glob(f"{DATA}/sc*.csv")])
pstats = pd.concat([pd.read_csv(f, low_memory=False, usecols=["player_id", "player_display_name", "team", "season", "week"])
                    for f in glob.glob(f"{DATA}/sp*.csv")])
draft = pd.read_csv(f"{DATA}/draft_picks.csv", low_memory=False)

# ---------- player identity ----------
# Prefer gsis_id. Records without one are matched by name + birth date to a known id, else keyed by name|birthdate.
known = pd.concat([season, weekly])[["full_name", "birth_date", "gsis_id"]].dropna().drop_duplicates(["full_name", "birth_date"])
nb2id = {(n, b): g for n, b, g in known.itertuples(index=False)}
def pid(name, bday, gid):
    if isinstance(gid, str): return gid
    return nb2id.get((name, bday)) or f"{name}|{bday}"

# ---------- stints: who played a game for which franchise, when ----------
s1 = season[season.season < 2002].copy()
w2 = weekly[(weekly.season.between(2002, 2012)) & (weekly.status == "ACT")].copy()
pfr2gsis = dict(p[["pfr_id", "gsis_id"]].dropna().itertuples(index=False))
sn = snaps[(snaps.offense_snaps.fillna(0) + snaps.defense_snaps.fillna(0) + snaps.st_snaps.fillna(0)) > 0].copy()
sn["gsis_id"] = sn.pfr_player_id.map(pfr2gsis)
# Super Bowl snap rows are sometimes filed under the wrong team (e.g. Brady under SEA in SB XLIX).
# Keep a Super Bowl row only if the player was on that team's roster that season.
wk = weekly.copy(); wk["fr"] = [franchise(t, int(y)) for t, y in zip(wk.team, wk.season)]
on_roster = set(zip(wk.gsis_id, wk.fr, wk.season))
sn_fr = [franchise(t, int(y)) for t, y in zip(sn.team, sn.season)]
sn = sn[[gt != "SB" or (g, f, y) in on_roster for gt, g, f, y in zip(sn.game_type, sn.gsis_id, sn_fr, sn.season)]]
sn = sn.rename(columns={"player": "full_name"})
sn["birth_date"] = None

# 2002-2012 weekly rosters sometimes list a player who played as reserve/inactive all year (Jeff Garcia's
# 2004 Browns season is all "RES"), so a week where he recorded stats also counts as a game played.
sp = pstats.rename(columns={"player_id": "gsis_id", "player_display_name": "full_name"})
sp = sp[sp.season.between(2002, 2012)].copy()
sp["birth_date"] = None
# Only for a team whose roster he was on that season: the stats files occasionally file a defender's
# week under the opponent.
sp = sp[[(g, franchise(t, int(y)), y) in on_roster for g, t, y in zip(sp.gsis_id, sp.team, sp.season)]]
s1["week"] = 0
stints = []
for df in (s1, w2, sn, sp):
    for name, bday, gid, team, yr, wk_ in df[["full_name", "birth_date", "gsis_id", "team", "season", "week"]].itertuples(index=False):
        stints.append((pid(name, bday, gid), franchise(team, int(yr)), int(yr), wk_))
# one row per game: a week found in both the roster and the stats counts once
st = pd.DataFrame(stints, columns=["pid", "fr", "season", "week"]).drop_duplicates().drop(columns="week")

# ---------- colleges (multi-school entries split on ';', JUCOs included) ----------
import html, re
ALIAS = {  # variant -> canonical (sources spell schools differently)
    "Miami": "Miami (FL)", "Miami (Fla.)": "Miami (FL)", "Miami (Ohio)": "Miami (OH)", "Miami, O.": "Miami (OH)",
    "Louisiana State": "LSU", "N.C. State": "NC State", "North Carolina State": "NC State", "North Carolina St.": "NC State",
    "Boston Col.": "Boston College", "Southern California": "USC", "Central Florida": "UCF", "Texas Christian": "TCU",
    "University of South Florida": "South Florida", "Southern Mississippi": "Southern Miss", "Brigham Young": "BYU",
    "Southern Methodist": "SMU", "Louisiana-Lafayette": "Louisiana", "La-Monroe": "Louisiana-Monroe",
    "Ala-Birmingham": "UAB", "Alabama-Birmingham": "UAB", "Tennessee-Chattanooga": "Chattanooga",
    "S.F. Austin": "Stephen F. Austin", "Stephen F. Austin State": "Stephen F. Austin", "UMass Amherst": "UMass",
    "Massachusetts": "UMass", "West Texas State": "West Texas A&M", "Texas A&M University-Kingsville": "Texas A&M-Kingsville",
    "Middle Tenn. St.": "Middle Tennessee", "Middle Tennessee State": "Middle Tennessee", "Penn": "Pennsylvania",
    "Texas State-San Marcos": "Texas State", "Towson State": "Towson", "North Carolina-Charlotte": "Charlotte",
    "Ark-Pine Bluff": "Arkansas-Pine Bluff", "University of Arkansas at Pine Bluff": "Arkansas-Pine Bluff",
    "Pittsburg State (KS)": "Pittsburg State", "Cal Poly (San Luis Obispo)": "Cal Poly", "Cal Poly-San Luis Obispo": "Cal Poly",
    "SE Missouri St.": "Southeast Missouri State", "Grand Valley": "Grand Valley State", "Winston Salem State University": "Winston-Salem State",
    "Winston-Salem St.": "Winston-Salem State", "Carson Newman": "Carson-Newman", "Bowling Green State": "Bowling Green",
    "California-Davis": "UC Davis", "Nevada-Las Vegas": "UNLV", "Miss. Valley St.": "Mississippi Valley State",
    "Mississippi Valley State University": "Mississippi Valley State",
    "Fort Valley State College": "Fort Valley State", "Bethune-Cookman College": "Bethune-Cookman",
    "Central State University, Oh": "Central State (OH)", "NW Missouri State University": "Northwest Missouri State",
    "Southeast Missouri": "Southeast Missouri State", "California State-Fullerton": "Cal State-Fullerton",
    "Northeastern University, Mass": "Northeastern", "Indiana, Pa.": "Indiana (PA)", "Regina, Can.": "Regina",
    "Monmouth, N.J.": "Monmouth", "Northwestern State-Louisiana": "Northwestern State (LA)",
}
def ckey(c):  # loose key so "Penn St." and "Penn State" match
    c = c.lower().replace("&", "and")
    c = re.sub(r"\bst\.?(?=\s|$)", "state", c)
    c = re.sub(r"\b(university of|university|univ\.?)\b", "", c)
    return " ".join(re.sub(r"[^a-z0-9() ]", " ", c).split())
def split(v):
    if str(v) == "nan": return []
    out = []
    for c in html.unescape(str(v)).split(";"):
        c = c.strip()
        if c: out.append(ALIAS.get(c, c))
    return out
col, spellings = {}, {}
def add(k, v):
    for c in split(v):
        spellings.setdefault(ckey(c), {}).setdefault(c, 0)
        spellings[ckey(c)][c] += 1
        lst = col.setdefault(k, [])
        if ckey(c) not in [ckey(x) for x in lst]: lst.append(c)
for g, c in p[["gsis_id", "college_name"]].itertuples(index=False):
    if isinstance(g, str): add(g, c)
for df in (season, weekly):
    for name, bday, gid, c in df[["full_name", "birth_date", "gsis_id", "college"]].dropna(subset=["college"]).itertuples(index=False):
        add(pid(name, bday, gid), c)
for g, c in draft[["gsis_id", "college"]].dropna().itertuples(index=False):
    add(g, c)
# one display spelling per school: alias target if any, else the spelling with a full "State", else most common
canon_targets = set(ALIAS.values())
def best(key):
    opts = spellings[key]
    tgt = [s for s in opts if s in canon_targets]
    if tgt: return tgt[0]
    return max(opts, key=lambda s: (" St." not in s and not s.endswith(" St"), "University" not in s, opts[s]))
col = {k: [best(ckey(c)) for c in v] for k, v in col.items()}

# ---------- names / bio ----------
bio = {}
for name, bday, gid, pos in pd.concat([season, weekly])[["full_name", "birth_date", "gsis_id", "position"]].itertuples(index=False):
    bio[pid(name, bday, gid)] = (name, bday, pos)
for g, n, b, pos in p[["gsis_id", "display_name", "birth_date", "position"]].itertuples(index=False):
    if isinstance(g, str): bio[g] = (n, b, pos)

# ---------- older colleges from Wikidata (CC0) ----------
# nflverse has almost no colleges before ~1985 (Joe Namath has none). Wikidata lists where most
# players went to school, so we fill gaps from it, matching on name + birth date. Wikidata school
# names ("University of Alabama") are translated to ours ("Alabama") by learning from players who
# appear in both sources. nflverse always wins where it has a college. If Wikidata can't be reached,
# the last good copy in data/wikidata-colleges.csv is used.
import csv, unicodedata, urllib.parse
from collections import Counter, defaultdict
WD_CACHE = os.path.join(ROOT, "data", "wikidata-colleges.csv")
WD_QUERY = """SELECT ?name ?dob ?school WHERE {
  ?p wdt:P106 wd:Q19204627; wdt:P569 ?dob; wdt:P69 ?s.
  ?p rdfs:label ?name. FILTER(LANG(?name) = "en")
  ?s rdfs:label ?school. FILTER(LANG(?school) = "en")
}"""
def wd_fetch():
    req = urllib.request.Request("https://query.wikidata.org/sparql",
        data=urllib.parse.urlencode({"query": WD_QUERY, "format": "json"}).encode(),
        headers={"User-Agent": "TrivialSportsDataBot/1.0 (https://trivialsports.com)", "Accept": "application/sparql-results+json"})
    rows = json.load(urllib.request.urlopen(req, timeout=120))["results"]["bindings"]
    out = sorted({(r["name"]["value"], r["dob"]["value"][:10], r["school"]["value"]) for r in rows})
    if len(out) < 20000: raise ValueError(f"only {len(out)} rows")
    os.makedirs(os.path.dirname(WD_CACHE), exist_ok=True)
    with open(WD_CACHE, "w", newline="") as f:
        w = csv.writer(f); w.writerow(["name", "birth_date", "school"]); w.writerows(out)
    return out
try:
    wd_rows = wd_fetch(); print(f"Wikidata: {len(wd_rows)} player-school rows")
except Exception as e:
    print(f"Wikidata unavailable ({e}); using cached copy")
    wd_rows = [tuple(r) for r in list(csv.reader(open(WD_CACHE)))[1:]] if os.path.exists(WD_CACHE) else []

WD_ALIAS = {"United States Naval Academy": "Navy", "United States Military Academy": "Army",
            "United States Air Force Academy": "Air Force", "United States Coast Guard Academy": "Coast Guard"}
NOT_COLLEGE = re.compile(r"school$|secondary|high school|\bacademy\b|prep|preparatory|\bschool of law\b|law school|business school|seminary", re.I)
def nkey(name):
    n = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode().lower()
    n = re.sub(r"\b(jr|sr|ii|iii|iv)\b", "", n)
    return " ".join(re.sub(r"[^a-z ]", " ", n).split())
wd = defaultdict(list)
for name, dob, school in wd_rows:
    school = WD_ALIAS.get(school, school)
    if not NOT_COLLEGE.search(school):
        wd[(nkey(name), dob)].append(school)

# learn Wikidata label -> our college name from players with both
co = defaultdict(Counter)
for k, (name, bday, _) in bio.items():
    if k in col and isinstance(bday, str):
        for s_ in wd.get((nkey(name), bday), []):
            for c in col[k]: co[s_][c] += 1
learned = {}
for s_, cnt in co.items():
    c, n = cnt.most_common(1)[0]
    if n >= 3 and n >= 0.5 * sum(cnt.values()): learned[s_] = c
def clean(label):
    x = re.sub(r"^The ", "", label)
    x = re.sub(r"^University of (.+)$", r"\1", x)
    x = re.sub(r"^(.+) University$", r"\1", x)
    return best(ckey(x)) if ckey(x) in spellings else x

filled = 0
for k, (name, bday, _) in bio.items():
    if k in col or not isinstance(bday, str): continue
    schools = wd.get((nkey(name), bday))
    if not schools: continue
    names = []
    for s_ in schools:
        c = learned.get(s_) or clean(s_)
        if c not in names: names.append(c)
    col[k] = names; filled += 1
print(f"Wikidata: learned {len(learned)} school names; filled colleges for {filled} players")

# ---------- jersey numbers ----------
# Numbers a player wore for a franchise in seasons he played a game for it. Season rosters before 2002,
# weekly rosters after (so midseason trades and number changes are caught). nflverse uses 0 for "unknown"
# in older data; the NFL only allowed #0 from 2023, so a 0 before then is treated as missing.
played = set(zip(st.pid, st.fr, st.season))
nums = defaultdict(lambda: [9999, 0])
for df in (season[season.season < 2002], weekly[weekly.season >= 2002]):
    sub = df.dropna(subset=["jersey_number"])
    for name, bday, gid, team, yr, num in sub[["full_name", "birth_date", "gsis_id", "team", "season", "jersey_number"]].itertuples(index=False):
        try: yr, num = int(yr), int(float(num))
        except (TypeError, ValueError): continue  # odd entries like "59A"
        if num < 0 or num > 99 or (num == 0 and yr < 2023): continue
        k, fr = pid(name, bday, gid), franchise(team, yr)
        if (k, fr, yr) not in played: continue
        span = nums[(k, fr, num)]; span[0] = min(span[0], yr); span[1] = max(span[1], yr)
numbers = defaultdict(list)
for (k, fr, num), (a, b) in nums.items(): numbers[k].append((fr, num, a, b))
print(f"Jersey numbers for {len(numbers)} players")

# ---------- assemble ----------
out = []
# games per franchise: one row per game since 2002 (snaps / active weeks); before 2002 only season
# rosters exist, so each season there counts as 14 games (an estimate)
st["modern"] = st.season >= 2002
def season_runs(g):
    """Spells with each franchise. A player who left for another team and came back gets two entries;
    a missed season with no other team in between (injury, e.g. Brady in 2008) doesn't split it."""
    runs = []
    for fr, yrs in g.groupby("fr").season:
        yrs = sorted(set(int(y) for y in yrs)); a = prev = yrs[0]
        elsewhere = set(int(y) for f, y in zip(g.fr, g.season) if f != fr)
        for y in yrs[1:]:
            if any(prev < z < y for z in elsewhere):
                runs.append((fr, a, prev)); a = y
            prev = y
        runs.append((fr, a, prev))
    return sorted(runs, key=lambda r: (r[1], r[2]))

for k, grp in st.groupby("pid"):
    runs = season_runs(grp)
    grp = grp.groupby("fr").agg(min=("season", "min"), max=("season", "max"),
                                g_new=("modern", "sum"), s_old=("season", lambda x: x[x < 2002].nunique())).sort_values("min")
    name, bday, pos = bio.get(k, (k.split("|")[0], None, None))
    out.append({
        "id": k, "name": name, "pos": pos if isinstance(pos, str) else None,
        "born": bday if isinstance(bday, str) else None,
        "first": int(grp["min"].min()), "last": int(grp["max"].max()),
        "teams": [{"t": t, "from": int(r["min"]), "to": int(r["max"]), "games": int(r["g_new"] + 14 * r["s_old"])} for t, r in grp.iterrows()],
        "runs": runs,
        "colleges": col.get(k, []),
        "numbers": sorted(numbers.get(k, []), key=lambda x: (x[2], x[0])),
    })
# Hall of Famers both sources miss (no college on file, or only a grad school). Fills an empty list only.
HOF_COLLEGES = {"Charlie Joiner": "Grambling State", "Dave Casper": "Notre Dame", "Harry Carson": "South Carolina State",
                "Jack Lambert": "Kent State", "Mel Blount": "Southern", "Mike Haynes": "Arizona State",
                "Ozzie Newsome": "Alabama", "Ted Hendricks": "Miami (FL)", "Tony Dorsett": "Pittsburgh",
                "Ken Riley": "Florida A&M"}   # Wikidata matched an artist of the same name
# Schools the NFL data leaves out for players who transferred (it lists only the last school).
EXTRA_SCHOOLS = {"Gardner Minshew": ["East Carolina", "Northwest Mississippi CC", "Troy"]}
for o in out:
    for c in EXTRA_SCHOOLS.get(o["name"], []):
        if c not in o["colleges"]: o["colleges"].append(c)
for o in out:
    fix = HOF_COLLEGES.get(o["name"])
    if fix and o["last"] >= 1980 and not [c for c in o["colleges"] if "School of" not in c]:
        o["colleges"] = [fix]
# ---------- write the site file ----------
TEAMS = ["ARI","ATL","BAL","BUF","CAR","CHI","CIN","CLE","DAL","DEN","DET","GB","HOU","IND","JAX","KC",
         "LAC","LAR","LV","MIA","MIN","NE","NO","NYG","NYJ","PHI","PIT","SEA","SF","TB","TEN","WAS"]
rows, row_ids = [], []
for o in sorted(out, key=lambda o: (o["name"], o["first"])):
    st = [[TEAMS.index(t["t"]), t["from"], t["to"], t["games"]] for t in o["teams"] if t["t"] in TEAMS]
    if not st: continue  # only played for teams that no longer exist
    nb = [[TEAMS.index(fr), n, a, b] for fr, n, a, b in o["numbers"] if fr in TEAMS]
    rows.append([o["name"], o["pos"] or "", o["first"], o["last"], st, o["colleges"], nb])
    row_ids.append(o["id"])

# sanity checks: never publish a broken table
if len(rows) < 25000: sys.exit(f"Only {len(rows)} players built; refusing to publish.")
if os.path.exists(OUT_FILE):
    try: prev = len(json.load(open(OUT_FILE))["players"])
    except Exception: prev = 0
    if len(rows) < prev * 0.98: sys.exit(f"Player count fell from {prev} to {len(rows)}; refusing to publish.")

latest = max(o["last"] for o in out)
os.makedirs(os.path.dirname(OUT_FILE), exist_ok=True)
with open(OUT_FILE, "w") as f:
    # One player per line so each week's commit shows exactly who changed.
    f.write('{"source":"nflverse","through_season":%d,"teams":%s,\n"fields":["name","pos","first","last","stints[team,from,to,games]","colleges","numbers[team,number,from,to]"],\n"players":[\n'
            % (latest, json.dumps(TEAMS)))
    f.write(",\n".join(json.dumps(r, separators=(",", ":"), ensure_ascii=False) for r in rows))
    f.write("\n]}\n")
print(f"{len(rows)} players written to {OUT_FILE}")

# ---------- game lists (generated JS modules the games import; rebuilt every week) ----------
# NFL Chain: every player (PLAYERS) and active players for hard mode (ACTIVE_PLAYERS).
# NFL Alma Maters: relevant current and retired players (rules below) who have a college.
# Same-name players are merged (generous: either one's teams/schools count). College names use the
# spellings these games already understand (scripts/college_display_names.json).
FULL = {"ARI": "Arizona Cardinals", "ATL": "Atlanta Falcons", "BAL": "Baltimore Ravens", "BUF": "Buffalo Bills",
        "CAR": "Carolina Panthers", "CHI": "Chicago Bears", "CIN": "Cincinnati Bengals", "CLE": "Cleveland Browns",
        "DAL": "Dallas Cowboys", "DEN": "Denver Broncos", "DET": "Detroit Lions", "GB": "Green Bay Packers",
        "HOU": "Houston Texans", "IND": "Indianapolis Colts", "JAX": "Jacksonville Jaguars", "KC": "Kansas City Chiefs",
        "LAC": "Los Angeles Chargers", "LAR": "Los Angeles Rams", "LV": "Las Vegas Raiders", "MIA": "Miami Dolphins",
        "MIN": "Minnesota Vikings", "NE": "New England Patriots", "NO": "New Orleans Saints", "NYG": "New York Giants",
        "NYJ": "New York Jets", "PHI": "Philadelphia Eagles", "PIT": "Pittsburgh Steelers", "SF": "San Francisco 49ers",
        "SEA": "Seattle Seahawks", "TB": "Tampa Bay Buccaneers", "TEN": "Tennessee Titans", "WAS": "Washington Commanders"}
POS = {"SAF": "S", "FS": "S", "SS": "S", "OLB": "LB", "ILB": "LB", "MLB": "LB", "NT": "DT", "OT": "OL", "G": "OL",
       "C": "OL", "T": "OL", "OG": "OL", "HB": "RB", "DB": "CB"}
CN = json.load(open(os.path.join(ROOT, "scripts", "college_display_names.json")))

# Same school, different spelling ("Kutztown" / "Kutztown (PA)", "Long Beach St." / "Long Beach State"):
# keep the first spelling. Grad schools and residential colleges from Wikidata are dropped or folded in.
SCHOOL_FIX = {"Pierson College": "Yale", "Yale College": "Yale", "Central Missouri State": "Central Missouri",
              "Missouri Western State": "Missouri Western", "NW Oklahoma St.": "Northwestern Oklahoma State",
              "Mesa State College": "Colorado Mesa", "Mount Union College": "Mount Union",
              # NFL data says "Valley Forge Christian College"; these players went to the military junior college
              "Valley Forge Christian College": "Valley Forge Military College",
              "Valley Forge Military Academy and College": "Valley Forge Military College",
              "Northwest Mississippi Community College": "Northwest Mississippi CC"}
NOT_SCHOOL = re.compile(r"law|school of business|business school|alliant international|globe institute", re.I)
def _school_key(c):
    k = re.sub(r"\(.*?\)|,.*$", "", c.lower()).replace(" st.", " state").replace(" col.", " college")
    k = re.sub(r"\b(the|college|university|univ|of|jc|cc|junior|community|coll)\b", "", k)
    return re.sub(r"[^a-z]", "", k)

def add_schools(have, schools):
    keys = {_school_key(c) for c in have}
    for c in schools:
        c = CN.get(c, c); c = SCHOOL_FIX.get(c, c)
        if NOT_SCHOOL.search(c) or _school_key(c) in keys: continue
        have.append(c); keys.add(_school_key(c))

def merged(rs, by_id=False):
    """One entry per name (same-name players pooled), or one per player when by_id is set."""
    by = {}
    for n, r in enumerate(rs):
        e = by.setdefault(n if by_id else r[0], {"name": r[0], "teams": [], "colleges": [], "pos": r[1], "games": 0})
        for s_ in r[4]:
            t = FULL[TEAMS[s_[0]]]
            if t not in e["teams"]: e["teams"].append(t)
        e.setdefault("stints", []).extend(r[4])
        add_schools(e["colleges"], r[5])
        e["games"] = max(e["games"], sum(s_[3] for s_ in r[4]))
    return list(by.values())

def js_module(path, var, items, keys):
    body = ",\n".join(json.dumps({k: i[k] for k in keys}, ensure_ascii=False, separators=(",", ":")) for i in items)
    with open(os.path.join(ROOT, path), "w") as f:
        f.write(f"// Generated every week by scripts/nfl_data.py from nflverse data. Don't edit by hand.\nexport const {var} = [\n{body}\n]\n")

# ---------- who counts as "relevant" for Alma Maters ----------
# Uses Pro Football Reference honours in draft_picks.csv (drafts since 1980), matched by player ID,
# or by name and rookie year when the ID is missing. Rules:
#   offensive linemen: 1st-round picks drafted after 2010 with 3+ Pro Bowls, nobody else
#   only small schools (outside the power conferences): Hall of Fame, 2+ All-Pros, or 4+ Pro Bowls (+ stats for skill players)
#   drafted (or, if undrafted, debuted) before 2000: Hall of Fame only (defenders: Hall of Fame + 6 Pro Bowls)
#   retired offensive linemen: Hall of Fame only
#   retired defenders: Hall of Fame, 2+ first-team All-Pros, or 6+ Pro Bowls
#   anyone else: Hall of Fame; current All-Pros; kickers/punters only via All-Pro
#   anyone except kickers/punters: 2+ Pro Bowls (current players: 1; retired with 1 need 3/4 of the stats below)
#   current:  started 3+ seasons (4+ for offensive linemen), or a 1st-round pick in the last 3 drafts
#   current, otherwise: QB 10,000+ passing yards; RB/FB 5,000+ scrimmage; WR 4,000+ / TE 3,000+ receiving
#   retired:  QB 12,000+ passing yards; RB/FB 6,000+ scrimmage yards; WR 6,000+ / TE 4,000+ receiving yards
#             (undrafted, so nothing on file: the UNDRAFTED_STARS list)
# Careers that ended before 1990 are left out.
def _nk(s): return re.sub(r"[^a-z]", "", re.sub(r" (jr|sr|ii|iii|iv)\.?$", "", str(s).lower()))
_by_id = {o["id"]: o for o in out}
_by_name = defaultdict(list)
for o in out: _by_name[_nk(o["name"])].append(o)
HONORS = {}
for r in draft.itertuples(index=False):
    o = _by_id.get(r.gsis_id) if isinstance(r.gsis_id, str) else None
    if o is None:
        c = [x for x in _by_name.get(_nk(r.pfr_player_name), []) if r.season <= x["first"] <= r.season + 3]
        o = c[0] if len(c) == 1 else None
    if o is None: continue
    num = lambda v: int(v) if pd.notna(v) else 0
    HONORS[o["id"]] = {"hof": bool(r.hof) if pd.notna(r.hof) else False, "ap": num(r.allpro), "pb": num(r.probowls),
                       "st": num(r.seasons_started), "rd": num(r.round), "yr": int(r.season),
                       "pass": num(r.pass_yards), "rush": num(r.rush_yards), "rec": num(r.rec_yards)}
SKILL, OLINE, KICK = {"RB", "HB", "WR", "TE", "FB"}, {"OT", "T", "G", "OG", "C", "OL"}, {"K", "P", "LS"}
DEF = {"DE", "DT", "NT", "DL", "LB", "OLB", "ILB", "MLB", "CB", "DB", "S", "SS", "FS", "SAF"}

# Hall of Famers the honours data can't see: drafted before 1980 (but still playing in 1980+)
# or never drafted. Matched by name; with namesakes, the one with the most games wins.
EXTRA_HOF = {"Joe Montana", "Walter Payton", "Dan Fouts", "Steve Largent", "Earl Campbell", "Tony Dorsett",
             "John Riggins", "Franco Harris", "Terry Bradshaw", "Lynn Swann", "John Stallworth", "Ozzie Newsome",
             "Kellen Winslow", "James Lofton", "Charlie Joiner", "Randy White", "Jack Lambert", "Jack Ham",
             "Mel Blount", "Mike Haynes", "Ted Hendricks", "Dave Casper", "Ken Stabler", "Joe Greene",
             "Lee Roy Selmon", "Jack Youngblood", "Fred Dean", "Harry Carson",
             "Randy Gradishar",
             "Cliff Branch", "Drew Pearson", "Ken Riley", 
             "Warren Moon", "Kurt Warner"}
_best = {}
for o in out:
    if o["name"] in EXTRA_HOF and o["last"] >= 1980:
        g = sum(t["games"] for t in o["teams"])
        if g > _best.get(o["name"], (0, None))[0]: _best[o["name"]] = (g, o["id"])
EXTRA_HOF_IDS = {i for _, i in _best.values()}

# Retired undrafted players worth asking about (drafted players are judged by honours and stats instead).
UNDRAFTED_STARS = {"Tony Romo", "Antonio Gates", "Wes Welker", "Adam Thielen", "Danny Amendola", "Cole Beasley",
                   "Miles Austin", "LeGarrette Blount", "Arian Foster", "Victor Cruz", "Doug Baldwin", "James Harrison", "Malcolm Butler",
                   "Austin Ekeler"}

# Power-conference schools (2026 SEC, Big Ten, Big 12, ACC) plus Notre Dame and the two Pac-12 holdovers.
# A player from anywhere else has to be a real star to make Alma Maters.
MAJOR = {"Alabama", "Arkansas", "Auburn", "Florida", "Georgia", "Kentucky", "LSU", "Ole Miss", "Mississippi State",
         "Missouri", "Oklahoma", "South Carolina", "Tennessee", "Texas", "Texas A&M", "Vanderbilt",
         "Illinois", "Indiana", "Iowa", "Maryland", "Michigan", "Michigan State", "Minnesota", "Nebraska",
         "Northwestern", "Ohio State", "Oregon", "Penn State", "Purdue", "Rutgers", "UCLA", "USC", "Washington", "Wisconsin",
         "Arizona", "Arizona State", "Baylor", "BYU", "Cincinnati", "Colorado", "Houston", "Iowa State", "Kansas",
         "Kansas State", "Oklahoma State", "TCU", "Texas Tech", "UCF", "Utah", "West Virginia",
         "Boston College", "California", "Clemson", "Duke", "Florida State", "Georgia Tech", "Louisville", "Miami (FL)",
         "North Carolina", "NC State", "Pittsburgh", "SMU", "Stanford", "Syracuse", "Virginia", "Virginia Tech", "Wake Forest",
         "Notre Dame", "Oregon State", "Washington State"}

def small_school_only(o):
    return not any(SCHOOL_FIX.get(CN.get(c, c), CN.get(c, c)) in MAJOR for c in o["colleges"])

def big_name(h, p):
    """Enough of a name that a small-school background is fair game: honours, a 1st-round pick, or big career numbers."""
    if not h: return False
    if h["hof"] or h["pb"] >= 1 or h["ap"] >= 1 or h["rd"] == 1: return True
    if p == "QB": return h["pass"] >= 12000
    if p in {"RB", "HB", "FB"}: return h["rush"] + h["rec"] >= 6000
    if p == "WR": return h["rec"] >= 6000
    if p == "TE": return h["rec"] >= 4000
    return False

def small_school_star(h, p):
    """Small-school players have to be real stars: Hall of Fame, 2+ first-team All-Pros, or 4+ Pro Bowls
    (and for QB/RB/WR/TE/FB, the full career-stats bar too, so return men and fullbacks don't sneak in)."""
    if not h: return False
    if h["hof"] or h["ap"] >= 2: return True
    if h["pb"] < 4: return False
    if p == "QB": return h["pass"] >= 12000
    if p in {"RB", "HB", "FB"}: return h["rush"] + h["rec"] >= 6000
    if p == "WR": return h["rec"] >= 6000
    if p == "TE": return h["rec"] >= 4000
    return True

def relevant(o):
    h, cur, p = HONORS.get(o["id"]), o["last"] >= latest, o["pos"] or ""
    if not o["colleges"] or o["last"] < 1990: return False   # careers that ended before 1990 are out
    if p in OLINE:   # offensive linemen: a very select list
        return bool(h and h["rd"] == 1 and h["yr"] > 2010 and h["pb"] >= 3)
    if o["id"] in EXTRA_HOF_IDS: return True
    if small_school_only(o) and o["name"] not in UNDRAFTED_STARS and not small_school_star(h, p): return False
    if (h["yr"] if h else o["first"]) < 2000:   # pre-2000 draft: Hall of Famers only (defenders also need 6+ Pro Bowls)
        return bool(h and h["hof"] and (p not in DEF or h["pb"] >= 6))
    if h and not cur and p in OLINE: return h["hof"]
    if h and not cur and p in DEF: return h["hof"] or h["ap"] >= 2 or h["pb"] >= 6
    if h:
        if h["hof"]: return True
        if p in KICK: return h["ap"] >= 1
        if cur and h["ap"] >= 1: return True   # retired All-Pros (often return men) need stats like everyone else
        if h["pb"] >= 2 or (h["pb"] >= 1 and cur): return True   # retired one-time Pro Bowlers need production below
        if cur and h["st"] >= (4 if p in OLINE else 3): return True
        if cur and h["rd"] == 1 and h["yr"] >= latest - 2: return True
    if cur:   # current players without honours or 3+ seasons as a starter: real production, not games played
        if not h: return o["name"] in UNDRAFTED_STARS
        if p == "QB": return h["pass"] >= 10000
        if p in {"RB", "HB", "FB"}: return h["rush"] + h["rec"] >= 5000
        if p == "WR": return h["rec"] >= 4000
        if p == "TE": return h["rec"] >= 3000
        return False
    # Retired with 0-1 Pro Bowls: needs real production, not just a long career as a backup.
    # One Pro Bowl lowers the bar by a quarter (drops fullbacks, return men and one-year wonders).
    if h:
        k = 0.75 if h["pb"] >= 1 else 1
        if p == "QB": return h["pass"] >= 12000 * k
        if p in {"RB", "HB", "FB"}: return h["rush"] + h["rec"] >= 6000 * k
        if p == "WR": return h["rec"] >= 6000 * k
        if p == "TE": return h["rec"] >= 4000 * k
        return False
    # Undrafted (no honours or stats on file): a hand-picked list.
    return o["name"] in UNDRAFTED_STARS

everyone = merged(rows)
active = merged([r for r in rows if r[3] >= latest])
# Team names as they were at the time, for showing a player's teams with years.
ERAS = {"LV": [(0, "Oakland Raiders"), (1982, "Los Angeles Raiders"), (1995, "Oakland Raiders"), (2020, "Las Vegas Raiders")],
        "LAR": [(0, "Los Angeles Rams"), (1995, "St. Louis Rams"), (2016, "Los Angeles Rams")],
        "LAC": [(0, "San Diego Chargers"), (2017, "Los Angeles Chargers")],
        "TEN": [(0, "Houston Oilers"), (1997, "Tennessee Oilers"), (1999, "Tennessee Titans")],
        "IND": [(0, "Baltimore Colts"), (1984, "Indianapolis Colts")],
        "ARI": [(0, "St. Louis Cardinals"), (1988, "Phoenix Cardinals"), (1994, "Arizona Cardinals")],
        "WAS": [(0, "Washington Redskins"), (2020, "Washington Football Team"), (2022, "Washington Commanders")],
        "NE": [(0, "Boston Patriots"), (1971, "New England Patriots")]}

def years(a, b):
    if a == b: return str(a)
    return f"{a}\u2013{str(b)[2:] if a // 100 == b // 100 else b}"

def teams_with_years(runs):
    """[(franchise, from, to), ...] -> ["Minnesota Vikings (2007–16)", ...], split where a franchise moved or was renamed."""
    parts = []
    for code, a, b in runs:
        if code not in FULL: continue
        eras = ERAS.get(code, [(0, FULL[code])])
        for i, (start, name) in enumerate(eras):
            end = eras[i + 1][0] - 1 if i + 1 < len(eras) else 9999
            lo, hi = max(a, start), min(b, end)
            if lo <= hi: parts.append((lo, hi, name))
    parts.sort()
    return [f"{n} ({years(a, b)})" for a, b, n in parts]

# NFL Alma Maters only asks about relevant players, current or retired (see relevant() above).
# One entry per player, so a namesake's schools never leak in (the Bears' Adrian Peterson
# from Georgia Southern; Steve Smith of Utah vs Steve Smith of USC).
alma_ok = {o["id"] for o in out if relevant(o)}
RUNS = {o["id"]: o["runs"] for o in out}
alma_ids = [i for i in row_ids if i in alma_ok]
alma = [dict(e, position=POS.get(e["pos"], e["pos"]), teams=teams_with_years(RUNS[i]))
        for e, i in zip(merged([r for r, i in zip(rows, row_ids) if i in alma_ok], by_id=True), alma_ids) if e["colleges"]]
js_module("nflChainPlayers.js", "PLAYERS", everyone, ["name", "teams", "colleges"])
js_module("activeNflPlayers.js", "ACTIVE_PLAYERS", active, ["name", "teams", "colleges"])
js_module("almaMatersPlayers.js", "PLAYERS", alma, ["name", "colleges", "position", "teams"])
print(f"Game lists: chain {len(everyone)}, active {len(active)}, alma maters {len(alma)}")
