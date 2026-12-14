"""Ultimate XI data pull (step 2: download and inspect)."""
import subprocess, glob, os, pandas as pd
pd.set_option("display.width", 250); pd.set_option("display.max_columns", 40)
SETS = {"fc24": "stefanoleone992/ea-sports-fc-24-complete-player-dataset", "fc25": "nyagami/ea-sports-fc-25-database-ratings-and-stats",
        "fc26": "rovnez/fc-26-fifa-26-player-data", "fc26b": "justdhia/ea-sports-fc-26-player-ratings",
        "fc27": "dahipoomjj/ea-fc-27-player-ratings-and-detailed-in-game-stats"}
for k, ref in SETS.items():
    d = f"/tmp/k/{k}"
    subprocess.run(["kaggle", "datasets", "download", "-q", "--unzip", "-p", d, ref])
    for f in sorted(glob.glob(d + "/**/*.csv", recursive=True)):
        if "female" in f or "coach" in f or "teams" in f: continue
        df = pd.read_csv(f, low_memory=False, nrows=None if os.path.getsize(f) < 2e7 else 400000)
        print(f">> {k} {os.path.basename(f)} rows={len(df)}")
        print(">>", list(df.columns)[:60])
        print(df.head(3).to_string()[:2500])
        for c in ("fifa_version", "fifa_update"):
            if c in df: print(">>", c, df[c].value_counts().sort_index().to_dict())
        nm = [c for c in df.columns if "name" in c.lower()]
        if nm: print(">> Messi rows:", df[df[nm[0]].astype(str).str.contains("Messi")].head(3).to_string()[:1500])
