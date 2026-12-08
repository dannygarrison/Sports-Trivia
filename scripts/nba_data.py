"""Build public/data/nba-players.json for the NBA Grid.

Source: ESPN player box scores published by sportsdataverse (hoopR), one CSV per season,
from the 1993-94 season on: https://github.com/sportsdataverse/sportsdataverse-data/releases/tag/espn_nba_player_boxscores

A player counts for a team only if he got on the floor for it (regular season, play-in or playoffs).
Relocated and renamed teams are one franchise (Sonics -> Thunder, Nets, Grizzlies, Hornets/Pelicans history).

Output: {"source", "through_season", "teams": [30 codes], "players": [[name, pos, first, last, [[team, from, to, games], ...]], ...]}
Seasons are labelled by the year they end (2026 = 2025-26).
"""
import json, os, sys, urllib.request, datetime
import pandas as pd

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CACHE = os.path.join(ROOT, ".nba-cache")
OUT = os.path.join(ROOT, "public", "data", "nba-players.json")
URL = "https://github.com/sportsdataverse/sportsdataverse-data/releases/download/espn_nba_player_boxscores/player_box_{}.csv"
FIRST = 1994
COLS = ["season", "season_type", "game_id", "athlete_id", "athlete_display_name", "athlete_position_abbreviation",
        "team_abbreviation", "minutes", "did_not_play"]

TEAMS = ["ATL", "BOS", "BKN", "CHA", "CHI", "CLE", "DAL", "DEN", "DET", "GS", "HOU", "IND", "LAC", "LAL", "MEM",
         "MIA", "MIL", "MIN", "NO", "NY", "OKC", "ORL", "PHI", "PHX", "POR", "SAC", "SA", "TOR", "UTAH", "WSH"]

def franchise(code, season):
    """ESPN team code in a given season -> one of the 30 current franchises (None for All-Star and exhibition teams)."""
    if code in ("NJ", "NJN"): return "BKN"
    if code in ("SEA",): return "OKC"
    if code in ("VAN",): return "MEM"
    if code in ("NOH", "NOK", "NOP"): return "NO"
    if code in ("CHA", "CHH"):
        # The original Hornets (through 2001-02) moved to New Orleans; their records now belong to Charlotte.
        return "CHA"
    if code in ("WAS",): return "WSH"
    if code in ("UTA",): return "UTAH"
    if code in ("GSW",): return "GS"
    if code in ("SAS",): return "SA"
    if code in ("NYK",): return "NY"
    if code in ("PHO",): return "PHX"
    return code if code in TEAMS else None

def season_frames():
    os.makedirs(CACHE, exist_ok=True)
    this_year = datetime.date.today().year
    for season in range(FIRST, this_year + 2):
        path = os.path.join(CACHE, f"player_box_{season}.csv")
        current = season >= this_year   # re-download the season in progress every run
        if current or not os.path.exists(path):
            try:
                urllib.request.urlretrieve(URL.format(season), path)
            except Exception as e:
                if season > this_year - 1:
                    break        # next season not published yet
                sys.exit(f"Couldn't download {season}: {e}")
        yield season, pd.read_csv(path, usecols=lambda c: c in COLS, low_memory=False)

def main():
    frames, through = [], None
    for season, d in season_frames():
        d = d[d.season_type.isin([2, 3, 5])]
        played = (d.did_not_play != True) & (pd.to_numeric(d.minutes, errors="coerce").fillna(0) > 0)
        d = d[played].copy()
        d["fr"] = [franchise(c, season) for c in d.team_abbreviation]
        d = d[d.fr.notna()]
        if len(d):
            frames.append(d[["season", "game_id", "athlete_id", "athlete_display_name", "athlete_position_abbreviation", "fr"]])
            through = season
    df = pd.concat(frames, ignore_index=True)
    df["season"] = df.season.astype(int)

    players = []
    for pid, g in df.groupby("athlete_id"):
        g = g.sort_values("season")
        name = g.athlete_display_name.iloc[-1]
        pos = g.athlete_position_abbreviation.dropna()
        pos = pos.iloc[-1] if len(pos) else ""
        stints = []
        for fr, t in g.groupby("fr"):
            stints.append([TEAMS.index(fr), int(t.season.min()), int(t.season.max()), int(t.game_id.nunique())])
        stints.sort(key=lambda s: (s[1], s[2]))
        players.append([name, pos, int(g.season.min()), int(g.season.max()), stints])
    players.sort(key=lambda p: (p[3], p[0]))

    # Sanity checks before publishing: refuse a build that looks broken.
    if len(players) < 2500:
        sys.exit(f"Only {len(players)} players; refusing to publish.")
    if os.path.exists(OUT):
        old = json.load(open(OUT))
        if len(players) < len(old["players"]) * 0.98:
            sys.exit(f"Player count dropped from {len(old['players'])} to {len(players)}; refusing to publish.")

    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "w") as f:
        f.write('{"source":"ESPN box scores via sportsdataverse (hoopR)","through_season":%d,"teams":%s,"players":[\n'
                % (through, json.dumps(TEAMS)))
        f.write(",\n".join(json.dumps(p, ensure_ascii=False, separators=(",", ":")) for p in players))
        f.write("\n]}\n")
    print(f"NBA: {len(players)} players through {through}")

if __name__ == "__main__":
    main()
