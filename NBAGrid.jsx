import { useState, useEffect, useMemo, useRef } from "react"
import { flushSync } from "react-dom"
import { Helmet } from "react-helmet-async"
import { usePlayCount } from "./usePlayCount.jsx"
import { NBA_TEAM_INFO } from "./nbaTeams.js"

// Player data comes from public/data/nba-players.json, rebuilt weekly by scripts/nba_data.py (1993-94 season on).
// A player counts for a team only if he got on the floor for it. Relocated teams are one franchise.
const GOLD = "#c8a050"
const fold = s => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z ]/g, "")
const years = p => (p[2] - 1) + "–" + (p[2] === p[3] ? String(p[3]).slice(2) : p[3])   // seasons are labelled by end year
const playedFor = (p, t) => p[4].some(s => s[0] === t)
const cellFits = (p, r, c) => playedFor(p, r) && playedFor(p, c)

function pickTeams(n, exclude) {
  const out = []
  while (out.length < n) {
    const t = Math.floor(Math.random() * 30)
    if (!out.includes(t) && !exclude.includes(t)) out.push(t)
  }
  return out
}

// Three teams across, three down (never the same team twice); every square needs at least 3 answers.
function makeGrid(players) {
  let rows, cols, answers
  for (let tries = 0; tries < 300; tries++) {
    rows = pickTeams(3, []); cols = pickTeams(3, rows)
    answers = []
    let ok = true
    for (const r of rows) for (const c of cols) {
      const list = players.filter(p => cellFits(p, r, c))
      if (list.length < 3) ok = false
      answers.push(list)
    }
    if (ok) break
  }
  return { rows, cols, answers, cells: Array(9).fill(null), left: 9, over: false }
}

const css = `
.ng{min-height:100vh;background:#07070f;color:#e8e8f0;padding:72px 12px 40px;font-family:Inter,system-ui,sans-serif}
.ng-wrap{max-width:560px;margin:0 auto}
.ng h1{font:700 clamp(30px,8vw,44px)/1.05 Oswald,sans-serif;margin:0;letter-spacing:1px;text-transform:uppercase;color:#fff}
.ng-sub{color:${GOLD};font:15px/1.5 Georgia,serif;margin:6px 0 14px}
.ng-bar{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:14px}
.ng-pill{background:#ffffff0d;border:1px solid #ffffff14;border-radius:999px;padding:6px 12px;font:600 13px Oswald,sans-serif;letter-spacing:1px;text-transform:uppercase;color:#9a9ab0}
.ng-pill b{color:#fff;font-size:17px;margin-left:5px}
.ng-btn{border:0;border-radius:10px;min-height:44px;padding:0 16px;font:700 14px Oswald,sans-serif;letter-spacing:1.5px;text-transform:uppercase;background:${GOLD};color:#07070f;cursor:pointer}
.ng-btn.ghost{background:transparent;color:${GOLD};border:1px solid ${GOLD}66}
.ng-board{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px}
.ng-hw{display:flex;align-items:center}.ng-hw>.ng-hd{width:100%;outline:1px solid #ffffff1f;outline-offset:-1px;aspect-ratio:1;min-height:0;border-radius:12px}
.ng-hd{display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;border-radius:10px;min-height:62px;color:#fff;font:700 clamp(16px,4.4vw,21px)/1 Oswald,sans-serif;padding:4px 2px}
.ng-hd small{font:600 10px Inter,sans-serif;opacity:.85;margin-top:4px;letter-spacing:.3px}
.ng-numc{background:#f2f2f5;color:#07070f;box-shadow:inset 0 -5px 0 ${GOLD}}
.ng-numc span{font:700 clamp(22px,6.5vw,32px)/1 Oswald,sans-serif}
.ng-numc small{color:#55556a;opacity:1}
.ng-col{background:#1a1a30;box-shadow:inset 0 -5px 0 ${GOLD};font-size:clamp(13px,3.6vw,17px);line-height:1.1;padding:6px 4px}
.ng-corner{color:#6a6a80;font:600 11px Inter,sans-serif}
.ng-cell{aspect-ratio:1;border:1px solid #ffffff14;background:linear-gradient(135deg,#0a0a18,#0d0d1f);border-radius:12px;padding:6px;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;color:#e8e8f0;cursor:pointer;transition:transform .15s,border-color .15s}
.ng-cell:hover{transform:translateY(-2px);border-color:${GOLD}66}
.ng-cell .n{font:700 clamp(12px,3.4vw,15px)/1.15 Inter,sans-serif}
.ng-cell .y{font-size:11px;color:#8a8aaa;margin-top:3px}
.ng-cell .c{font-size:12px;color:#8a8aaa}
.ng-cell.ok{border-color:#2ecc71;background:linear-gradient(135deg,#0d2418,#0f2a1c)}
.ng-cell.no{animation:ngshake .35s}
@keyframes ngshake{25%{transform:translateX(-5px)}75%{transform:translateX(5px)}}
.ng-status{min-height:44px;margin:14px 0 0;font-size:14px;line-height:1.45}
.ng-note{color:#6a6a80;font-size:12px;line-height:1.5;margin-top:10px}
.ng-scrim{position:fixed;inset:0;background:#000a;z-index:50}
.ng-stage{position:relative}
.ng-pop{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:min(100%,420px);max-height:min(100%,460px);background:#0e0e1e;border:1px solid ${GOLD}55;border-radius:16px;padding:14px 14px 10px;display:flex;flex-direction:column;z-index:51;box-shadow:0 20px 60px #000c}
.ng-pop .ng-list{min-height:0;flex:1}
.ng-pop h2{font:700 20px/1.1 Oswald,sans-serif;margin:0;text-transform:uppercase;letter-spacing:1px}
.ng-x{border:0;background:none;color:#8a8aaa;min-height:44px;cursor:pointer;font-size:14px}
.ng-q{width:100%;font-size:16px;padding:12px 14px;border-radius:10px;border:1px solid ${GOLD}66;background:#07070f;color:#fff;margin-top:10px;outline:none}
.ng-list{list-style:none;margin:8px 0 0;padding:0;overflow:auto}
.ng-list button{width:100%;text-align:left;border:0;border-bottom:1px solid #ffffff0d;background:none;color:#e8e8f0;padding:10px 4px;min-height:44px;cursor:pointer;font-size:15px}
.ng-list button span,.ng-ans small{color:#8a8aaa;font-size:13px;margin-left:6px}
.ng-ans{padding:9px 4px;border-bottom:1px solid #ffffff0d;font-size:14px}
.ng-ans small{display:block;margin:2px 0 0}
.ng-link{border:0;background:none;color:${GOLD};font-weight:700;padding:8px 0;min-height:44px;text-align:left;cursor:pointer;font-size:14px}
@media (prefers-reduced-motion:reduce){.ng *{animation:none!important;transition:none!important}}
`

