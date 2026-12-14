"""Ultimate XI data pull (step 1: look around). Lists candidate Kaggle datasets for FIFA/EA FC ratings."""
import subprocess
def run(*a):
    print("$ kaggle", " ".join(a), flush=True)
    subprocess.run(["kaggle", *a])
for q in ["fc 24 complete player", "fc 25 players ratings", "fc 26 players ratings", "fc 26 player dataset", "fifa 23 complete player"]:
    run("datasets", "list", "-s", q, "--sort-by", "votes", "--max-size", "2000000000")
for ref in ["stefanoleone992/ea-sports-fc-24-complete-player-dataset", "nyagami/ea-sports-fc-25-database-ratings-and-stats"]:
    run("datasets", "files", ref)
# v2
