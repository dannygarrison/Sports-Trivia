import { useState, useEffect, useMemo } from "react"
import { Helmet } from "react-helmet-async"
import { usePlayCount } from "./usePlayCount.jsx"
import { supabase } from "./supabase.jsx"

// Throwback Redraft: a 12-team PPR snake draft from a past season (2010-2025), then the season plays out
// with real weekly scores. Data: public/data/redraft/{season}.json, built by scripts/fantasy_data.py from
// Fantasy Football Calculator's preseason ADP + nflverse weekly stats.
// players[i] = [name, pos, team, adp, last season's points, [17 weekly points, null = didn't play]], sorted by ADP.
const GOLD = "#c8a050"
const FIRST_YEAR = 2010, LAST_YEAR = 2025
const TEAMS = 12, ROUNDS = 15, REG = 14, WEEKS = 17
const SLOTS = [["QB", ["QB"]], ["RB", ["RB"]], ["RB", ["RB"]], ["WR", ["WR"]], ["WR", ["WR"]], ["TE", ["TE"]],
  ["FLEX", ["RB", "WR", "TE"]], ["K", ["K"]], ["DST", ["DST"]]]
const POSITIONS = ["QB", "RB", "WR", "TE", "K", "DST"]
const WAIVER = { QB: 14, RB: 8, WR: 8, TE: 6, FLEX: 8, K: 7, DST: 6 }   // an empty starting spot streams a waiver pickup
const NEED = { QB: 1, RB: 2, WR: 2, TE: 1, K: 1, DST: 1 }
const BOT_CAP = { QB: 2, RB: 7, WR: 7, TE: 2, K: 1, DST: 1 }
const MY_CAP = { QB: 3, RB: 9, WR: 9, TE: 3, K: 2, DST: 2 }
const CURRENT = { STL: "LAR", SD: "LAC", OAK: "LV" }   // bye weeks are keyed by today's franchise codes
const ROUND_NAMES = ["First Round", "Semifinal", "Championship"]
const ORD = n => n + (["th", "st", "nd", "rd"][(n % 100 > 10 && n % 100 < 14) ? 0 : n % 10] || "th")

function rng(seed) {
  let a = seed >>> 0
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}
const gauss = r => Math.sqrt(-2 * Math.log(r() || 1e-9)) * Math.cos(2 * Math.PI * r())
const todayKey = () => { const d = new Date(); return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate() }
const isoDay = seed => `${String(seed).slice(0, 4)}-${String(seed).slice(4, 6)}-${String(seed).slice(6, 8)}`
const store = {
  get: k => { try { return JSON.parse(localStorage.getItem(k)) } catch { return null } },
  set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* private mode */ } },
}

// Snake order: the team on the clock for overall pick n (0-based)
const teamOf = n => { const r = Math.floor(n / TEAMS), k = n % TEAMS; return r % 2 === 0 ? k : TEAMS - 1 - k }
const counts = (picks, P, t) => {
  const c = { QB: 0, RB: 0, WR: 0, TE: 0, K: 0, DST: 0 }
  picks.forEach((i, n) => { if (teamOf(n) === t) c[P[i][1]]++ })
  return c
}
// Positions a team must still fill to field a full lineup, and how many picks that takes
function needs(c) {
  const need = {}
  for (const p of POSITIONS) need[p] = Math.max(0, NEED[p] - c[p])
  const flex = Math.max(0, 1 - Math.max(0, c.RB - 2) - Math.max(0, c.WR - 2) - Math.max(0, c.TE - 1))
  return { need, flex, total: Object.values(need).reduce((a, b) => a + b, 0) + flex }
}
// Which positions a team may take with this pick
function allowed(c, picksLeft, cap, n) {
  const { need, flex, total } = needs(c)
  const ok = new Set(POSITIONS.filter(p => c[p] < cap[p]))
  if (picksLeft <= total) {   // every remaining pick has to fill a starting spot
    for (const p of POSITIONS) if (!need[p] && !(flex && ["RB", "WR", "TE"].includes(p))) ok.delete(p)
  }
  if (cap === BOT_CAP && Math.floor(n / TEAMS) < 12 && picksLeft > total) { ok.delete("K"); ok.delete("DST") }   // bots wait on K/DST
  if (cap === BOT_CAP && c.QB >= 1 && Math.floor(n / TEAMS) < 8) ok.delete("QB")
  if (cap === BOT_CAP && c.TE >= 1 && Math.floor(n / TEAMS) < 9) ok.delete("TE")
  return ok
}
// A bot takes the best player by ADP, give or take (seeded by the pick, so the daily draft is the same for everyone)
function botPick(P, picks, seed) {
  const n = picks.length, t = teamOf(n), r = rng(seed * 31 + n * 7919)
  const taken = new Set(picks), ok = allowed(counts(picks, P, t), ROUNDS - Math.floor(n / TEAMS), BOT_CAP, n)
  let best = -1, bestScore = Infinity, seen = 0
  for (let i = 0; i < P.length && seen < 40; i++) {
    if (taken.has(i) || !ok.has(P[i][1])) continue
    seen++
    const s = i + gauss(r) * (1.5 + i * 0.12)
    if (s < bestScore) { bestScore = s; best = i }
  }
  if (best < 0) best = P.findIndex((_, i) => !taken.has(i))
  return best
}
function runBots(P, picks, seed, me) {
  const out = [...picks]
  while (out.length < TEAMS * ROUNDS && teamOf(out.length) !== me) out.push(botPick(P, out, seed))
  return out
}

