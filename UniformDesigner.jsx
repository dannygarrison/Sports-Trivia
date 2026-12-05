import { useState, useEffect, useRef } from "react"
import { Helmet } from "react-helmet-async"
import { usePlayCount } from "./usePlayCount.jsx"

// The template is two images in public/img/:
//   uniform-zones.png  — each colourable area painted with its zone number (red channel = zone × 16)
//   uniform-lines.png  — the outline drawing, transparent everywhere else
// The canvas fills each zone with its colour, then draws the outlines and the jersey number on top.
const ZONES = [ // order matches the zone numbers in uniform-zones.png (1-based)
  ["helmet", "Shell"], ["helmetStripe", "Stripe"], ["facemask", "Facemask"], ["hole", null],
  ["collar", "Collar"], ["shoulders", "Shoulders"], ["sleeves", "Sleeves"], ["cuffs", "Cuffs"], ["jersey", "Body"],
  ["pantStripe", "Pant stripe"], ["pants", "Pants"], ["socksTop", "Socks top"], ["socksBottom", "Socks bottom"],
]
const GROUPS = [
  ["Helmet", ["helmet", "helmetStripe", "facemask"]],
  ["Jersey", ["jersey", "shoulders", "sleeves", "cuffs", "collar", "number", "numberOutline"]],
  ["Pants", ["pants", "pantStripe"]],
  ["Socks", ["socksTop", "socksBottom"]],
]
// Focus views: crop boxes in 532-px template units [x, y, w, h], and the part selected on focus
const VIEWS = [
  ["all", "Full", [0, 0, 532, 1064], null],
  ["helmet", "Helmet", [140, 6, 236, 218], "helmet"],
  ["jersey", "Jersey", [82, 226, 368, 344], "jersey"],
  ["pants", "Pants", [116, 532, 300, 316], "pants"],
  ["socks", "Socks", [120, 840, 292, 206], "socksTop"],
]
const LABEL = { ...Object.fromEntries(ZONES), number: "Number", numberOutline: "Number trim" }
const KEYS = [...ZONES.map(z => z[0]).filter(k => k !== "hole"), "number", "numberOutline"]
const SWATCHES = ["#FFFFFF", "#C9CCD1", "#A5ACAF", "#6B6E73", "#101820", "#0B2265", "#002244", "#00338D", "#0085CA", "#4B92DB",
  "#008E97", "#125740", "#203731", "#69BE28", "#FFB612", "#FFD100", "#B3995D", "#F58220", "#FB4F14", "#E31837", "#AA0000", "#97233F", "#5A1414", "#4F2683"]

// Starts blank: every part white, number in black with a white trim (number empty until typed)
const DEFAULT = { ...Object.fromEntries(KEYS.map(k => [k, "#FFFFFF"])), number: "#101820", numberOutline: "#FFFFFF" }

