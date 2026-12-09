import { useState, useEffect } from "react"
import { Helmet } from "react-helmet-async"
import { usePlayCount } from "./usePlayCount.jsx"

// Data: public/data/fantasy.json, rebuilt weekly by scripts/fantasy_data.py (nflverse, 1999 on, PPR).
// players[i] = [name, pos, rollable, {season: [team, [17 weekly points]]}]; pools[season][pos] = that season's
// top starters, used for the opponent.
const GOLD = "#c8a050"
const SLOTS = [
  ["QB", ["QB"]], ["RB", ["RB"]], ["RB", ["RB"]], ["WR", ["WR"]], ["WR", ["WR"]],
  ["FLEX", ["RB", "WR", "TE"]], ["K", ["K"]], ["DST", ["DST"]],
]
const ROLL_POS = ["QB", "RB", "WR", "TE", "K", "DST"]
// A week a player didn't score (bye, injury) uses a waiver pickup instead of a zero.
const WAIVER = { QB: 14, RB: 8, WR: 8, TE: 6, K: 7, DST: 6 }
const WEEKS = 17
// Weeks 1-14 are the regular season. 8-6 or better makes the playoffs (top half of a 12-team league); 7-7 gets in
// on the points-for tiebreaker if it outscored the league-average team over the season (about half the time):
// week 15 quarterfinal, 16 semifinal, 17 championship. Lose and you're out. Playoff opponents are stronger.
const REG = 14, PLAYOFF_WINS = 8
const ROUNDS = ["Quarterfinal", "Semifinal", "Championship"]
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

