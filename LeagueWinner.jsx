import { useState, useEffect, useLayoutEffect, useRef } from "react"
import { Helmet } from "react-helmet-async"
import { usePlayCount } from "./usePlayCount.jsx"
import { supabase } from "./supabase.jsx"

// Data: public/data/fantasy.json (+ fantasy-logs/{season}.json for game logs), rebuilt weekly by scripts/fantasy_data.py (nflverse, 1999 on, PPR).
// players[i] = [name, pos, rollable, {season: [team, [17 weekly points]]}]; pools[season][pos] = that season's
// top starters, used for the opponent.
const GOLD = "#c8a050"
const SLOTS = [
  ["QB", ["QB"]], ["RB", ["RB"]], ["RB", ["RB"]], ["WR", ["WR"]], ["WR", ["WR"]], ["TE", ["TE"]],
  ["FLEX", ["RB", "WR", "TE"]], ["K", ["K"]], ["DST", ["DST"]],
]
const ROLL_POS = ["QB", "RB", "WR", "TE", "K", "DST"]
// A week a player didn't score (bye, injury) uses a waiver pickup instead of a zero.
const WAIVER = { QB: 14, RB: 8, WR: 8, TE: 6, K: 7, DST: 6 }
const WEEKS = 17
// Weeks 1-14 are the regular season. 8-6 or better makes the playoffs (top half of a 12-team league); 7-7 gets in
// on the points-for tiebreaker if it outscored the league-average team over the season (about half the time):
// week 15 first round, 16 semifinal, 17 championship. Lose and you're out. Playoff opponents are stronger.
// 12-2 or better (about the top two seeds) gets a first-round bye: week 15 is stored as [0, 0, "bye"], a win.
const REG = 14, PLAYOFF_WINS = 8, BYE_WINS = 12
const ROUNDS = ["First Round", "Semifinal", "Championship"]
const PLAYOFF_BOOST = [1.05, 1.1, 1.15]

// Seeded random numbers, so the daily game is the same for everyone.
function rng(seed) {
  let a = seed >>> 0
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}
const todayKey = () => { const d = new Date(); return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate() }
const todayLabel = () => new Date().toLocaleDateString("en-US", { month: "short", day: "numeric" })
const store = {
  get: k => { try { return JSON.parse(localStorage.getItem(k)) } catch { return null } },
  set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* private mode */ } },
}

function urlState() {
  const q = new URLSearchParams(window.location.search), m = q.get("mode")
  return { mode: m === "free" ? "practice" : m === "holiday" && holidaySeason() ? "holiday" : "daily", hof: q.get("view") === "hof" }
}