// ---------- The season ----------
// Best ball: each week a team scores its best possible lineup from the players who played
function lineup(P, proj, roster, w) {
  // Best ball: every team's highest-scoring lineup that week counts
  const avail = roster.filter(i => P[i][5][w] != null).sort((a, b) => P[b][5][w] - P[a][5][w])
  const used = new Set()
  const order = [0, 1, 2, 3, 4, 5, 7, 8, 6]   // FLEX last, from whoever's left
  const out = []
  for (const k of order) {
    const [label, ok] = SLOTS[k]
    const i = avail.find(i => !used.has(i) && ok.includes(P[i][1]))
    if (i != null) used.add(i)
    out[k] = { slot: label, i: i ?? null, pts: i != null ? P[i][5][w] : WAIVER[label] }
  }
  return out
}
function simulate(P, picks, seed, me) {
  const proj = null   // (lineups used to be set from projections; best ball needs none)
  const rosters = Array.from({ length: TEAMS }, () => [])
  picks.forEach((i, n) => rosters[teamOf(n)].push(i))
  const score = (t, w) => Math.round(lineup(P, proj, rosters[t], w).reduce((a, s) => a + s.pts, 0) * 10) / 10
  // Round-robin schedule (circle method) in a seeded order; weeks 12-14 repeat the first three opponents
  const r = rng(seed * 17 + 5), order = [...Array(TEAMS).keys()]
  for (let k = order.length - 1; k > 0; k--) { const j = Math.floor(r() * (k + 1)); [order[k], order[j]] = [order[j], order[k]] }
  const rounds = []
  let ring = order.slice(1)
  for (let rd = 0; rd < TEAMS - 1; rd++) {
    const all = [order[0], ...ring], pairs = []
    for (let k = 0; k < TEAMS / 2; k++) pairs.push([all[k], all[TEAMS - 1 - k]])
    rounds.push(pairs); ring = [ring[ring.length - 1], ...ring.slice(0, -1)]
  }
  const rec = Array.from({ length: TEAMS }, (_, t) => ({ t, w: 0, l: 0, pf: 0 }))
  const myWeeks = []
  for (let w = 0; w < REG; w++) {
    for (const [a, b] of rounds[w % rounds.length]) {
      const sa = score(a, w), sb = score(b, w)
      rec[a].pf += sa; rec[b].pf += sb
      if (sa >= sb) { rec[a].w++; rec[b].l++ } else { rec[b].w++; rec[a].l++ }
      if (a === me) myWeeks.push({ w, opp: b, me: sa, them: sb })
      if (b === me) myWeeks.push({ w, opp: a, me: sb, them: sa })
    }
  }
  const standings = [...rec].sort((a, b) => b.w - a.w || b.pf - a.pf)
  const seeds = standings.slice(0, 6).map(x => x.t)
  const seedOf = t => seeds.indexOf(t) + 1
  // Playoffs: 1 and 2 have a bye, 3v6 and 4v5, then the top seed plays the lowest left
  const games = [], play = (w, a, b) => { const sa = score(a, w), sb = score(b, w), win = sa >= sb ? a : b; games.push({ w, a, b, sa, sb, win }); return win }
  const q1 = play(14, seeds[2], seeds[5]), q2 = play(14, seeds[3], seeds[4])
  const [lo, hi] = seedOf(q1) > seedOf(q2) ? [q1, q2] : [q2, q1]
  const s1 = play(15, seeds[0], lo), s2 = play(15, seeds[1], hi)
  const champ = play(16, s1, s2)
  // Final places: champion, runner-up, semifinal losers, first-round losers (better seed first), then the rest by standings
  const losers = w => games.filter(g => g.w === w).map(g => (g.win === g.a ? g.b : g.a)).sort((a, b) => seedOf(a) - seedOf(b))
  const finish = [champ, ...losers(16), ...losers(15), ...losers(14), ...standings.map(x => x.t).filter(t => !seeds.includes(t))]
  const place = t => finish.indexOf(t) + 1
  const mine = games.filter(g => g.a === me || g.b === me).map(g => ({ w: g.w, opp: g.a === me ? g.b : g.a, me: g.a === me ? g.sa : g.sb, them: g.a === me ? g.sb : g.sa }))
  const made = seeds.includes(me)
  const bye = seedOf(me) === 1 || seedOf(me) === 2
  const rounds_ = !made ? 0 : (bye ? 1 : 0) + mine.filter(g => g.me >= g.them).length
  const myRec = rec[me]
  return {
    weeks: myWeeks, playoffs: mine, bye, made, rounds: rounds_, champ: champ === me, place: place(me), seed: seedOf(me),
    standings: standings.map(x => ({ ...x, pf: Math.round(x.pf * 10) / 10 })), wins: myRec.w, losses: myRec.l, points: Math.round(myRec.pf * 10) / 10,
    rosters, proj,
  }
}

// ---------- Page ----------
function urlMode() { return new URLSearchParams(window.location.search).get("mode") === "free" ? "free" : "daily" }

