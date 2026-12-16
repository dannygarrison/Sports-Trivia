"""Build public/data/fantasy.json for Fantasy 17-0.

Source: nflverse weekly player and team stats (1999 on) and the nflverse schedule, all from
https://github.com/nflverse/nflverse-data/releases. Only finished seasons are included (week 17 played).

Scoring (PPR):
  QB/RB/WR/TE  nflverse fantasy_points_ppr (1 per catch, 0.1 per rush/rec yard, 0.04 per pass yard, 6 per TD,
               4 per pass TD, -2 per INT or fumble lost, 2 per 2-pt conversion)
  K            FG 0-39 yds 3, 40-49 yds 4, 50+ yds 5, PAT 1, missed FG or PAT -1
  DST          sack 1, INT 2, fumble recovery 2, safety 2, blocked kick 2, defensive/special-teams TD 6,
               points allowed 0: 10, 1-6: 7, 7-13: 4, 14-20: 1, 21-27: 0, 28-34: -1, 35+: -4

Each season is weeks 1-17 of the regular season (17 matchups). A week the player has no stats (bye or
didn't play) is null, so the game can stream a replacement; "byes" says which of those were bye weeks.

Output:
  {"through": 2025, "seasons": [1999, ...],
   "players": [[name, pos, rollable, {season: [team, [17 weekly points]]}], ...],
   "pools": {season: {"QB": [idx...], "RB": [...], "WR": [...], "TE": [...], "K": [...], "DST": [...]}},
   "byes": {season: {team: [bye weeks within 1-17]}}}
  DST "players" are franchises, named by their current nickname (e.g. "Ravens D/ST").
  pools = that season's top fantasy starters at each position, used to build the simulated opponents.
"""
import json, os, sys, urllib.request
import pandas as pd

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CACHE = os.path.join(ROOT, ".nfl-cache", "fantasy")
OUT = os.path.join(ROOT, "public", "data", "fantasy.json")
LOGS = os.path.join(ROOT, "public", "data", "fantasy-logs")
HOLIDAY_OUT = os.path.join(ROOT, "public", "data", "holiday.json")   # League Winner's Holiday mode (rebuilt with the rest)   # one file per season: each player's week-by-week stat lines
BASE = "https://github.com/nflverse/nflverse-data/releases/download"
FIRST, WEEKS = 1999, 17
CODE = {"LA": "LAR", "STL": "LAR", "SD": "LAC", "OAK": "LV"}   # nflverse codes -> current franchise codes
NICK = {"ARI": "Cardinals", "ATL": "Falcons", "BAL": "Ravens", "BUF": "Bills", "CAR": "Panthers", "CHI": "Bears",
        "CIN": "Bengals", "CLE": "Browns", "DAL": "Cowboys", "DEN": "Broncos", "DET": "Lions", "GB": "Packers",
        "HOU": "Texans", "IND": "Colts", "JAX": "Jaguars", "KC": "Chiefs", "LAR": "Rams", "LAC": "Chargers",
        "LV": "Raiders", "MIA": "Dolphins", "MIN": "Vikings", "NE": "Patriots", "NO": "Saints", "NYG": "Giants",
        "NYJ": "Jets", "PHI": "Eagles", "PIT": "Steelers", "SEA": "Seahawks", "SF": "49ers", "TB": "Buccaneers",
        "TEN": "Titans", "WAS": "Commanders"}
# Rollable = had at least one season this good (keeps rolls to fantasy-relevant names);
# pool sizes = starters in a 12-team league, used for the opponents.
ROLL_RANK = {"QB": 12, "RB": 24, "WR": 24, "TE": 12, "K": 12}
KEEP_RANK = {"QB": 24, "RB": 36, "WR": 36, "TE": 18, "K": 18}
POOL_RANK = {"QB": 12, "RB": 36, "WR": 36, "TE": 12, "K": 12, "DST": 12}

