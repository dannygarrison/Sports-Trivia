import { useState, useEffect, useMemo, useRef } from "react"
import { flushSync } from "react-dom"
import { Helmet } from "react-helmet-async"
import { usePlayCount } from "./usePlayCount.jsx"
import { TEAM_INFO } from "./nflTeams.js"

/*
  WHO WORE IT? — NFL, built on public/data/nfl-players.json (rebuilt weekly by scripts/nfl_data.py).
  Each round shows a team and a jersey number; name anyone who wore that number for that team in a game.
  Rounds only use team/number pairs where someone wore it for 7+ seasons, so there's always a
  well-known answer. Numbers in the data are reliable from about 2000 on.
*/
const GOLD = "#c8a050"
const LIVES = 3
const fold = s => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z ]/g, "")
const span = (a, b) => (a === b ? "" + a : a + "–" + b)

function buildRounds(players) {
  // (team, number) -> list of { p, from, to }
  const map = new Map()
  for (const p of players) for (const [t, n, a, b] of p[6]) {
    const k = t * 100 + n
    if (!map.has(k)) map.set(k, [])
    map.get(k).push({ p, from: a, to: b })
  }
  const rounds = []
  for (const [k, list] of map) {
    if (list.some(x => x.to - x.from + 1 >= 7)) {
      list.sort((x, y) => (y.to - y.from) - (x.to - x.from) || y.to - x.to)
      rounds.push({ team: Math.floor(k / 100), num: k % 100, list })
    }
  }
  return rounds
}

const css = `
.ww{min-height:100vh;background:#07070f;color:#e8e8f0;padding:72px 12px 40px;font-family:Inter,system-ui,sans-serif}
.ww-wrap{max-width:560px;margin:0 auto}
.ww h1{font:700 clamp(30px,8vw,44px)/1.05 Oswald,sans-serif;margin:0;letter-spacing:1px;text-transform:uppercase;color:#fff}
.ww-sub{color:${GOLD};font:15px/1.5 Georgia,serif;margin:6px 0 14px}
.ww-bar{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:14px}
.ww-pill{background:#ffffff0d;border:1px solid #ffffff14;border-radius:999px;padding:6px 12px;font:600 13px Oswald,sans-serif;letter-spacing:1px;text-transform:uppercase;color:#9a9ab0}
.ww-pill b{color:#fff;font-size:17px;margin-left:5px}
.ww-card{border-radius:18px;padding:22px 16px 18px;text-align:center;color:#fff;position:relative;overflow:hidden}
.ww-card .num{font:700 clamp(84px,26vw,130px)/1 Oswald,sans-serif;letter-spacing:2px;text-shadow:0 4px 0 #0005}
.ww-card .tm{font:700 clamp(20px,6vw,26px)/1.1 Oswald,sans-serif;text-transform:uppercase;letter-spacing:2px;margin-top:6px}
.ww-q{width:100%;font-size:16px;padding:13px 14px;border-radius:10px;border:1px solid ${GOLD}66;background:#0d0d1f;color:#fff;margin-top:14px;outline:none}
.ww-list{list-style:none;margin:6px 0 0;padding:0}
.ww-list button{width:100%;text-align:left;border:0;border-bottom:1px solid #ffffff0d;background:none;color:#e8e8f0;padding:10px 4px;min-height:44px;cursor:pointer;font-size:15px}
.ww-list button span,.ww-ans small{color:#8a8aaa;font-size:13px;margin-left:6px}
.ww-ans{padding:8px 4px;border-bottom:1px solid #ffffff0d;font-size:14px}
.ww-ans.hit{color:#2ecc71}
.ww-btn{border:0;border-radius:10px;min-height:44px;padding:0 16px;font:700 14px Oswald,sans-serif;letter-spacing:1.5px;text-transform:uppercase;background:${GOLD};color:#07070f;cursor:pointer}
.ww-btn.ghost{background:transparent;color:${GOLD};border:1px solid ${GOLD}66}
.ww-msg{min-height:22px;margin:12px 0 4px;font-size:15px;line-height:1.45}
.ww-note{color:#6a6a80;font-size:12px;line-height:1.5;margin-top:18px}
`