export default function ThrowbackRedraft() {
  const [mode, setMode] = useState(urlMode)
  const [game, setGame] = useState(null)     // { mode, seed, year, slot, picks, phase: "draft" | "season" }
  const [data, setData] = useState({})       // season -> file
  const [err, setErr] = useState(false)
  const trackPlay = usePlayCount("throwback-redraft")

  useEffect(() => {
    const url = window.location.pathname + (mode === "free" ? "?mode=free" : "")
    if (url !== window.location.pathname + window.location.search) window.history.replaceState(null, "", url)
  }, [mode])
  useEffect(() => { start(mode) }, [])   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (game?.seed != null) window.scrollTo(0, 0) }, [game?.seed, game?.mode])   // eslint-disable-line react-hooks/exhaustive-deps

  function load(year) {
    if (data[year]) return
    fetch(`/data/redraft/${year}.json`).then(r => r.json()).then(d => setData(x => ({ ...x, [year]: d }))).catch(() => setErr(true))
  }
  function start(m) {
    const seed = m === "daily" ? todayKey() : Math.floor(Math.random() * 1e9)
    const r = rng(seed + 2024)
    const year = FIRST_YEAR + Math.floor(r() * (LAST_YEAR - FIRST_YEAR + 1)), slot = Math.floor(r() * TEAMS)
    const saved = m === "daily" ? store.get("tr-" + seed) : null
    setMode(m)
    setGame({ mode: m, seed, year, slot, picks: saved?.picks || null, phase: saved?.done ? "season" : "draft" })
    load(year)
  }

  const file = game && data[game.year]
  const P = file?.players
  // Bots pick up to your turn as soon as the file is in
  useEffect(() => {
    if (!P || !game || game.picks) return
    setGame(g => ({ ...g, picks: runBots(P, [], g.seed, g.slot) }))
  }, [P, game])

  function draft(i) {
    trackPlay()
    const picks = runBots(P, [...game.picks, i], game.seed, game.slot)
    const g = { ...game, picks }
    if (game.mode === "daily") store.set("tr-" + game.seed, { picks })
    setGame(g)
  }
  function playSeason() {
    if (game.mode === "daily") store.set("tr-" + game.seed, { picks: game.picks, done: true })
    setGame({ ...game, phase: "season" })
  }

  if (err) return <Shell><p className="ff-note">Couldn't load the draft. Try refreshing.</p></Shell>
  if (!game || !P || !game.picks) return <Shell><p className="ff-note">Loading the draft room…</p></Shell>

  const tabs = (
    <div className="ff-modes">
      <button className={"ff-mode" + (mode === "daily" ? " on" : "")} onClick={() => mode !== "daily" && start("daily")}>Daily</button>
      <button className={"ff-mode" + (mode === "free" ? " on" : "")} onClick={() => mode !== "free" && start("free")}>Free Play</button>
    </div>
  )
  return (
    <Shell>
      {tabs}
      <div className="tr-banner">
        <b>{game.year}</b>
        <span>12-team PPR · You pick <b>{ORD(game.slot + 1)}</b>{game.mode === "daily" ? " · Today's draft" : ""}</span>
      </div>
      {game.phase === "draft"
        ? <DraftRoom P={P} byes={file.byes} game={game} onDraft={draft} onPlay={playSeason} />
        : <Season P={P} game={game} onFree={() => start("free")} />}
      <p className="ff-note">
        12-team PPR snake draft, 15 rounds: QB, 2 RB, 2 WR, TE, FLEX, K, DST and 6 bench. The other 11 teams draft by that
        year's preseason ADP, give or take. Best ball scoring: every week, each team's highest-scoring lineup counts
        (a spot with nobody available gets a waiver pickup). Weeks 1–14 are the
        regular season; the top 6 make the playoffs and the top 2 get a bye. ADP via <a href="https://fantasyfootballcalculator.com" target="_blank" rel="noopener noreferrer">Fantasy Football Calculator</a>; stats via nflverse.
      </p>
    </Shell>
  )
}

