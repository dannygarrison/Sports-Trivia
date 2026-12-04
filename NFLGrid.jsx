import { useState, useEffect, useMemo, useRef } from "react"
import { flushSync } from "react-dom"
import { Helmet } from "react-helmet-async"
import { usePlayCount } from "./usePlayCount.jsx"

// Player data comes from public/data/nfl-players.json, rebuilt weekly by scripts/nfl_data.py.
// A player counts for a team only if he played a game for it. Relocated teams are one franchise.
const TEAM_INFO = {
  ARI: ["Cardinals", "#97233F", "#FFFFFF"], ATL: ["Falcons", "#A71930", "#A5ACAF"], BAL: ["Ravens", "#241773", "#9E7C0C"],
  BUF: ["Bills", "#00338D", "#C60C30"], CAR: ["Panthers", "#0085CA", "#BFC0BF"], CHI: ["Bears", "#0B162A", "#C83803"],
  CIN: ["Bengals", "#FB4F14", "#FFFFFF"], CLE: ["Browns", "#FF3C00", "#FFFFFF"], DAL: ["Cowboys", "#002244", "#B0B7BC"],
  DEN: ["Broncos", "#002244", "#FB4F14"], DET: ["Lions", "#0076B6", "#B0B7BC"], GB: ["Packers", "#203731", "#FFB612"],
  HOU: ["Texans", "#03202F", "#A71930"], IND: ["Colts", "#002C5F", "#A2AAAD"], JAX: ["Jaguars", "#006778", "#D7A22A"],
  KC: ["Chiefs", "#E31837", "#FFB612"], LAR: ["Rams", "#003594", "#FFD100"], LAC: ["Chargers", "#007BC7", "#FFC20E"],
  LV: ["Raiders", "#000000", "#A5ACAF"], MIA: ["Dolphins", "#008E97", "#F58220"], MIN: ["Vikings", "#4F2683", "#FFC62F"],
  NE: ["Patriots", "#002244", "#C60C30"], NO: ["Saints", "#9F8958", "#FFFFFF"], NYG: ["Giants", "#0B2265", "#A71930"],
  NYJ: ["Jets", "#125740", "#FFFFFF"], PHI: ["Eagles", "#004C54", "#A5ACAF"], PIT: ["Steelers", "#101820", "#FFB612"],
  SEA: ["Seahawks", "#002244", "#69BE28"], SF: ["49ers", "#AA0000", "#B3995D"], TB: ["Buccaneers", "#D50A0A", "#FF7900"],
  TEN: ["Titans", "#0C2340", "#4B92DB"], WAS: ["Commanders", "#5A1414", "#FFB612"],
}
const GOLD = "#c8a050"
const fold = s => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z ]/g, "")
const years = p => (p[2] === p[3] ? "" + p[2] : p[2] + "–" + p[3])
const playedFor = (p, t) => p[4].some(s => s[0] === t)
// A header is either a team (number, index into the 32 franchises) or a college (string).
const fits = (p, cat) => (typeof cat === "number" ? playedFor(p, cat) : p[5].includes(cat))
const shuffle = a => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]] } return b }

// Colleges eligible for the grid: at least 3 of the school's players have played for every one
// of the 32 teams. Recomputed from the data on every load, so the list keeps itself current.
function eligibleColleges(players) {
  const counts = {}
  for (const p of players) {
    if (!p[5].length) continue
    const teams = new Set(p[4].map(s => s[0]))
    for (const c of p[5]) {
      const row = counts[c] || (counts[c] = new Array(32).fill(0))
      for (const t of teams) row[t]++
    }
  }
  return Object.keys(counts).filter(c => counts[c].every(n => n >= 3)).sort()
}

function pickTeams(n, exclude) {
  const out = []
  while (out.length < n) {
    const t = Math.floor(Math.random() * 32)
    if (!out.includes(t) && !exclude.includes(t)) out.push(t)
  }
  return out
}

