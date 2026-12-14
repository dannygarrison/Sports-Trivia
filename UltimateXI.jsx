import { useState, useEffect, useMemo } from "react"
import { Helmet } from "react-helmet-async"
import { usePlayCount } from "./usePlayCount.jsx"
import { supabase } from "./supabase.jsx"

// Ultimate XI: draft a 4-4-2 from random rolls, pick each player's FIFA / EA FC edition from memory (launch
// ratings), then a 38-game season plays out in a 20-team league against 19 auto-drafted sides.
// Data: public/data/ultimate-xi.json, built by scripts/fifa_build.py.
// players[i] = [name, group, rollable, {edition: [overall, club]}]
const GOLD = "#c8a050"
const SLOTS = ["GK", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "MID", "MID", "FWD", "FWD"]
const GROUPS = ["GK", "DEF", "MID", "FWD"]
const GAMES = 38
const K = 0.11                // goal expectancy per rating point of difference (tuned so knowing ball usually, not always, wins)
const BASE_GOALS = 1.35, HOME = 0.12
const CLUBS = ["Real Throwback", "Inter Nostalgia", "Dynamo Prime", "Sporting Peak", "Olympique Vintage",
  "Athletic Legacy", "Racing Retro", "Union Classic", "AC Memory", "United Archive", "Borussia Baseline", "Analog Athletic",
  "Callback City", "Legends FC", "Old School Rovers", "Villa Vintage", "Rovers Rewind", "Wanderers Way Back", "Golden Era FC"]
const edName = e => (Number(e) <= 23 ? "FIFA " : "FC ") + e
const ORD = n => n + (["th", "st", "nd", "rd"][(n % 100 > 10 && n % 100 < 14) ? 0 : n % 10] || "th")

function rng(seed) {
  let a = seed >>> 0
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}
function poisson(r, lam) { let k = 0, p = 1; const L = Math.exp(-lam); do { k++; p *= r() } while (p > L); return k - 1 }
const todayKey = () => { const d = new Date(); return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate() }
const isoDay = seed => `${String(seed).slice(0, 4)}-${String(seed).slice(4, 6)}-${String(seed).slice(6, 8)}`
const store = {
  get: k => { try { return JSON.parse(localStorage.getItem(k)) } catch { return null } },
  set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* private mode */ } },
}
const rating = xs => Math.round(xs.reduce((a, b) => a + b, 0) / xs.length * 10) / 10

// ---------- League ----------
// Bots draft from the same rolls and play each man in a random one of his editions (they don't know ball).
function botTeams(P, rollable, seed) {
  const r = rng(seed * 13 + 77)
  return CLUBS.map(name => {
    const used = new Set()
    const ovr = SLOTS.map(g => {
      let i
      for (let t = 0; t < 50; t++) { i = rollable[g][Math.floor(r() * rollable[g].length)]; if (!used.has(i)) break }
      used.add(i)
      const eds = Object.values(P[i][3])
      return eds[Math.floor(r() * eds.length)][0]
    })
    return { name, rating: rating(ovr) }
  })
}
// Double round robin (circle method): with 20 teams, 19 rounds each way = 38 games
function schedule(n, r) {
  const m = n % 2 ? n + 1 : n                // odd n gets a bye (index n)
  const order = [...Array(m).keys()]
  for (let k = order.length - 1; k > 0; k--) { const j = Math.floor(r() * (k + 1)); [order[k], order[j]] = [order[j], order[k]] }
  const rounds = []
  let ring = order.slice(1)
  for (let rd = 0; rd < m - 1; rd++) {
    const all = [order[0], ...ring], pairs = []
    for (let k = 0; k < m / 2; k++) {
      const a = all[k], b = all[m - 1 - k]
      if (a < n && b < n) pairs.push(rd % 2 ? [b, a] : [a, b])
    }
    rounds.push(pairs); ring = [ring[ring.length - 1], ...ring.slice(0, -1)]
  }
  return [...rounds, ...rounds.map(rd => rd.map(([a, b]) => [b, a]))]   // second half: return fixtures
}
function playLeague(myRating, bots, seed) {
  const teams = [{ name: "You", rating: myRating, me: true }, ...bots]
  const r = rng(seed * 7 + 3)
  const rows = teams.map((t, i) => ({ i, name: t.name, rating: t.rating, me: !!t.me, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 }))
  const mine = []
  let md = 0
  for (const rd of schedule(teams.length, r)) {
    const meIn = rd.some(([a, b]) => a === 0 || b === 0)
    if (meIn) md++
    for (const [h, a] of rd) {
      const diff = teams[h].rating - teams[a].rating
      const gh = poisson(r, BASE_GOALS * Math.exp(K * diff + HOME)), ga = poisson(r, BASE_GOALS * Math.exp(-K * diff - HOME))
      for (const [t, f, g] of [[h, gh, ga], [a, ga, gh]]) {
        const x = rows[t]; x.p++; x.gf += f; x.ga += g
        if (f > g) { x.w++; x.pts += 3 } else if (f === g) { x.d++; x.pts++ } else x.l++
      }
      if (h === 0) mine.push({ md, opp: teams[a].name, oppRating: teams[a].rating, home: true, f: gh, a: ga })
      if (a === 0) mine.push({ md, opp: teams[h].name, oppRating: teams[h].rating, home: false, f: ga, a: gh })
    }
  }
  const table = [...rows].sort((x, y) => y.pts - x.pts || (y.gf - y.ga) - (x.gf - x.ga) || y.gf - x.gf || y.rating - x.rating)
  const me = rows[0]
  return { mine, table, place: table.findIndex(x => x.me) + 1, pts: me.pts, w: me.w, d: me.d, l: me.l, gf: me.gf, ga: me.ga }
}

