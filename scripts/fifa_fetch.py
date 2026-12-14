"""Ultimate XI data pull (step 3: inspect)."""
import subprocess, glob, os, pandas as pd
pd.set_option("display.width", 250); pd.set_option("display.max_columns", 20)
def run(*a): print(">> $ kaggle", " ".join(a), flush=True); subprocess.run(["kaggle", *a])
for q in ["fc 27 sofifa", "fc 27 player", "fifa 27 players", "fc 25 sofifa"]:
    run("datasets", "list", "-s", q, "--sort-by", "votes")
SETS = {"fc25s": "sametozturkk/ea-sports-fc-25-real-player-data-sofifa-merge", "fc25": "nyagami/ea-sports-fc-25-database-ratings-and-stats",
        "fc27": "dahipoomjj/ea-fc-27-player-ratings-and-detailed-in-game-stats"}
for k, ref in SETS.items():
    d = f"/tmp/k/{k}"
    subprocess.run(["kaggle", "datasets", "download", "-q", "--unzip", "-p", d, ref])
    for f in sorted(glob.glob(d + "/**/*.csv", recursive=True)):
        if "female" in f: continue
        df = pd.read_csv(f, low_memory=False)
        print(f">> {k} {os.path.basename(f)} rows={len(df)} cols={list(df.columns)[:25]}")
        txt = df.astype(str).apply(" ".join, axis=1)
        for who in ["Messi", "Mbapp", "Haaland", "Neuer"]:
            print(">>", who, "|", " || ".join(t[:260] for t in txt[txt.str.contains(who)].head(2)))
        if "rarity" in df: print(">> rarity", df.rarity.value_counts().to_dict())
        for c in ("fifa_version", "fifa_update", "fifa_update_date"):
            if c in df: print(">>", c, df[c].value_counts().to_dict())