function DraftRoom({ P, byes, game, onDraft, onPlay }) {
  const [pos, setPos] = useState("ALL")
  const [q, setQ] = useState("")
  const [more, setMore] = useState(false)
  const { picks, slot, year } = game
  const done = picks.length >= TEAMS * ROUNDS
  const n = picks.length, round = Math.floor(n / TEAMS) + 1
  const mine = picks.filter((_, k) => teamOf(k) === slot)
  const c = counts(picks, P, slot)
  const ok = done ? new Set() : allowed(c, ROUNDS - mine.length, MY_CAP, n)
  const taken = new Set(picks)
  const bye = p => byes?.[CURRENT[p[2]] || p[2]]?.[0]
  const qn = q.trim().toLowerCase()
  const list = P.map((p, i) => i).filter(i => !taken.has(i) && (pos === "ALL" || P[i][1] === pos) && (!qn || P[i][0].toLowerCase().includes(qn)))
  const shown = list.slice(0, more ? 150 : 40)
  // Picks made since your last one
  const myLast = picks.reduce((m, _, k) => teamOf(k) === slot && k < n ? k : m, -1)
  const recent = picks.map((i, k) => ({ i, k })).filter(x => x.k > myLast || (myLast < 0 && x.k < n))
  const forced = !done && [...ok].length < POSITIONS.length && ROUNDS - mine.length <= needs(c).total

  return <>
    {done ? <>
      <p className="ff-step">Draft's done. Here's your team.</p>
      <MyTeam P={P} picks={picks} slot={slot} />
      <button className="ff-btn tr-wide" onClick={onPlay}>Play the season</button>
    </> : <>
      <p className="ff-step">You're on the clock · Round {round}, pick {n % TEAMS + 1} <span>{ORD(n + 1)} overall</span></p>
      <TeamStrip P={P} mine={mine} />
      {recent.length > 0 && (
        <div className="tr-recent">
          <div className="tr-label">{myLast < 0 ? "Picks before yours" : "Since your last pick"}</div>
          <div className="tr-ticker">
            {recent.map(({ i, k }) => (
              <span key={k} className="tr-tick"><i>{Math.floor(k / TEAMS) + 1}.{String(k % TEAMS + 1).padStart(2, "0")}</i> <span className={"ff-pos p-" + P[i][1]}>{P[i][1]}</span> {P[i][0]}</span>
            ))}
          </div>
        </div>
      )}
      {forced && <p className="tr-forced">You need a full lineup: take a {[...ok].join(" or ")} here.</p>}
      <div className="tr-filters">
        {["ALL", ...POSITIONS].map(p => <button key={p} className={"tr-chip" + (pos === p ? " on" : "")} onClick={() => setPos(p)}>{p}</button>)}
      </div>
      <input className="tr-search" value={q} onChange={e => setQ(e.target.value)} placeholder="Search players" />
      <div className="tr-board">
        <div className="tr-row tr-hdr"><span>Player</span><span>ADP</span><span>{"'" + String(year - 1).slice(2)} pts</span><span /></div>
        {shown.map(i => {
          const p = P[i], can = ok.has(p[1])
          return (
            <div key={i} className={"tr-row" + (can ? "" : " off")}>
              <span className="tr-player"><span className={"ff-pos p-" + p[1]}>{p[1]}</span><span className="tr-pname"><b>{p[0]}</b><small>{p[2]}{bye(p) ? ` · bye ${bye(p)}` : ""}</small></span></span>
              <span className="tr-num">{p[3] > 200 ? "—" : p[3].toFixed(1)}</span>
              <span className="tr-num">{p[4] ? p[4].toFixed(0) : "—"}</span>
              <button className="tr-draft" disabled={!can} onClick={() => onDraft(i)}>Draft</button>
            </div>
          )
        })}
        {shown.length === 0 && <p className="ff-note tr-empty">Nobody left who matches.</p>}
      </div>
      {list.length > shown.length && !more && <button className="ff-btn ghost" onClick={() => setMore(true)}>Show more</button>}
    </>}
  </>
}

// Your picks so far, grouped by position, always in view while you draft
function TeamStrip({ P, mine }) {
  return (
    <div className="tr-strip">
      <div className="tr-label">Your team · {mine.length}/{ROUNDS}</div>
      {POSITIONS.map(pos => {
        const names = mine.filter(i => P[i][1] === pos).map(i => P[i][0].replace(/ D\/ST$/, ""))
        return (
          <div key={pos} className="tr-srow">
            <span className={"ff-pos p-" + pos}>{pos}</span>
            <span className={names.length ? "" : "tr-none"}>{names.length ? names.join(", ") : "—"}</span>
          </div>
        )
      })}
    </div>
  )
}

// Your roster in lineup order, then the bench
function arrange(P, roster) {
  const used = new Set(), starters = SLOTS.map(([label, ok]) => {
    if (label === "FLEX") return { label, i: null }
    const i = roster.find(i => !used.has(i) && ok.includes(P[i][1])); if (i != null) used.add(i); return { label, i: i ?? null }
  })
  const fx = roster.find(i => !used.has(i) && ["RB", "WR", "TE"].includes(P[i][1])); if (fx != null) used.add(fx)
  starters[6].i = fx ?? null
  return { starters, bench: roster.filter(i => !used.has(i)) }
}
function MyTeam({ P, picks, slot, totals }) {
  const seasonPts = i => P[i][5].reduce((a, v) => a + (v || 0), 0)
  let roster = picks.filter((_, k) => teamOf(k) === slot)
  if (totals) roster = [...roster].sort((a, b) => seasonPts(b) - seasonPts(a))   // after the season: best players start
  const round = i => Math.floor(picks.indexOf(i) / TEAMS) + 1
  const { starters, bench } = arrange(P, roster)
  const row = (label, i, key) => (
    <div key={key} className="ff-row">
      <span className={"ff-pos p-" + label}>{label}</span>
      <span className="ff-name">{i == null ? <em>empty</em> : <>{P[i][0]} <small className="tr-rd">Rd {round(i)}</small></>}</span>
      {totals && i != null && <span className="ff-pts"><b>{P[i][5].reduce((a, v) => a + (v || 0), 0).toFixed(1)}</b></span>}
    </div>
  )
  return (
    <div className="ff-lineup">
      {starters.map((s, k) => row(s.label, s.i, k))}
      <div className="tr-benchsep">Bench</div>
      {Array.from({ length: ROUNDS - SLOTS.length }, (_, k) => row("BN", bench[k] ?? null, "b" + k))}
    </div>
  )
}