// ---------- Page ----------
function urlMode() { return new URLSearchParams(window.location.search).get("mode") === "free" ? "free" : "daily" }

export default function UltimateXI() {
  const [data, setData] = useState(null)
  const [err, setErr] = useState(false)
  const [mode, setMode] = useState(urlMode)
  const [game, setGame] = useState(null)
  const trackPlay = usePlayCount("ultimate-xi")

  useEffect(() => {
    fetch("/data/ultimate-xi.json").then(r => r.json()).then(d => {
      const rollable = {}
      for (const g of GROUPS) rollable[g] = []
      d.players.forEach((p, i) => { if (p[2]) rollable[p[1]].push(i) })
      setData({ ...d, rollable })
    }).catch(() => setErr(true))
  }, [])
  useEffect(() => { if (data && !game) start(mode) }, [data])   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const url = window.location.pathname + (mode === "free" ? "?mode=free" : "")
    if (url !== window.location.pathname + window.location.search) window.history.replaceState(null, "", url)
  }, [mode])
  useEffect(() => { if (game) window.scrollTo(0, 0) }, [game?.seed, game?.mode, game?.phase === "years", game?.phase === "done"])   // eslint-disable-line react-hooks/exhaustive-deps

  function start(m) {
    const seed = m === "daily" ? todayKey() : Math.floor(Math.random() * 1e9)
    const g = { mode: m, seed, rand: rng(seed), slots: SLOTS.map(() => null), eds: SLOTS.map(() => ""), rerolls: 1, phase: "draft" }
    g.roll = makeRoll(g)
    const saved = m === "daily" ? store.get("xi-" + seed) : null
    setMode(m)
    setGame(saved ? { ...g, ...saved, phase: "done" } : g)
  }
  function makeRoll(g) {
    const taken = new Set(g.slots.filter(x => x !== null))
    const open = GROUPS.filter(grp => SLOTS.some((s, k) => s === grp && g.slots[k] === null))
    return open.map(grp => {
      const list = data.rollable[grp]
      for (let t = 0; t < 50; t++) { const i = list[Math.floor(g.rand() * list.length)]; if (!taken.has(i)) return i }
      return list[0]
    })
  }
  function draft(i) {
    trackPlay()
    const slots = [...game.slots]
    slots[SLOTS.findIndex((s, k) => s === data.players[i][1] && slots[k] === null)] = i
    const g = { ...game, slots }
    setGame(slots.every(x => x !== null) ? { ...g, phase: "years", roll: [] } : { ...g, roll: makeRoll(g) })
  }
  function playSeason() {
    if (game.mode === "daily") store.set("xi-" + game.seed, { slots: game.slots, eds: game.eds })
    setGame({ ...game, phase: "done" })
  }

  if (err) return <Shell><p className="ff-note">Couldn't load the players. Try refreshing.</p></Shell>
  if (!data || !game) return <Shell><p className="ff-note">Loading players…</p></Shell>
  const P = data.players

  return (
    <Shell>
      <div className="ff-modes">
        <button className={"ff-mode" + (mode === "daily" ? " on" : "")} onClick={() => mode !== "daily" && start("daily")}>Daily</button>
        <button className={"ff-mode" + (mode === "free" ? " on" : "")} onClick={() => mode !== "free" && start("free")}>Free Play</button>
      </div>

      {game.phase === "draft" && <>
        <p className="ff-step">Pick one. {11 - game.slots.filter(x => x !== null).length} spots left.</p>
        <div className="xi-roll">
          {game.roll.map(i => (
            <button key={i} className="xi-card" onClick={() => draft(i)}>
              <span className={"ff-pos g-" + P[i][1]}>{P[i][1]}</span>
              <b>{P[i][0]}</b>
            </button>
          ))}
        </div>
        <button className="ff-btn ghost" disabled={!game.rerolls} onClick={() => setGame({ ...game, rerolls: 0, roll: makeRoll(game) })}>
          {game.rerolls ? "Reroll (1 left)" : "No rerolls left"}
        </button>
      </>}
      {game.phase === "years" && <p className="ff-step">Now pick an edition for each player. Launch ratings only. No peeking.</p>}

      {game.phase !== "done" && <Lineup P={P} game={game} setGame={setGame} />}
      {game.phase === "years" && <button className="ff-btn" disabled={game.eds.some(e => !e)} onClick={playSeason}>Play the season</button>}
      {game.phase === "done" && <Season P={P} rollable={data.rollable} game={game} onFree={() => start("free")} />}

      <p className="ff-note">
        Draft a 4-4-2 from random rolls (one reroll), then pick a FIFA or EA FC edition for each player. Ratings are
        each edition's launch (base) rating. Your team rating is the average of your XI. The other 19 sides draft the same way
        but play each man in a random edition. Every match is simulated from the rating gap: the better side usually wins, not
        always. A 20-team league, 38 games, 3 points for a win, 1 for a draw. Ratings: FIFA 15–FC 27 launch ratings via public Kaggle datasets.
      </p>
    </Shell>
  )
}