export default function LeagueWinner() {
  const [data, setData] = useState(null)
  const [err, setErr] = useState(false)
  const [mode, setMode] = useState(() => urlState().mode)
  const [game, setGame] = useState(null)
  const [copied, setCopied] = useState(false)
  const [openWeek, setOpenWeek] = useState(null)
  const [hofOpen, setHofOpen] = useState(() => urlState().hof)
  // Keep the tab in the address (?mode=free / ?mode=holiday, &view=hof) so a refresh lands in the same place.
  useEffect(() => {
    const q = new URLSearchParams()
    if (mode === "practice") q.set("mode", "free")
    if (mode === "holiday") q.set("mode", "holiday")
    if (hofOpen) q.set("view", "hof")
    const url = window.location.pathname + (q.toString() ? "?" + q : "")
    if (url !== window.location.pathname + window.location.search) window.history.replaceState(null, "", url)
  }, [mode, hofOpen])
  const [lbKey, setLbKey] = useState(0)
  const [openLog, setOpenLog] = useState(null)   // lineup slot whose game log is open
  const [logs, setLogs] = useState({})            // season -> that season's game-log file
  useEffect(() => { window.scrollTo(0, 0) }, [hofOpen])
  // New game (Play again, Free Play, switching modes): jump to the top once the new draft is on screen.
  // Done after the render, and without smooth scrolling, so iOS doesn't cancel it when the page shrinks.
  useEffect(() => { if (game?.seed != null) window.scrollTo(0, 0) }, [game?.seed, game?.mode])   // eslint-disable-line react-hooks/exhaustive-deps
  const shareFile = useRef(null), cardRef = useRef(null)
  const trackPlay = usePlayCount("fantasy-17-0")

  useEffect(() => {
    fetch("/data/fantasy.json").then(r => r.json()).then(d => {
      const rollable = {}
      for (const pos of ROLL_POS) rollable[pos] = []
      d.players.forEach((p, i) => { if (p[2]) rollable[p[1]].push(i) })
      setData({ ...d, rollable })
    }).catch(() => setErr(true))
  }, [])

  useEffect(() => {
    if (!data) return
    start(mode === "holiday" ? "daily" : mode)   // holiday runs its own game; the main game still loads behind it
    if (mode === "holiday") setMode("holiday")
  }, [data])   // eslint-disable-line react-hooks/exhaustive-deps

  // Build the picture as soon as the season ends, so tapping Share can open the share sheet straight away
  // (phones only allow it right after a tap).
  useEffect(() => {
    shareFile.current = null
    if (game?.phase !== "done") return
    let live = true
    drawCard(cardRef.current()).then(f => { if (live) shareFile.current = f })
    return () => { live = false }
  }, [game?.phase, game?.seed])   // eslint-disable-line react-hooks/exhaustive-deps


  function start(m) {
    const seed = m === "daily" ? todayKey() : Math.floor(Math.random() * 1e9)
    const rand = rng(seed)
    const g = { mode: m, seed, rand, slots: Array(SLOTS.length).fill(null), years: Array(SLOTS.length).fill(""), roll: [], rerolls: 1, phase: "draft", weeks: [], shown: 0 }
    g.roll = makeRoll(g)
    const saved = m === "daily" ? store.get("lw-" + seed) : null
    setMode(m)
    setOpenWeek(null)
    setOpenLog(null)
    setGame(saved ? { ...g, ...saved, rand, phase: "done", shown: saved.weeks.length } : g)
  }

  function openPositions(slots) {
    const s = new Set()
    SLOTS.forEach(([, ok], k) => { if (slots[k] === null) ok.forEach(p => s.add(p)) })
    return s
  }
  function makeRoll(g) {
    const open = openPositions(g.slots), taken = new Set(g.slots.filter(x => x !== null))
    return ROLL_POS.filter(p => open.has(p)).map(pos => {
      const list = data.rollable[pos]
      for (let t = 0; t < 50; t++) { const i = list[Math.floor(g.rand() * list.length)]; if (!taken.has(i)) return i }
      return list[0]
    })
  }

  function draft(i) {
    trackPlay()
    const pos = data.players[i][1]
    const slots = [...game.slots]
    const k = SLOTS.findIndex(([, ok], k) => slots[k] === null && ok.includes(pos))
    slots[k] = i
    const g = { ...game, slots }
    const done = slots.every(x => x !== null)
    setGame(done ? { ...g, phase: "years", roll: [] } : { ...g, roll: makeRoll(g) })
  }
  function reroll() { if (game.rerolls > 0) setGame({ ...game, rerolls: game.rerolls - 1, roll: makeRoll(game) }) }

  // A week with no stats (null) is streamed: a replacement at that position scores the WAIVER points.
  // (Older data files used 0 for those weeks and had no bye list.)
  const streamed = (i, season, w) => { const v = data.players[i][3][season][1][w]; return v == null || (!data.byes && v === 0) }
  const weekPts = (i, season, w) => streamed(i, season, w) ? WAIVER[data.players[i][1]] : data.players[i][3][season][1][w]
  // Opponent each week: the average starting lineup of a 12-team league in a random season, that week.
  function opponent(rand, w) {
    const season = String(data.seasons[Math.floor(rand() * data.seasons.length)])
    const pl = data.pools[season], avg = L => L.reduce((a, i) => a + weekPts(i, season, w), 0) / L.length
    return avg(pl.QB.slice(0, 12)) + 2 * avg(pl.RB.slice(0, 24)) + 2 * avg(pl.WR.slice(0, 24)) + avg(pl.TE.slice(0, 12))
      + avg([...pl.RB.slice(24), ...pl.WR.slice(24)]) + avg(pl.K) + avg(pl.DST)
  }

  // 8+ wins, or 7 wins and more total points than the (league-average) opponents scored
  function inPlayoffs(reg) {
    const w = reg.filter(([a, b]) => a >= b).length
    if (w >= PLAYOFF_WINS) return true
    if (w < PLAYOFF_WINS - 1) return false
    const sum = k => reg.reduce((t, x) => t + x[k], 0)
    return sum(0) > sum(1)
  }

  function playSeason() {
    const rand = rng(game.seed + 7919)
    const weeks = []
    for (let w = 0; w < WEEKS; w++) {
      if (w === REG && weeks.filter(([a, b]) => a >= b).length >= BYE_WINS) { weeks.push([0, 0, "bye"]); continue }
      const me = game.slots.reduce((a, i, k) => a + weekPts(i, game.years[k], w), 0)
      const opp = opponent(rand, w) * (w >= REG ? PLAYOFF_BOOST[w - REG] : 1)
      weeks.push([Math.round(me * 10) / 10, Math.round(opp * 10) / 10])
      if (w === REG - 1 && !inPlayoffs(weeks)) break                                         // missed the playoffs
      if (w >= REG && me < opp) break                                                      // knocked out
    }
    loadTop("season", true); loadTop("week", true)
    setGame({ ...game, phase: "sim", weeks, shown: 0 })
  }
  // Reveal the season a week at a time
  useEffect(() => {
    if (!game || game.phase !== "sim") return
    if (game.shown >= game.weeks.length) {
      const done = { ...game, phase: "done" }
      if (game.mode === "daily") store.set("lw-" + game.seed, { slots: game.slots, years: game.years, weeks: game.weeks })
      setGame(done); return
    }
    const t = setTimeout(() => setGame(g => ({ ...g, shown: g.shown + 1 })), 140)
    return () => clearTimeout(t)
  }, [game])

  useEffect(() => { if (game && (game.phase === "years" || game.phase === "sim")) window.scrollTo({ top: 0, behavior: "smooth" }) }, [game?.phase])   // eslint-disable-line react-hooks/exhaustive-deps

  if (err) return <Shell><p className="ff-note">Couldn't load the player data. Try refreshing.</p></Shell>
  if (!data || !game) return <Shell><p className="ff-note">Loading players…</p></Shell>

  const P = data.players
  const shownReg = game.weeks.slice(0, Math.min(game.shown, REG))
  const wins = shownReg.filter(([a, b]) => a >= b).length
  const losses = shownReg.length - wins
  const playoff = game.weeks.slice(REG, game.shown)
  const finished = game.phase === "done"
  const madePlayoffs = game.weeks.length > REG
  const viaTiebreak = madePlayoffs && wins === PLAYOFF_WINS - 1
  const pf = game.weeks.slice(0, REG).reduce((t, x) => t + x[0], 0), pa = game.weeks.slice(0, REG).reduce((t, x) => t + x[1], 0)
  const champion = game.weeks.length === WEEKS && game.weeks[WEEKS - 1][0] >= game.weeks[WEEKS - 1][1]
  const outcome = !finished ? "" : champion ? (wins === REG ? "Perfect season. Champion! 🏆" : "League champion! 🏆")
    : !madePlayoffs ? (wins === PLAYOFF_WINS - 1 ? `Missed the playoffs on points (${Math.round(pf)} vs ${Math.round(pa)} league avg)` : "Missed the playoffs")
    : `Lost in the ${ROUNDS[game.weeks.length - 1 - REG].toLowerCase()}`
  const seasonTotal = (i, s) => P[i][3][s][1].reduce((a, v) => a + v, 0)
  const bestSeason = i => Object.keys(P[i][3]).reduce((b, s) => (seasonTotal(i, s) > seasonTotal(i, b) ? s : b))

  const shareText = `${wins}-${losses}, ${outcome.replace(/ ?🏆/g, "").toLowerCase()}. Can you win the league? https://trivialsports.com/games/league-winner`
  const cardInfo = () => ({
    title: game.mode === "daily" ? "Daily · " + todayLabel() : "Free Play",
    record: `${wins}-${losses}`, outcome: outcome.replace(/ ?🏆/g, ""), champion,
    weeks: game.weeks.map(([a, b, bye]) => bye ? "bye" : a >= b),
    lineup: SLOTS.map(([label], k) => {
      return { pos: label, name: P[game.slots[k]][0] }   // names only: seasons and points would give away the answers
    }),
  })

  cardRef.current = cardInfo

  // Tap a player in a finished lineup to see his week-by-week game log for the season you picked.
  function toggleLog(k) {
    if (openLog === k) return setOpenLog(null)
    setOpenLog(k)
    const y = game.years[k]
    if (!logs[y]) fetch(`/data/fantasy-logs/${y}.json`).then(r => r.json()).then(d => setLogs(l => ({ ...l, [y]: d }))).catch(() => setLogs(l => ({ ...l, [y]: {} })))
  }
  function GameLog({ i, y }) {
    const file = logs[y]
    if (!file) return <div className="ff-log"><p className="ff-note">Loading…</p></div>
    const lg = file[i] || []
    return (
      <div className="ff-log">
        {Array.from({ length: REG + 3 }, (_, w) => {
          const e = lg[w], out = streamed(i, y, w), playedWk = w < game.weeks.length && !game.weeks[w][2]
          const bye = out && data.byes?.[y]?.[P[i][3][y][0]]?.includes(w + 1)
          return [
            w === REG && <div key="po" className="ff-logsep">Playoffs</div>,
            <div key={w} className={"ff-logrow" + (playedWk ? "" : " dim")}>
              <span className="ff-logwk">{w + 1}</span>
              <span className="ff-logopp">{e ? e[0] : ""}</span>
              <span className="ff-logline">{out ? <em>{bye ? "Bye" : "Out"} · streamed</em> : e ? e[1] : ""}</span>
              <b>{weekPts(i, y, w).toFixed(1)}</b>
            </div>,
          ]
        })}
      </div>
    )
  }

  // Tap a finished week to see each player's points that week (top scorer green, lowest red).
  const weekProps = w => !finished ? {} : {
    role: "button", tabIndex: 0, "aria-expanded": openWeek === w,
    onClick: () => setOpenWeek(openWeek === w ? null : w),
    onKeyDown: e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setOpenWeek(openWeek === w ? null : w) } },
  }
  const tapClass = w => (finished ? " tap" : "") + (openWeek === w ? " open" : "")
  function WeekDetail({ w }) {
    const rows = SLOTS.map(([label], k) => {
      const i = game.slots[k], y = game.years[k], out = streamed(i, y, w)
      const bye = out && data.byes?.[y]?.[P[i][3][y][0]]?.includes(w + 1)
      return { label, name: P[i][0], pts: weekPts(i, y, w), out, why: bye ? "on bye" : "out", pos: P[i][1] }
    })
    const hi = Math.max(...rows.map(r => r.pts)), lo = Math.min(...rows.map(r => r.pts))
    return (
      <div className="ff-detail">
        {rows.map((r, k) => (
          <div key={k} className="ff-drow">
            <span className={"ff-pos p-" + r.label}>{r.label}</span>
            <span className="ff-dname">{r.out ? <>Streamed {r.pos} <em>· {r.name} {r.why}</em></> : r.name}</span>
            <b className={r.pts === hi ? "hi" : r.pts === lo ? "lo" : ""}>{r.pts.toFixed(1)}</b>
          </div>
        ))}
      </div>
    )
  }

  async function share() {
    const file = shareFile.current || await drawCard(cardInfo())
    if (navigator.canShare?.({ files: [file] })) {
      navigator.share({ files: [file], text: shareText }).catch(() => {})
      return
    }
    const a = document.createElement("a")      // computers: download the picture and copy the link
    a.href = URL.createObjectURL(file); a.download = file.name; a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 5000)
    navigator.clipboard?.writeText(shareText).catch(() => {})
    setCopied(true); setTimeout(() => setCopied(false), 2500)
  }

  // All-time records: most regular-season points by a champion, and the best single week (playoffs included).
  const played = game.weeks.map((x, w) => [x, w]).filter(([x]) => !x[2])
  const bestWk = played.reduce((b, [x, w]) => (!b || x[0] > b.value ? { value: x[0], week: w + 1 } : b), null)
  // Each pick's team, year and points (regular season, or the record week), saved with a record for its drop-down.
  const recDetail = w => SLOTS.map(([label], k) => {
    const i = game.slots[k], y = game.years[k]
    const pts = w == null ? Array.from({ length: REG }, (_, x) => weekPts(i, y, x)).reduce((a, b) => a + b, 0) : weekPts(i, y, w)
    return { slot: label, name: P[i][0], team: P[i][3][y][0], year: +y, pts: Math.round(pts * 10) / 10, ...(w != null && streamed(i, y, w) ? { streamed: data.byes?.[y]?.[P[i][3][y][0]]?.includes(w + 1) ? "on bye" : "out" } : {}) }
  })
  // Perfect seasons list like Top Seasons: regular-season points, with the same breakdown.
  const hofEntry = finished && champion && wins === REG ? {
    daily: game.mode === "daily", day: isoDay(game.mode === "daily" ? game.seed : todayKey()),
    lineup: game.slots.map(i => P[i][0]), points: Math.round(pf * 10) / 10, detail: recDetail(null),
  } : null
  const recordCand = finished ? {
    daily: game.mode === "daily", day: isoDay(game.mode === "daily" ? game.seed : todayKey()), lineup: game.slots.map(i => P[i][0]),
    season: null, week: bestWk, wins, losses,   // Top Seasons retired: perfect seasons are the season board now
    seasonDetail: champion ? recDetail(null) : null, weekDetail: bestWk ? recDetail(bestWk.week - 1) : null,
  } : null
  const gameKey = game.mode + "-" + game.seed
  const dailyMine = { wins, losses, made: madePlayoffs, rounds: playoff.filter(([a, b]) => a >= b).length, points: Math.round(pf * 10) / 10 }

  const tabs = (
    <div className="ff-modes">
      {[["daily", "Daily"], ["practice", "Free Play"], ...(holidaySeason() ? [["holiday", "🎄 Holiday"]] : [])].map(([k, l]) => (
        <button key={k} className={"ff-mode" + (mode === k ? " on" : "")} onClick={() => k === "holiday" ? setMode("holiday") : start(k)}>{l}</button>
      ))}
    </div>
  )
  if (mode === "holiday" && !hofOpen) return (
    <Shell onHof={() => setHofOpen(true)}>
      {tabs}
      <HolidayGame trackPlay={trackPlay} />
    </Shell>
  )

  if (hofOpen) return (
    <Shell>
      <button className="ff-back" onClick={() => setHofOpen(false)}>← Back to the game</button>
      <div className="hof-hero">
        <img src="/owl_trophy_600.webp" alt="The Trivial Sports owl holding up a trophy" width="565" height="600" className="hof-owl" />
        <h2 className="hof-title">Hall of Fame</h2>
      </div>
      <HallOfFame key={gameKey} gameKey={gameKey} entry={hofEntry} />
      <Records key={"w" + gameKey} kind="week" />
    </Shell>
  )

  return (
    <Shell onHof={() => setHofOpen(true)}>
      {tabs}

      {game.phase === "draft" && <>
        <p className="ff-step">Pick one player for your lineup. <span>{SLOTS.length - game.slots.filter(x => x !== null).length} to go</span></p>
        <div className="ff-roll">
          {game.roll.map(i => (
            <button key={i} className="ff-card" onClick={() => draft(i)}>
              <span className={"ff-pos p-" + P[i][1]}>{P[i][1]}</span>
              <b>{P[i][0]}</b>
            </button>
          ))}
        </div>
        <button className="ff-btn ghost" disabled={game.rerolls === 0} onClick={reroll}>
          {game.rerolls ? "Reroll (1 left)" : "No rerolls left"}
        </button>
      </>}

      {game.phase === "years" && <p className="ff-step">Now pick a season for each player. No stats, just memory.</p>}

      <div className="ff-lineup">
        {SLOTS.map(([label], k) => {
          const i = game.slots[k]
          const seasons = i === null ? [] : Object.keys(P[i][3])
          return [
            <div key={k} className={"ff-row" + (finished ? " tap" : "")} {...(finished ? {
              role: "button", tabIndex: 0, "aria-expanded": openLog === k, onClick: () => toggleLog(k),
              onKeyDown: e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggleLog(k) } } } : {})}>
              <span className={"ff-pos p-" + label}>{label}</span>
              <span className="ff-name">{i === null ? <em>empty</em> : P[i][0]}</span>
              {game.phase === "years" && i !== null && (
                <select className="ff-year" value={game.years[k]} onChange={e => { const years = [...game.years]; years[k] = e.target.value; setGame({ ...game, years }) }}>
                  <option value="">Season</option>
                  {seasons.map(s => <option key={s} value={s}>{s} · {P[i][3][s][0]}</option>)}
                </select>
              )}
              {(game.phase === "sim" || game.phase === "done") && i !== null && (
                <span className="ff-pts">{game.years[k]} · <b>{Math.round(seasonTotal(i, game.years[k]))}</b>{finished && <span className="ff-logcaret">{openLog === k ? "▴" : "▾"}</span>}</span>
              )}
            </div>,
            finished && openLog === k && <GameLog key={"log" + k} i={i} y={game.years[k]} />,
          ]
        })}
      </div>
      {finished && openLog === null && <p className="ff-hint">Tap a player to see his game log</p>}

      {game.phase === "years" && (
        <button className="ff-btn" disabled={game.years.some(y => !y)} onClick={playSeason}>Play the season</button>
      )}

      {(game.phase === "sim" || game.phase === "done") && <>
        <div className="ff-record">{wins}-{losses}</div>
        {outcome && <div className={"ff-outcome" + (champion ? " champ" : "")}>{outcome}</div>}
        {finished && viaTiebreak && <div className="ff-tb">Snuck in at 7-7 on points ({pf.toFixed(1)} vs {pa.toFixed(1)} league avg)</div>}
        {finished && game.mode === "daily" && <Leaderboard part="form" seed={game.seed} mine={dailyMine} onPosted={() => setLbKey(k => k + 1)} />}
        <h2 className="ff-h2">Regular season</h2>
        {finished && <p className="ff-hint">Tap a week to see how each player did</p>}
        <div className="ff-weeks">
          {shownReg.map(([a, b], w) => [
            <div key={w} {...weekProps(w)} className={"ff-wk " + (a >= b ? "w" : "l") + tapClass(w)}>
              <span>Wk {w + 1}</span><b>{a.toFixed(1)}</b><span>{b.toFixed(1)}</span><i>{a >= b ? "W" : "L"}</i>
            </div>,
            openWeek === w && <WeekDetail key={"d" + w} w={w} />,
          ])}
        </div>
        {playoff.length > 0 && <>
          <h2 className="ff-h2">Playoffs</h2>
          <div className="ff-po">
            {playoff.map(([a, b, bye], k) => bye ? (
              <div key={k} className="ff-wk bye">
                <span>Wk {REG + k + 1}</span><span className="ff-round">{ROUNDS[k]}</span><span className="ff-byetxt">Bye</span>
              </div>
            ) : [
              <div key={k} {...weekProps(REG + k)} className={"ff-wk " + (a >= b ? "w" : "l") + tapClass(REG + k)}>
                <span>Wk {REG + k + 1}</span><span className="ff-round">{ROUNDS[k]}</span><b>{a.toFixed(1)}</b><span>{b.toFixed(1)}</span><i>{a >= b ? "W" : "L"}</i>
              </div>,
              openWeek === REG + k && <WeekDetail key={"d" + k} w={REG + k} />,
            ])}
          </div>
        </>}
      </>}

      {game.phase === "done" && <>
        <div className="ff-actions">
          <button className="ff-btn" onClick={share}>{copied ? "Image saved" : "Share"}</button>
          <button className="ff-btn ghost" onClick={() => start("practice")}>{game.mode === "daily" ? "Free Play" : "Play again"}</button>
        </div>
        {game.mode === "daily" && (
          <Leaderboard key={lbKey} part="table" seed={game.seed} mine={dailyMine} />
        )}
        {recordCand && <RecordCheck key={gameKey} gameKey={gameKey} cand={recordCand} onView={() => setHofOpen(true)}
          daily={game.mode === "daily" ? { seed: game.seed, mine: dailyMine } : null} perfect={hofEntry} />}
        <h2 className="ff-h2">Best seasons you could have picked</h2>
        <div className="ff-lineup">
          {SLOTS.map(([label], k) => {
            const i = game.slots[k], b = bestSeason(i), mine = game.years[k]
            const led = data.pools[b]?.[P[i][1]]?.[0] === i   // pools are ranked, so [0] is that season's leader at his position
            return (
              <div key={k} className="ff-row">
                <span className={"ff-pos p-" + label}>{label}</span>
                <span className="ff-name">{P[i][0]}</span>
                <span className={"ff-pts" + (led ? " led" : "")}>{b === mine ? "✓ " : ""}{b} · <b>{Math.round(seasonTotal(i, b))}</b>{led ? "*" : ""}</span>
              </div>
            )
          })}
        </div>
        {game.slots.some(i => data.pools[bestSeason(i)]?.[P[i][1]]?.[0] === i) &&
          <p className="ff-ledfoot">* Led the position in fantasy points that season</p>}
      </>}

      <p className="ff-note">
        PPR scoring, 1999–{data.through}. Weeks 1–14 are the regular season against a league-average starting lineup;
        {" "}{PLAYOFF_WINS}-{REG - PLAYOFF_WINS} or better makes the playoffs, and 7-7 gets in if your season points beat the league average.
        Playoffs are weeks 15–17 against tougher opponents; lose and you're out. {BYE_WINS}-{REG - BYE_WINS} or better earns a first-round bye.
        A week a player didn't score (bye or injury) uses a waiver pickup. Daily mode is the same game for everyone, once a day.
      </p>
    </Shell>
  )
}