// Share links: ?u=<12+2 hex colours, no #>&n=<number>
function readLink() {
  try {
    const q = new URLSearchParams(window.location.search)
    const hex = (q.get("u") || "").match(/[0-9a-fA-F]{6}/g)
    const colors = hex && hex.length === KEYS.length ? Object.fromEntries(KEYS.map((k, i) => [k, "#" + hex[i].toUpperCase()])) : null
    const n = (q.get("n") || "").replace(/\D/g, "").slice(0, 2)
    const f = parseInt(q.get("f"), 10)
    return { colors, number: q.has("n") ? n : null, font: f >= 0 && f < FONTS.length ? f : null }
  } catch { return {} }
}
// Number styles: block digits built from rectangles on a 10 × 18 grid (no fonts, no serifs).
// "Rounded" draws the same rectangles with rounded corners. Proportions follow NFL block numbers.
const FONTS = [{ name: "Block", r: 0 }, { name: "Rounded", r: 1.4 }]
const DW = 10, DH = 18, T = 3.3, B = 3, MID = (DH - B) / 2, GAP = 1.3
const DIGITS = {
  0: [[0, 0, T, DH], [DW - T, 0, T, DH], [0, 0, DW, B], [0, DH - B, DW, B]],
  1: [[2.7, 0, T + 0.2, DH], [0.3, 0, 3, B]],
  2: [[0, 0, DW, B], [DW - T, 0, T, MID + B], [0, MID, DW, B], [0, MID, T, DH - MID], [0, DH - B, DW, B]],
  3: [[0, 0, DW, B], [DW - T, 0, T, DH], [2.4, MID, DW - 2.4, B], [0, DH - B, DW, B]],
  4: [[0, 0, T, MID + B + 1], [0, MID + 1, DW, B], [DW - T, 0, T, DH]],
  5: [[0, 0, DW, B], [0, 0, T, MID + B], [0, MID, DW, B], [DW - T, MID, T, DH - MID], [0, DH - B, DW, B]],
  6: [[0, 0, DW, B], [0, 0, T, DH], [0, MID, DW, B], [DW - T, MID, T, DH - MID], [0, DH - B, DW, B]],
  7: [[0, 0, DW, B], [DW - T, 0, T, DH]],
  8: [[0, 0, T, DH], [DW - T, 0, T, DH], [0, 0, DW, B], [0, DH - B, DW, B], [0, MID, DW, B]],
  9: [[0, 0, DW, B], [0, 0, T, MID + B], [0, MID, DW, B], [DW - T, 0, T, DH], [0, DH - B, DW, B]],
}
function layoutDigits(text) { // rectangles for the whole number in grid units, plus total width
  let x = 0; const rects = []
  for (const ch of text) {
    const rs = DIGITS[ch], x0 = Math.min(...rs.map(r => r[0])), x1 = Math.max(...rs.map(r => r[0] + r[2]))
    for (const [rx, ry, rw, rh] of rs) rects.push([x + rx - x0, ry, rw, rh])
    x += x1 - x0 + GAP
  }
  return { rects, w: x - GAP }
}
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath()
  if (r > 0 && ctx.roundRect) ctx.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2)); else ctx.rect(x, y, w, h)
  ctx.fill()
}
// Draw a number centred at (cx, cy), digit height H px, outline o px around the outside
function drawNumber(ctx, text, f, cx, cy, H, fill, trim, o) {
  const L = layoutDigits(text), k = H / DH, x0 = cx - (L.w * k) / 2, y0 = cy - H / 2, r = f.r * k
  ctx.fillStyle = trim
  for (const [x, y, w, h] of L.rects) roundRect(ctx, x0 + x * k - o, y0 + y * k - o, w * k + 2 * o, h * k + 2 * o, r ? r + o : 0)
  ctx.fillStyle = fill
  for (const [x, y, w, h] of L.rects) roundRect(ctx, x0 + x * k, y0 + y * k, w * k, h * k, r)
}
function DigitPreview({ text, r }) {
  const L = layoutDigits(text)
  return (
    <svg viewBox={`-0.5 -0.5 ${L.w + 1} ${DH + 1}`} height="28" aria-hidden="true">
      {L.rects.map(([x, y, w, h], i) => <rect key={i} x={x} y={y} width={w} height={h} rx={Math.min(r, w / 2, h / 2)} />)}
    </svg>
  )
}
const hexToRgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16))