def fetch(rel):
    os.makedirs(CACHE, exist_ok=True)
    path = os.path.join(CACHE, rel.replace("/", "_"))
    if not os.path.exists(path) or "games" in rel:
        urllib.request.urlretrieve(f"{BASE}/{rel}", path)
    return path

def code(c): return CODE.get(c, c)

def kicker_points(d):
    made = d.fg_made_0_19 + d.fg_made_20_29 + d.fg_made_30_39
    return (3 * made + 4 * d.fg_made_40_49 + 5 * (d.fg_made_50_59 + d.fg_made_60_)
            + d.pat_made - d.fg_missed - d.pat_missed)

def pa_points(pa):
    return 10 if pa == 0 else 7 if pa <= 6 else 4 if pa <= 13 else 1 if pa <= 20 else 0 if pa <= 27 else -1 if pa <= 34 else -4

DEF_COLS = ["def_sacks", "def_interceptions", "fumble_recovery_opp", "def_safeties", "def_fg_blocks",
            "def_punt_blocks", "def_tds", "special_teams_tds"]

def fix_jaguars(p, known_jags):
    """In the 2001-2002 weekly stats, about half of the Jaguars' games file every Jaguars player under the
    opponent (team=PIT, opponent=JAX for Jimmy Smith), and the team stats merge both sides into the opponent's
    row. Put those players back on the Jaguars: a player filed under team X against JAX is a Jaguar if he is
    listed as one elsewhere (this season, or 2000/2003 when the data is clean) and never plays for X otherwise."""
    p = p.copy()
    jags = set(p.player_id[p.team == "JAX"]) | known_jags
    real = set(zip(p.player_id[p.opponent_team != "JAX"], p.team[p.opponent_team != "JAX"]))
    bad = ((p.opponent_team == "JAX") & (p.team != "JAX") & p.player_id.isin(jags)
           & pd.Series([(i, t) not in real for i, t in zip(p.player_id, p.team)], index=p.index))
    p.loc[bad, "opponent_team"] = p.loc[bad, "team"]
    p.loc[bad, "team"] = "JAX"
    # Those rows also count the Jaguars' offensive touchdowns as defensive ones; offense players have none.
    off = bad & p.position.isin(["QB", "RB", "WR", "TE", "FB"])
    p.loc[off, "def_tds"] = 0
    return p

def _n(v):
    try: return 0 if v != v else int(round(float(v)))
    except (TypeError, ValueError): return 0

def _td(n): return f", {n} TD" if n else ""

def stat_line(r, pos):
    """One week's box score in a few words, e.g. "22/31, 285 yds, 2 TD, 1 INT · 4 car, 18 yds"."""
    g = lambda c: _n(getattr(r, c, 0))
    rush = f"{g('carries')} car, {g('rushing_yards')} yds{_td(g('rushing_tds'))}"
    rec = f"{g('receptions')} rec, {g('receiving_yards')} yds{_td(g('receiving_tds'))}"
    if pos == "QB":
        out = [f"{g('completions')}/{g('attempts')}, {g('passing_yards')} yds{_td(g('passing_tds'))}"
               + (f", {g('passing_interceptions')} INT" if g('passing_interceptions') else "")]
        if g("carries"): out.append(rush)
    elif pos == "RB":
        out = [rush] + ([rec] if g("receptions") else [])
    elif pos == "K":
        out = [f"FG {g('fg_made')}/{g('fg_att')}, XP {g('pat_made')}/{g('pat_att')}"]
    else:
        out = [rec] + ([rush] if g("carries") else [])
    return " · ".join(out)

def holiday_of(day):
    """Thanksgiving Eve, Thanksgiving (4th Thursday of November), Black Friday, Christmas Eve, Christmas,
    New Year's Eve, New Year's Day."""
    if day.month == 11 and day.weekday() == 2 and 21 <= day.day <= 27: return "TE"
    if day.month == 11 and day.weekday() == 3 and 22 <= day.day <= 28: return "T"
    if day.month == 11 and day.weekday() == 4 and 23 <= day.day <= 29: return "BF"
    if day.month == 12 and day.day in (24, 25, 31): return {24: "CE", 25: "C", 31: "NYE"}[day.day]
    if day.month == 1 and day.day == 1: return "NYD"
    return None