export default function Fantasy170() {
  const [data, setData] = useState(null)
  const [err, setErr] = useState(false)
  const [mode, setMode] = useState("daily")
  const [game, setGame] = useState(null)
  const [copied, setCopied] = useState(false)
  const trackPlay = usePlayCount("fantasy-17-0")

  useEffect(() => {
    fetch("/data/fantasy.json").then(r => r.json()).then(d => {
      const rollable = {}
      for (const pos of ROLL_POS) rollable[pos] = []
      d.players.forEach((p, i) => { if (p[2]) rollable[p[1]].push(i) })
      setData({ ...d, rollable })
    }).catch(() => setErr(true))
  }, [])

  useEffect(() => { if (data) start(mode) }, [data])   // eslint-disable-line react-hooks/exhaustive-deps

  function start(m) {
    const seed = m === "daily" ? todayKey() : Math.floor(Math.random() * 1e9)
    const rand = rng(seed)
    const g = { mode: m, seed, rand, slots: Array(8).fill(null), years: Array(8).fill(""), roll: [], rerolls: 1, phase: "draft", weeks: [], shown: 0 }
    g.roll = makeRoll(g)
    const saved = m === "daily" ? store.get("ff170-" + seed) : null
    setMode(m)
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

  const weekPts = (i, season, w) => { const v = data.players[i][3][season][1][w]; return v === 0 ? WAIVER[data.players[i][1]] : v }
  // Opponent each week: the average starting lineup of a 12-team league in a random season, that week.
  function opponent(rand, w) {
    const season = String(data.seasons[Math.floor(rand() * data.seasons.length)])
    const pl = data.pools[season], avg = L => L.reduce((a, i) => a + weekPts(i, season, w), 0) / L.length
    return avg(pl.QB.slice(0, 12)) + 2 * avg(pl.RB.slice(0, 24)) + 2 * avg(pl.WR.slice(0, 24))
      + avg([...pl.RB.slice(24), ...pl.WR.slice(24), ...pl.TE]) + avg(pl.K) + avg(pl.DST)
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
      const me = game.slots.reduce((a, i, k) => a + weekPts(i, game.years[k], w), 0)
      const opp = opponent(rand, w) * (w >= REG ? PLAYOFF_BOOST[w - REG] : 1)
      weeks.push([Math.round(me * 10) / 10, Math.round(opp * 10) / 10])
      if (w === REG - 1 && !inPlayoffs(weeks)) break                                         // missed the playoffs
      if (w >= REG && me < opp) break                                                      // knocked out
    }
    setGame({ ...game, phase: "sim", weeks, shown: 0 })
  }
  // Reveal the season a week at a time
  useEffect(() => {
    if (!game || game.phase !== "sim") return
    if (game.shown >= game.weeks.length) {
      const done = { ...game, phase: "done" }
      if (game.mode === "daily") store.set("ff170-" + game.seed, { slots: game.slots, years: game.years, weeks: game.weeks })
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
  const outcome = !finished ? "" : champion ? (wins === REG ? "17-0. Perfect season. Champion! 🏆" : "League champion! 🏆")
    : !madePlayoffs ? (wins === PLAYOFF_WINS - 1 ? `Missed the playoffs on points (${Math.round(pf)} vs ${Math.round(pa)} league avg)` : `Missed the playoffs (${PLAYOFF_WINS}-${REG - PLAYOFF_WINS} gets in)`)
    : `Lost in the ${ROUNDS[game.weeks.length - 1 - REG].toLowerCase()}`
  const seasonTotal = (i, s) => P[i][3][s][1].reduce((a, v) => a + v, 0)
  const bestSeason = i => Object.keys(P[i][3]).reduce((b, s) => (seasonTotal(i, s) > seasonTotal(i, b) ? s : b))

  function share() {
    const sq = ws => ws.map(([a, b]) => (a >= b ? "🟩" : "🟥")).join("")
    const po = game.weeks.slice(REG)
    const text = `Trivial Sports Fantasy 17-0${game.mode === "daily" ? " · " + todayLabel() : ""}\n`
      + `${wins}-${losses} ${sq(game.weeks.slice(0, REG))}\n`
      + (po.length ? `Playoffs ${sq(po)}${champion ? " 🏆" : ""}\n` : "Missed the playoffs\n")
      + "https://trivialsports.com/games/fantasy-17-0"
    if (navigator.share) navigator.share({ text }).catch(() => {})
    else navigator.clipboard?.writeText(text).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000) })
  }

  return (
    <Shell>
      <div className="ff-modes">
        {[["daily", "Daily"], ["practice", "Practice"]].map(([k, l]) => (
          <button key={k} className={"ff-mode" + (mode === k ? " on" : "")} onClick={() => start(k)}>{l}</button>
        ))}
      </div>

      {game.phase === "draft" && <>
        <p className="ff-step">Pick one player for your lineup. <span>{8 - game.slots.filter(x => x !== null).length} to go</span></p>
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
          return (
            <div key={k} className="ff-row">
              <span className={"ff-pos p-" + label}>{label}</span>
              <span className="ff-name">{i === null ? <em>empty</em> : P[i][0]}</span>
              {game.phase === "years" && i !== null && (
                <select className="ff-year" value={game.years[k]} onChange={e => { const years = [...game.years]; years[k] = e.target.value; setGame({ ...game, years }) }}>
                  <option value="">Season</option>
                  {seasons.map(s => <option key={s} value={s}>{s} · {P[i][3][s][0]}</option>)}
                </select>
              )}
              {(game.phase === "sim" || game.phase === "done") && i !== null && (
                <span className="ff-pts">{game.years[k]} · <b>{Math.round(seasonTotal(i, game.years[k]))}</b></span>
              )}
            </div>
          )
        })}
      </div>

      {game.phase === "years" && (
        <button className="ff-btn" disabled={game.years.some(y => !y)} onClick={playSeason}>Play the season</button>
      )}

      {(game.phase === "sim" || game.phase === "done") && <>
        <div className="ff-record">{wins}-{losses}</div>
        {outcome && <div className={"ff-outcome" + (champion ? " champ" : "")}>{outcome}</div>}
        {finished && viaTiebreak && <div className="ff-tb">Snuck in at 7-7 on points ({Math.round(pf)} vs {Math.round(pa)} league avg)</div>}
        <h2 className="ff-h2">Regular season</h2>
        <div className="ff-weeks">
          {shownReg.map(([a, b], w) => (
            <div key={w} className={"ff-wk " + (a >= b ? "w" : "l")}>
              <span>Wk {w + 1}</span><b>{a.toFixed(1)}</b><span>{b.toFixed(1)}</span><i>{a >= b ? "W" : "L"}</i>
            </div>
          ))}
        </div>
        {playoff.length > 0 && <>
          <h2 className="ff-h2">Playoffs</h2>
          <div className="ff-po">
            {playoff.map(([a, b], k) => (
              <div key={k} className={"ff-wk " + (a >= b ? "w" : "l")}>
                <span>Wk {REG + k + 1}</span><span className="ff-round">{ROUNDS[k]}</span><b>{a.toFixed(1)}</b><span>{b.toFixed(1)}</span><i>{a >= b ? "W" : "L"}</i>
              </div>
            ))}
          </div>
        </>}
      </>}

      {game.phase === "done" && <>
        <div className="ff-actions">
          <button className="ff-btn" onClick={share}>{copied ? "Copied!" : "Share"}</button>
          <button className="ff-btn ghost" onClick={() => start("practice")}>{game.mode === "daily" ? "Play practice" : "Play again"}</button>
        </div>
        <h2 className="ff-h2">Best seasons you could have picked</h2>
        <div className="ff-lineup">
          {SLOTS.map(([label], k) => {
            const i = game.slots[k], b = bestSeason(i), mine = game.years[k]
            return (
              <div key={k} className="ff-row">
                <span className={"ff-pos p-" + label}>{label}</span>
                <span className="ff-name">{P[i][0]}</span>
                <span className="ff-pts">{b === mine ? "✓ " : ""}{b} · <b>{Math.round(seasonTotal(i, b))}</b></span>
              </div>
            )
          })}
        </div>
      </>}

      <p className="ff-note">
        PPR scoring, 1999–{data.through}. Weeks 1–14 are the regular season against a league-average starting lineup;
        {" "}{PLAYOFF_WINS}-{REG - PLAYOFF_WINS} or better makes the playoffs, and 7-7 gets in if your season points beat the league average.
        Playoffs are weeks 15–17 against tougher opponents; lose and you're out.
        A week a player didn't score (bye or injury) uses a waiver pickup. Daily mode is the same game for everyone, once a day.
      </p>
    </Shell>
  )
}