const css = `
.ud{min-height:100vh;background:#07070f;color:#e8e8f0;padding:72px 12px 40px;font-family:Inter,system-ui,sans-serif}
.ud-wrap{max-width:900px;margin:0 auto}
.ud h1{font:700 clamp(30px,8vw,44px)/1.05 Oswald,sans-serif;margin:0;text-transform:uppercase;letter-spacing:1px;color:#fff}
.ud-sub{color:#c8a050;font:15px/1.5 Georgia,serif;margin:6px 0 16px}
.ud-main{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.1fr);gap:18px;align-items:start}
@media(max-width:700px){.ud-main{grid-template-columns:minmax(0,1fr)}}
.ud-paper{background:linear-gradient(180deg,#f4f5f8,#e3e6ec);border-radius:16px;padding:14px;display:flex;justify-content:center}
.ud-paper{height:min(62vh,560px);align-items:center}
.ud-paper canvas{max-height:100%;max-width:100%;width:auto;height:auto;cursor:pointer;touch-action:manipulation;display:block}
.ud-views{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:4px;background:#0d0d1f;border:1px solid #ffffff14;border-radius:12px;padding:4px;margin-bottom:8px}
.ud-views button{min-height:40px;border:0;border-radius:9px;background:none;color:#9a9ab0;font:600 13px Inter,sans-serif;cursor:pointer}
.ud-views button.on{background:#c8a050;color:#07070f}
.ud-hint{color:#6a6a80;font-size:12px;text-align:center;margin:6px 0 0}
.ud-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:12px}
.ud-sel,.ud-num{background:#0d0d1f;color:#fff;border:1px solid #ffffff22;border-radius:10px;min-height:44px;padding:0 12px;font-size:16px}
.ud-num{width:84px;text-align:center;font:700 20px Oswald,sans-serif}
.ud-fonts{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;margin-bottom:4px}
.ud-font{display:flex;flex-direction:column;align-items:center;gap:2px;padding:6px 2px;border-radius:10px;border:1px solid #ffffff1a;background:#0d0d1f;color:#fff;cursor:pointer;min-height:56px}
.ud-font span{font-size:26px;line-height:1}
.ud-drawn svg{display:block;fill:#fff}
.ud-font small{font-size:11px;color:#9a9ab0}
.ud-font.on{border-color:#c8a050;background:#1a1a30}
.ud-g h3{font:700 13px Oswald,sans-serif;letter-spacing:2px;text-transform:uppercase;color:#8a8aaa;margin:12px 0 6px}
.ud-chips{display:flex;flex-wrap:wrap;gap:6px}
.ud-chip{display:flex;align-items:center;gap:8px;min-height:40px;padding:0 12px 0 6px;border-radius:999px;border:1px solid #ffffff1a;background:#0d0d1f;color:#d8d8e8;font-size:14px;cursor:pointer}
.ud-chip i{width:26px;height:26px;border-radius:50%;border:2px solid #ffffff33;display:block}
.ud-chip.on{border-color:#c8a050;background:#1a1a30;color:#fff}
.ud-pal{position:sticky;bottom:0;background:#07070fee;padding:10px 0 6px;margin-top:12px;border-top:1px solid #ffffff10}
.ud-pal p{margin:0 0 8px;font-size:13px;color:#9a9ab0}
.ud-sw{display:grid;grid-template-columns:repeat(12,minmax(0,1fr));gap:6px}
.ud-sw button{aspect-ratio:1;border-radius:8px;border:2px solid #ffffff22;cursor:pointer;min-height:26px}
.ud-sw button.on{border-color:#fff;box-shadow:0 0 0 2px #c8a050}
.ud-custom{display:flex;align-items:center;gap:8px;margin-top:8px;font-size:13px;color:#9a9ab0}
.ud-custom input{width:44px;height:36px;border:0;background:none;padding:0}
.ud-btn{border:0;border-radius:10px;min-height:44px;padding:0 16px;font:700 14px Oswald,sans-serif;letter-spacing:1.5px;text-transform:uppercase;background:#c8a050;color:#07070f;cursor:pointer}
.ud-btn.ghost{background:transparent;color:#c8a050;border:1px solid #c8a05066}
.ud-msg{font-size:13px;color:#2ecc71;min-height:18px;margin:6px 0 0}
@media(max-width:700px){.ud-sw{grid-template-columns:repeat(8,minmax(0,1fr))}.ud-paper{height:min(56vh,520px)}}
`