// The share picture: 1080x1350 (fits Instagram, iMessage and X without cropping).
const POS_COLOR = { QB: "#c0392b", RB: "#16a085", WR: "#2980b9", TE: "#d35400", FLEX: "#7f8c8d", K: "#8e44ad", DST: "#2c3e50" }
async function drawCard(c) {
  try { await Promise.all([document.fonts.load('700 40px Oswald'), document.fonts.load('500 40px Oswald')]) } catch { /* fall back to system fonts */ }
  const W = 1080, H = 1350, cv = document.createElement("canvas")
  cv.width = W; cv.height = H
  const x = cv.getContext("2d")
  const osw = (wt, px) => `${wt} ${px}px Oswald, "Arial Narrow", sans-serif`
  const sans = (wt, px) => `${wt} ${px}px Inter, system-ui, -apple-system, sans-serif`
  const box = (bx, by, bw, bh, r, fill) => { x.beginPath(); x.roundRect(bx, by, bw, bh, r); x.fillStyle = fill; x.fill() }
  const fit = (t, max) => { if (x.measureText(t).width <= max) return t; while (t.length > 1 && x.measureText(t + "…").width > max) t = t.slice(0, -1); return t + "…" }

  const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, "#0d0d1f"); g.addColorStop(1, "#07070f")
  x.fillStyle = g; x.fillRect(0, 0, W, H)
  x.textAlign = "center"; x.textBaseline = "alphabetic"

  x.fillStyle = GOLD; x.font = osw(700, 54); x.letterSpacing = "6px"; x.fillText("LEAGUE WINNER", W / 2, 118)
  x.fillStyle = "#8a8aaa"; x.font = osw(500, 30); x.letterSpacing = "3px"; x.fillText(c.title.toUpperCase(), W / 2, 166)

  x.letterSpacing = "0px"; x.fillStyle = "#fff"; x.font = osw(700, 190); x.fillText(c.record, W / 2, 370)
  x.fillStyle = c.champion ? GOLD : "#a0a0bc"; x.font = osw(700, 46); x.letterSpacing = "3px"
  x.fillText((c.champion ? "🏆 " : "") + c.outcome.toUpperCase(), W / 2, 448)
  x.letterSpacing = "0px"

  // 14 regular-season squares, then the 3 playoff weeks (grey if not reached)
  const sq = 46, gap = 8, split = 32, total = 17 * sq + 16 * gap + split
  let sx = (W - total) / 2
  const top = 500
  for (let w = 0; w < 17; w++) {
    if (w === REG) sx += split
    const played = w < c.weeks.length
    box(sx, top, sq, sq, 9, !played ? "#ffffff12" : c.weeks[w] === "bye" ? GOLD : c.weeks[w] ? "#2ecc71" : "#e74c3c")
    if (c.weeks[w] === "bye") { x.textAlign = "center"; x.fillStyle = "#07070f"; x.font = osw(700, 15); x.fillText("BYE", sx + sq / 2, top + sq / 2 + 6) }
    sx += sq + gap
  }
  x.fillStyle = "#6a6a80"; x.font = osw(500, 22); x.letterSpacing = "2px"
  const regW = 14 * sq + 13 * gap, left = (W - total) / 2
  x.fillText("REGULAR SEASON", left + regW / 2, top + sq + 36)
  x.fillText("PLAYOFFS", left + regW + split + (3 * sq + 2 * gap) / 2, top + sq + 36)
  x.letterSpacing = "0px"

  // Lineup
  const lx = 70, lw = W - 140, ly = 622, rh = 70
  box(lx, ly, lw, rh * c.lineup.length, 22, "#ffffff08")
  c.lineup.forEach((p, k) => {
    const y = ly + k * rh
    if (k) { x.fillStyle = "#ffffff10"; x.fillRect(lx + 20, y, lw - 40, 2) }
    box(lx + 22, y + 15, 96, 40, 10, POS_COLOR[p.pos] || "#555")
    x.textAlign = "center"; x.fillStyle = "#fff"; x.font = osw(700, 24); x.letterSpacing = "2px"
    x.fillText(p.pos, lx + 70, y + 44); x.letterSpacing = "0px"
    x.textAlign = "left"; x.fillStyle = "#e8e8f0"; x.font = sans(600, 34)
    x.fillText(fit(p.name, lw - 190), lx + 140, y + 47)
  })

  x.textAlign = "center"; x.fillStyle = GOLD; x.font = osw(500, 34); x.letterSpacing = "2px"
  x.fillText("TRIVIALSPORTS.COM", W / 2, H - 50)

  const blob = await new Promise(res => cv.toBlob(res, "image/png"))
  return new File([blob], "league-winner.png", { type: "image/png" })
}