function Season({ P, game, onFree }) {
  const sim = useMemo(() => simulate(P, game.picks, game.seed, game.slot), [P, game.picks, game.seed, game.slot])
  const [shown, setShown] = useState(0)
  const [open, setOpen] = useState(null)
  const total = sim.weeks.length + (sim.made ? 1 : 0) + sim.playoffs.length
  const saw = store.get("tr-seen-" + game.seed)
  useEffect(() => { if (saw) setShown(total) }, [])   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (shown >= total) { if (game.mode === "daily") store.set("tr-seen-" + game.seed, 1); return }
    const t = setTimeout(() => setShown(s => s + 1), 140)
    return () => clearTimeout(t)
  }, [shown, total, game.mode, game.seed])
  const done = shown >= total
  const name = t => t === game.slot ? "You" : "Team " + (t + 1)
  const reg = sim.weeks.slice(0, shown)
  const w = reg.filter(x => x.me >= x.them).length, l = reg.length - w
  const outcome = sim.champ ? (sim.wins === REG ? "Perfect season. Champion! 🏆" : "League champion! 🏆")
    : !sim.made ? "Missed the playoffs" : `Lost in the ${ROUND_NAMES[sim.playoffs.at(-1).w - REG].toLowerCase()}`
  const mine = { wins: sim.wins, losses: sim.losses, made: sim.made, rounds: sim.rounds, points: sim.points }
  const roster = game.picks.filter((_, k) => teamOf(k) === game.slot)

  function WeekDetail({ w }) {
    const lu = lineup(P, sim.proj, roster, w)
    return (
      <div className="ff-detail">
        {lu.map((s, k) => (
          <div key={k} className="ff-drow">
            <span className={"ff-pos p-" + s.slot}>{s.slot}</span>
            <span className="ff-dname">{s.i == null ? <em>Waiver pickup</em> : P[s.i][0]}</span>
            <b>{s.pts.toFixed(1)}</b>
          </div>
        ))}
      </div>
    )
  }
  const tap = wk => ({ role: "button", tabIndex: 0, onClick: () => done && setOpen(open === wk ? null : wk) })
  const share = `Throwback Redraft · ${game.year}, picking ${ORD(game.slot + 1)}: ${sim.wins}-${sim.losses}, ${ORD(sim.place)} of 12${sim.champ ? " 🏆" : ""}. https://trivialsports.com/games/throwback-redraft`
  async function doShare() {
    try { if (navigator.share) return await navigator.share({ text: share }) } catch { return }
    try { await navigator.clipboard.writeText(share) } catch { /* ignore */ }
  }

  return <>
    <div className="ff-record">{w}-{l}</div>
    {done && <>
      <div className={"ff-outcome" + (sim.champ ? " champ" : "")}>{outcome}</div>
      <p className="ff-tb">Finished {ORD(sim.place)} of 12{sim.made ? ` · ${ORD(sim.seed)} seed` : ""} · {Math.round(sim.points)} points</p>
      {game.mode === "daily" && <Leaderboard seed={game.seed} mine={mine} part="form" />}
      <div className="ff-actions">
        <button className="ff-btn" onClick={doShare}>Share</button>
        <button className="ff-btn ghost" onClick={onFree}>{game.mode === "daily" ? "Free Play" : "Play again"}</button>
      </div>
    </>}

    <h2 className="ff-h2">Regular season</h2>
    {done && <p className="ff-hint">Tap a week to see your lineup.</p>}
    <div className="ff-weeks">
      {reg.map(x => [
        <div key={x.w} className={"ff-wk " + (x.me >= x.them ? "w" : "l") + (done ? " tap" : "") + (open === x.w ? " open" : "")} {...tap(x.w)}>
          <span>Wk {x.w + 1}</span><span className="tr-opp">vs {name(x.opp)}</span><b>{x.me.toFixed(1)}</b><span>{x.them.toFixed(1)}</span><i>{x.me >= x.them ? "W" : "L"}</i>
        </div>,
        open === x.w && <WeekDetail key={"d" + x.w} w={x.w} />,
      ])}
    </div>

    {shown > sim.weeks.length && <>
      <h2 className="ff-h2">Standings</h2>
      <div className="lb-table">
        {sim.standings.map((s, k) => (
          <div key={s.t} className={"tr-stand" + (s.t === game.slot ? " me" : "") + (k === 5 ? " cut" : "")}>
            <span className="lb-rank">{k + 1}</span><span className="lb-name">{name(s.t)}</span><span>{s.w}-{s.l}</span><span className="lb-pts">{Math.round(s.pf)}</span>
          </div>
        ))}
      </div>
      {sim.made && <>
        <h2 className="ff-h2">Playoffs</h2>
        <div className="ff-po">
          {sim.bye && <div className="ff-wk bye"><span>Wk 15</span><span className="ff-round">First Round</span><span className="ff-byetxt">Bye</span></div>}
          {sim.playoffs.slice(0, Math.max(0, shown - sim.weeks.length - 1)).map(x => [
            <div key={x.w} className={"ff-wk " + (x.me >= x.them ? "w" : "l") + (done ? " tap" : "") + (open === x.w ? " open" : "")} {...tap(x.w)}>
              <span>Wk {x.w + 1}</span><span className="ff-round">{ROUND_NAMES[x.w - REG]} · {name(x.opp)}</span><b>{x.me.toFixed(1)}</b><span>{x.them.toFixed(1)}</span><i>{x.me >= x.them ? "W" : "L"}</i>
            </div>,
            open === x.w && <WeekDetail key={"d" + x.w} w={x.w} />,
          ])}
        </div>
      </>}
    </>}

    {done && <>
      <h2 className="ff-h2">Your draft</h2>
      <p className="ff-hint">Season points (weeks 1–17), best at each spot.</p>
      <MyTeam P={P} picks={game.picks} slot={game.slot} totals />
      <BestPicks P={P} picks={game.picks} slot={game.slot} />
      {game.mode === "daily" && <Leaderboard seed={game.seed} mine={mine} part="table" />}
    </>}
  </>
}