export default function UniformDesigner() {
  const link = useRef(readLink()).current
  const [colors, setColors] = useState(link.colors || DEFAULT)
  const [number, setNumber] = useState(link.number ?? "")
  const [sel, setSel] = useState("jersey")
  const [font, setFont] = useState(link.font ?? 0)
  const [logo, setLogo] = useState(null) // { img, name }
  const [logoSize, setLogoSize] = useState(100)
  const [logoFlip, setLogoFlip] = useState(false)
  const [msg, setMsg] = useState("")
  const [ready, setReady] = useState(false)
  const canvasRef = useRef(null) // the visible canvas (full uniform or a zoomed part)
  const fullRef = useRef(null)   // offscreen full-uniform canvas; Save image uses this
  const [view, setView] = useState("all")
  const [drawn, setDrawn] = useState(0)
  const tpl = useRef(null) // { w, h, zone: Uint8Array, lines: Image }
  const trackPlay = usePlayCount("uniform-designer")

  // Load the template once
  useEffect(() => {
    const load = src => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src })
    Promise.all([load("/img/uniform-zones.png"), load("/img/uniform-lines.png"), null])
      .then(([z, lines]) => {
        const c = document.createElement("canvas"); c.width = z.width; c.height = z.height
        const x = c.getContext("2d"); x.drawImage(z, 0, 0)
        const d = x.getImageData(0, 0, z.width, z.height).data
        const zone = new Uint8Array(z.width * z.height)
        for (let i = 0; i < zone.length; i++) zone[i] = d[i * 4 + 3] > 127 ? Math.round(d[i * 4] / 16) : 0
        // helmet mask (shell + stripe) so an uploaded logo can't spill onto the facemask or background
        const m = document.createElement("canvas"); m.width = z.width; m.height = z.height
        const mx = m.getContext("2d"), md = mx.createImageData(z.width, z.height)
        for (let i = 0; i < zone.length; i++) if (zone[i] === 1 || zone[i] === 2) md.data[i * 4 + 3] = 255
        mx.putImageData(md, 0, 0)
        tpl.current = { w: z.width, h: z.height, zone, lines, helmetMask: m }
        setReady(true)
      })
      .catch(() => setMsg("Couldn't load the uniform template. Try refreshing."))
  }, [])

  // Redraw whenever colours, the number or the font change
  useEffect(() => {
    const t = tpl.current
    if (!ready || !t) return
    const cv = fullRef.current || (fullRef.current = document.createElement("canvas"))
    cv.width = t.w; cv.height = t.h
    const ctx = cv.getContext("2d")
    const img = ctx.createImageData(t.w, t.h), px = img.data
    const pal = ZONES.map(([k]) => hexToRgb(k === "hole" ? "#1A1A22" : colors[k]))
    for (let i = 0; i < t.zone.length; i++) {
      const z = t.zone[i]
      if (!z) continue
      const [r, g, b] = pal[z - 1], o = i * 4
      px[o] = r; px[o + 1] = g; px[o + 2] = b; px[o + 3] = 255
    }
    ctx.putImageData(img, 0, 0)
    if (logo) {
      // Logo sits on the side of the shell, above the ear hole, clipped to the helmet
      const s = t.w / 532, box = 84 * s * (logoSize / 100), li = logo.img
      const k = Math.min(box / li.width, box / li.height), w = li.width * k, h = li.height * k
      const cx = 270 * s, cy = 80 * s // centred on the shell, upper third, like the Wikipedia diagrams
      const tmp = document.createElement("canvas"); tmp.width = t.w; tmp.height = t.h
      const tx = tmp.getContext("2d")
      tx.save(); tx.translate(cx, cy); if (logoFlip) tx.scale(-1, 1); tx.drawImage(li, -w / 2, -h / 2, w, h); tx.restore()
      tx.globalCompositeOperation = "destination-in"; tx.drawImage(t.helmetMask, 0, 0)
      ctx.drawImage(tmp, 0, 0)
    }
    ctx.drawImage(t.lines, 0, 0)
    if (number !== "") {
      // Placement follows Wikipedia's uniform diagrams: digits about a third of the jersey's height,
      // centred just below the middle of the chest, with a thin outline. Tuned for the 532px template.
      const s = t.w / 532
      drawNumber(ctx, number, FONTS[font], 265 * s, 410 * s, 126 * s, colors.number, colors.numberOutline, 3 * s)
    }
    setDrawn(n => n + 1)
  }, [colors, number, font, ready, logo, logoSize, logoFlip])

  // Copy the chosen view (whole uniform or one part, zoomed) onto the visible canvas
  const crop = () => { const t = tpl.current, s = t.w / 532; return VIEWS.find(v => v[0] === view)[2].map(n => n * s) }
  useEffect(() => {
    const t = tpl.current, cv = canvasRef.current, full = fullRef.current
    if (!t || !cv || !full) return
    const [x, y, w, h] = crop(), k = Math.min(3, 1400 / h) // render big; CSS scales it to fit
    cv.width = Math.round(w * k); cv.height = Math.round(h * k)
    const ctx = cv.getContext("2d"); ctx.imageSmoothingQuality = "high"
    ctx.drawImage(full, x, y, w, h, 0, 0, cv.width, cv.height)
  }, [drawn, view])
  function focus(v) { setView(v[0]); if (v[3]) setSel(v[3]) }

  function reset() {
    setColors(DEFAULT); setNumber(""); setFont(0); setLogo(null); setLogoSize(100); setLogoFlip(false); setSel("jersey")
    try { window.history.replaceState(null, "", window.location.pathname) } catch {}
    setMsg("Reset to a blank uniform.")
  }
  function uploadLogo(e) {
    const file = e.target.files && e.target.files[0]
    e.target.value = ""
    if (!file) return
    if (!file.type.startsWith("image/")) { setMsg("That file isn't an image."); return }
    const url = URL.createObjectURL(file), im = new Image()
    im.onload = () => { trackPlay(); setLogo({ img: im, name: file.name }); setLogoSize(100); setMsg("") }
    im.onerror = () => setMsg("Couldn't read that image. Try a PNG or JPG.")
    im.src = url
  }

  function pick(hex) { trackPlay(); setColors(c => ({ ...c, [sel]: hex.toUpperCase() })); setMsg("") }
  function tapUniform(e) {
    const t = tpl.current, cv = canvasRef.current
    if (!t) return
    const r = cv.getBoundingClientRect(), [cx, cy, cw, ch] = crop()
    const x = Math.floor(cx + (e.clientX - r.left) / r.width * cw), y = Math.floor(cy + (e.clientY - r.top) / r.height * ch)
    const z = t.zone[y * t.w + x]
    if (z && ZONES[z - 1][0] !== "hole") setSel(ZONES[z - 1][0])
  }
  function shareUrl() {
    const u = KEYS.map(k => colors[k].slice(1)).join("")
    return `${window.location.origin}${window.location.pathname}?u=${u}&n=${encodeURIComponent(number)}&f=${font}`
  }
  async function copyLink() {
    const url = shareUrl()
    try { window.history.replaceState(null, "", url) } catch {}
    try { await navigator.clipboard.writeText(url); setMsg("Link copied. Anyone who opens it sees this uniform.") }
    catch { setMsg("Copy this link: " + url) }
  }
  function saveImage() {
    const cv = fullRef.current
    if (!cv) return
    const pad = 40, out = document.createElement("canvas")
    out.width = cv.width + pad * 2; out.height = cv.height + pad * 2 + 30
    const x = out.getContext("2d")
    x.fillStyle = "#f1f2f6"; x.fillRect(0, 0, out.width, out.height)
    x.drawImage(cv, pad, pad)
    x.fillStyle = "#8a8aa0"; x.font = "600 18px Inter, sans-serif"; x.textAlign = "center"
    x.fillText("trivialsports.com", out.width / 2, out.height - 24)
    out.toBlob(b => {
      const a = document.createElement("a")
      a.href = URL.createObjectURL(b); a.download = `uniform-${number || "design"}.png`
      document.body.appendChild(a); a.click(); a.remove()
      setTimeout(() => URL.revokeObjectURL(a.href), 2000)
      setMsg("Image saved.")
    }, "image/png")
  }

  return (
    <div className="ud">
      <Helmet>
        <title>Uniform Designer – Trivial Sports</title>
        <meta name="description" content="Design a football uniform: helmet, jersey, pants and socks. Start from any NFL team's colors, add a number, save it or share a link." />
      </Helmet>
      <style>{css}</style>
      <div className="ud-wrap">
        <h1>Uniform Designer</h1>
        <p className="ud-sub">Tap a part of the uniform, then pick a color.</p>
        <div className="ud-main">
          <div>
            <div className="ud-views" role="tablist" aria-label="Focus on part of the uniform">
              {VIEWS.map(v => <button key={v[0]} role="tab" aria-selected={view === v[0]} className={view === v[0] ? "on" : ""} onClick={() => focus(v)}>{v[1]}</button>)}
            </div>
            <div className="ud-paper"><canvas ref={canvasRef} onClick={tapUniform} aria-label="Uniform preview. Tap a part to select it." /></div>
            <p className="ud-hint">Selected: <b style={{ color: "#e8e8f0" }}>{LABEL[sel]}</b></p>
          </div>
          <div>
            <div className="ud-row">
              <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 14, color: "#9a9ab0" }}>
                Number
                <input className="ud-num" inputMode="numeric" value={number} maxLength={2}
                  onChange={e => setNumber(e.target.value.replace(/\D/g, "").slice(0, 2))} />
              </label>
            </div>
            <div className="ud-fonts" role="radiogroup" aria-label="Number font">
              {FONTS.map((f, i) => (
                <button key={f.name} role="radio" aria-checked={font === i} className={"ud-font" + (font === i ? " on" : "")}
                  onClick={() => { trackPlay(); setFont(i) }}>
                  <span className="ud-drawn"><DigitPreview text={number || "23"} r={f.r} /></span>
                  <small>{f.name}</small>
                </button>
              ))}
            </div>
            {GROUPS.map(([g, keys]) => (
              <div className="ud-g" key={g}>
                <h3>{g}</h3>
                <div className="ud-chips">
                  {keys.map(k => (
                    <button key={k} className={"ud-chip" + (sel === k ? " on" : "")} onClick={() => setSel(k)}>
                      <i style={{ background: colors[k] }} />{LABEL[k]}
                    </button>
                  ))}
                </div>
              </div>
            ))}
            <div className="ud-pal">
              <p>Color for <b style={{ color: "#fff" }}>{LABEL[sel]}</b></p>
              <div className="ud-sw">
                {SWATCHES.map(h => <button key={h} aria-label={h} className={colors[sel] === h ? "on" : ""} style={{ background: h }} onClick={() => pick(h)} />)}
              </div>
              <label className="ud-custom">
                <input type="color" value={colors[sel]} onChange={e => pick(e.target.value)} aria-label="Custom color" /> Custom color
              </label>
            </div>
            <div className="ud-g">
              <h3>Helmet logo</h3>
              <div className="ud-row">
                <label className="ud-btn ghost" style={{ display: "inline-flex", alignItems: "center" }}>
                  {logo ? "Replace logo" : "Upload logo"}
                  <input type="file" accept="image/*" onChange={uploadLogo} style={{ display: "none" }} />
                </label>
                {logo && <>
                  <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, color: "#9a9ab0" }}>
                    Size <input type="range" min="40" max="140" value={logoSize} onChange={e => setLogoSize(+e.target.value)} aria-label="Logo size" />
                  </label>
                  <button className="ud-chip" onClick={() => setLogoFlip(f => !f)} style={{ paddingLeft: 12 }}>{logoFlip ? "Unflip" : "Flip"}</button>
                  <button className="ud-chip" onClick={() => setLogo(null)} style={{ paddingLeft: 12 }}>Remove</button>
                </>}
              </div>
              <p className="ud-hint" style={{ textAlign: "left", marginTop: -4 }}>PNG with a transparent background looks best. Your logo stays on your device and is included in Save image, but not in share links.</p>
            </div>
            <div className="ud-row" style={{ marginTop: 14 }}>
              <button className="ud-btn" onClick={saveImage} disabled={!ready}>Save image</button>
              <button className="ud-btn ghost" onClick={copyLink}>Copy share link</button>
              <button className="ud-btn ghost" onClick={reset}>Reset</button>
            </div>
            <p className="ud-msg" aria-live="polite">{msg}</p>
          </div>
        </div>
      </div>
    </div>
  )
}