function Shell({ children }) {
  return (
    <div className="ff">
      <Helmet>
        <title>Fantasy 17-0 – Trivial Sports</title>
        <meta name="description" content="Draft a fantasy football lineup from random rolls, pick each player's season from memory, then see if your team can go 17-0. New lineup every day." />
      </Helmet>
      <style>{css}</style>
      <div className="ff-wrap">
        <h1>Fantasy 17-0</h1>
        <p className="ff-sub">Draft from random rolls. Pick their seasons from memory. Go undefeated.</p>
        {children}
      </div>
    </div>
  )
}

const css = `
.ff{min-height:100vh;background:#07070f;color:#e8e8f0;padding:72px 12px 40px;font-family:Inter,system-ui,sans-serif}
.ff-wrap{max-width:560px;margin:0 auto}
.ff h1{font:700 clamp(30px,8vw,44px)/1.05 Oswald,sans-serif;margin:0;letter-spacing:1px;text-transform:uppercase;color:#fff}
.ff-sub{color:${GOLD};font:15px/1.5 Georgia,serif;margin:6px 0 14px}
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
.ff-record{font:700 64px/1 Oswald,sans-serif;text-align:center;margin:16px 0 8px;color:#fff}
.ff-weeks{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:6px}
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
.ff-note{color:#6a6a80;font-size:12px;line-height:1.5;margin-top:16px}
`