// The steals of the draft: biggest gap between where a player went and where he finished
function BestPicks({ P, picks, slot }) {
  const tot = i => P[i][5].reduce((a, v) => a + (v || 0), 0)
  const rankAt = {}
  for (const pos of POSITIONS) P.map((_, i) => i).filter(i => P[i][1] === pos).sort((a, b) => tot(b) - tot(a)).forEach((i, k) => { rankAt[i] = k + 1 })
  const top = P.map((_, i) => i).filter(i => ["QB", "RB", "WR", "TE"].includes(P[i][1]) && rankAt[i] <= 3).sort((a, b) => tot(b) - tot(a)).slice(0, 8)
  return <>
    <h2 className="ff-h2">Who you should have taken</h2>
    <div className="ff-lineup">
      {top.map(i => {
        const k = picks.indexOf(i)
        return (
          <div key={i} className="ff-row">
            <span className={"ff-pos p-" + P[i][1]}>{P[i][1]}{rankAt[i]}</span>
            <span className="ff-name">{P[i][0]} <small className="tr-rd">{k < 0 ? "undrafted" : `Rd ${Math.floor(k / TEAMS) + 1} · ${teamOf(k) === slot ? "you" : "Team " + (teamOf(k) + 1)}`}</small></span>
            <span className="ff-pts"><b>{tot(i).toFixed(1)}</b></span>
          </div>
        )
      })}
    </div>
  </>
}

// ---------- Daily leaderboard (Supabase table tr_scores), ranked like League Winner ----------
const BLOCK = /fuck|shit|cunt|nigg|fag|bitch|dick|cock|pussy|whore|slut|rape|nazi|hitler|retard/i
const cleanName = t => t.replace(/[^A-Za-z0-9 ._-]/g, "").replace(/\s+/g, " ").slice(0, 12)
const resultLabel = r => r.rounds === 3 ? "Champ 🏆" : r.made ? ["Lost R1", "Lost Semis", "Lost Final"][r.rounds] : "Missed"
const rankSort = (a, b) => b.rounds - a.rounds || b.made - a.made || b.wins - a.wins || b.points - a.points
const savedName = () => { try { return localStorage.getItem("lw-name") || "" } catch { return "" } }

function Leaderboard({ seed, mine, part }) {
  const day = isoDay(seed), postedKey = "tr-posted-" + seed
  const [rows, setRows] = useState(null)
  const [name, setName] = useState(savedName)
  const [posted, setPosted] = useState(() => store.get(postedKey))
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState("")
  async function load() {
    const { data, error } = await supabase.from("tr_scores").select("id,name,wins,losses,made,rounds,points").eq("day", day).limit(1000)
    setRows(error ? [] : data.sort(rankSort))
  }
  useEffect(() => { if (part === "table") load() }, [day])   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {   // the form and the table are separate copies; refresh the table when a score posts
    const f = () => { setPosted(store.get(postedKey)); if (part === "table") load() }
    window.addEventListener("tr-posted", f); return () => window.removeEventListener("tr-posted", f)
  }, [day])   // eslint-disable-line react-hooks/exhaustive-deps

  async function post(e) {
    e.preventDefault()
    const n = cleanName(name).trim()
    if (!n) return setMsg("Enter a name")
    if (BLOCK.test(n.replace(/[^a-z]/gi, ""))) return setMsg("Pick a different name")
    setBusy(true); setMsg("")
    const { data, error } = await supabase.from("tr_scores").insert({ day, name: n, ...mine }).select("id").single()
    setBusy(false)
    if (error) return setMsg("Couldn't post. Try again.")
    try { localStorage.setItem("lw-name", n) } catch { /* private mode */ }
    store.set(postedKey, data.id); setPosted(data.id)
    window.dispatchEvent(new Event("tr-posted"))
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
              <span>{r.wins}-{r.losses}</span><span className="lb-res">{resultLabel(r)}</span><span className="lb-pts">{Math.round(r.points)}</span>
            </div>
          ))}
        </div>
      )}
      {rows && rows.length > 0 && <p className="lb-foot">{rows.length} {rows.length === 1 ? "player" : "players"} today · ties broken by points scored</p>}
    </div>
  )
}

function Shell({ children }) {
  return (
    <div className="ff">
      <Helmet>
        <title>Throwback Redraft – Fantasy Football Game – Trivial Sports</title>
        <meta name="description" content="Redraft a past fantasy football season from a random draft spot against bots drafting by that year's ADP, then play out the season with real weekly scores." />
        <link href="https://fonts.googleapis.com/css2?family=Oswald:wght@500;700&display=swap" rel="stylesheet" />
      </Helmet>
      <style>{css}</style>
      <div className="ff-wrap">
        <div className="ff-head">
          <div>
            <h1>Throwback Redraft</h1>
            <p className="ff-sub">Random year. Random draft spot. You know how it ends.</p>
          </div>
        </div>
        {children}
      </div>
    </div>
  )
}

