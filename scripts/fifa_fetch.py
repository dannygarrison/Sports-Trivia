"""Ultimate XI: pull launch ratings for FIFA 15 - FC 27 from Kaggle into data/fifa/raw/{edition}.csv.
Editions already in data/fifa/raw are skipped, so a rerun only pulls what's missing. For a new edition (FC 28),
add its Kaggle dataset below. Only men rated 70+ are kept, with the columns the game needs. Matching players across editions happens in
scripts/fifa_build.py. Sources:
  FIFA 15-24  stefanoleone992/ea-sports-fc-24-complete-player-dataset (SoFIFA, one early update per edition)
  FC 25       nyagami/ea-sports-fc-25-database-ratings-and-stats (EA ratings site at launch)
  FC 26       rovnez/fc-26-fifa-26-player-data (SoFIFA, launch week)
  FC 27       mikedpad/ea-sports-fc27-player-ratings (EA ratings site at launch)"""
import subprocess, glob, os, pandas as pd

OUT = os.path.join(os.path.dirname(__file__), "..", "data", "fifa", "raw")
os.makedirs(OUT, exist_ok=True)
# Our name -> possible source column names
WANT = {"id": ["player_id", "id", "eaId", "ea_id"], "name": ["short_name", "commonName", "common_name", "Name", "name", "player_name"],
        "full": ["long_name", "full_name", "fullName"], "first": ["firstName", "first_name"], "last": ["lastName", "last_name"],
        "dob": ["dob", "birthdate", "birthDate"], "age": ["age", "Age"], "nation": ["nationality_name", "nationality", "Nation", "nation"],
        "club": ["club_name", "team", "Team", "club"], "pos": ["player_positions", "position", "Position", "positions"],
        "alt": ["alternatePositions", "alternate_positions", "Alternative positions", "alternative_positions"], "ovr": ["overall", "overallRating", "overall_rating", "OVR", "ovr"],
        "ver": ["fifa_version"], "gender": ["gender"]}

def pick(df):
    out = pd.DataFrame()
    for k, names in WANT.items():
        for n in names:
            if n in df.columns: out[k] = df[n]; break
    return out

def get(ref, key):
    d = f"/tmp/k/{key}"
    subprocess.run(["kaggle", "datasets", "download", "-q", "--unzip", "-p", d, ref], check=True)
    files = [f for f in glob.glob(d + "/**/*.csv", recursive=True) if "female" not in f.lower() and "coach" not in f.lower() and "team" not in os.path.basename(f).lower()]
    print(">>", key, [os.path.basename(f) for f in files])
    return files

def have(ed): return os.path.exists(os.path.join(OUT, f"{ed}.csv"))

def save(df, ed):
    df = df[pd.to_numeric(df["ovr"], errors="coerce") >= 70].copy()
    df.to_csv(os.path.join(OUT, f"{ed}.csv"), index=False)
    top = df.sort_values("ovr", ascending=False).head(5)
    print(f">> {ed}: {len(df)} players 70+ | top: " + "; ".join(f"{r['name']} {r['ovr']} {r.get('pos','')}" for _, r in top.iterrows()))

# FIFA 15-24
if not have(24):
  f = [x for x in get("stefanoleone992/ea-sports-fc-24-complete-player-dataset", "fc24") if os.path.basename(x) == "male_players.csv"][0]
  df = pick(pd.read_csv(f, low_memory=False))
  for v in sorted(df["ver"].dropna().unique()): save(df[df["ver"] == v].drop(columns=["ver"]), int(v))
# FC 25
if not have(25):
  f = [x for x in get("nyagami/ea-sports-fc-25-database-ratings-and-stats", "fc25") if os.path.basename(x) == "male_players.csv"][0]
  save(pick(pd.read_csv(f, low_memory=False)), 25)
# FC 26
if not have(26):
  f = get("rovnez/fc-26-fifa-26-player-data", "fc26")[0]
  save(pick(pd.read_csv(f, low_memory=False)).drop(columns=["ver"], errors="ignore"), 26)
# FC 27
fs = get("mikedpad/ea-sports-fc27-player-ratings", "fc27")
df = pd.concat([pd.read_csv(f, low_memory=False) for f in fs if "player" in os.path.basename(f).lower()] or [pd.read_csv(fs[0])])
df = pick(df)
print(">> fc27 genders", df.get("gender", pd.Series(dtype=str)).value_counts().to_dict())
if "gender" in df: df = df[df["gender"].astype(str).str.lower().str.startswith(("m", "0"))]
save(df, 27)