// The lineup while drafting, and the edition picker. A custom list instead of a native <select>, so each option
// ("FC 24 · Tottenham Hotspur") stays on one line on a phone.
function Lineup({ P, game, setGame }) {
  const [open, setOpen] = useState(null)
  const choose = (k, e) => { const eds = [...game.eds]; eds[k] = e; setGame({ ...game, eds }); setOpen(null) }
  return (
    <div className="ff-lineup">
      {SLOTS.map((g, k) => {
        const i = game.slots[k], eds = i === null ? [] : Object.keys(P[i][3])
        const picking = game.phase === "years" && i !== null
        return (
          <div key={k} className={"xi-slot" + (picking ? " picking" : "")}>
            <div className="ff-row">
              <span className={"ff-pos g-" + g}>{g}</span>
              <span className="ff-name">{i === null ? <em>empty</em> : P[i][0]}</span>
            </div>
            {picking && (
              <button className={"xi-pick" + (game.eds[k] ? " set" : "") + (open === k ? " open" : "")} onClick={() => setOpen(open === k ? null : k)}>
                <span>{game.eds[k] ? `${edName(game.eds[k])} · ${P[i][3][game.eds[k]][1]}` : "Pick an edition"}</span><i>{open === k ? "▴" : "▾"}</i>
              </button>
            )}
            {picking && open === k && (
              <div className="xi-opts">
                {eds.map(e => (
                  <button key={e} className={"xi-opt" + (game.eds[k] === e ? " on" : "")} onClick={() => choose(k, e)}>
                    <b>{edName(e)}</b><span>{P[i][3][e][1]}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}

function Season({ P, rollable, game, onFree }) {
  const ovr = game.slots.map((i, k) => P[i][3][game.eds[k]][0])
  const myRating = rating(ovr)
  const res = useMemo(() => playLeague(myRating, botTeams(P, rollable, game.seed), game.seed), [myRating, P, rollable, game.seed])
  const [shown, setShown] = useState(() => (store.get("xi-seen-" + game.seed) ? GAMES : 0))
  useEffect(() => {
    if (shown >= GAMES) { if (game.mode === "daily") store.set("xi-seen-" + game.seed, 1); return }
    const t = setTimeout(() => setShown(s => s + 1), 70)
    return () => clearTimeout(t)
  }, [shown, game.mode, game.seed])
  const done = shown >= GAMES
  const so = res.mine.slice(0, shown)
  const pts = so.reduce((a, m) => a + (m.f > m.a ? 3 : m.f === m.a ? 1 : 0), 0)
  const champ = res.place === 1
  const outcome = champ ? (res.l === 0 ? "Invincibles. Champions! 🏆" : "Champions! 🏆") : `Finished ${ORD(res.place)} of 20`
  const mine = { points: res.pts, gd: res.gf - res.ga, gf: res.gf, wins: res.w, draws: res.d, losses: res.l, place: res.place, rating: myRating }
  const best = i => Object.entries(P[i][3]).reduce((b, e) => (e[1][0] > b[1][0] ? e : b))
  const share = `Ultimate XI · ${res.pts} pts, ${res.w}-${res.d}-${res.l}, ${champ ? "champions 🏆" : ORD(res.place) + " of 20"}. https://trivialsports.com/games/ultimate-xi`
  async function doShare() {
    try { if (navigator.share) return await navigator.share({ text: share }) } catch { return }
    try { await navigator.clipboard.writeText(share) } catch { /* ignore */ }
  }

  return <>
    <div className="ff-record">{pts} <small>pts</small></div>
    {done && <>
      <div className={"ff-outcome" + (champ ? " champ" : "")}>{outcome}</div>
      <p className="ff-tb">{res.w}W {res.d}D {res.l}L · GD {res.gf - res.ga >= 0 ? "+" : ""}{res.gf - res.ga} · Team rating {myRating.toFixed(1)}</p>
      {game.mode === "daily" && <Leaderboard seed={game.seed} mine={mine} part="form" />}
      <div className="ff-actions">
        <button className="ff-btn" onClick={doShare}>Share</button>
        <button className="ff-btn ghost" onClick={onFree}>{game.mode === "daily" ? "Free Play" : "Play again"}</button>
      </div>
    </>}

    <h2 className="ff-h2">Your XI</h2>
    <div className="ff-lineup">
      {SLOTS.map((g, k) => {
        const i = game.slots[k], [be, bv] = best(i), on = game.eds[k] === be || P[i][3][game.eds[k]][0] === bv[0]
        return (
          <div key={k} className="ff-row">
            <span className={"ff-pos g-" + g}>{g}</span>
            <span className="xi-who"><span className="ff-name">{P[i][0]}</span>
              <small>{edName(game.eds[k])}{on ? " · his best" : ` · best was ${bv[0]} in ${edName(be)}`}</small></span>
            <span className="ff-pts"><b className={on ? "xi-best" : ""}>{ovr[k]}</b></span>
          </div>
        )
      })}
    </div>

    <h2 className="ff-h2">Results</h2>
    <div className="ff-weeks">
      {so.map(m => {
        const r = m.f > m.a ? "w" : m.f === m.a ? "d" : "l"
        return (
          <div key={m.md} className={"xi-res " + r}>
            <span>{m.md}</span><span className="xi-opp">{m.home ? "vs" : "@"} {m.opp}</span><b>{m.f}–{m.a}</b><i>{r.toUpperCase()}</i>
          </div>
        )
      })}
    </div>

    {done && <>
      <h2 className="ff-h2">Final table</h2>
      <div className="xi-table">
        <div className="xi-trow xi-thead"><span>#</span><span>Club</span><span>Rtg</span><span>W</span><span>D</span><span>L</span><span>GD</span><span>Pts</span></div>
        {res.table.map((t, k) => (
          <div key={t.i} className={"xi-trow" + (t.me ? " me" : "") + (k === 0 ? " top" : "")}>
            <span>{k + 1}</span><span className="xi-club">{t.name}</span><span>{t.rating.toFixed(1)}</span><span>{t.w}</span><span>{t.d}</span><span>{t.l}</span>
            <span>{t.gf - t.ga > 0 ? "+" : ""}{t.gf - t.ga}</span><b>{t.pts}</b>
          </div>
        ))}
      </div>
      {game.mode === "daily" && <Leaderboard seed={game.seed} mine={mine} part="table" />}
    </>}
  </>
}

// ---------- Daily leaderboard (Supabase table xi_scores): points, then goal difference, then goals ----------
const BLOCK = /fuck|shit|cunt|nigg|fag|bitch|dick|cock|pussy|whore|slut|rape|nazi|hitler|retard/i
const cleanName = t => t.replace(/[^A-Za-z0-9 ._-]/g, "").replace(/\s+/g, " ").slice(0, 12)
const rankSort = (a, b) => b.points - a.points || b.gd - a.gd || b.gf - a.gf
const savedName = () => { try { return localStorage.getItem("lw-name") || "" } catch { return "" } }

function Leaderboard({ seed, mine, part }) {
  const day = isoDay(seed), postedKey = "xi-posted-" + seed
  const [rows, setRows] = useState(null)
  const [name, setName] = useState(savedName)
  const [posted, setPosted] = useState(() => store.get(postedKey))
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState("")
  async function load() {
    const { data, error } = await supabase.from("xi_scores").select("id,name,points,gd,gf,wins,draws,losses,place").eq("day", day).limit(1000)
    setRows(error ? [] : data.sort(rankSort))
  }
  useEffect(() => { if (part === "table") load() }, [day])   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const f = () => { setPosted(store.get(postedKey)); if (part === "table") load() }
    window.addEventListener("xi-posted", f); return () => window.removeEventListener("xi-posted", f)
  }, [day])   // eslint-disable-line react-hooks/exhaustive-deps

  async function post(e) {
    e.preventDefault()
    const n = cleanName(name).trim()
    if (!n) return setMsg("Enter a name")
    if (BLOCK.test(n.replace(/[^a-z]/gi, ""))) return setMsg("Pick a different name")
    setBusy(true); setMsg("")
    const { data, error } = await supabase.from("xi_scores").insert({ day, name: n, ...mine }).select("id").single()
    setBusy(false)
    if (error) return setMsg("Couldn't post. Try again.")
    try { localStorage.setItem("lw-name", n) } catch { /* private mode */ }
    store.set(postedKey, data.id); setPosted(data.id)
    window.dispatchEvent(new Event("xi-posted"))
  }

  if (part === "form") return posted ? null : (
    <div className="lb-post">
      <b>Post to today's leaderboard</b>
      <form className="lb-form" onSubmit={post}>
        <input className="lb-input" value={name} maxLength={12} placeholder="Your name" autoComplete="nickname" onChange={e => setName(cleanName(e.target.value))} />
        <button className="ff-btn" disabled={busy}>{busy ? "Posting…" : "Post score"}</button>
      </form>
      {msg && <p className="lb-msg">{msg}</p>}
    </div>
  )
  const top = rows ? rows.slice(0, 25) : []
  return (
    <div className="lb">
      <h2 className="ff-h2">Today's leaderboard</h2>
      {rows === null ? <p className="ff-note">Loading…</p> : rows.length === 0 ? <p className="ff-note">No scores yet today. Be the first.</p> : (
        <div className="lb-table">
          {top.map((r, k) => (
            <div key={r.id} className={"lb-row" + (r.id === posted ? " me" : "")}>
              <span className="lb-rank">{k + 1}</span><span className="lb-name">{r.name}</span>
              <span>{r.wins}-{r.draws}-{r.losses}</span><span className="lb-res">{r.place === 1 ? "Champs 🏆" : ORD(r.place)}</span><span className="lb-pts">{r.points}</span>
            </div>
          ))}
        </div>
      )}
      {rows && rows.length > 0 && <p className="lb-foot">{rows.length} {rows.length === 1 ? "player" : "players"} today · ranked by points, then goal difference</p>}
    </div>
  )
}

function Shell({ children }) {
  return (
    <div className="ff">
      <Helmet>
        <title>Ultimate XI – Soccer Ratings Game – Trivial Sports</title>
        <meta name="description" content="Draft a 4-4-2 from random rolls, pick each player's best FIFA or EA FC edition from memory, and see if your XI wins the league." />
        <link href="https://fonts.googleapis.com/css2?family=Oswald:wght@500;700&display=swap" rel="stylesheet" />
      </Helmet>
      <style>{css}</style>
      <div className="ff-wrap">
        <div className="ff-head">
          <h1>Ultimate XI</h1>
          <p className="ff-sub">Draft your XI. Pick their best FIFA. Win the league.</p>
        </div>
        {children}
      </div>
    </div>
  )
}

const css = `
.ff{min-height:100vh;background:#07070f;color:#e8e8f0;padding:72px 12px 40px;font-family:Inter,system-ui,sans-serif}
.ff-wrap{max-width:560px;margin:0 auto}
.ff h1{font:700 40px/1.05 Oswald,sans-serif;margin:0;letter-spacing:1px;text-transform:uppercase;color:#fff}
.ff-sub{color:${GOLD};font:15px/1.4 Georgia,serif;margin:4px 0 0}
.ff-head{margin-bottom:14px}
.ff-modes{display:inline-flex;border:1px solid #ffffff1f;border-radius:10px;overflow:hidden;margin-bottom:12px}
.ff-mode{background:none;border:0;color:#8a8aaa;padding:9px 18px;font:700 13px Oswald,sans-serif;letter-spacing:1.5px;text-transform:uppercase;cursor:pointer;min-height:40px}
.ff-mode.on{background:${GOLD}22;color:${GOLD}}
.ff-step{font-size:15px;margin:4px 0 10px}
.ff-pos{display:inline-block;flex:none;width:42px;box-sizing:border-box;text-align:center;border-radius:6px;padding:3px 4px;font:700 11px Oswald,sans-serif;letter-spacing:1px;color:#fff}
.g-GK{background:#d4a017;color:#07070f}.g-DEF{background:#2980b9}.g-MID{background:#16a085}.g-FWD{background:#c0392b}
.ff-btn{border:0;border-radius:10px;min-height:44px;padding:0 18px;font:700 14px Oswald,sans-serif;letter-spacing:1.5px;text-transform:uppercase;background:${GOLD};color:#07070f;cursor:pointer;margin:6px 0}
.ff-btn.ghost{background:transparent;color:${GOLD};border:1px solid ${GOLD}66}
.ff-btn:disabled{opacity:.4;cursor:default}
.xi-roll{display:grid;gap:8px;margin-bottom:6px}
.xi-card{display:flex;align-items:center;gap:12px;background:#0d0d1f;border:1px solid ${GOLD}55;border-radius:12px;padding:14px 12px;color:#fff;font-size:17px;cursor:pointer;text-align:left;min-height:54px}
.xi-card:active{background:${GOLD}22}
.ff-lineup{border:1px solid #ffffff14;border-radius:12px;overflow:hidden;margin:10px 0}
.ff-row{display:flex;align-items:center;gap:10px;padding:8px 10px;border-bottom:1px solid #ffffff0d;min-height:42px}
.ff-row:last-child{border-bottom:0}
.ff-name{flex:1;font-size:15px;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.ff-name em{color:#55556a}
.xi-slot{border-bottom:1px solid #ffffff0d}.xi-slot:last-child{border-bottom:0}.xi-slot .ff-row{border-bottom:0}
.xi-slot.picking .ff-row{padding-bottom:2px;min-height:34px}
.xi-pick{display:flex;align-items:center;justify-content:space-between;gap:8px;width:calc(100% - 72px);margin:0 10px 9px 62px;background:#0d0d1f;color:#8a8aaa;border:1px dashed ${GOLD}88;border-radius:8px;min-height:38px;padding:0 10px;font-size:14px;cursor:pointer;text-align:left}
.xi-pick span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.xi-pick i{font-style:normal;color:${GOLD}}
.xi-pick.set{color:#fff;border-style:solid}.xi-pick.open{border-color:${GOLD}}
.xi-opts{margin:-4px 10px 10px 62px;border:1px solid ${GOLD}55;border-radius:8px;overflow:hidden}
.xi-opt{display:flex;gap:8px;align-items:baseline;width:100%;background:#0d0d1f;border:0;border-bottom:1px solid #ffffff0d;color:#c8c8d8;padding:10px;font-size:14px;cursor:pointer;text-align:left;white-space:nowrap}
.xi-opt:last-child{border-bottom:0}.xi-opt b{color:#fff;flex:none;width:62px}.xi-opt span{overflow:hidden;text-overflow:ellipsis}.xi-opt.on{background:${GOLD}22}
.xi-who{flex:1;min-width:0;display:flex;flex-direction:column}.xi-who small{color:#6a6a80;font-size:11.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ff-year{background:#0d0d1f;color:#fff;border:1px solid ${GOLD}66;border-radius:8px;min-height:36px;padding:0 6px;font-size:14px;max-width:46%}
.ff-pts{color:#8a8aaa;font-size:13px;white-space:nowrap;text-align:right}.ff-pts b{color:#fff;font-size:16px}
.xi-best{color:${GOLD}!important}.xi-peak{color:#6a6a80;font-size:11.5px}.xi-ed{color:#8a8aaa;font-size:12px;margin-left:4px}
.ff-record{font:700 64px/1 Oswald,sans-serif;text-align:center;margin:16px 0 8px;color:#fff}.ff-record small{font-size:24px;color:#8a8aaa}
.ff-outcome{text-align:center;font:700 18px Oswald,sans-serif;letter-spacing:1px;text-transform:uppercase;color:#8a8aaa;margin-bottom:6px}
.ff-outcome.champ{color:${GOLD}}
.ff-tb{text-align:center;color:#8a8aaa;font-size:13px;margin:-2px 0 8px}
.ff-weeks{display:grid;gap:5px}
.xi-res{display:grid;grid-template-columns:26px minmax(0,1fr) 44px 16px;align-items:center;gap:6px;font-size:13.5px;padding:7px 9px;border-radius:8px;background:#0d0d1f}
.xi-res span:first-child{color:#6a6a80}.xi-res i{font-style:normal;font-weight:700}.xi-res b{text-align:center}
.xi-res.w{box-shadow:inset 3px 0 0 #2ecc71}.xi-res.w i{color:#2ecc71}.xi-res.d{box-shadow:inset 3px 0 0 #8a8aaa}.xi-res.d i{color:#8a8aaa}.xi-res.l{box-shadow:inset 3px 0 0 #e74c3c}.xi-res.l i{color:#e74c3c}
.xi-opp{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#c8c8d8}
.ff-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}
.ff-h2{font:700 18px Oswald,sans-serif;letter-spacing:1px;text-transform:uppercase;margin:22px 0 8px}
.xi-table{border:1px solid #ffffff14;border-radius:12px;overflow:hidden}
.xi-trow{display:grid;grid-template-columns:22px minmax(0,1fr) 38px 22px 22px 22px 32px 30px;gap:4px;align-items:center;padding:8px 9px;font-size:13px;border-bottom:1px solid #ffffff0d;text-align:right;font-variant-numeric:tabular-nums}
.xi-trow>span:first-child{text-align:left;color:#6a6a80}.xi-trow .xi-club{text-align:left;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.xi-trow:last-child{border-bottom:0}.xi-trow.me{background:${GOLD}1f}.xi-trow.me .xi-club{color:${GOLD};font-weight:700}.xi-trow.top b{color:${GOLD}}
.xi-thead{font:700 11px Oswald,sans-serif;letter-spacing:1px;text-transform:uppercase;color:#6a6a80}.xi-thead span:nth-child(2){text-align:left}
.lb-form{display:flex;gap:8px;margin:10px 0 4px}.lb-form .ff-btn{margin:0}
.lb-input{flex:1;min-width:0;background:#0d0d1f;color:#fff;border:1px solid ${GOLD}66;border-radius:10px;padding:0 12px;font:700 16px Oswald,sans-serif;letter-spacing:1.5px;text-transform:uppercase;min-height:44px}
.lb-msg{color:#e74c3c;font-size:13px;margin:4px 0}
.lb-table{border:1px solid #ffffff14;border-radius:12px;overflow:hidden;margin-top:10px}
.lb-row{display:grid;grid-template-columns:28px 1fr 60px 74px 32px;gap:6px;align-items:center;padding:9px 10px;font-size:14px;border-bottom:1px solid #ffffff0d}
.lb-row:last-child{border-bottom:0}.lb-row.me{background:${GOLD}1f}
.lb-rank{color:#8a8aaa;font:700 14px Oswald,sans-serif}.lb-name{font:700 15px Oswald,sans-serif;letter-spacing:1px;text-transform:uppercase;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.lb-res{color:#8a8aaa;font-size:13px}.lb-pts{text-align:right;color:#fff;font-weight:700}
.lb-foot{color:#6a6a80;font-size:12px;margin:6px 0 0}
.lb-post{border:1px solid ${GOLD};background:${GOLD}14;border-radius:12px;padding:12px 12px 10px;margin:12px 0 4px}
.lb-post>b{display:block;text-align:center;font:700 15px Oswald,sans-serif;letter-spacing:1.5px;text-transform:uppercase;color:${GOLD}}
.lb-post .lb-form{margin:8px 0 0}
.ff-note{color:#6a6a80;font-size:12px;line-height:1.5;margin-top:18px}
`