const css = `
.ff{min-height:100vh;background:#07070f;color:#e8e8f0;padding:72px 12px 40px;font-family:Inter,system-ui,sans-serif}
.ff-wrap{max-width:560px;margin:0 auto}
.ff h1{font:700 36px/1.05 Oswald,sans-serif;margin:0;letter-spacing:1px;text-transform:uppercase;color:#fff}
.ff-sub{color:${GOLD};font:15px/1.4 Georgia,serif;margin:4px 0 0}
.ff-head{margin-bottom:14px}
.ff-modes{display:inline-flex;border:1px solid #ffffff1f;border-radius:10px;overflow:hidden;margin-bottom:12px}
.ff-mode{background:none;border:0;color:#8a8aaa;padding:9px 18px;font:700 13px Oswald,sans-serif;letter-spacing:1.5px;text-transform:uppercase;cursor:pointer;min-height:40px}
.ff-mode.on{background:${GOLD}22;color:${GOLD}}
.ff-step{font-size:15px;margin:4px 0 10px}.ff-step span{color:#8a8aaa;font-size:13px;margin-left:6px}
.ff-pos{display:inline-block;flex:none;width:42px;box-sizing:border-box;text-align:center;border-radius:6px;padding:3px 4px;font:700 11px Oswald,sans-serif;letter-spacing:1px;background:#ffffff14;color:#fff}
.p-QB{background:#c0392b}.p-RB{background:#16a085}.p-WR{background:#2980b9}.p-TE{background:#d35400}.p-FLEX{background:#7f8c8d}.p-K{background:#8e44ad}.p-DST{background:#2c3e50}.p-BN{background:#ffffff14;color:#8a8aaa}
.ff-btn{border:0;border-radius:10px;min-height:44px;padding:0 18px;font:700 14px Oswald,sans-serif;letter-spacing:1.5px;text-transform:uppercase;background:${GOLD};color:#07070f;cursor:pointer;margin:6px 0}
.ff-btn.ghost{background:transparent;color:${GOLD};border:1px solid ${GOLD}66}
.ff-btn:disabled{opacity:.4;cursor:default}
.ff-lineup{border:1px solid #ffffff14;border-radius:12px;overflow:hidden;margin:10px 0}
.ff-row{display:flex;align-items:center;gap:10px;padding:8px 10px;border-bottom:1px solid #ffffff0d;min-height:42px}
.ff-row:last-child{border-bottom:0}
.ff-name{flex:1;font-size:15px;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.ff-name em{color:#55556a}
.ff-pts{color:#8a8aaa;font-size:13px;white-space:nowrap}.ff-pts b{color:#fff;font-size:15px}
.ff-record{font:700 64px/1 Oswald,sans-serif;text-align:center;margin:16px 0 8px;color:#fff}
.ff-outcome{text-align:center;font:700 18px Oswald,sans-serif;letter-spacing:1px;text-transform:uppercase;color:#8a8aaa;margin-bottom:6px}
.ff-outcome.champ{color:${GOLD}}
.ff-tb{text-align:center;color:#8a8aaa;font-size:13px;margin:-2px 0 8px}
.ff-weeks,.ff-po{display:grid;gap:6px}
.ff-wk{display:grid;grid-template-columns:44px minmax(0,1fr) 52px 52px 18px;align-items:center;gap:4px;font-size:13px;padding:7px 9px;border-radius:8px;background:#0d0d1f}
.ff-wk.w{box-shadow:inset 3px 0 0 #2ecc71}.ff-wk.l{box-shadow:inset 3px 0 0 #e74c3c}
.ff-wk span{color:#8a8aaa}.ff-wk i{font-style:normal;font-weight:700}.ff-wk.w i{color:#2ecc71}.ff-wk.l i{color:#e74c3c}
.ff-wk.tap{cursor:pointer;-webkit-tap-highlight-color:transparent}.ff-wk.open{background:#1a1a36;outline:1px solid ${GOLD}66}
.ff-wk.bye{box-shadow:inset 3px 0 0 ${GOLD}}.ff-wk .ff-byetxt{grid-column:3/-1;text-align:right;color:${GOLD};font:700 14px Oswald,sans-serif;letter-spacing:1.5px;text-transform:uppercase}
.ff-round{color:#fff!important;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tr-opp{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ff-detail{background:#0d0d1f;border:1px solid ${GOLD}44;border-radius:10px;padding:4px 10px}
.ff-drow{display:flex;align-items:center;gap:10px;padding:6px 0;border-bottom:1px solid #ffffff0d;font-size:14px}.ff-drow:last-child{border-bottom:0}
.ff-dname{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.ff-dname em{color:#8a8aaa}
.ff-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}
.ff-h2{font:700 18px Oswald,sans-serif;letter-spacing:1px;text-transform:uppercase;margin:22px 0 0}
.ff-hint{color:#8a8aaa;font-size:13px;margin:2px 0 8px}
.lb-form{display:flex;gap:8px;margin:10px 0 4px}.lb-form .ff-btn{margin:0}
.lb-input{flex:1;min-width:0;background:#0d0d1f;color:#fff;border:1px solid ${GOLD}66;border-radius:10px;padding:0 12px;font:700 16px Oswald,sans-serif;letter-spacing:1.5px;text-transform:uppercase;min-height:44px}
.lb-msg{color:#e74c3c;font-size:13px;margin:4px 0}
.lb-table{border:1px solid #ffffff14;border-radius:12px;overflow:hidden;margin-top:10px}
.lb-row{display:grid;grid-template-columns:28px 1fr 44px 82px 40px;gap:6px;align-items:center;padding:9px 10px;font-size:14px;border-bottom:1px solid #ffffff0d}
.lb-row:last-child{border-bottom:0}.lb-row.me{background:${GOLD}1f}
.lb-rank{color:#8a8aaa;font:700 14px Oswald,sans-serif}.lb-name{font:700 15px Oswald,sans-serif;letter-spacing:1px;text-transform:uppercase;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.lb-res{color:#8a8aaa;font-size:13px}.lb-pts{text-align:right;color:#8a8aaa}
.lb-foot{color:#6a6a80;font-size:12px;margin:6px 0 0}
.lb-post{border:1px solid ${GOLD};background:${GOLD}14;border-radius:12px;padding:12px 12px 10px;margin:12px 0 4px}
.lb-post>b{display:block;text-align:center;font:700 15px Oswald,sans-serif;letter-spacing:1.5px;text-transform:uppercase;color:${GOLD}}
.lb-post .lb-form{margin:8px 0 0}
.ff-note{color:#6a6a80;font-size:12px;line-height:1.5;margin-top:18px}.ff-note a{color:#8a8aaa}
.tr-banner{display:flex;align-items:baseline;gap:12px;border:1px solid ${GOLD}55;background:${GOLD}10;border-radius:12px;padding:10px 14px;margin-bottom:12px}
.tr-banner>b{font:700 34px/1 Oswald,sans-serif;color:${GOLD}}.tr-banner span{color:#c8c8d8;font-size:14px}.tr-banner span b{color:#fff}
.tr-recent{background:#0d0d1f;border:1px solid #ffffff14;border-radius:10px;padding:8px 10px;margin-bottom:10px}
.tr-label{font:700 11px Oswald,sans-serif;letter-spacing:1.5px;text-transform:uppercase;color:#8a8aaa;margin-bottom:4px}
.tr-ticker{display:flex;flex-direction:column;gap:3px;max-height:150px;overflow-y:auto;font-size:13px}
.tr-tick i{font-style:normal;color:#6a6a80;font-size:11px;display:inline-block;width:34px}.tr-tick .ff-pos{width:34px;font-size:10px;padding:1px 3px}
.tr-strip{border:1px solid ${GOLD}44;background:#0d0d1f;border-radius:10px;padding:8px 10px;margin-bottom:10px}
.tr-srow{display:flex;align-items:baseline;gap:8px;padding:3px 0;font-size:13.5px;line-height:1.35}.tr-srow .ff-pos{width:36px;font-size:10px;padding:1px 3px}
.tr-none{color:#55556a}
.tr-forced{color:${GOLD};font-size:13px;margin:0 0 8px}
.tr-filters{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px}
.tr-chip{background:#0d0d1f;border:1px solid #ffffff1f;color:#c8c8d8;border-radius:8px;min-height:34px;padding:0 11px;font:700 12px Oswald,sans-serif;letter-spacing:1px;cursor:pointer}
.tr-chip.on{border-color:${GOLD};color:${GOLD};background:${GOLD}1a}
.tr-search{width:100%;box-sizing:border-box;background:#0d0d1f;color:#fff;border:1px solid #ffffff1f;border-radius:10px;padding:0 12px;min-height:42px;font-size:16px;margin-bottom:8px}
.tr-board{border:1px solid #ffffff14;border-radius:12px;overflow:hidden}
.tr-row{display:grid;grid-template-columns:minmax(0,1fr) 46px 46px 64px;gap:6px;align-items:center;padding:7px 8px;border-bottom:1px solid #ffffff0d;font-size:14px}
.tr-row:last-child{border-bottom:0}.tr-row.off{opacity:.45}
.tr-hdr span{white-space:nowrap}.tr-hdr{font:700 11px Oswald,sans-serif;letter-spacing:1px;text-transform:uppercase;color:#6a6a80;padding:6px 8px}.tr-hdr span:nth-child(2),.tr-hdr span:nth-child(3){text-align:right}
.tr-player{display:flex;align-items:center;gap:8px;min-width:0}.tr-pname{display:flex;flex-direction:column;min-width:0}
.tr-pname b{font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.tr-pname small{color:#8a8aaa;font-size:11.5px}
.tr-num{text-align:right;color:#c8c8d8;font-variant-numeric:tabular-nums;font-size:13px}
.tr-draft{border:0;border-radius:8px;min-height:34px;background:${GOLD};color:#07070f;font:700 12px Oswald,sans-serif;letter-spacing:1px;text-transform:uppercase;cursor:pointer}
.tr-draft:disabled{background:#ffffff14;color:#6a6a80;cursor:default}
.tr-empty{padding:0 10px 10px}
.tr-rd{color:#6a6a80;font-size:11.5px;margin-left:4px}
.tr-benchsep{font:700 11px Oswald,sans-serif;letter-spacing:1.5px;text-transform:uppercase;color:#6a6a80;padding:6px 10px;background:#0d0d1f;border-bottom:1px solid #ffffff0d}
.tr-wide{width:100%}
.tr-stand{display:grid;grid-template-columns:28px 1fr 48px 48px;gap:6px;align-items:center;padding:8px 10px;font-size:14px;border-bottom:1px solid #ffffff0d}
.tr-stand:last-child{border-bottom:0}.tr-stand.me{background:${GOLD}1f}.tr-stand.cut{border-bottom:2px dashed ${GOLD}66}
`