def build_holiday(games, known_jags, notable):
    """Every fantasy performance on a holiday since 1999: [name, pos, holiday, date, team, opponent, points, stat line].
    Skill players and kickers are limited to the game's notable players (or anyone with 15+ points); every defense."""
    games = games.copy()
    games["day"] = pd.to_datetime(games.gameday, errors="coerce")
    games["hol"] = [holiday_of(d) if d == d else None for d in games.day]
    hg = games[games.hol.notna() & games.home_score.notna()]
    when, opp, allowed = {}, {}, {}
    for r in hg.itertuples():
        for tm, other, at, pa in ((r.home_team, r.away_team, "vs ", r.away_score), (r.away_team, r.home_team, "@ ", r.home_score)):
            k = (int(r.season), int(r.week), code(tm))
            when[k] = (r.hol, r.day.strftime("%Y-%m-%d")); opp[k] = at + code(other); allowed[k] = pa
    out = []
    for s in sorted({k[0] for k in when}):
        try: p = pd.read_csv(fetch(f"stats_player/stats_player_week_{s}.csv"), low_memory=False)
        except Exception: continue   # current season not published yet
        if s in (2001, 2002): p = fix_jaguars(p, known_jags)
        p = p[[(s, int(w), code(t)) in when for w, t in zip(p.week, p.team.fillna(""))]].copy()
        for c in [c for c in p.columns if c.startswith(("fg_made_", "fg_missed", "pat_"))]:
            p[c] = pd.to_numeric(p[c], errors="coerce").fillna(0)
        for row in p.itertuples():
            pos = {"FB": "RB"}.get(row.position, row.position)
            if pos not in ("QB", "RB", "WR", "TE", "K"): 
                continue
            pts = float(kicker_points(pd.DataFrame([row._asdict()]))[0]) if pos == "K" else float(row.fantasy_points_ppr or 0)
            if row.player_id not in notable and pts < 15: continue
            k = (s, int(row.week), code(row.team))
            out.append([row.player_display_name, pos, when[k][0], when[k][1], code(row.team), opp[k], round(pts, 1), stat_line(row, pos)])
        # Defenses, from the players' defensive stats in that game
        num = lambda c: pd.to_numeric(p[c], errors="coerce").fillna(0)
        p = p.assign(**{c: num(c) for c in DEF_COLS})
        for (tm, w), d in p.groupby([p.team.map(code), p.week.astype(int)]):
            k = (s, w, tm); pa = allowed.get(k)
            tds = min(int(d.def_tds.sum() + d.special_teams_tds.sum()), int((games_score(hg, s, w, tm) or 0) // 6))
            base = (d.def_sacks.sum() + 2 * d.def_interceptions.sum() + 2 * d.fumble_recovery_opp.sum() + 2 * d.def_safeties.sum()
                    + 2 * (d.def_fg_blocks.sum() + d.def_punt_blocks.sum()) + 6 * tds)
            pts = float(base) + (pa_points(pa) if pa == pa and pa is not None else 0)
            bits = [f"{_n(pa)} PA", f"{_n(d.def_sacks.sum())} sk"]
            bits += [f"{_n(d.def_interceptions.sum())} INT"] if d.def_interceptions.sum() else []
            bits += [f"{_n(d.fumble_recovery_opp.sum())} FR"] if d.fumble_recovery_opp.sum() else []
            bits += [f"{_n(d.def_safeties.sum())} SFTY"] if d.def_safeties.sum() else []
            blk = d.def_fg_blocks.sum() + d.def_punt_blocks.sum()
            bits += [f"{_n(blk)} BLK"] if blk else []
            bits += [f"{tds} TD"] if tds else []
            out.append([NICK[tm] + " D/ST", "DST", when[k][0], when[k][1], tm, opp[k], round(pts, 1), ", ".join(bits)])
    return out

TWO_WAY = {"Travis Hunter"}
ADP_DIR = os.path.join(ROOT, "data", "adp")
REDRAFT_OUT = os.path.join(ROOT, "public", "data", "redraft")
ADP_POS = {"PK": "K", "DEF": "DST"}
ADP_TEAM = {"JAC": "JAX", "WSH": "WAS", "LA": "LAR", "STL": "LAR", "SD": "LAC", "OAK": "LV"}   # -> current codes, to match
# Pool depth per position, so a 12-team, 15-round draft never runs dry (unlisted players fill in by last season's points)
REDRAFT_DEPTH = {"QB": 34, "RB": 80, "WR": 95, "TE": 30, "K": 24, "DST": 32}
NAME_FIX = {   # ADP name -> nflverse name, where they differ beyond punctuation and suffixes
    "Beanie Wells": "Chris Wells", "Carnell Williams": "Cadillac Williams", "Joshua Cribbs": "Josh Cribbs",
    "Michael Vick": "Mike Vick", "Hollywood Brown": "Marquise Brown", "Joshua Palmer": "Josh Palmer",
    "Michael Badgley": "Mike Badgley", "Tim Wright": "Timothy Wright"}

def period_team(team, y):
    """Current franchise code -> the code that season (STL, SD, OAK)."""
    return {"LAR": "STL" if y < 2016 else "LAR", "LAC": "SD" if y < 2017 else "LAC", "LV": "OAK" if y < 2020 else "LV"}.get(team, team)

def period_name(name, team, y):
    if team == "WAS" and name.endswith("D/ST"): return ("Redskins" if y < 2020 else "Washington" if y < 2022 else "Commanders") + " D/ST"
    return name

def norm_name(n):
    n = n.lower().replace("’", "'").replace(".", " ").replace("'", "").replace("-", " ")
    words = [w for w in n.split() if w not in ("jr", "sr", "ii", "iii", "iv", "v")]
    # "D.J." -> "d j" and "DJ" -> "dj": treat both the same by gluing single letters together
    out, buf = [], ""
    for w in words:
        if len(w) == 1: buf += w
        else:
            if buf: out.append(buf); buf = ""
            out.append(w)
    if buf: out.append(buf)
    return " ".join(out)

def build_redraft(seasons, weekly, names, pos_of, tot, byes):
    """Throwback Redraft: one file per season with preseason ADP (Fantasy Football Calculator, 12-team PPR).
    players = [[name, pos, team, adp, last season's points, [17 weekly points]], ...] sorted by ADP, plus "byes"."""
    by_name = {}
    for pid in names: by_name.setdefault((norm_name(names[pid]), pos_of[pid]), []).append(pid)
    fixed = {norm_name(k): norm_name(v) for k, v in NAME_FIX.items()}
    any_pos = {}
    for (nn, pos), pids in by_name.items(): any_pos.setdefault(nn, []).extend(pids)
    os.makedirs(REDRAFT_OUT, exist_ok=True)
    made = []
    for y in seasons:
        path = os.path.join(ADP_DIR, f"{y}.json")
        if not os.path.exists(path): continue
        lists = [json.load(open(path))["players"]]
        std = os.path.join(ADP_DIR, "std", f"{y}.json")
        if os.path.exists(std): lists.append(json.load(open(std))["players"])
        picked, rows, missing = set(), [], []
        for src, lst in enumerate(lists):
            for name, pos, team, adp in lst:
                pos = ADP_POS.get(pos, pos); team = ADP_TEAM.get(team, team)
                if pos == "DST":
                    pid = "DST-" + team if ("DST-" + team, y) in weekly else None
                else:
                    nn = norm_name(name); nn = fixed.get(nn, nn)
                    cands = by_name.get((nn, pos), []) or any_pos.get(nn, [])   # listed at another position (Patterson WR/RB)
                    if len(cands) > 1:   # two players with the same name: the one on that team, or who played that season
                        cands = sorted(cands, key=lambda c: (weekly.get((c, y), [None])[0] != team, (c, y) not in weekly, (c, y - 1) not in weekly))
                    pid = cands[0] if cands else None
                if pid is None:
                    if src == 0: missing.append(f"{name} {pos}")
                    if src == 0 and pos != "DST":   # drafted but never played a snap (Bryce Love 2020): a total bust, still draftable
                        pid = "ADP-" + name; names[pid] = name; pos_of[pid] = pos
                    else: continue
                if pid in picked: continue
                picked.add(pid); rows.append([pid, pos, team, float(adp)])
        for r in rows: r[1] = r[1] if r[0].startswith("ADP-") else pos_of[r[0]] if r[1] not in ("WR", "RB", "TE") else r[1]
        # Fill each position to its depth with the best unlisted players by last season's points (K and DST mostly)
        last = max(r[3] for r in rows)
        for pos, depth in REDRAFT_DEPTH.items():
            have = sum(1 for r in rows if r[1] == pos)
            pool = sorted([k[0] for k in weekly if k[1] == y and pos_of[k[0]] == pos and k[0] not in picked],
                          key=lambda pid: -tot.get((pid, y - 1), 0))
            for n, pid in enumerate(pool[:max(0, depth - have)]):
                picked.add(pid); rows.append([pid, pos, weekly[(pid, y)][0], round(last + 1 + n * (2 if pos in ("K", "DST") else 1.2), 1)])
        rows.sort(key=lambda r: r[3])
        out = []
        for pid, pos, team, adp in rows:
            wk = weekly.get((pid, y))
            tm = period_team(team or (wk[0] if wk else ""), y)
            out.append([period_name(names[pid], tm, y), pos, tm, adp, round(tot.get((pid, y - 1), 0), 1),
                        wk[1] if wk else [None] * WEEKS])
        with open(os.path.join(REDRAFT_OUT, f"{y}.json"), "w") as f:
            json.dump({"season": y, "players": out, "byes": byes[str(y)]}, f, separators=(",", ":"))
        made.append(y)
        print(f"Redraft {y}: {len(out)} players; unmatched ADP names: {', '.join(missing) or 'none'}")
    return made

def games_score(g, s, w, tm):
    for r in g[(g.season == s) & (g.week == w)].itertuples():
        if code(r.home_team) == tm: return r.home_score
        if code(r.away_team) == tm: return r.away_score
    return None

def main():
    all_games = pd.read_csv(fetch("schedules/games.csv"), low_memory=False)
    games = all_games[all_games.game_type == "REG"]
    seasons = []
    for s in range(FIRST, 2100):
        g = games[(games.season == s) & (games.week == WEEKS)]
        if g.empty or g.home_score.isna().any(): break
        seasons.append(s)

    known_jags = set()
    for y in (2000, 2003):
        q = pd.read_csv(fetch(f"stats_player/stats_player_week_{y}.csv"), low_memory=False)
        known_jags |= set(q.player_id[q.team == "JAX"])
    weekly = {}   # (key, season) -> [team, [17 pts]]
    logs = {}     # (key, season) -> [[opponent, stat line] or None for each week]
    names, pos_of, byes = {}, {}, {}
    for s in seasons:
        p = pd.read_csv(fetch(f"stats_player/stats_player_week_{s}.csv"), low_memory=False)
        p = p[(p.season_type == "REG") & (p.week <= WEEKS)]
        if s in (2001, 2002): p = fix_jaguars(p, known_jags)
        opp = {}   # (team, week) -> "vs NYJ" / "@ NYJ"
        for r in games[games.season == s].itertuples():
            opp[(code(r.home_team), int(r.week))] = "vs " + code(r.away_team)
            opp[(code(r.away_team), int(r.week))] = "@ " + code(r.home_team)
        for c in [c for c in p.columns if c.startswith(("fg_made_", "fg_missed", "pat_"))]:
            p[c] = pd.to_numeric(p[c], errors="coerce").fillna(0)
        p.loc[p.player_display_name.isin(TWO_WAY), "position"] = "WR"   # two-way players listed on defense
        off = p[p.position.isin(["QB", "RB", "WR", "TE", "FB"])].copy()
        off["pts"] = off.fantasy_points_ppr.fillna(0)
        off["pos"] = off.position.replace({"FB": "RB"})
        k = p[p.position == "K"].copy()
        k["pts"] = kicker_points(k)
        k["pos"] = "K"
        for d in (off, k):
            for pid, r in d.groupby("player_id"):
                pts = [None] * WEEKS
                for w, v in zip(r.week, r.pts): pts[int(w) - 1] = (pts[int(w) - 1] or 0) + float(v)
                team = code(r.sort_values("week").team.iloc[-1])
                weekly[(pid, s)] = [team, [None if x is None else round(x, 1) for x in pts]]
                lg = [None] * WEEKS
                for row in r.itertuples():
                    w = int(row.week)
                    lg[w - 1] = [opp.get((code(row.team), w), ""), stat_line(row, r.pos.iloc[-1])]
                logs[(pid, s)] = lg
                names[pid] = r.player_display_name.iloc[-1]
                pos_of[pid] = r.pos.iloc[-1]

        # Defenses
        t = pd.read_csv(fetch(f"stats_team/stats_team_week_{s}.csv"), low_memory=False)
        t = t[(t.season_type == "REG") & (t.week <= WEEKS)]
        if s in (2001, 2002):   # rebuild both sides of each Jaguars game from the fixed player stats
            q = p[p.team.notna() & ((p.team == "JAX") | (p.opponent_team == "JAX"))].copy()
            for c in DEF_COLS: q[c] = pd.to_numeric(q[c], errors="coerce").fillna(0)
            fixed = q.groupby(["team", "week"], as_index=False)[DEF_COLS].sum()
            jax_games = set(zip(fixed.team, fixed.week))
            t = pd.concat([t[[(tm, w) not in jax_games for tm, w in zip(t.team, t.week)]], fixed], ignore_index=True)
        num = lambda c: pd.to_numeric(t[c], errors="coerce").fillna(0)
        g = games[(games.season == s) & (games.week <= WEEKS)]
        allowed, scored = {}, {}
        for r in g.itertuples():
            allowed[(code(r.home_team), int(r.week))] = r.away_score
            allowed[(code(r.away_team), int(r.week))] = r.home_score
            scored[(code(r.home_team), int(r.week))] = r.home_score
            scored[(code(r.away_team), int(r.week))] = r.away_score
        # Safety net: a defense can't be credited with more TDs than its own team's score allows.
        tds = (num("def_tds") + num("special_teams_tds")).astype(int)
        cap = [int(scored.get((code(tm), int(w)), 99) // 6) if scored.get((code(tm), int(w))) == scored.get((code(tm), int(w))) else 99
               for tm, w in zip(t.team, t.week)]
        tds = [min(n, c) for n, c in zip(tds, cap)]
        t = t.assign(tdc=tds)
        t["base"] = (num("def_sacks") + 2 * num("def_interceptions") + 2 * num("fumble_recovery_opp")
                     + 2 * num("def_safeties") + 2 * (num("def_fg_blocks") + num("def_punt_blocks"))
                     + 6 * pd.Series(tds, index=t.index))
        for team, r in t.groupby("team"):
            team = code(team); pts = [None] * WEEKS
            lg = [None] * WEEKS
            for row in r.itertuples():
                w = int(row.week); pa = allowed.get((team, w))
                pts[w - 1] = float(row.base) + (pa_points(pa) if pa == pa and pa is not None else 0)
                bits = [f"{_n(pa)} PA" if pa == pa and pa is not None else "", f"{_n(row.def_sacks)} sk"]
                bits += [f"{_n(row.def_interceptions)} INT"] if _n(row.def_interceptions) else []
                bits += [f"{_n(row.fumble_recovery_opp)} FR"] if _n(row.fumble_recovery_opp) else []
                bits += [f"{_n(row.def_safeties)} SFTY"] if _n(row.def_safeties) else []
                blk = (row.def_fg_blocks or 0) + (row.def_punt_blocks or 0)
                bits += [f"{_n(blk)} BLK"] if _n(blk) else []
                bits += [f"{_n(row.tdc)} TD"] if _n(row.tdc) else []
                lg[w - 1] = [opp.get((team, w), ""), ", ".join(b for b in bits if b)]
            key = "DST-" + team
            logs[(key, s)] = lg
            weekly[(key, s)] = [team, [None if x is None else round(x, 1) for x in pts]]
            names[key] = NICK[team] + " D/ST"; pos_of[key] = "DST"
        played = {}
        for r in g.itertuples():
            for tm in (code(r.home_team), code(r.away_team)): played.setdefault(tm, set()).add(int(r.week))
        byes[str(s)] = {tm: [w for w in range(1, WEEKS + 1) if w not in wk] for tm, wk in played.items()}
        print(f"{s}: done", flush=True)

    # Season totals and ranks
    tot = {k: sum(x or 0 for x in v[1]) for k, v in weekly.items()}
    rank = {}
    for s in seasons:
        for pos in ["QB", "RB", "WR", "TE", "K", "DST"]:
            keys = sorted([k for k in weekly if k[1] == s and pos_of[k[0]] == pos], key=lambda k: -tot[k])
            for i, k in enumerate(keys): rank[k] = i + 1

    ids = sorted({k[0] for k in weekly}, key=lambda i: names[i])
    best = {i: min(rank[(i, s)] for s in seasons if (i, s) in rank) for i in ids}
    keep = [i for i in ids if pos_of[i] == "DST" or best[i] <= KEEP_RANK[pos_of[i]]]
    index = {i: n for n, i in enumerate(keep)}
    players = []
    for i in keep:
        pos = pos_of[i]
        rollable = pos == "DST" or best[i] <= ROLL_RANK[pos]
        players.append([names[i], pos, 1 if rollable else 0,
                        {str(s): weekly[(i, s)] for s in seasons if (i, s) in weekly}])
    pools = {}
    for s in seasons:
        pools[str(s)] = {pos: [index[k[0]] for k in sorted([k for k in weekly if k[1] == s and pos_of[k[0]] == pos and k[0] in index
                                                            and rank[k] <= POOL_RANK[pos]], key=lambda k: rank[k])]
                         for pos in POOL_RANK}

    n_roll = sum(p[2] for p in players)
    if len(seasons) < 25 or n_roll < 500:
        sys.exit(f"Only {len(seasons)} seasons / {n_roll} rollable players; refusing to publish.")
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "w") as f:
        json.dump({"through": seasons[-1], "seasons": seasons, "players": players, "pools": pools, "byes": byes}, f, separators=(",", ":"))
    # Game logs, one file per season, keyed by the player's index in fantasy.json (loaded only when opened)
    os.makedirs(LOGS, exist_ok=True)
    for s in seasons:
        out = {str(index[k[0]]): v for k, v in logs.items() if k[1] == s and k[0] in index}
        with open(os.path.join(LOGS, f"{s}.json"), "w") as f:
            json.dump(out, f, separators=(",", ":"))
    build_redraft(seasons, weekly, names, pos_of, tot, byes)
    # Holiday mode: every holiday game (playoffs too), including this season's
    perfs = build_holiday(all_games[all_games.season >= FIRST], known_jags, set(keep))
    with open(HOLIDAY_OUT, "w") as f:
        json.dump({"perfs": perfs}, f, separators=(",", ":"))
    print(f"Holiday: {len(perfs)} performances, {os.path.getsize(HOLIDAY_OUT)//1024} KB")
    print(f"Fantasy: {len(players)} players ({n_roll} rollable), seasons {seasons[0]}-{seasons[-1]}, {os.path.getsize(OUT)//1024} KB")

if __name__ == "__main__":
    main()