// Daily leaderboard, arcade style: no account, just a name. Scores live in the Supabase table lw_scores.
// Order: playoff rounds won, then made the playoffs, then wins, then regular-season points.
const BLOCK = /fuck|shit|cunt|nigg|fag|bitch|dick|cock|pussy|whore|slut|rape|nazi|hitler|retard/i
const cleanName = t => t.replace(/[^A-Za-z0-9 ._-]/g, "").replace(/\s+/g, " ").slice(0, 12)
const resultLabel = r => r.rounds === 3 ? "Champ 🏆" : r.made ? ["Lost R1", "Lost Semis", "Lost Final"][r.rounds] : "Missed"
const rankSort = (a, b) => b.rounds - a.rounds || b.made - a.made || b.wins - a.wins || b.points - a.points

const isoDay = seed => `${String(seed).slice(0, 4)}-${String(seed).slice(4, 6)}-${String(seed).slice(6, 8)}`
const savedName = () => { try { return localStorage.getItem("lw-name") || "" } catch { return "" } }

// Post a daily score; returns the new row id (or throws). Used by the leaderboard and by the record pop-up.
async function postDaily(seed, name, mine) {
  const { data, error } = await supabase.from("lw_scores").insert({ day: isoDay(seed), name, ...mine }).select("id").single()
  if (error) throw error
  store.set("lw-posted-" + seed, data.id)
  return data.id
}

// part "form": the name box, shown right under the result until you post. part "table": today's standings.
function Leaderboard({ seed, mine, part, onPosted }) {
  const day = isoDay(seed)
  const postedKey = "lw-posted-" + seed
  const [rows, setRows] = useState(null)
  const [name, setName] = useState(savedName)
  const [posted, setPosted] = useState(() => store.get(postedKey))
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState("")

  async function load() {
    const { data, error } = await supabase.from("lw_scores").select("id,name,wins,losses,made,rounds,points").eq("day", day).limit(1000)
    setRows(error ? [] : data.sort(rankSort))
  }
  useEffect(() => { if (part === "table") load() }, [day])   // eslint-disable-line react-hooks/exhaustive-deps

  async function post(e) {
    e.preventDefault()
    const n = cleanName(name).trim()
    if (!n) return setMsg("Enter a name")
    if (BLOCK.test(n.replace(/[^a-z]/gi, ""))) return setMsg("Pick a different name")
    setBusy(true); setMsg("")
    let id
    try { id = await postDaily(seed, n, mine) } catch { setBusy(false); return setMsg("Couldn't post. Try again.") }
    setBusy(false)
    try { localStorage.setItem("lw-name", n) } catch { /* private mode */ }
    setPosted(id)
    onPosted?.()
  }

  if (part === "form") return posted ? null : (
    <div className="lb-post">
      <b>Post to today's leaderboard</b>
      <form className="lb-form" onSubmit={post}>
        <input className="lb-input" value={name} maxLength={12} placeholder="Your name" autoComplete="nickname"
          onChange={e => setName(cleanName(e.target.value))} />
        <button className="ff-btn" disabled={busy}>{busy ? "Posting…" : "Post score"}</button>
      </form>
      {msg && <p className="lb-msg">{msg}</p>}
    </div>
  )

  const myRank = rows && posted ? rows.findIndex(r => r.id === posted) + 1 : 0
  const top = rows ? rows.slice(0, 25) : []
  return (
    <div className="lb">
      <h2 className="ff-h2">Today's leaderboard</h2>
      {rows === null ? <p className="ff-note">Loading…</p> : rows.length === 0 ? <p className="ff-note">No scores yet today. Be the first.</p> : (
        <div className="lb-table">
          {top.map((r, k) => (
            <div key={r.id} className={"lb-row" + (r.id === posted ? " me" : "")}>
              <span className="lb-rank">{k + 1}</span><span className="lb-name">{r.name}</span>
              <span>{r.wins}-{r.losses}</span><span className="lb-res">{resultLabel(r)}</span><span className="lb-pts">{Math.round(r.points)}</span>
            </div>
          ))}
          {myRank > 25 && (
            <div className="lb-row me"><span className="lb-rank">{myRank}</span><span className="lb-name">{rows[myRank - 1].name}</span>
              <span>{mine.wins}-{mine.losses}</span><span className="lb-res">{resultLabel(mine)}</span><span className="lb-pts">{Math.round(mine.points)}</span></div>
          )}
        </div>
      )}
      {rows && rows.length > 0 && <p className="lb-foot">{rows.length} {rows.length === 1 ? "player" : "players"} today · ties broken by points scored</p>}
    </div>
  )
}

// Hall of Fame: every perfect season (14-0, then the bye and two playoff wins), daily or Free Play. Table lw_hof.
function HallOfFame({ gameKey, entry }) {
  const postedKey = "lw-hof-" + gameKey
  const [rows, setRows] = useState(null)
  const [count, setCount] = useState(0)
  const [name, setName] = useState(savedName)
  const [posted, setPosted] = useState(() => store.get(postedKey))
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState("")

  async function load() {
    const { data, error, count: n } = await supabase.from("lw_hof").select("*", { count: "exact" })
      .order("points", { ascending: false }).order("created_at", { ascending: true }).limit(25)
    setRows(error ? [] : data); setCount(error ? 0 : n || data.length)
  }
  useEffect(() => { load() }, [])   // eslint-disable-line react-hooks/exhaustive-deps

  async function post(e) {
    e.preventDefault()
    const n = cleanName(name).trim()
    if (!n) return setMsg("Enter a name")
    if (BLOCK.test(n.replace(/[^a-z]/gi, ""))) return setMsg("Pick a different name")
    setBusy(true); setMsg("")
    let { data, error } = await supabase.from("lw_hof").insert({ name: n, ...entry }).select("id").single()
    if (error) ({ data, error } = await supabase.from("lw_hof").insert({ name: n, ...entry, detail: undefined }).select("id").single())   // table without the detail column
    setBusy(false)
    if (error) return setMsg("Couldn't post. Try again.")
    try { localStorage.setItem("lw-name", n) } catch { /* private mode */ }
    store.set(postedKey, data.id); setPosted(data.id)
    load()
  }

  return (
    <div className="lb">
      <h3 className="hof-sec">Perfect Seasons</h3>
      {entry && !posted && (
        <form className="lb-form hof-form" onSubmit={post}>
          <input className="lb-input" value={name} maxLength={12} placeholder="Your name" autoComplete="nickname"
            onChange={e => setName(cleanName(e.target.value))} />
          <button className="ff-btn" disabled={busy}>{busy ? "Posting…" : "Enter the Hall"}</button>
        </form>
      )}
      {msg && <p className="lb-msg">{msg}</p>}
      {rows === null ? <p className="ff-note">Loading…</p> : rows.length === 0 ? <p className="ff-note">Nobody yet. Go undefeated to be the first.</p> : (
        <RecList rows={rows.map(r => ({ ...r, value: r.points }))} mine={[posted]} />
      )}
      {count > 0 && <p className="lb-foot">{count} perfect {count === 1 ? "season" : "seasons"} so far{count > rows.length ? " · top 25 shown" : ""}</p>}
    </div>
  )
}

// ---------- All-time records (table lw_records): top 5 seasons by points (champions only) and top 5 single weeks ----------
const REC = {
  season: { title: "Top Seasons", rules: "Most regular-season points by a league champion.", label: "season" },
  week: { title: "Top Weeks", rules: "Highest single-week score, playoffs included.", label: "single-week score" },
}
const REC_TOP = 5
const topRecords = kind => supabase.from("lw_records").select("*")
  .eq("kind", kind).order("value", { ascending: false }).order("created_at", { ascending: true }).limit(REC_TOP)