export default function NBAGrid() {
  const [data, setData] = useState(null)
  const [err, setErr] = useState(false)
  const [g, setG] = useState(null)
  const [active, setActive] = useState(-1)
  const [query, setQuery] = useState("")
  const [showAll, setShowAll] = useState(false)
  const [status, setStatus] = useState("")
  const [shake, setShake] = useState(-1)
  const inputRef = useRef(null)
  const trackPlay = usePlayCount("nba-grid")

  useEffect(() => {
    fetch("/data/nba-players.json")
      .then(r => r.json())
      .then(d => {
        const players = d.players.map(p => {
          const q = [p[0], p[1], p[2], p[3], p[4]]
          q.key = fold(p[0]).split(" ")
          return q
        })
        setData({ teams: d.teams, players, through: d.through_season })
        setG(makeGrid(players))
      })
      .catch(() => setErr(true))
  }, [])

  const results = useMemo(() => {
    if (!data || query.trim().length < 2) return []
    const words = fold(query.trim()).split(" ")
    const out = []
    for (const p of data.players) {
      if (words.every(w => p.key.some(k => k.startsWith(w)))) {
        out.push(p)
        if (out.length > 60) break
      }
    }
    return out.sort((a, b) => b[3] - a[3]).slice(0, 10)
  }, [query, data])

  if (err) return <div className="ng"><style>{css}</style><div className="ng-wrap">Couldn't load player data. Try refreshing.</div></div>
  if (!g) return <div className="ng"><style>{css}</style><div className="ng-wrap ng-note">Loading players…</div></div>

  const info = i => NBA_TEAM_INFO[data.teams[i]]
  const season = y => (y - 1) + "–" + String(y).slice(2)   // 2026 -> 2025–26
  const stints = p => p[4].map(s => info(s[0])[0] + " " + (s[1] === s[2] ? season(s[1]) : (s[1] - 1) + "–" + String(s[2]).slice(2))).join(", ")
  const label = t => info(t)[1]
  const score = g.cells.filter(Boolean).length
  const reveal = showAll || g.over

  function newGrid() { setG(makeGrid(data.players)); setStatus(""); setShowAll(false); setActive(-1) }
  function open(i) {
    trackPlay()
    // Render the popup synchronously and focus inside the tap itself:
    // phones (iOS especially) only raise the keyboard for focus during a user gesture.
    flushSync(() => { setActive(i); setQuery("") })
    if (!g.cells[i] && !g.over && !showAll && inputRef.current) inputRef.current.focus()
  }
  // Close the popup, drop the keyboard and bring the whole board back into view.
  function closePop() {
    if (inputRef.current) inputRef.current.blur()
    setActive(-1)
    setTimeout(() => window.scrollTo({ top: 0, behavior: "smooth" }), 60)
  }
  function guess(p) {
    const i = active, r = g.rows[Math.floor(i / 3)], c = g.cols[i % 3]
    if (g.cells.includes(p)) { setStatus(p[0] + " is already on the board."); return }
    const right = cellFits(p, r, c)
    const cells = [...g.cells]
    if (right) cells[i] = p
    const left = g.left - 1
    const over = left <= 0 || cells.every(Boolean)
    let msg = (right ? "✓ " : "✗ ") + p[0] + ": " + (stints(p) || "no NBA games since 1993–94")
    if (over) msg += ` — Final: ${cells.filter(Boolean).length}/9. Tap any square to see every answer.`
    setG({ ...g, cells, left, over })
    setStatus(msg); closePop()
    if (!right) { setShake(i); setTimeout(() => setShake(-1), 400) }
  }

  const head = t => {
    const [abbr, nick, k1, k2] = info(t)
    return <div className="ng-hd" style={{ background: k1, boxShadow: `inset 0 -5px 0 ${k2}` }}>{abbr}<small>{nick}</small></div>
  }
  const activeDone = active >= 0 && (g.cells[active] || g.over)

  return (
    <div className="ng">
      <Helmet>
        <title>NBA Grid – Trivial Sports</title>
        <meta name="description" content="Nine squares, two NBA teams each. Name a player who played for both. Kept current with NBA box scores." />
      </Helmet>
      <style>{css}</style>
      <div className="ng-wrap">
        <h1>NBA Grid</h1>
        <p className="ng-sub">Name a player who played a game for both teams.</p>
        <div className="ng-bar">
          <span className="ng-pill">Guesses<b>{g.left}</b></span>
          <span className="ng-pill">Score<b>{score}/9</b></span>
          <button className="ng-btn" onClick={newGrid}>New grid</button>
          {!reveal && <button className="ng-btn ghost" onClick={() => setShowAll(true)}>Give up</button>}
        </div>

        <div className="ng-stage">
        <div className="ng-board">
          <div className="ng-hd ng-corner">Tap a square</div>
          {g.cols.map((c, ci) => <div key={"c" + ci} className="ng-hw">{head(c)}</div>)}
          {g.rows.map((r, ri) => [
            <div key={"r" + ri} className="ng-hw">{head(r)}</div>,
            ...g.cols.map((c, ci) => {
              const i = ri * 3 + ci, p = g.cells[i]
              return (
                <button key={i} className={"ng-cell" + (p ? " ok" : "") + (shake === i ? " no" : "")} onClick={() => open(i)}
                  aria-label={`${label(r)} and ${label(c)}`}>
                  {p ? <><span className="n">{p[0]}</span><span className="y">{years(p)}</span></>
                     : reveal ? <span className="c">{g.answers[i].length} answers</span> : null}
                </button>
              )
            }),
          ])}
        </div>
          {active >= 0 && (
            <>
              <div className="ng-scrim" onClick={closePop} />
              <div className="ng-pop" role="dialog" aria-modal="true">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <h2>{label(g.rows[Math.floor(active / 3)])} + {label(g.cols[active % 3])}</h2>
                  <button className="ng-x" onClick={closePop}>Close</button>
                </div>
                {activeDone || showAll ? (
                  <AnswerList list={g.answers[active]} stints={stints} />
                ) : (
                  <GuessBox inputRef={inputRef} query={query} setQuery={setQuery} results={results} guess={guess} />
                )}
              </div>
            </>
          )}
        </div>

        <p className="ng-status" aria-live="polite">{status}</p>
        <p className="ng-note">Covers every player since 1993–94, updated weekly through the {season(data.through)} season. A player counts for a team if he got on the floor for it; relocated teams (Sonics/Thunder, Nets, Grizzlies, Hornets/Pelicans) count as one franchise.</p>
      </div>
    </div>
  )
}

function GuessBox({ inputRef, query, setQuery, results, guess }) {
  return (
    <>
      <input ref={inputRef} className="ng-q" value={query} onChange={e => setQuery(e.target.value)}
        placeholder="Type a player name" enterKeyHint="search" autoComplete="off" spellCheck="false" autoCapitalize="words" />
      <ul className="ng-list">
        {query.trim().length >= 2 && results.length === 0 && <li className="ng-ans">No player by that name</li>}
        {results.map((p, k) => (
          <li key={k}><button onClick={() => guess(p)}>{p[0]}<span>{p[1] ? p[1] + " · " : ""}{years(p)}</span></button></li>
        ))}
      </ul>
    </>
  )
}

function AnswerList({ list, stints }) {
  const sorted = [...list].sort((a, b) => b[3] - a[3])
  return (
    <ul className="ng-list">
      <li className="ng-ans" style={{ color: GOLD }}>{sorted.length} players</li>
      {sorted.map((p, k) => <li key={k} className="ng-ans">{p[0]}<small>{p[1]} · {stints(p)}</small></li>)}
    </ul>
  )
}