function makeGrid(players, colleges) {
  let rows, cols, answers
  for (let tries = 0; tries < 300; tries++) {
    // 0, 1 or 2 colleges per grid (1 most often), all on the same side so every square pairs a team with something
    const nCol = [0, 1, 1, 2][Math.floor(Math.random() * 4)]
    const sideA = pickTeams(3, [])
    const sideB = shuffle([...pickTeams(3 - nCol, sideA), ...shuffle(colleges).slice(0, nCol)])
    ;[rows, cols] = Math.random() < 0.5 ? [sideA, sideB] : [sideB, sideA]
    answers = []
    let ok = true
    for (const r of rows) for (const c of cols) {
      const list = players.filter(p => fits(p, r) && fits(p, c))
      if (list.length < 3) ok = false
      answers.push(list)
    }
    if (ok) break
  }
  return { rows, cols, answers, cells: Array(9).fill(null), left: 9, over: false }
}

// Original side-view helmet drawn in team colours (no logos). Shell = primary, stripe = accent.
const SHELL_OVERRIDE = { LV: ["#A5ACAF", "#000000"] } // Raiders wear silver helmets
const SHELL = "M26 78 C10 66 6 42 14 26 C24 8 46 2 66 4 C86 6 100 18 104 30 L100 34 C92 31 85 35 82 42 L78 56 C76 64 78 71 84 77 L78 82 C62 85 40 85 26 78 Z"
function HelmetArt({ shell, stripe, text, id }) {
  return (
    <svg viewBox="0 0 120 90" className="ng-helmet" aria-hidden="true">
      <defs>
        <clipPath id={"hc" + id}><path d={SHELL} /></clipPath>
        <linearGradient id={"hg" + id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity=".3" /><stop offset=".5" stopColor="#fff" stopOpacity="0" /><stop offset="1" stopColor="#000" stopOpacity=".28" />
        </linearGradient>
      </defs>
      <path d={SHELL} fill={shell} stroke="#ffffff55" strokeWidth="1.2" />
      <g clipPath={`url(#hc${id})`}>
        <path d="M12 34 C22 12 46 4 68 6 C88 8 100 18 106 30" fill="none" stroke={stripe} strokeWidth="8" />
        <rect width="120" height="90" fill={`url(#hg${id})`} />
      </g>
      <path d="M28 76 C44 82 62 82 78 80" fill="none" stroke="#00000040" strokeWidth="2" />
      <circle cx="62" cy="58" r="7.5" fill="#e9eaee" /><circle cx="62" cy="58" r="4.2" fill="#15151f" />
      <g fill="none" stroke="#c9ccd1" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
        <path d="M100 31 L106 36 L113 50 L113 76 Q113 81 108 81 L90 81" /><path d="M69 60 L82 55 L113 55" />
        <path d="M84 68 L113 68" /><path d="M96 44 L94 81" /><path d="M106 36 L96 44 L82 55" />
      </g>
      <rect x="98" y="27" width="7" height="6" rx="1.5" fill="#9ea2a8" transform="rotate(35 101 30)" />
      {text && <text x="44" y="42" textAnchor="middle" fontFamily="Oswald, Impact, sans-serif" fontWeight="700" fontSize="19"
        fill="#fff" stroke="#00000070" strokeWidth="2.4" paintOrder="stroke">{text}</text>}
    </svg>
  )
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
.ng-tile{background:linear-gradient(160deg,#16162c,#0d0d1f);gap:2px;padding:6px 4px}
.ng-helmet{width:92%;height:auto;display:block;filter:drop-shadow(0 3px 4px #0008)}
.ng-tile small{color:#c8c8d8;font-size:clamp(10px,2.8vw,12px);margin-top:0}
.ng-sch{font:700 clamp(11px,3vw,13px)/1.1 Oswald,sans-serif!important;color:${GOLD}!important;letter-spacing:.3px}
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

export default function NFLGrid() {
  const [data, setData] = useState(null)
  const [err, setErr] = useState(false)
  const [g, setG] = useState(null)
  const [active, setActive] = useState(-1)
  const [query, setQuery] = useState("")
  const [showAll, setShowAll] = useState(false)
  const [status, setStatus] = useState("")
  const [shake, setShake] = useState(-1)
  const inputRef = useRef(null)
  const trackPlay = usePlayCount("nfl-grid")

  useEffect(() => {
    fetch("/data/nfl-players.json")
      .then(r => r.json())
      .then(d => {
        const teams = d.teams
        const players = d.players.map(p => {
          const q = [p[0], p[1], p[2], p[3], p[4], p[5]]
          q.key = fold(p[0]).split(" ")
          return q
        })
        const colleges = eligibleColleges(players)
        setData({ teams, players, colleges, through: d.through_season })
        setG(makeGrid(players, colleges))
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

  const teamCode = i => data.teams[i]
  const stints = p => {
    const t = p[4].map(s => data.teams[s[0]] + " " + (s[1] === s[2] ? s[1] : s[1] + "–" + String(s[2]).slice(2))).join(", ")
    return p[5].length ? t + " · " + p[5].join(", ") : t
  }
  const label = cat => (typeof cat === "number" ? TEAM_INFO[teamCode(cat)][0] : cat)
  const score = g.cells.filter(Boolean).length
  const reveal = showAll || g.over

  function newGrid() { setG(makeGrid(data.players, data.colleges)); setStatus(""); setShowAll(false); setActive(-1) }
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
    const right = fits(p, r) && fits(p, c)
    const cells = [...g.cells]
    if (right) cells[i] = p
    const left = g.left - 1
    const over = left <= 0 || cells.every(Boolean)
    let msg = (right ? "✓ " : "✗ ") + p[0] + ": " + (stints(p) || "never played for a current franchise")
    if (over) msg += ` — Final: ${cells.filter(Boolean).length}/9. Tap any square to see every answer.`
    setG({ ...g, cells, left, over })
    setStatus(msg); closePop()
    if (!right) { setShake(i); setTimeout(() => setShake(-1), 400) }
  }

  const head = t => {
    if (typeof t === "string") return (
      <div className="ng-hd ng-tile"><HelmetArt id={"c" + t.replace(/\W/g, "")} shell={GOLD} stripe="#07070f" /><small className="ng-sch">{t}</small></div>
    )
    const code = teamCode(t)
    const [nick, k1, k2] = TEAM_INFO[code]
    const [shell, stripe] = SHELL_OVERRIDE[code] || [k1, k2]
    return <div className="ng-hd ng-tile"><HelmetArt id={code} shell={shell} stripe={stripe} text={code} /><small>{nick}</small></div>
  }
  const activeDone = active >= 0 && (g.cells[active] || g.over)

  return (
    <div className="ng">
      <Helmet>
        <title>NFL Grid – Trivial Sports</title>
        <meta name="description" content="Nine squares, two NFL teams each. Name a player who played a game for both. Always current, built on weekly NFL roster data." />
      </Helmet>
      <style>{css}</style>
      <div className="ng-wrap">
        <h1>NFL Grid</h1>
        <p className="ng-sub">Name a player who fits both: played a game for the team, or went to the school.</p>
        <div className="ng-bar">
          <span className="ng-pill">Guesses<b>{g.left}</b></span>
          <span className="ng-pill">Score<b>{score}/9</b></span>
          <button className="ng-btn" onClick={newGrid}>New grid</button>
          {!reveal && <button className="ng-btn ghost" onClick={() => setShowAll(true)}>Give up</button>}
        </div>

        <div className="ng-stage">
        <div className="ng-board">
          <div className="ng-hd ng-corner">Tap a square</div>
          {g.cols.map(c => <div key={"c" + c} className="ng-hw">{head(c)}</div>)}
          {g.rows.map((r, ri) => [
            <div key={"r" + r} className="ng-hw">{head(r)}</div>,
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
        <p className="ng-note">Updated weekly through the {data.through} season. A player counts for a team if he played a game for it; relocated teams count as one franchise. Colleges in the mix are the {data.colleges.length} schools with at least 3 players on every team.</p>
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
          <li key={k}><button onClick={() => guess(p)}>{p[0]}<span>{p[1]} · {years(p)}</span></button></li>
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