// The current top 5s, fetched when a season starts playing so the record pop-up can open the moment it ends.
const recCache = {}
const loadTop = (kind, fresh) => {
  if (fresh || !recCache[kind]) recCache[kind] = topRecords(kind).then(res => { if (res.error) delete recCache[kind]; return res })
  return recCache[kind]
}

function Records({ kind }) {
  const [rows, setRows] = useState(null)
  useEffect(() => { topRecords(kind).then(({ data, error }) => setRows(error ? [] : data)) }, [kind])
  return (
    <div className="lb">
      <h3 className="hof-sec">{REC[kind].title}</h3>
      <p className="hof-rules">{REC[kind].rules}</p>
      {rows === null ? <p className="ff-note">Loading…</p> : rows.length === 0 ? <p className="ff-note">No records yet.</p> : (
        <RecList rows={rows} mine={store.get("lw-rec-ids") || []} />
      )}
    </div>
  )
}

// One ranked list: # · Name (record) · Daily · Date · Score, each row opening to the team breakdown.
function RecList({ rows, mine }) {
  const [open, setOpen] = useState(null)
  const fmt = d => new Date(d + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" })
  return (
    <div className="lb-table">
          {rows.map((r, k) => {
            // Today's daily picks stay hidden until tomorrow, so the record doesn't give away today's answers.
            const hide = r.daily && r.day === isoDay(todayKey())
            return (
              <div key={r.id} className={"hof-row rec-row" + (mine.includes(r.id) ? " me" : "") + (open === r.id ? " open" : "")}>
                <button className="rec-head" aria-expanded={open === r.id} onClick={() => setOpen(open === r.id ? null : r.id)}>
                  <span className="lb-rank">{k + 1}</span>
                  <span className="lb-name">{r.name}{r.wins != null && <span className="rec-wl"> ({r.wins}-{r.losses})</span>}</span>
                  {r.daily && <span className="hof-tag">Daily</span>}
                  <span className="hof-date">{fmt(r.day)}{r.week ? ` · Wk ${r.week}` : ""}</span>
                  <b className="rec-val">{Number(r.value).toFixed(1)}</b>
                  <span className="rec-caret">▾</span>
                </button>
                {open === r.id && (
                  <div className="rec-team">
                    {SLOTS.map(([slot], j) => {
                      const d = r.detail && !hide ? r.detail[j] : null
                      return (
                        <div key={j} className="rec-trow">
                          <span className={"ff-pos p-" + slot}>{slot}</span>
                          <span className="rec-tname">{d?.streamed ? <>Streamed <em>· {d.name} {d.streamed === "on bye" ? "on bye" : "out"}</em></> : (d ? d.name : r.lineup[j])}</span>
                          {d && <><span className="rec-tyr">{d.team} · {d.year}</span><b>{d.pts.toFixed(1)}</b></>}
                        </div>
                      )
                    })}
                    {!r.detail && <p className="rec-hidden">Saved before years and points were added.</p>}
                    {r.detail && hide && <p className="rec-hidden">Years and points show tomorrow, so today's daily isn't spoiled.</p>}
                  </div>
                )}
              </div>
            )
          })}
    </div>
  )
}

// After a season: if it made either top 5, pop up and let the player claim it.
// One pop-up, one name, for everything this season earned: records, a perfect season, today's daily board.
function RecordCheck({ gameKey, cand, daily, perfect, onView }) {
  const doneKey = "lw-rec-" + gameKey
  const hofKey = "lw-hof-" + gameKey
  const needPerfect = !!perfect && !store.get(hofKey)
  const [hits, setHits] = useState([])          // [{kind, value, week, rank}]
  const [open, setOpen] = useState(false)
  const [done, setDone] = useState(() => store.get(doneKey))
  const [name, setName] = useState(savedName)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState("")

  useEffect(() => {
    if (done) return
    let live = true
    const want = [cand.season != null && { kind: "season", value: cand.season, week: null },
                  cand.week && { kind: "week", value: cand.week.value, week: cand.week.week }].filter(Boolean)
    Promise.all(want.map(w => loadTop(w.kind).then(({ data, error }) => {
      if (error) return null
      const rank = data.filter(r => Number(r.value) >= w.value).length + 1
      return rank <= REC_TOP ? { ...w, rank } : null
    }))).then(res => { if (!live) return; const h = res.filter(Boolean); setHits(h); if (h.length || needPerfect) setOpen(true) })
    return () => { live = false }
  }, [])   // eslint-disable-line react-hooks/exhaustive-deps

  async function claim(e) {
    e.preventDefault()
    const n = cleanName(name).trim()
    if (!n) return setMsg("Enter a name")
    if (BLOCK.test(n.replace(/[^a-z]/gi, ""))) return setMsg("Pick a different name")
    setBusy(true); setMsg("")
    const rows = hits.map(h => ({ kind: h.kind, value: h.value, week: h.week, name: n, day: cand.day, daily: cand.daily, lineup: cand.lineup,
      detail: h.kind === "season" ? cand.seasonDetail : cand.weekDetail, ...(h.kind === "season" ? { wins: cand.wins, losses: cand.losses } : {}) }))
    let data = [], error = null
    if (rows.length) ({ data, error } = await supabase.from("lw_records").insert(rows).select("id"))
    // If the table is missing a newer column, retry without it.
    if (error) ({ data, error } = await supabase.from("lw_records").insert(rows.map(({ wins, losses, ...x }) => x)).select("id"))
    if (error) ({ data, error } = await supabase.from("lw_records").insert(rows.map(({ wins, losses, detail, ...x }) => x)).select("id"))
    setBusy(false)
    if (error) return setMsg("Couldn't save. Try again.")
    try { localStorage.setItem("lw-name", n) } catch { /* private mode */ }
    if (needPerfect) {
      let res = await supabase.from("lw_hof").insert({ name: n, ...perfect }).select("id").single()
      if (res.error) res = await supabase.from("lw_hof").insert({ name: n, ...perfect, detail: undefined }).select("id").single()
      if (!res.error) store.set(hofKey, res.data.id)
    }
    // A daily game also goes on today's leaderboard under the same name, so the pop-up doesn't make people miss it.
    if (daily && !store.get("lw-posted-" + daily.seed)) { try { await postDaily(daily.seed, n, daily.mine) } catch { /* they can still post below */ } }
    store.set("lw-rec-ids", [...(store.get("lw-rec-ids") || []), ...data.map(d => d.id)])
    store.set(doneKey, true); setDone(true); setOpen(false)
    onView()
  }

  if (done || !(hits.length || needPerfect)) return null
  const ord = n => ["", "#1", "#2", "#3", "#4", "#5"][n]
  return <>
    {!open && (
      <div className="hof-banner">
        <b>{needPerfect ? "🏆 Perfect season!" : "📈 All-time record!"}</b>
        <span>{[...(needPerfect ? ["Hall of Fame"] : []), ...hits.map(h => `${ord(h.rank)} ${REC[h.kind].label}`)].join(" · ")}</span>
        <button className="ff-btn" onClick={() => setOpen(true)}>Claim it</button>
      </div>
    )}
    {open && (
      <div className="rec-modal" role="dialog" aria-modal="true" onClick={e => { if (e.target === e.currentTarget) setOpen(false) }}>
        <form className="rec-box" onSubmit={claim}>
          <div className="rec-big">You did it!</div>
          {needPerfect && <p className="rec-line"><b>🏆 Perfect season</b>: 14-0 and a title</p>}
          {hits.map(h => (
            <p key={h.kind} className="rec-line">
              <b>{ord(h.rank)}</b> all-time {REC[h.kind].label}: <b>{h.value.toFixed(1)}</b>{h.week ? ` (week ${h.week})` : ""}
            </p>
          ))}
          <p className="rec-sub">Put your name in the Hall of Fame.{daily && !store.get("lw-posted-" + daily.seed) ? " Your score also goes on today's daily leaderboard." : ""}</p>
          <input className="lb-input" value={name} maxLength={12} placeholder="Your name" autoComplete="nickname" autoFocus
            onChange={e => setName(cleanName(e.target.value))} />
          {msg && <p className="lb-msg">{msg}</p>}
          <button className="ff-btn" disabled={busy}>{busy ? "Saving…" : "Enter the Hall"}</button>
          <button type="button" className="ff-btn ghost" onClick={() => setOpen(false)}>Not now</button>
        </form>
      </div>
    )}
  </>
}

// ---------- Holiday mode (Thanksgiving through New Year's Day) ----------
// Rolls are single holiday games (Alvin Kamara, Christmas 2020). Draft 9; your score is what they scored that day.
// Data: public/data/holiday.json [name, pos, holiday, date, team, opponent, points, stat line], loaded on first open.
// Scores: Supabase table lw_holiday (today's daily board + an all-time top 10).
const HOLS = { TE: "Thanksgiving Eve", T: "Thanksgiving", BF: "Black Friday", CE: "Christmas Eve", C: "Christmas Day", NYE: "New Year's Eve", NYD: "New Year's Day" }
function holidaySeason() {
  const d = new Date(), m = d.getMonth() + 1
  return (m === 11 && d.getDate() >= 20) || m === 12 || (m === 1 && d.getDate() === 1)
}
let holidayData = null
// Two short lines: "Christmas Day 2020" and "NO vs MIN"
const PerfWhen = ({ p, cls }) => <><span className={cls}>{HOLS[p[2]]} {p[3].slice(0, 4)}</span><span className={cls}>{p[4]} {p[5]}</span></>

// Gentle snowfall behind the holiday game: a fixed canvas that ignores taps; still for reduced-motion users.
function Snow() {
  const ref = useRef(null)
  useEffect(() => {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return
    const cv = ref.current, x = cv.getContext("2d")
    let w, h, raf
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    const size = () => { w = window.innerWidth; h = window.innerHeight; cv.width = w * dpr; cv.height = h * dpr; x.setTransform(dpr, 0, 0, dpr, 0, 0) }
    size(); window.addEventListener("resize", size)
    const flakes = Array.from({ length: Math.round(Math.min(70, window.innerWidth / 12)) }, () => ({
      x: Math.random() * w, y: Math.random() * h, r: 1 + Math.random() * 2.2, v: 0.25 + Math.random() * 0.6, d: Math.random() * Math.PI * 2,
    }))
    const tick = () => {
      x.clearRect(0, 0, w, h); x.fillStyle = "rgba(255,255,255,0.55)"
      for (const f of flakes) {
        f.y += f.v; f.d += 0.01; f.x += Math.sin(f.d) * 0.3
        if (f.y > h + 4) { f.y = -4; f.x = Math.random() * w }
        x.beginPath(); x.arc(f.x, f.y, f.r, 0, Math.PI * 2); x.fill()
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => { cancelAnimationFrame(raf); window.removeEventListener("resize", size) }
  }, [])
  return <canvas ref={ref} className="hd-snow" aria-hidden="true" />
}

function HolidayGame({ trackPlay }) {
  const [perfs, setPerfs] = useState(holidayData)
  const [err, setErr] = useState(false)
  const [g, setG] = useState(null)
  const [lbKey, setLbKey] = useState(0)

  useEffect(() => {
    if (holidayData) return
    fetch("/data/holiday.json").then(r => r.json()).then(d => {
      const byPos = {}
      d.perfs.forEach((p, i) => { (byPos[p[1]] = byPos[p[1]] || []).push(i) })
      holidayData = { list: d.perfs, byPos }
      setPerfs(holidayData)
    }).catch(() => setErr(true))
  }, [])
  useEffect(() => { if (perfs && !g) begin("daily") }, [perfs])   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (g?.seed != null) window.scrollTo(0, 0) }, [g?.seed])

  // One performance per open position. A player (or defense) already drafted, or already in this roll,
  // can't come up again from a different game.
  function roll(st) {
    const open = new Set(), names = new Set(st.slots.filter(x => x !== null).map(i => perfs.list[i][0]))
    SLOTS.forEach(([, ok], k) => { if (st.slots[k] === null) ok.forEach(p => open.add(p)) })
    return ROLL_POS.filter(p => open.has(p)).map(pos => {
      const L = perfs.byPos[pos]
      let pick = L.find(i => !names.has(perfs.list[i][0]))
      for (let t = 0; t < 200; t++) { const i = L[Math.floor(st.rand() * L.length)]; if (!names.has(perfs.list[i][0])) { pick = i; break } }
      names.add(perfs.list[pick][0])
      return pick
    })
  }
  function begin(m) {
    const seed = m === "daily" ? todayKey() : Math.floor(Math.random() * 1e9)
    const st = { mode: m, seed, rand: rng(seed + 7), slots: Array(SLOTS.length).fill(null), rerolls: 1, roll: [] }
    st.roll = roll(st)
    const saved = m === "daily" ? store.get("lwh-" + seed) : null
    setG(saved ? { ...st, slots: saved, roll: [] } : st)
  }
  function pick(i) {
    trackPlay()
    const pos = perfs.list[i][1], slots = [...g.slots]
    slots[SLOTS.findIndex(([, ok], k) => slots[k] === null && ok.includes(pos))] = i
    const st = { ...g, slots }
    if (slots.every(x => x !== null)) { if (g.mode === "daily") store.set("lwh-" + g.seed, slots); setG({ ...st, roll: [] }) }
    else setG({ ...st, roll: roll(st) })
  }

  if (err) return <><Snow /><p className="ff-note">Couldn't load the holiday games. Try refreshing.</p></>
  if (!perfs || !g) return <><Snow /><p className="ff-note">Loading holiday games…</p></>
  const L = perfs.list, done = g.slots.every(x => x !== null)
  const total = Math.round(g.slots.reduce((a, i) => a + (i === null ? 0 : L[i][6]), 0) * 10) / 10
  const detail = done ? SLOTS.map(([slot], k) => { const p = L[g.slots[k]]; return { slot, name: p[0], hol: p[2], date: p[3], team: p[4], opp: p[5], pts: p[6], line: p[7] } }) : null

  return <>
    <Snow />
    <p className="ff-step">{done ? "" : <>Draft holiday performances, from Thanksgiving Eve and Black Friday through New Year's Day. Your score is what they put up that day. <span>{g.slots.filter(x => x === null).length} to go</span></>}</p>
    {!done && <>
      <div className="ff-roll">
        {g.roll.map(i => (
          <button key={i} className="ff-card" onClick={() => pick(i)}>
            <span className={"ff-pos p-" + L[i][1]}>{L[i][1]}</span>
            <b>{L[i][0]}</b>
            <span className="hd-whenbox"><PerfWhen p={L[i]} cls="hd-when" /></span>
          </button>
        ))}
      </div>
      <button className="ff-btn ghost" disabled={g.rerolls === 0} onClick={() => setG({ ...g, rerolls: 0, roll: roll(g) })}>
        {g.rerolls ? "Reroll (1 left)" : "No rerolls left"}
      </button>
      <button className="ff-btn ghost hd-lbbtn" onClick={() => document.getElementById("hd-boards")?.scrollIntoView({ behavior: "smooth" })}>
        🏆 Leaderboards
      </button>
    </>}

    {done && <>
      <div className="ff-record">{total.toFixed(1)}</div>
      <div className="ff-outcome">{g.mode === "daily" ? "Holiday points · today's game" : "Holiday points"}</div>
      <HolidayBoards part="form" key={"f" + g.mode + g.seed} g={g} total={total} detail={detail} onPosted={() => setLbKey(x => x + 1)} />
    </>}

    <div className="ff-lineup">
      {SLOTS.map(([label], k) => {
        const i = g.slots[k], p = i === null ? null : L[i]
        return (
          <div key={k} className="ff-row hd-row">
            <span className={"ff-pos p-" + label}>{label}</span>
            <span className="ff-name">{p ? <>{p[0]}<PerfWhen p={p} cls="hd-sub" />{done && <small className="hd-line">{p[7]}</small>}</> : <em>empty</em>}</span>
            {done && <span className="ff-pts"><b>{p[6].toFixed(1)}</b></span>}
          </div>
        )
      })}
    </div>

    {done && <div className="ff-actions">
      <button className="ff-btn" onClick={() => begin("free")}>{g.mode === "daily" ? "Free Play" : "Play again"}</button>
    </div>}
    {/* Boards are always visible; lineups stay hidden until your own draft is done so today's picks aren't spoiled. */}
    <div id="hd-boards">
      <HolidayBoards part="tables" key={g.mode + g.seed + "-" + lbKey} g={g} total={total} detail={detail} locked={!done} />
    </div>
  </>
}

// part "form": the name box under the score (daily always; Free Play only if it makes the top 10). part "tables": the boards.
function HolidayBoards({ g, total, detail, onPosted, part, locked }) {
  const postedKey = "lwh-posted-" + g.mode + "-" + g.seed
  const [today, setToday] = useState(null)
  const [top, setTop] = useState(null)
  const [open, setOpen] = useState(null)
  const [name, setName] = useState(savedName)
  const [posted, setPosted] = useState(() => store.get(postedKey))
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState("")
  const day = isoDay(g.mode === "daily" ? g.seed : todayKey())

  useEffect(() => {
    supabase.from("lw_holiday").select("*").eq("day", isoDay(todayKey())).eq("daily", true).order("score", { ascending: false }).limit(25)
      .then(({ data, error }) => setToday(error ? [] : data))
    supabase.from("lw_holiday").select("*").order("score", { ascending: false }).order("created_at", { ascending: true }).limit(10)
      .then(({ data, error }) => setTop(error ? [] : data))
  }, [])

  const makesTop = top && (top.length < 10 || total > Number(top[top.length - 1].score))
  const canPost = !posted && (g.mode === "daily" || makesTop)

  async function post(e) {
    e.preventDefault()
    const n = cleanName(name).trim()
    if (!n) return setMsg("Enter a name")
    if (BLOCK.test(n.replace(/[^a-z]/gi, ""))) return setMsg("Pick a different name")
    setBusy(true); setMsg("")
    const { data, error } = await supabase.from("lw_holiday").insert({ day, name: n, daily: g.mode === "daily", score: total, lineup: detail }).select("id").single()
    setBusy(false)
    if (error) return setMsg("Couldn't post. Try again.")
    try { localStorage.setItem("lw-name", n) } catch { /* private mode */ }
    store.set(postedKey, data.id); setPosted(data.id)
    onPosted()
  }

  const fmt = d => new Date(d + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" })
  const list = (rows, showDay) => (
    <div className="lb-table">
      {rows.map((r, k) => (
        <div key={r.id} className={"hof-row rec-row" + (r.id === posted ? " me" : "") + (open === r.id ? " open" : "")}>
          <button className="rec-head" disabled={locked} onClick={() => setOpen(open === r.id ? null : r.id)}>
            <span className="lb-rank">{k + 1}</span>
            <span className="lb-name">{r.name}</span>
            {showDay && r.daily && <span className="hof-tag">Daily</span>}
            {showDay && <span className="hof-date">{fmt(r.day)}</span>}
            <b className="rec-val">{Number(r.score).toFixed(1)}</b>
            {!locked && <span className="rec-caret">▾</span>}
          </button>
          {open === r.id && !locked && (
            <div className="rec-team">
              {(r.lineup || []).map((d, j) => (
                <div key={j} className="rec-trow">
                  <span className={"ff-pos p-" + d.slot}>{d.slot}</span>
                  <span className="rec-tname">{d.name} <em className="hd-em">{HOLS[d.hol]} {d.date.slice(0, 4)}{d.team ? <><br />{d.team} {d.opp}</> : ""}</em></span>
                  <b>{Number(d.pts).toFixed(1)}</b>
                </div>
              ))}
            </div>
          )}
        </div>
      ))}
    </div>
  )

  if (part === "form") return canPost ? (
      <div className="lb-post">
        <b>{g.mode === "daily" ? "Post to today's holiday board" : "You made the all-time top 10!"}</b>
        <form className="lb-form" onSubmit={post}>
          <input className="lb-input" value={name} maxLength={12} placeholder="Your name" autoComplete="nickname"
            onChange={e => setName(cleanName(e.target.value))} />
          <button className="ff-btn" disabled={busy}>{busy ? "Posting…" : "Post score"}</button>
        </form>
        {msg && <p className="lb-msg">{msg}</p>}
      </div>
    ) : null

  return <>
    {locked && <p className="ff-note">Finish your draft to see everyone's lineups.</p>}
    <div className="lb">
      <h2 className="ff-h2">Today's holiday board</h2>
      {today === null ? <p className="ff-note">Loading…</p> : today.length === 0 ? <p className="ff-note">No scores yet today.</p> : list(today, false)}
    </div>
    <div className="lb">
      <h2 className="ff-h2">All-time top 10</h2>
      {top === null ? <p className="ff-note">Loading…</p> : top.length === 0 ? <p className="ff-note">No scores yet.</p> : list(top, true)}
    </div>
  </>
}

// Title as big as the space beside the trophy allows (up to 64px); tagline shrunk to the same width.
function useFitTitle(hasBtn) {
  const head = useRef(null), title = useRef(null), sub = useRef(null), btn = useRef(null)
  useLayoutEffect(() => {
    const fit = () => {
      const h = head.current, t = title.current, sb = sub.current
      if (!h || !t || !sb) return
      t.style.fontSize = "40px"
      const avail = h.clientWidth - (btn.current ? btn.current.offsetWidth + 12 : 0)
      t.style.fontSize = Math.min(64, 40 * avail / t.scrollWidth) + "px"
      sb.style.fontSize = "16px"
      sb.style.fontSize = 16 * t.scrollWidth / sb.scrollWidth + "px"
    }
    fit()
    document.fonts?.ready.then(fit)
    window.addEventListener("resize", fit)
    return () => window.removeEventListener("resize", fit)
  }, [hasBtn])
  return { head, title, sub, btn }
}

function Shell({ children, onHof }) {
  const fitRefs = useFitTitle(!!onHof)
  return (
    <div className="ff">
      <Helmet>
        <title>League Winner – Fantasy Football Game – Trivial Sports</title>
        <meta name="description" content="Draft a fantasy football lineup from random rolls, pick each player's season from memory, then see if your team can win the league. New lineup every day." />
        <link href="https://fonts.googleapis.com/css2?family=Oswald:wght@500;700&display=swap" rel="stylesheet" />
      </Helmet>
      <style>{css}</style>
      <div className="ff-wrap">
        <div className="ff-head" ref={fitRefs.head}>
          <div className="ff-titles">
            <h1 ref={fitRefs.title}>League Winner</h1>
            <p className="ff-sub" ref={fitRefs.sub}>Draft your team. Pick the years. Know ball. Win it all.</p>
          </div>
          {onHof && (
            <button className="ff-hofbtn" ref={fitRefs.btn} onClick={onHof} aria-label="Hall of Fame">
              <svg viewBox="0 0 100 46" aria-hidden="true">
                <path id="hof-arc" d="M 2 44 Q 50 -4 98 44" fill="none" />
                <text><textPath href="#hof-arc" startOffset="50%" textAnchor="middle">HALL OF FAME</textPath></text>
              </svg>
              <span>🏆</span>
            </button>
          )}
        </div>
        {children}
      </div>
    </div>
  )
}

const css = `
.ff{min-height:100vh;background:#07070f;color:#e8e8f0;padding:72px 12px 40px;font-family:Inter,system-ui,sans-serif}
.ff-wrap{max-width:560px;margin:0 auto}
.ff h1{display:inline-block;white-space:nowrap;font:700 40px/1.05 Oswald,sans-serif;margin:0;letter-spacing:1px;text-transform:uppercase;color:#fff}
.ff-titles{min-width:0}
.ff-sub{display:inline-block;white-space:nowrap;color:${GOLD};font:16px/1.4 Georgia,serif;margin:4px 0 0}
.ff-modes{display:inline-flex;border:1px solid #ffffff1f;border-radius:10px;overflow:hidden;margin-bottom:14px}
.ff-mode{background:none;border:0;color:#8a8aaa;padding:9px 18px;font:700 13px Oswald,sans-serif;letter-spacing:1.5px;text-transform:uppercase;cursor:pointer;min-height:40px}
.ff-mode.on{background:${GOLD}22;color:${GOLD}}
.ff-step{font-size:15px;margin:4px 0 10px}.ff-step span{color:#8a8aaa;font-size:13px;margin-left:6px}
.ff-roll{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-bottom:10px}
.ff-card{display:flex;flex-direction:column;align-items:flex-start;gap:6px;text-align:left;background:linear-gradient(135deg,#0d0d1f,#12122a);border:1px solid #ffffff14;border-radius:12px;padding:12px;color:#fff;cursor:pointer;min-height:76px;font:inherit}
.ff-card:hover{border-color:${GOLD}88}.ff-card b{font-size:15px;line-height:1.2}
.ff-pos{display:inline-block;flex:none;width:46px;box-sizing:border-box;text-align:center;border-radius:6px;padding:3px 6px;font:700 11px Oswald,sans-serif;letter-spacing:1px;background:#ffffff14;color:#fff}
.p-QB{background:#c0392b}.p-RB{background:#16a085}.p-WR{background:#2980b9}.p-TE{background:#d35400}.p-FLEX{background:#7f8c8d}.p-K{background:#8e44ad}.p-DST{background:#2c3e50}
.ff-btn{border:0;border-radius:10px;min-height:44px;padding:0 18px;font:700 14px Oswald,sans-serif;letter-spacing:1.5px;text-transform:uppercase;background:${GOLD};color:#07070f;cursor:pointer;margin:6px 0}
.ff-btn.ghost{background:transparent;color:${GOLD};border:1px solid ${GOLD}66}
.ff-btn:disabled{opacity:.4;cursor:default}
.ff-lineup{border:1px solid #ffffff14;border-radius:12px;overflow:hidden;margin:10px 0}
.ff-row{display:flex;align-items:center;gap:10px;padding:8px 10px;border-bottom:1px solid #ffffff0d;min-height:46px}
.ff-row:last-child{border-bottom:0}
.ff-name{flex:1;font-size:15px;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.ff-name em{color:#55556a}
.ff-year{flex:none;width:118px;background:#07070f;color:#fff;border:1px solid ${GOLD}66;border-radius:8px;padding:8px;font-size:15px;min-height:40px}
.ff-pts{color:#8a8aaa;font-size:13px;white-space:nowrap}.ff-pts b{color:#fff;font-size:15px}
.ff-pts.led,.ff-pts.led b{color:${GOLD}}.ff-ledfoot{color:${GOLD};font-size:13px;margin:-2px 0 12px}
.ff-record{font:700 64px/1 Oswald,sans-serif;text-align:center;margin:16px 0 8px;color:#fff}
.ff-weeks{display:grid;grid-template-columns:1fr;gap:6px}
.ff-weeks .ff-wk{grid-template-columns:44px 1fr 56px 56px 18px}.ff-weeks .ff-wk b{grid-column:3}
.ff-wk{display:grid;grid-template-columns:44px 1fr 1fr 18px;align-items:center;gap:4px;font-size:13px;padding:7px 9px;border-radius:8px;background:#0d0d1f}
.ff-wk.w{box-shadow:inset 3px 0 0 #2ecc71}.ff-wk.l{box-shadow:inset 3px 0 0 #e74c3c}
.ff-wk span{color:#8a8aaa}.ff-wk i{font-style:normal;font-weight:700}.ff-wk.w i{color:#2ecc71}.ff-wk.l i{color:#e74c3c}
.ff-outcome{text-align:center;font:700 18px Oswald,sans-serif;letter-spacing:1px;text-transform:uppercase;color:#8a8aaa;margin-bottom:6px}
.ff-outcome.champ{color:${GOLD}}
.ff-tb{text-align:center;color:#8a8aaa;font-size:13px;margin:-2px 0 8px}
.ff-po{display:grid;gap:6px}.ff-po .ff-wk{grid-template-columns:44px 1fr 56px 56px 18px}
.ff-round{color:#fff!important;font-weight:600}
.ff-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}
.ff-h2{font:700 18px Oswald,sans-serif;letter-spacing:1px;text-transform:uppercase;margin:20px 0 0}
.lb-form{display:flex;gap:8px;margin:10px 0 4px}.lb-form .ff-btn{margin:0}
.lb-input{flex:1;min-width:0;background:#0d0d1f;color:#fff;border:1px solid ${GOLD}66;border-radius:10px;padding:0 12px;font:700 16px Oswald,sans-serif;letter-spacing:1.5px;text-transform:uppercase;min-height:44px}
.lb-msg{color:#e74c3c;font-size:13px;margin:4px 0}
.lb-table{border:1px solid #ffffff14;border-radius:12px;overflow:hidden;margin-top:10px}
.lb-row{display:grid;grid-template-columns:28px 1fr 44px 82px 40px;gap:6px;align-items:center;padding:9px 10px;font-size:14px;border-bottom:1px solid #ffffff0d}
.lb-row:last-child{border-bottom:0}.lb-row.me{background:${GOLD}1f}
.lb-rank{color:#8a8aaa;font:700 14px Oswald,sans-serif}.lb-name{font:700 15px Oswald,sans-serif;letter-spacing:1px;text-transform:uppercase;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.lb-res{color:#8a8aaa;font-size:13px}.lb-pts{text-align:right;color:#8a8aaa}
.lb-foot{color:#6a6a80;font-size:12px;margin:6px 0 0}
.ff-hint{color:#8a8aaa;font-size:13px;margin:2px 0 8px}
.ff-wk.tap{cursor:pointer;-webkit-tap-highlight-color:transparent}.ff-wk.tap:hover{background:#14142c}.ff-wk.open{background:#1a1a36;outline:1px solid ${GOLD}66}
.ff-detail{grid-column:1/-1;background:#0d0d1f;border:1px solid ${GOLD}44;border-radius:10px;padding:4px 10px}
.ff-drow{display:flex;align-items:center;gap:10px;padding:6px 0;border-bottom:1px solid #ffffff0d;font-size:14px}.ff-drow:last-child{border-bottom:0}
.ff-dname{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.ff-dname em{color:#8a8aaa;font-size:12px}
.ff-drow b{font-size:15px}.ff-drow b.hi{color:#2ecc71}.ff-drow b.lo{color:#e74c3c}
.ff-h2.hof{color:${GOLD}}.hof-form .lb-input{border-color:${GOLD}}
.hof-row{padding:9px 12px;border-bottom:1px solid #ffffff0d}.hof-row:last-child{border-bottom:0}.hof-row.me{background:${GOLD}1f}
.hof-top{display:flex;align-items:center;gap:8px}.hof-top .lb-name{flex:1;min-width:0}
.hof-tag{font:700 10px Oswald,sans-serif;letter-spacing:1px;text-transform:uppercase;color:#07070f;background:${GOLD};border-radius:4px;padding:2px 6px}
.hof-date{color:#8a8aaa;font-size:12px}.hof-lineup{color:#8a8aaa;font-size:12px;line-height:1.5;margin-top:3px}
.ff-head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:16px}
.ff-hofbtn{flex:none;position:relative;width:84px;height:72px;background:none;border:0;padding:0;cursor:pointer}
.ff-hofbtn svg{position:absolute;top:0;left:0;width:84px;height:39px;overflow:visible}
.ff-hofbtn text{font:700 13px Oswald,sans-serif;letter-spacing:1.5px;fill:${GOLD}}
.ff-hofbtn span{position:absolute;left:0;right:0;bottom:2px;text-align:center;font-size:34px;line-height:1;transform-origin:50% 80%;animation:hof-pulse 2.6s ease-in-out infinite}
@keyframes hof-pulse{0%,100%{transform:scale(1);filter:drop-shadow(0 0 0 transparent)}50%{transform:scale(1.1);filter:drop-shadow(0 0 8px ${GOLD}cc)}}
.ff-hofbtn:hover span,.ff-hofbtn:focus-visible span{animation-duration:1.2s}
@media (prefers-reduced-motion:reduce){.ff-hofbtn span{animation:none;filter:drop-shadow(0 0 6px ${GOLD}99)}}
.ff-back{background:none;border:0;color:${GOLD};font:700 13px Oswald,sans-serif;letter-spacing:1px;text-transform:uppercase;padding:6px 0;cursor:pointer;min-height:40px}
.hof-hero{display:flex;flex-direction:column;align-items:center;margin:4px 0 6px}
.hof-title{font:700 34px Oswald,sans-serif;letter-spacing:1.5px;text-transform:uppercase;color:${GOLD};margin:6px 0 0;text-align:center}
.hof-owl{width:150px;height:auto}
.hof-rules{color:#c8c8d8;font-size:14px;line-height:1.55;margin:0 0 8px}
.hof-banner{display:flex;flex-direction:column;align-items:center;gap:4px;text-align:center;border:1px solid ${GOLD};background:${GOLD}14;border-radius:12px;padding:14px;margin:14px 0}
.hof-banner b{font:700 20px Oswald,sans-serif;letter-spacing:1px;text-transform:uppercase;color:${GOLD}}.hof-banner span{font-size:14px}
.ff-wk.bye{box-shadow:inset 3px 0 0 ${GOLD}}.ff-wk .ff-byetxt{grid-column:3/-1;text-align:right;color:${GOLD};font:700 14px Oswald,sans-serif;letter-spacing:1.5px;text-transform:uppercase}
.hof-sec{font:700 20px Oswald,sans-serif;letter-spacing:1px;text-transform:uppercase;color:#fff;margin:22px 0 4px}
.rec-val{color:${GOLD};font:700 16px Oswald,sans-serif}
.rec-modal{position:fixed;inset:0;z-index:50;background:#000000b3;display:flex;align-items:center;justify-content:center;padding:20px}
.rec-box{width:100%;max-width:360px;background:#0d0d1f;border:1px solid ${GOLD};border-radius:16px;padding:22px 18px;display:flex;flex-direction:column;gap:10px;text-align:center;box-shadow:0 0 40px ${GOLD}40}
.rec-box .ff-btn{width:100%;margin:0}.rec-box .lb-input{min-height:46px;text-align:center}
.rec-big{font:700 34px Oswald,sans-serif;letter-spacing:1px;text-transform:uppercase;color:${GOLD}}
.rec-line{margin:0;font-size:15px}.rec-line b{color:${GOLD}}.rec-sub{margin:2px 0;color:#a0a0bc;font-size:14px}
.lb-post{border:1px solid ${GOLD};background:${GOLD}14;border-radius:12px;padding:12px 12px 10px;margin:12px 0 4px}
.lb-post>b{display:block;text-align:center;font:700 15px Oswald,sans-serif;letter-spacing:1.5px;text-transform:uppercase;color:${GOLD}}
.lb-post .lb-form{margin:8px 0 0}
.rec-row{padding:0}.rec-head{width:100%;display:flex;align-items:center;gap:8px;background:none;border:0;color:inherit;font:inherit;text-align:left;padding:11px 12px;cursor:pointer}
.rec-head .lb-name{flex:1;min-width:0}.rec-caret{color:#6a6a80;font-size:12px;transition:transform .15s}.rec-row.open .rec-caret{transform:rotate(180deg)}
.rec-team{padding:0 12px 10px}.rec-trow{display:flex;align-items:center;gap:8px;padding:5px 0;border-top:1px solid #ffffff0d;font-size:13px}
.rec-trow .ff-pos{font-size:10px;width:40px}.rec-tname{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.rec-tname em{color:#8a8aaa;font-size:12px}
.rec-tyr{color:#8a8aaa;font-size:12px;white-space:nowrap}.rec-trow b{width:46px;text-align:right}
.rec-wl{color:#8a8aaa;font:600 12px Oswald,sans-serif;letter-spacing:.5px}
.rec-hidden{color:#8a8aaa;font-size:12px;margin:6px 0 0}
.ff-row.tap{cursor:pointer;-webkit-tap-highlight-color:transparent}.ff-logcaret{color:#6a6a80;font-size:11px;margin-left:6px}
.ff-log{background:#0d0d1f;border-top:1px solid #ffffff0d;border-bottom:1px solid #ffffff0d;padding:4px 12px 8px}
.ff-logrow{display:grid;grid-template-columns:22px 56px minmax(0,1fr) 40px;gap:8px;align-items:baseline;padding:5px 0;border-bottom:1px solid #ffffff08;font-size:12.5px}
.ff-logrow.dim{opacity:.4}.ff-logwk{color:#6a6a80}.ff-logopp{color:#a0a0bc;white-space:nowrap}.ff-logline{color:#d8d8e4;line-height:1.35;white-space:nowrap;overflow-x:auto;scrollbar-width:none;-webkit-overflow-scrolling:touch}.ff-logline::-webkit-scrollbar{display:none}.ff-logline em{color:#8a8aaa}
.ff-logrow b{text-align:right;font-size:13px}.ff-logsep{font:700 11px Oswald,sans-serif;letter-spacing:1.5px;text-transform:uppercase;color:${GOLD};padding:8px 0 2px}
.hd-whenbox{display:flex;flex-direction:column}.hd-when{color:#a0a0bc;font-size:12px;line-height:1.35}.hd-row{align-items:flex-start}.hd-lbbtn{margin-top:8px}.rec-head:disabled{cursor:default;color:inherit;opacity:1}.hd-row .ff-name{display:flex;flex-direction:column;min-width:0}
.hd-sub{color:#8a8aaa;font-size:12px;margin-top:1px}.hd-line{color:#c8c8d8;font-size:12px;margin-top:2px;white-space:nowrap;overflow-x:auto;scrollbar-width:none}
.hd-em{color:#8a8aaa;font-size:11px;font-style:normal}
.hd-snow{position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:40}
.ff-note{color:#6a6a80;font-size:12px;line-height:1.5;margin-top:16px}
`