export default function WhoWoreIt() {
  const [rounds, setRounds] = useState(null)
  const [players, setPlayers] = useState([])
  const [teams, setTeams] = useState([])
  const [err, setErr] = useState(false)
  const [r, setR] = useState(null)        // current round
  const [query, setQuery] = useState("")
  const [done, setDone] = useState(null)  // null while guessing, else { hit: player|null }
  const [score, setScore] = useState(0)
  const [best, setBest] = useState(0)
  const [lives, setLives] = useState(LIVES)
  const [hint, setHint] = useState(false)
  const [msg, setMsg] = useState("")
  const inputRef = useRef(null)
  const trackPlay = usePlayCount("who-wore-it")

  useEffect(() => {
    try { setBest(+localStorage.getItem("ww-best") || 0) } catch {}
    fetch("/data/nfl-players.json").then(x => x.json()).then(d => {
      const ps = d.players.map(p => { const q = [p[0], p[1], p[2], p[3], p[4], p[5], p[6] || []]; q.key = fold(p[0]).split(" "); return q })
      const rs = buildRounds(ps)
      setPlayers(ps); setTeams(d.teams); setRounds(rs); setR(rs[Math.floor(Math.random() * rs.length)])
    }).catch(() => setErr(true))
  }, [])

  const results = useMemo(() => {
    if (query.trim().length < 2) return []
    const words = fold(query.trim()).split(" "), out = []
    for (const p of players) {
      if (words.every(w => p.key.some(k => k.startsWith(w)))) { out.push(p); if (out.length > 60) break }
    }
    return out.sort((a, b) => b[3] - a[3]).slice(0, 8)
  }, [query, players])

  if (err) return <div className="ww"><style>{css}</style><div className="ww-wrap">Couldn't load player data. Try refreshing.</div></div>
  if (!r) return <div className="ww"><style>{css}</style><div className="ww-wrap ww-note">Loading players…</div></div>

  const [nick, k1, k2] = TEAM_INFO[teams[r.team]] || ["", "#222", "#888"]
  const gameOver = lives <= 0

  function next() {
    if (gameOver) { setScore(0); setLives(LIVES) }
    flushSync(() => { setR(rounds[Math.floor(Math.random() * rounds.length)]); setDone(null); setQuery(""); setHint(false); setMsg("") })
    if (inputRef.current) inputRef.current.focus()
  }
  function guess(p) {
    trackPlay()
    const hit = r.list.find(x => x.p === p)
    if (inputRef.current) inputRef.current.blur()
    setQuery("")
    if (hit) {
      const s = score + 1
      setScore(s)
      if (s > best) { setBest(s); try { localStorage.setItem("ww-best", s) } catch {} }
      setMsg(`✓ ${p[0]} wore #${r.num} for the ${nick}, ${span(hit.from, hit.to)}.`)
      setDone({ hit: p })
    } else {
      const left = lives - 1
      setLives(left)
      const worn = p[6].filter(x => x[0] === r.team).map(x => "#" + x[1])
      setMsg(`✗ ${p[0]} ${worn.length ? "wore " + [...new Set(worn)].join(", ") + " for the " + nick : "never wore #" + r.num + " for the " + nick}.` + (left <= 0 ? ` Game over: ${score} in a row.` : ""))
      setDone({ hit: null })
    }
    window.scrollTo({ top: 0, behavior: "smooth" })
  }
  const top = r.list[0]

  return (
    <div className="ww">
      <Helmet>
        <title>Who Wore It? NFL Jersey Number Quiz – Trivial Sports</title>
        <meta name="description" content="A team and a jersey number: name a player who wore it. Built on weekly-updated NFL roster data." />
      </Helmet>
      <style>{css}</style>
      <div className="ww-wrap">
        <h1>Who Wore It?</h1>
        <p className="ww-sub">Name any player who wore this number for this team.</p>
        <div className="ww-bar">
          <span className="ww-pill">Streak<b>{score}</b></span>
          <span className="ww-pill">Best<b>{best}</b></span>
          <span className="ww-pill">Lives<b>{"●".repeat(Math.max(lives, 0))}{"○".repeat(LIVES - Math.max(lives, 0))}</b></span>
        </div>

        <div className="ww-card" style={{ background: `linear-gradient(160deg, ${k1}, ${k1}cc)`, boxShadow: `inset 0 -8px 0 ${k2}` }}>
          <div className="num">#{r.num}</div>
          <div className="tm">{nick}</div>
        </div>

        <p className="ww-msg" aria-live="polite">{msg}</p>

        {!done ? (
          <>
            <input ref={inputRef} className="ww-q" value={query} onChange={e => setQuery(e.target.value)} placeholder="Type a player name"
              autoComplete="off" spellCheck="false" autoCapitalize="words" enterKeyHint="search" />
            <ul className="ww-list">
              {query.trim().length >= 2 && results.length === 0 && <li className="ww-ans">No player by that name</li>}
              {results.map((p, i) => <li key={i}><button onClick={() => guess(p)}>{p[0]}<span>{p[1]} · {span(p[2], p[3])}</span></button></li>)}
            </ul>
            <div className="ww-bar" style={{ marginTop: 12 }}>
              {!hint && <button className="ww-btn ghost" onClick={() => setHint(true)}>Hint</button>}
              <button className="ww-btn ghost" onClick={() => { setLives(l => l - 1); setDone({ hit: null }); setMsg(lives - 1 <= 0 ? `Game over: ${score} in a row.` : "Skipped (cost a life).") }}>Skip</button>
            </div>
            {hint && <p className="ww-note" style={{ marginTop: 8, color: "#c8c8d8" }}>Hint: {r.list.length} player{r.list.length > 1 ? "s" : ""} wore it. The longest: a {top.p[1] || "player"}, {span(top.from, top.to)}.</p>}
          </>
        ) : (
          <>
            <button className="ww-btn" onClick={next} style={{ marginTop: 4 }}>{gameOver ? "Play again" : "Next number"}</button>
            <ul className="ww-list" style={{ marginTop: 14 }}>
              <li className="ww-ans" style={{ color: GOLD }}>Everyone who wore #{r.num} for the {nick} ({r.list.length})</li>
              {r.list.map((x, i) => (
                <li key={i} className={"ww-ans" + (done.hit === x.p ? " hit" : "")}>{x.p[0]}<small>{x.p[1]} · {span(x.from, x.to)}</small></li>
              ))}
            </ul>
          </>
        )}
        <p className="ww-note">Updated weekly from NFL roster data. Counts players who wore the number in a game for that franchise (relocated teams count as one). Numbers are reliable from about 2000 on.</p>
      </div>
    </div>
  )
}
