import { useState, useEffect, useMemo, useRef, useCallback } from "react"
import { Helmet } from "react-helmet-async"
import { usePlayCount } from "./usePlayCount.jsx"
import { supabase } from "./supabase.jsx"

// Daily Crossword: a 9x9 NFL / college football crossword, one a day. Puzzles: public/data/crosswords.json, built by
// scripts/xw_make.py (grids) + scripts/xw_build.py (hand-written clues). Puzzle n plays on start + n days.
const GOLD = "#c8a050"
const KEYS = ["QWERTYUIOP", "ASDFGHJKL", "ZXCVBNM"]

const dayKey = d => d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate()
const isoOf = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
const fromIso = s => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d) }
const daysBetween = (a, b) => Math.round((fromIso(isoOf(b)) - fromIso(isoOf(a))) / 86400000)
const fmt = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`
const store = {
  get: k => { try { return JSON.parse(localStorage.getItem(k)) } catch { return null } },
  set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* private mode */ } },
}

export default function DailyCrossword() {
  const [data, setData] = useState(null)
  const [err, setErr] = useState(false)
  const [offset, setOffset] = useState(0)          // 0 = today, 1 = yesterday...
  const [showArchive, setShowArchive] = useState(false)
  useEffect(() => { fetch("/data/crosswords.json").then(r => r.json()).then(setData).catch(() => setErr(true)) }, [])

  if (err) return <Shell><p className="ff-note">Couldn't load the puzzle. Try refreshing.</p></Shell>
  if (!data) return <Shell><p className="ff-note">Loading…</p></Shell>
  const start = fromIso(data.start)
  const todayN = Math.max(0, daysBetween(start, new Date()))
  const n = todayN - offset
  const date = new Date(start); date.setDate(start.getDate() + n)
  const puzzle = data.puzzles[n % data.puzzles.length]

  const dateLabel = `${offset === 0 ? "Today" : date.toLocaleDateString("en-US", { weekday: "long" })} · ${date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`
  const archive = (
    <div className="xw-archive">
      {Array.from({ length: Math.min(todayN + 1, 60) }, (_, k) => {
        const d = new Date(start); d.setDate(start.getDate() + todayN - k)
        const done = store.get("xw-done-" + dayKey(d))
        return (
          <button key={k} className={"xw-aday" + (k === offset ? " on" : "")} onClick={() => { setOffset(k); setShowArchive(false) }}>
            <span>{k === 0 ? "Today" : d.toLocaleDateString("en-US", { month: "short", day: "numeric" })}</span>
            <i>{done ? "✓ " + fmt(done) : ""}</i>
          </button>
        )
      })}
    </div>
  )

  return (
    <Shell>
      <Puzzle key={n} p={puzzle} day={dayKey(date)} iso={isoOf(date)} daily={offset === 0}
        dateLabel={dateLabel} archive={archive} archiveOpen={showArchive} setArchiveOpen={setShowArchive} />
    </Shell>
  )
}

function Puzzle({ p, day, iso, daily, dateLabel, archive, archiveOpen, setArchiveOpen }) {
  const N = p.rows.length
  const sol = p.rows
  const trackPlay = usePlayCount("daily-midi")
  const [lists, setLists] = useState(false)       // clue list sheet while solving
  const [size, setSize] = useState(32)            // square size, fitted to the screen
  const areaRef = useRef(null)
  const key = "xw-" + day
  const saved = store.get(key)
  const [fill, setFill] = useState(() => saved?.fill || sol.map(r => [...r].map(c => (c === "#" ? "#" : ""))))
  const [secs, setSecs] = useState(saved?.secs || 0)
  const [started, setStarted] = useState(!!saved)
  const [done, setDone] = useState(!!saved?.done)
  const [helped, setHelped] = useState(!!saved?.helped)
  const [checked, setChecked] = useState({})      // "y,x" -> true when a checked letter is wrong
  const [cur, setCur] = useState(() => { for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (sol[y][x] !== "#") return { y, x, dir: "A" }; return { y: 0, x: 0, dir: "A" } })
  const [menu, setMenu] = useState(false)
  const [wrongFull, setWrongFull] = useState(false)
  const inputRef = useRef(null)

  // Clue lookup: which across / down entry each cell belongs to
  const map = useMemo(() => {
    const m = {}
    for (const [num, y, x, len, clue] of p.across) for (let k = 0; k < len; k++) (m[`${y},${x + k}`] ||= {}).A = { num, y, x, len, clue, dir: "A" }
    for (const [num, y, x, len, clue] of p.down) for (let k = 0; k < len; k++) (m[`${y + k},${x}`] ||= {}).D = { num, y, x, len, clue, dir: "D" }
    return m
  }, [p])
  const nums = useMemo(() => { const m = {}; for (const e of [...p.across, ...p.down]) m[`${e[1]},${e[2]}`] = e[0]; return m }, [p])
  const entries = useMemo(() => [...p.across.map(e => ({ dir: "A", e })), ...p.down.map(e => ({ dir: "D", e }))], [p])
  const word = map[`${cur.y},${cur.x}`]?.[cur.dir] || map[`${cur.y},${cur.x}`]?.[cur.dir === "A" ? "D" : "A"]
  const inWord = (y, x) => word && (word.dir === "A" ? y === word.y && x >= word.x && x < word.x + word.len : x === word.x && y >= word.y && y < word.y + word.len)

  // Timer (runs while the tab is visible, from the first letter until solved)
  useEffect(() => {
    if (!started || done) return
    const t = setInterval(() => { if (!document.hidden) setSecs(s => s + 1) }, 1000)
    return () => clearInterval(t)
  }, [started, done])
  useEffect(() => { if (started) store.set(key, { fill, secs, done, helped }) }, [fill, secs, done, helped, started, key])

  const solved = f => f.every((r, y) => r.every((c, x) => c === "#" || c === sol[y][x]))
  const full = f => f.every(r => r.every(c => c !== ""))
  function finish(f) {
    if (solved(f)) { setDone(true); setWrongFull(false); store.set("xw-done-" + day, secs) }
    else if (full(f)) setWrongFull(true)
  }

  const move = useCallback((y, x, dir) => setCur({ y, x, dir }), [])
  function nextCell(y, x, dir, f, skipFilled = true) {
    // advance within the word, skipping filled squares; then to the next word's first empty square
    const w = map[`${y},${x}`][dir]
    for (let k = (dir === "A" ? x - w.x : y - w.y) + 1; k < w.len; k++) {
      const yy = dir === "A" ? w.y : w.y + k, xx = dir === "A" ? w.x + k : w.x
      if (!skipFilled || !f[yy][xx]) return { y: yy, x: xx, dir }
    }
    const list = entries.filter(e => e.dir === dir)
    const i = list.findIndex(e => e.e[0] === w.num)
    for (let j = 1; j <= entries.length; j++) {
      const all = [...list.slice(i + 1), ...entries.filter(e => e.dir !== dir), ...list.slice(0, i + 1)]
      const nx = all[(j - 1) % all.length]
      const [, sy, sx, len] = nx.e
      for (let k = 0; k < len; k++) {
        const yy = nx.dir === "A" ? sy : sy + k, xx = nx.dir === "A" ? sx + k : sx
        if (!f[yy][xx]) return { y: yy, x: xx, dir: nx.dir }
      }
    }
    return { y, x, dir }
  }
  function type(ch) {
    if (done) return
    if (!started) { setStarted(true); trackPlay() }
    const f = fill.map(r => [...r]); f[cur.y][cur.x] = ch
    const c = { ...checked }; delete c[`${cur.y},${cur.x}`]; setChecked(c)
    setFill(f)
    setCur(nextCell(cur.y, cur.x, cur.dir, f))
    finish(f)
  }
  function back() {
    if (done) return
    const f = fill.map(r => [...r])
    if (f[cur.y][cur.x]) { f[cur.y][cur.x] = ""; setFill(f); return }
    const w = map[`${cur.y},${cur.x}`][cur.dir]
    const k = cur.dir === "A" ? cur.x - w.x : cur.y - w.y
    if (k > 0) {
      const y = cur.dir === "A" ? cur.y : cur.y - 1, x = cur.dir === "A" ? cur.x - 1 : cur.x
      f[y][x] = ""; setFill(f); setCur({ y, x, dir: cur.dir })
    }
  }
  function tap(y, x) {
    if (sol[y][x] === "#") return
    if (y === cur.y && x === cur.x) setCur({ y, x, dir: map[`${y},${x}`][cur.dir === "A" ? "D" : "A"] ? (cur.dir === "A" ? "D" : "A") : cur.dir })
    else setCur({ y, x, dir: map[`${y},${x}`][cur.dir] ? cur.dir : (cur.dir === "A" ? "D" : "A") })
    inputRef.current?.focus({ preventScroll: true })
  }
  function jump(step) {
    const i = entries.findIndex(e => e.dir === word.dir && e.e[0] === word.num)
    const nx = entries[(i + step + entries.length) % entries.length]
    const [, y, x, len] = nx.e
    for (let k = 0; k < len; k++) {
      const yy = nx.dir === "A" ? y : y + k, xx = nx.dir === "A" ? x + k : x
      if (!fill[yy][xx]) return setCur({ y: yy, x: xx, dir: nx.dir })
    }
    setCur({ y, x, dir: nx.dir })
  }
  // Physical keyboards
  useEffect(() => {
    const h = e => {
      if (e.metaKey || e.ctrlKey || e.target.tagName === "INPUT" && e.target !== inputRef.current) return
      if (/^[a-zA-Z]$/.test(e.key)) { e.preventDefault(); type(e.key.toUpperCase()) }
      else if (e.key === "Backspace") { e.preventDefault(); back() }
      else if (e.key === "Tab" || e.key === "Enter") { e.preventDefault(); jump(e.shiftKey ? -1 : 1) }
      else if (e.key === " ") { e.preventDefault(); tap(cur.y, cur.x) }
      else if (e.key.startsWith("Arrow")) {
        e.preventDefault()
        const [dy, dx] = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key]
        const dir = dx ? "A" : "D"
        if (dir !== cur.dir && map[`${cur.y},${cur.x}`][dir]) return setCur({ ...cur, dir })
        let y = cur.y + dy, x = cur.x + dx
        while (y >= 0 && y < N && x >= 0 && x < N && sol[y][x] === "#") { y += dy; x += dx }
        if (y >= 0 && y < N && x >= 0 && x < N) setCur({ y, x, dir: map[`${y},${x}`][cur.dir] ? cur.dir : dir })
      }
    }
    window.addEventListener("keydown", h)
    return () => window.removeEventListener("keydown", h)
  })

  function help(kind) {
    setMenu(false); setHelped(true)
    if (!started) setStarted(true)
    const cells = []
    const w = word
    if (kind.endsWith("square")) cells.push([cur.y, cur.x])
    else if (kind.endsWith("word")) for (let k = 0; k < w.len; k++) cells.push(w.dir === "A" ? [w.y, w.x + k] : [w.y + k, w.x])
    else for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (sol[y][x] !== "#") cells.push([y, x])
    if (kind.startsWith("check")) {
      const c = { ...checked }
      for (const [y, x] of cells) if (fill[y][x] && fill[y][x] !== sol[y][x]) c[`${y},${x}`] = true
      setChecked(c)
    } else {
      const f = fill.map(r => [...r])
      for (const [y, x] of cells) f[y][x] = sol[y][x]
      setFill(f); finish(f)
    }
  }

  // While solving, the puzzle fills the screen under the site bar like a crossword app: no page scrolling, the grid
  // sized to whatever space is left between the top bar and the clue bar + keyboard.
  const solving = !done
  useEffect(() => {
    if (!solving) return
    const prev = document.body.style.overflow
    document.body.style.overflow = "hidden"
    return () => { document.body.style.overflow = prev }
  }, [solving])
  useEffect(() => {
    const el = areaRef.current
    if (!el) return
    const fit = () => {
      const r = el.getBoundingClientRect()
      setSize(Math.max(18, Math.floor((Math.min(r.width - 8, solving ? r.height - 8 : 9999, 520)) / N)))
    }
    fit()
    const ro = new ResizeObserver(fit); ro.observe(el)
    return () => ro.disconnect()
  }, [N, solving])

  const grid = (
    <div className="xw-grid" style={{ gridTemplateColumns: `repeat(${N}, ${size}px)` }} onClick={() => inputRef.current?.focus({ preventScroll: true })}>
      {sol.map((row, y) => [...row].map((c, x) => {
        if (c === "#") return <div key={`${y},${x}`} className="xw-cell blk" style={{ width: size, height: size }} />
        const on = y === cur.y && x === cur.x
        return (
          <div key={`${y},${x}`} className={"xw-cell" + (on && solving ? " cur" : inWord(y, x) && solving ? " word" : "") + (checked[`${y},${x}`] ? " bad" : "") + (done ? " win" : "")}
            style={{ width: size, height: size, fontSize: size * 0.56 }} onClick={() => tap(y, x)}>
            {nums[`${y},${x}`] && <i style={{ fontSize: Math.max(8, size * 0.24) }}>{nums[`${y},${x}`]}</i>}
            {fill[y][x]}
          </div>
        )
      }))}
    </div>
  )
  const clueLists = (
    <div className="xw-lists">
      {[["Across", "A", p.across], ["Down", "D", p.down]].map(([label, dir, list]) => (
        <div key={dir}>
          <h2 className="ff-h2">{label}</h2>
          {list.map(([num, y, x, , clue]) => (
            <button key={num} className={"xw-li" + (solving && word && word.dir === dir && word.num === num ? " on" : "")} onClick={() => { setCur({ y, x, dir }); setLists(false) }}>
              <b>{num}</b><span>{clue}</span>
            </button>
          ))}
        </div>
      ))}
    </div>
  )

  if (solving) return (
    <div className="xw-solve">
      <div className="xw-sbar">
        <div className="xw-sinfo"><span>{dateLabel}</span><b>“{p.title}”</b></div>
        <span className="xw-time">{fmt(secs)}</span>
        <div className="xw-icons">
          <button onClick={() => { setLists(!lists); setMenu(false); setArchiveOpen(false) }} aria-label="Clue list" className={lists ? "on" : ""}>☰</button>
          <button onClick={() => { setMenu(!menu); setLists(false); setArchiveOpen(false) }} aria-label="Check or reveal" className={menu ? "on" : ""}>✓?</button>
          <button onClick={() => { setArchiveOpen(!archiveOpen); setLists(false); setMenu(false) }} aria-label="Past puzzles" className={archiveOpen ? "on" : ""}>📅</button>
        </div>
      </div>
      {wrongFull && <div className="xw-wrong">Not quite. Something's off somewhere.</div>}
      <div className="xw-area" ref={areaRef}>{grid}</div>
      <input ref={inputRef} className="xw-hidden" inputMode="none" aria-label="Crossword input" readOnly />
      <div className="xw-dock">
        {word && (
          <div className="xw-clue">
            <button onClick={() => jump(-1)} aria-label="Previous clue">‹</button>
            <div onClick={() => tap(cur.y, cur.x)}><b>{word.num}{word.dir === "A" ? "A" : "D"}</b> {word.clue}</div>
            <button onClick={() => jump(1)} aria-label="Next clue">›</button>
          </div>
        )}
        <div className="xw-kb">
          {KEYS.map((r, i) => (
            <div key={i} className="xw-kr">
              {[...r].map(k => <button key={k} onClick={() => type(k)}>{k}</button>)}
              {i === 2 && <button className="wide" onClick={back} aria-label="Delete">⌫</button>}
            </div>
          ))}
        </div>
      </div>
      {(lists || menu || archiveOpen) && (
        <div className="xw-sheet">
          <button className="xw-close" onClick={() => { setLists(false); setMenu(false); setArchiveOpen(false) }}>Done</button>
          {lists && clueLists}
          {menu && <div className="xw-menu">
            {["check square", "check word", "check puzzle", "reveal square", "reveal word", "reveal puzzle"].map(k => (
              <button key={k} onClick={() => help(k)}>{k[0].toUpperCase() + k.slice(1)}</button>
            ))}
            <p>Using these keeps you off the leaderboard.</p>
          </div>}
          {archiveOpen && <><h2 className="ff-h2">Past puzzles</h2>{archive}</>}
        </div>
      )}
    </div>
  )

  return <>
    <div className="xw-top">
      <div><div className="xw-date">{dateLabel}</div><div className="xw-title">“{p.title}”</div></div>
      <button className="xw-arch" onClick={() => setArchiveOpen(!archiveOpen)}>{archiveOpen ? "Close" : "Past puzzles"}</button>
    </div>
    {archiveOpen && archive}
    <div className="xw-done">
      <b>{helped ? "Solved (with help)" : "Solved!"}</b>
      <span>{fmt(secs)}</span>
      {daily && !helped && <Leaderboard iso={iso} day={day} secs={secs} part="form" />}
    </div>
    <div className="xw-area done" ref={areaRef}>{grid}</div>
    {daily && <Leaderboard iso={iso} day={day} secs={secs} part="table" />}
    {clueLists}
    <p className="ff-note">A new NFL and college football crossword every day. Tap a square twice to switch between Across and Down. The timer starts with your first letter.</p>
  </>
}

// ---------- Daily leaderboard (Supabase table xw_scores): fastest unassisted solves ----------
const BLOCK = /fuck|shit|cunt|nigg|fag|bitch|dick|cock|pussy|whore|slut|rape|nazi|hitler|retard/i
const cleanName = t => t.replace(/[^A-Za-z0-9 ._-]/g, "").replace(/\s+/g, " ").slice(0, 12)
const savedName = () => { try { return localStorage.getItem("lw-name") || "" } catch { return "" } }

function Leaderboard({ iso, day, secs, part }) {
  const postedKey = "xw-posted-" + day
  const [rows, setRows] = useState(null)
  const [name, setName] = useState(savedName)
  const [posted, setPosted] = useState(() => store.get(postedKey))
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState("")
  async function load() {
    const { data, error } = await supabase.from("xw_scores").select("id,name,seconds").eq("day", iso).order("seconds").limit(100)
    setRows(error ? [] : data)
  }
  useEffect(() => { if (part === "table") load() }, [iso])   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const f = () => { setPosted(store.get(postedKey)); if (part === "table") load() }
    window.addEventListener("xw-posted", f); return () => window.removeEventListener("xw-posted", f)
  }, [iso])   // eslint-disable-line react-hooks/exhaustive-deps
  async function post(e) {
    e.preventDefault()
    const n = cleanName(name).trim()
    if (!n) return setMsg("Enter a name")
    if (BLOCK.test(n.replace(/[^a-z]/gi, ""))) return setMsg("Pick a different name")
    setBusy(true); setMsg("")
    const { data, error } = await supabase.from("xw_scores").insert({ day: iso, name: n, seconds: secs }).select("id").single()
    setBusy(false)
    if (error) return setMsg("Couldn't post. Try again.")
    try { localStorage.setItem("lw-name", n) } catch { /* private mode */ }
    store.set(postedKey, data.id); setPosted(data.id)
    window.dispatchEvent(new Event("xw-posted"))
  }
  if (part === "form") return posted ? null : (
    <form className="lb-form" onSubmit={post}>
      <input className="lb-input" value={name} maxLength={12} placeholder="Your name" autoComplete="nickname" onChange={e => setName(cleanName(e.target.value))} />
      <button className="ff-btn" disabled={busy}>{busy ? "Posting…" : "Post time"}</button>
      {msg && <p className="lb-msg">{msg}</p>}
    </form>
  )
  return (
    <div className="lb">
      <h2 className="ff-h2">Today's fastest</h2>
      {rows === null ? <p className="ff-note">Loading…</p> : rows.length === 0 ? <p className="ff-note">No times yet today. Be the first.</p> : (
        <div className="lb-table">
          {rows.slice(0, 25).map((r, k) => (
            <div key={r.id} className={"lb-row" + (r.id === posted ? " me" : "")}>
              <span className="lb-rank">{k + 1}</span><span className="lb-name">{r.name}</span><span className="lb-pts">{fmt(r.seconds)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function Shell({ children }) {
  return (
    <div className="ff">
      <Helmet>
        <title>Daily Crossword – NFL & College Football – Trivial Sports</title>
        <meta name="description" content="A new NFL and college football crossword every day. Solve it fast and post your time." />
        <link href="https://fonts.googleapis.com/css2?family=Oswald:wght@500;700&display=swap" rel="stylesheet" />
      </Helmet>
      <style>{css}</style>
      <div className="ff-wrap">
        <h1>Daily Crossword</h1>
        {children}
      </div>
    </div>
  )
}

const css = `
.ff{min-height:100vh;background:#07070f;color:#e8e8f0;padding:72px 12px 40px;font-family:Inter,system-ui,sans-serif}
.ff-wrap{max-width:560px;margin:0 auto}
.ff h1{font:700 40px/1.05 Oswald,sans-serif;margin:0;letter-spacing:1px;text-transform:uppercase;color:#fff}
.ff h1{margin-bottom:12px!important}
.ff-h2{font:700 16px Oswald,sans-serif;letter-spacing:1px;text-transform:uppercase;margin:18px 0 6px}
.ff-note{color:#6a6a80;font-size:12px;line-height:1.5;margin-top:18px}
.ff-btn{border:0;border-radius:10px;min-height:44px;padding:0 16px;font:700 14px Oswald,sans-serif;letter-spacing:1.5px;text-transform:uppercase;background:${GOLD};color:#07070f;cursor:pointer}
.ff-btn:disabled{opacity:.5}
.xw-top{display:flex;justify-content:space-between;align-items:flex-end;gap:10px;margin-bottom:8px}
.xw-date{color:#8a8aaa;font-size:13px}.xw-title{font:700 20px Oswald,sans-serif;letter-spacing:.5px;color:#fff}
.xw-arch{background:none;border:1px solid #ffffff22;color:#c8c8d8;border-radius:8px;min-height:34px;padding:0 10px;font-size:13px;cursor:pointer;white-space:nowrap}
.xw-archive{display:grid;grid-template-columns:repeat(auto-fill,minmax(96px,1fr));gap:6px;margin-bottom:10px}
.xw-aday{display:flex;flex-direction:column;align-items:flex-start;background:#0d0d1f;border:1px solid #ffffff14;border-radius:8px;padding:7px 9px;color:#fff;font-size:13px;cursor:pointer}
.xw-aday i{font-style:normal;color:${GOLD};font-size:11.5px;min-height:14px}.xw-aday.on{border-color:${GOLD}}
.xw-bar{display:flex;justify-content:space-between;align-items:center;margin-bottom:8px}
.xw-time{font:700 22px Oswald,sans-serif;letter-spacing:1px;font-variant-numeric:tabular-nums}.xw-time.done{color:${GOLD}}
.xw-menuwrap{position:relative}
.xw-help{background:#0d0d1f;border:1px solid #ffffff22;color:#c8c8d8;border-radius:8px;min-height:34px;padding:0 10px;font-size:13px;cursor:pointer}
.xw-menu{position:absolute;right:0;top:40px;z-index:5;background:#12122a;border:1px solid ${GOLD}66;border-radius:10px;padding:4px;width:190px;box-shadow:0 8px 30px #000a}
.xw-menu button{display:block;width:100%;text-align:left;background:none;border:0;color:#fff;padding:9px 10px;font-size:14px;cursor:pointer;border-radius:6px}
.xw-menu button:hover{background:#ffffff10}.xw-menu p{color:#6a6a80;font-size:11.5px;margin:4px 10px 6px}
.xw-grid{display:grid;justify-content:center;gap:0;border:2px solid #fff;width:max-content;margin:0 auto;background:#fff}
.xw-cell{position:relative;box-sizing:border-box;border:.5px solid #888;background:#fff;color:#111;display:flex;align-items:center;justify-content:center;font-weight:600;cursor:pointer;user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;padding-top:4%}
.xw-cell i{position:absolute;top:1px;left:2px;font-style:normal;font-weight:500;line-height:1;color:#333}
.xw-cell.blk{background:#111;cursor:default}
.xw-cell.word{background:#cfe3ff}.xw-cell.cur{background:#ffd75e}
.xw-cell.bad{color:#d0302a}.xw-cell.bad::after{content:"";position:absolute;inset:0;background:linear-gradient(to top right,transparent 48%,#d0302a 49%,#d0302a 51%,transparent 52%)}
.xw-cell.win{background:#fff7dc}
.xw-hidden{position:fixed;opacity:0;pointer-events:none;width:1px;height:1px;top:0;left:0}
.xw-solve{position:fixed;top:56px;left:0;right:0;bottom:0;z-index:50;background:#07070f;display:flex;flex-direction:column;max-width:600px;margin:0 auto}
.xw-sbar{display:flex;align-items:center;gap:8px;padding:6px 10px;border-bottom:1px solid #ffffff10}
.xw-sinfo{flex:1;min-width:0;display:flex;flex-direction:column;line-height:1.2}.xw-sinfo span{color:#8a8aaa;font-size:11px}.xw-sinfo b{font:700 15px Oswald,sans-serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.xw-solve .xw-time{font-size:20px}
.xw-icons{display:flex;gap:4px}.xw-icons button{background:#0d0d1f;border:1px solid #ffffff1f;color:#fff;border-radius:8px;min-width:38px;height:34px;font-size:15px;cursor:pointer}.xw-icons button.on{border-color:${GOLD};color:${GOLD}}
.xw-area{flex:1;min-height:0;display:flex;align-items:center;justify-content:center;padding:4px}
.xw-area.done{padding:0;margin:10px 0}
.xw-sheet{position:absolute;top:48px;left:0;right:0;bottom:0;background:#07070fee;backdrop-filter:blur(6px);overflow-y:auto;padding:8px 14px 24px;z-index:6}
.xw-close{float:right;background:${GOLD};color:#07070f;border:0;border-radius:8px;min-height:34px;padding:0 14px;font:700 13px Oswald,sans-serif;letter-spacing:1px;text-transform:uppercase;cursor:pointer}
.xw-sheet .xw-menu{position:static;width:auto;box-shadow:none;margin-top:44px}
.xw-solve .xw-wrong{margin:6px 10px 0;padding:6px;font-size:13px}
.xw-dock{background:#07070f;padding:6px 6px 0}
.xw-clue{display:flex;align-items:stretch;gap:6px;margin-bottom:6px;background:#cfe3ff;color:#111;border-radius:10px;overflow:hidden}
.xw-clue>div{flex:1;padding:10px 4px;font-size:15px;line-height:1.3;min-height:22px;cursor:pointer}.xw-clue b{margin-right:6px}
.xw-clue button{background:#b7d3fb;border:0;width:40px;font-size:24px;color:#111;cursor:pointer}
.xw-kb{padding:0 0 calc(8px + env(safe-area-inset-bottom))}
.xw-kr{display:flex;justify-content:center;gap:4px;margin-bottom:5px}
.xw-kr button{flex:1;max-width:44px;min-height:46px;border:0;border-radius:6px;background:#2a2a40;color:#fff;font-size:17px;font-weight:600;cursor:pointer;padding:0;-webkit-tap-highlight-color:transparent}
.xw-kr button:active{background:#44446a}.xw-kr button.wide{max-width:64px;flex:1.5}
.xw-done{text-align:center;border:1px solid ${GOLD};background:${GOLD}14;border-radius:12px;padding:12px;margin-bottom:10px}
.xw-done b{display:block;font:700 18px Oswald,sans-serif;letter-spacing:1.5px;text-transform:uppercase;color:${GOLD}}
.xw-done span{display:block;font:700 34px Oswald,sans-serif;margin:2px 0 6px}
.xw-wrong{text-align:center;color:#ffb4b0;background:#e74c3c22;border:1px solid #e74c3c66;border-radius:10px;padding:9px;margin-bottom:10px;font-size:14px}
.xw-lists h2{margin-top:16px}
.xw-li{display:flex;gap:8px;width:100%;text-align:left;background:none;border:0;color:#c8c8d8;padding:6px 8px;font-size:14px;line-height:1.35;border-radius:6px;cursor:pointer}
.xw-li b{color:#fff;min-width:20px}.xw-li.on{background:#cfe3ff22;color:#fff}
.lb-form{display:flex;flex-wrap:wrap;gap:8px;margin-top:6px}.lb-form .ff-btn{flex:none}
.lb-input{flex:1;min-width:0;background:#0d0d1f;color:#fff;border:1px solid ${GOLD}66;border-radius:10px;padding:0 12px;font:700 16px Oswald,sans-serif;letter-spacing:1.5px;text-transform:uppercase;min-height:44px}
.lb-msg{color:#e74c3c;font-size:13px;margin:4px 0;width:100%}
.lb-table{border:1px solid #ffffff14;border-radius:12px;overflow:hidden;margin-top:8px}
.lb-row{display:grid;grid-template-columns:28px 1fr 60px;gap:6px;align-items:center;padding:9px 10px;font-size:14px;border-bottom:1px solid #ffffff0d}
.lb-row:last-child{border-bottom:0}.lb-row.me{background:${GOLD}1f}
.lb-rank{color:#8a8aaa;font:700 14px Oswald,sans-serif}.lb-name{font:700 15px Oswald,sans-serif;letter-spacing:1px;text-transform:uppercase;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.lb-pts{text-align:right;color:#fff;font-weight:700;font-variant-numeric:tabular-nums}
`
