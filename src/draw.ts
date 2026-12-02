// Light the Fuse: drawing. Albedo pass (the courtyard, the string, the match, paper, smoke), then the frame is
// multiplied by a light map (night ambient, the lamp, the match, every bang), then the emissive pass (flames,
// sparks, flashes, lamps, the lit window). Design space 390 x 844, scaled by min(w/390, h/844) and centred;
// the wall and the ground run on past the edges.
import { paintCourtyard, paintSprites, paintStrip, PINK, RED, SCOOTERS, SHAPES, type NoticeText, type Sprite, type Sprites } from './paint'
import { BURN_T, FLAME_VIS, H0, MATCH_LEN, POLE_BASE, SPENT, POLE_TIP, STR_LEN, STRIP, TAIL_LEN, W0, type Shred, type Sim, type Thing } from './sim'

const GX0 = -520
const GX1 = 910
const GY0 = 690
const GY1 = 980
const GK = 2 // ground layer px per design px
const DX0 = 10
const DY0 = 230
const DX1 = 170
const DY1 = 470
const DK = 3
// ready-sized smoke blobs: the smallest (device px) and the log step between sizes
const BLOB0 = 4
const BLOB_LN = Math.log(1.06)
// the light map's unfiltered blow-up into the frame (device px per px of its filtered intermediate)
const LU_UP = 4

export class Renderer {
  cv: HTMLCanvasElement
  g: CanvasRenderingContext2D
  W = 0
  H = 0
  dpr = 1
  s = 1
  ox = 0
  oy = 0
  M = 14 // bake margin (css px) so a shake shows no edge
  bg!: HTMLCanvasElement
  lm: HTMLCanvasElement
  lg: CanvasRenderingContext2D
  ground: HTMLCanvasElement
  gg: CanvasRenderingContext2D
  decal: HTMLCanvasElement
  dg: CanvasRenderingContext2D
  sp: Sprites
  txt: NoticeText
  strips = 0

  constructor(cv: HTMLCanvasElement, txt: NoticeText) {
    this.cv = cv
    this.g = cv.getContext('2d', { alpha: false })!
    this.txt = txt
    this.lm = document.createElement('canvas')
    this.lg = this.lm.getContext('2d')!
    this.ground = document.createElement('canvas')
    this.ground.width = (GX1 - GX0) * GK
    this.ground.height = (GY1 - GY0) * GK
    this.gg = this.ground.getContext('2d')!
    this.gg.setTransform(GK, 0, 0, GK, -GX0 * GK, -GY0 * GK)
    this.decal = document.createElement('canvas')
    this.decal.width = (DX1 - DX0) * DK
    this.decal.height = (DY1 - DY0) * DK
    this.dg = this.decal.getContext('2d')!
    this.dg.setTransform(DK, 0, 0, DK, -DX0 * DK, -DY0 * DK)
    this.sp = paintSprites()
  }

  resize(W: number, H: number, dpr: number) {
    this.W = W
    this.H = H
    this.dpr = dpr
    this.cv.width = Math.round(W * dpr)
    this.cv.height = Math.round(H * dpr)
    this.cv.style.width = W + 'px'
    this.cv.style.height = H + 'px'
    this.s = Math.min(W / W0, H / H0)
    this.ox = (W - W0 * this.s) / 2
    this.oy = (H - H0 * this.s) / 2
    // sprites at the screen's own scale
    this.sp = paintSprites(Math.min(4, Math.max(1.5, dpr * this.s)))
    // the smoke blobs ready-sized, 6% apart, up to the biggest puff (r 46) at this scale
    const top = 2 * 48 * dpr * this.s
    this.blobs = [this.sp.smoke.cv, this.sp.warm.cv].map((src) => {
      const set: HTMLCanvasElement[] = []
      for (let D = BLOB0; D < top * Math.exp(BLOB_LN); D *= Math.exp(BLOB_LN)) {
        const c = document.createElement('canvas')
        c.width = c.height = Math.round(D)
        c.getContext('2d')!.drawImage(src, 0, 0, c.width, c.height)
        set.push(c)
      }
      return set
    })
    // the courtyard, with a margin
    const M = this.M
    this.bg = document.createElement('canvas')
    this.bg.width = Math.round((W + 2 * M) * dpr)
    this.bg.height = Math.round((H + 2 * M) * dpr)
    const b = this.bg.getContext('2d')!
    const k = dpr * this.s
    b.setTransform(k, 0, 0, k, (this.ox + M) * dpr, (this.oy + M) * dpr)
    const x0 = (-M - this.ox) / this.s
    const x1 = (W + M - this.ox) / this.s
    const y0 = (-M - this.oy) / this.s
    const y1 = (H + M - this.oy) / this.s
    paintCourtyard(b, x0, x1, y0, y1, this.txt)
    // the persistent layers go into the courtyard too, so a frame starts with one 1:1 copy; from here on
    // bake() paints every new piece into both (the layers are kept to repaint the courtyard on a resize)
    b.drawImage(this.decal, DX0, DY0, DX1 - DX0, DY1 - DY0)
    b.drawImage(this.ground, GX0, GY0, GX1 - GX0, GY1 - GY0)
    this.bb = b
    this.lm.width = Math.ceil(W / 4)
    this.lm.height = Math.ceil(H / 4)
    // on a dense screen the light map is blown up filtered to half the device's pixels first, and that is
    // multiplied in at 2x unfiltered: a filtered 8x blow-up straight into the frame is its dearest step
    this.luK = dpr >= 1.5 ? dpr / LU_UP : 0
    if (this.luK) {
      this.lu.width = Math.ceil(W * this.luK)
      this.lu.height = Math.ceil(H * this.luK)
    }
  }
  bb!: CanvasRenderingContext2D
  blobs: HTMLCanvasElement[][] = [[], []]
  vg: CanvasGradient | null = null
  bulb: CanvasGradient | null = null

  // ---------- the governor: a phone that cannot keep up sheds the extras, dearest first ----------
  /** 1 = everything; below 0.85 the bangs no longer relight the smoke, below 1 faint puffs go, below 0.7 shreds thin */
  lod = 1
  private ema = 1000 / 60
  /** the quickest frame seen: a screen capped at 30 fps is steady, not struggling */
  private best = 1000
  /** the time between two frames in play (ms) */
  govern(ms: number) {
    if (ms >= 4) this.best = Math.min(this.best, ms)
    this.ema += (Math.min(100, ms) - this.ema) * 0.1
    if (this.ema > Math.max(20, this.best * 1.25)) this.lod = Math.max(0.4, this.lod - 0.02)
    else if (this.ema < Math.max(17.5, this.best * 1.1)) this.lod = Math.min(1, this.lod + 0.004)
  }
  private grads = new Map<string, CanvasGradient>()
  /** a radial gradient of radius 1 at the origin, built once per key: place it with the transform */
  unit(g: CanvasRenderingContext2D, key: string, stops: [number, string][]) {
    let gr = this.grads.get(key)
    if (!gr) {
      gr = g.createRadialGradient(0, 0, 0, 0, 0, 1)
      for (const [o, c] of stops) gr.addColorStop(o, c)
      this.grads.set(key, gr)
    }
    return gr
  }
  /** fill a unit gradient as a disc of radius r at (x, y) in scene coords (no rotation in the scene transform) */
  disc(g: CanvasRenderingContext2D, gr: CanvasGradient, x: number, y: number, r: number, a = 1) {
    const m = this.base
    g.fillStyle = gr
    if (a !== 1) g.globalAlpha = a
    g.setTransform(m.a * r, 0, 0, m.d * r, m.a * x + m.e, m.d * y + m.f)
    g.fillRect(-1, -1, 2, 2)
    g.setTransform(m)
    if (a !== 1) g.globalAlpha = 1
  }
  lu = document.createElement('canvas')
  lug = this.lu.getContext('2d')!
  luK = 0

  /** design px to the view's visible edges */
  edges() {
    return { x0: -this.ox / this.s, x1: (this.W - this.ox) / this.s, y0: -this.oy / this.s, y1: (this.H - this.oy) / this.s }
  }

  // ---------- persistent layers ----------
  bake(sim: Sim) {
    if (!sim.bakeGround.length && !sim.bakeWall.length && !sim.bakeThing.length && this.strips >= sim.strips) return
    // the courtyard copy, clipped to each layer's own rectangle as the layer itself is
    const b = this.bb
    b.save()
    b.beginPath()
    b.rect(GX0, GY0, GX1 - GX0, GY1 - GY0)
    b.clip()
    for (const p of sim.bakeGround) {
      this.groundShred(p, this.gg)
      this.groundShred(p, b)
    }
    sim.bakeGround.length = 0
    for (const t of sim.bakeThing) {
      this.groundThing(t, this.gg)
      this.groundThing(t, b)
    }
    sim.bakeThing.length = 0
    b.restore()
    b.save()
    b.beginPath()
    b.rect(DX0, DY0, DX1 - DX0, DY1 - DY0)
    b.clip()
    for (const p of sim.bakeWall) {
      this.wallShred(p, this.dg)
      this.wallShred(p, b)
    }
    sim.bakeWall.length = 0
    while (this.strips < sim.strips) {
      this.strips++
      paintStrip(this.dg, this.strips as 1 | 2, this.txt)
      paintStrip(b, this.strips as 1 | 2, this.txt)
    }
    b.restore()
  }

  groundShred(p: Shred, g: CanvasRenderingContext2D) {
    const red = p.col === 0 && (p.shape + p.born * 7) % 1 < 0.62 ? true : p.col === 0 && Math.cos(p.phi) > 0
    const sh = SHAPES[p.shape]
    const c = Math.cos(p.rot)
    const s = Math.sin(p.rot)
    const w = p.w
    const h = p.h * 0.75
    const path = () => {
      g.beginPath()
      for (let i = 0; i < sh.length; i += 2) {
        const x = sh[i] * w
        const y = sh[i + 1] * h
        g.lineTo(p.x + x * c - y * s, p.land + (x * s + y * c) * 0.55)
      }
      g.closePath()
    }
    g.fillStyle = 'rgba(0,0,0,0.25)'
    g.save()
    g.translate(0.4, 0.5)
    path()
    g.fill()
    g.restore()
    g.fillStyle = p.col === 1 ? '#D8A940' : p.col === 2 ? '#3A3634' : red ? (p.shape % 3 ? RED : '#B81A17') : PINK
    path()
    g.fill()
  }

  wallShred(p: Shred, g: CanvasRenderingContext2D) {
    const sh = SHAPES[p.shape]
    const c = Math.cos(p.rot)
    const s = Math.sin(p.rot)
    g.fillStyle = Math.cos(p.phi) > -0.3 ? RED : PINK
    g.beginPath()
    for (let i = 0; i < sh.length; i += 2) {
      const x = sh[i] * p.w
      const y = sh[i + 1] * p.h
      g.lineTo(p.x + x * c - y * s, p.y + x * s + y * c)
    }
    g.closePath()
    g.fill()
  }

  groundThing(t: Thing, g: CanvasRenderingContext2D) {
    g.save()
    g.translate(t.x, t.y)
    g.scale(1, 0.6)
    g.rotate(t.ang)
    this.stick(g, t.len, t.kind === 'match' ? t.char : 0, t.head, true)
    g.restore()
  }

  // ---------- pieces ----------
  /** a match stick along +x from its head at 0: head, char, wood */
  stick(g: CanvasRenderingContext2D, len: number, char: number, head: boolean, spent: boolean, bend = 0) {
    const c = Math.min(char, len - 4)
    // wood
    g.lineCap = 'butt'
    g.strokeStyle = '#E6D09C'
    g.lineWidth = 3.2
    g.beginPath()
    g.moveTo(c, 0)
    g.lineTo(len, 0)
    g.stroke()
    g.strokeStyle = 'rgba(150,110,60,0.5)'
    g.lineWidth = 0.8
    g.beginPath()
    g.moveTo(c, 1.1)
    g.lineTo(len, 1.1)
    g.stroke()
    if (c > 0) {
      // the burnt part bends and thins
      g.save()
      g.translate(c, 0)
      g.rotate(bend)
      g.strokeStyle = '#2A2422'
      g.lineWidth = 2.4
      g.beginPath()
      g.moveTo(0, 0)
      g.lineTo(-c, 0)
      g.stroke()
      g.strokeStyle = 'rgba(160,150,140,0.5)'
      g.lineWidth = 0.7
      g.beginPath()
      g.moveTo(-1, -0.8)
      g.lineTo(-c + 2, -0.6)
      g.stroke()
      // the char line: a glowing ring
      g.fillStyle = spent ? '#4A3A30' : '#7A3A18'
      g.fillRect(-1, -1.6, 2, 3.2)
      if (head) {
        g.fillStyle = spent ? '#3C3A38' : '#2E2A28'
        g.beginPath()
        g.ellipse(-c - 1, 0, 3.8, 3, 0, 0, Math.PI * 2)
        g.fill()
      }
      g.restore()
    } else if (head) {
      g.fillStyle = '#7B1E1A'
      g.beginPath()
      g.ellipse(-1.5, 0, 4.2, 3.1, 0, 0, Math.PI * 2)
      g.fill()
      g.fillStyle = 'rgba(255,200,180,0.35)'
      g.beginPath()
      g.ellipse(-2.4, -1, 1.6, 0.9, 0, 0, Math.PI * 2)
      g.fill()
    }
  }

  /** a sprite at (x, y) turned by ang; the scene transform has no rotation, so one setTransform does it */
  spr(g: CanvasRenderingContext2D, s: Sprite, x: number, y: number, ang: number, ax = 0.5, ay = 0) {
    const m = this.base
    const c = Math.cos(ang) / s.k
    const n = Math.sin(ang) / s.k
    g.setTransform(m.a * c, m.a * n, -m.a * n, m.a * c, m.a * x + m.e, m.d * y + m.f)
    g.drawImage(s.cv, -s.cv.width * ax, -s.cv.height * ay)
    g.setTransform(m)
  }
  base = new DOMMatrix()

  // ---------- the frame ----------
  /** dev: time spent per section (ms, summed) when set */
  prof: Record<string, number> | null = null
  /** dev: rasterise after every section so each one is charged its own cost */
  profFlush = false
  private t0 = 0
  private mark(name: string) {
    if (!this.prof) return
    if (this.profFlush) {
      this.g.getImageData(0, 0, 1, 1)
      this.lg.getImageData(0, 0, 1, 1)
    }
    const t = performance.now()
    if (name) this.prof[name] = (this.prof[name] ?? 0) + t - this.t0
    this.t0 = t
  }

  frame(sim: Sim, reduced: boolean) {
    this.mark('')
    this.bake(sim)
    this.mark('bake')
    const g = this.g
    const d = this.dpr
    const k = d * this.s
    // the shake in whole device pixels: the courtyard copy then stays an unfiltered 1:1 blit
    const [shx, shy] = reduced ? [0, 0] : sim.shakeXY().map((v) => Math.round(v * k) / k)
    g.setTransform(1, 0, 0, 1, 0, 0)
    g.globalCompositeOperation = 'source-over'
    g.globalAlpha = 1
    g.drawImage(this.bg, Math.round((-this.M + shx * this.s) * d), Math.round((-this.M + shy * this.s) * d))
    g.setTransform(k, 0, 0, k, (this.ox + shx * this.s) * d, (this.oy + shy * this.s) * d)
    this.base = g.getTransform()
    this.mark('bg')
    this.scuffs(g, sim)
    this.mark('scuffs')
    this.things(g, sim)
    this.mark('things')
    this.string(g, sim)
    this.mark('string')
    this.match(g, sim)
    this.mark('match')
    this.shreds(g, sim)
    this.mark('shreds')
    // light
    this.light(sim, shx, shy)
    this.mark('lightmap')
    g.setTransform(1, 0, 0, 1, 0, 0)
    g.globalCompositeOperation = 'multiply'
    if (this.luK) {
      const u = this.lug
      u.globalCompositeOperation = 'copy'
      u.drawImage(this.lm, 0, 0, this.lm.width * 4 * this.luK, this.lm.height * 4 * this.luK)
      g.imageSmoothingEnabled = false
      g.drawImage(this.lu, 0, 0, this.lu.width * LU_UP, this.lu.height * LU_UP)
      g.imageSmoothingEnabled = true
    } else {
      g.imageSmoothingEnabled = true
      g.drawImage(this.lm, 0, 0, this.lm.width * 4 * d, this.lm.height * 4 * d)
    }
    g.globalCompositeOperation = 'source-over'
    this.mark('multiply')
    const toScene = () => g.setTransform(k, 0, 0, k, (this.ox + shx * this.s) * d, (this.oy + shy * this.s) * d)
    toScene()
    // smoke hangs in the night air: drawn over the lit frame, a cool grey
    this.smoke(g, sim)
    this.mark('smoke')
    if (sim.bigFlash > 0) {
      // the big one: the whole yard goes white for a moment and the paper hangs in it, backlit
      g.setTransform(1, 0, 0, 1, 0, 0)
      g.fillStyle = 'rgba(255,244,226,0.5)'
      g.fillRect(0, 0, this.cv.width, this.cv.height)
      toScene()
      this.shreds(g, sim, true)
    }
    this.emissive(g, sim)
    this.mark('emissive')
  }

  scuffs(g: CanvasRenderingContext2D, sim: Sim) {
    for (const s of sim.scuffs) {
      g.fillStyle = `rgba(150,140,130,${0.35 * s.a + 0.1})`
      g.fillRect(s.x0, STRIP.y0 + 6, s.x1 - s.x0, 4)
      g.fillStyle = 'rgba(200,190,180,0.25)'
      g.fillRect(s.x0 + 2, STRIP.y0 + 7, s.x1 - s.x0 - 4, 1)
    }
  }

  things(g: CanvasRenderingContext2D, sim: Sim) {
    for (const t of sim.things) {
      g.save()
      g.translate(t.x, t.y)
      if (t.kind === 'dud') {
        g.scale(1, t.resting ? 0.75 : 1)
        g.rotate(t.ang - Math.PI / 2)
        g.drawImage(this.sp.front.cv, -4.5, -13, 11 * 0.82, 28 * 0.82)
        // a scorched end
        g.fillStyle = 'rgba(30,20,18,0.8)'
        g.fillRect(-3.5, -13, 7, 2.5)
      } else {
        if (t.resting) g.scale(1, 0.7)
        g.rotate(t.ang)
        this.stick(g, t.len, t.kind === 'match' ? t.char : 0, t.head, true)
      }
      g.restore()
    }
  }

  polePts(sim: Sim) {
    const tx = POLE_TIP.x + sim.pole.dx
    const ty = POLE_TIP.y + sim.pole.dy
    // the pole bends: its middle lags behind the tip
    const mx = (POLE_BASE.x + tx) / 2 - sim.pole.dy * 0.25
    const my = (POLE_BASE.y + ty) / 2 + 10 - sim.pole.dy * 0.15 + sim.pole.dx * 0.2
    return { tx, ty, mx, my }
  }

  string(g: CanvasRenderingContext2D, sim: Sim) {
    const { tx, ty, mx, my } = this.polePts(sim)
    // the bamboo pole
    g.lineCap = 'round'
    const pole = (w: number, col: string, dy = 0) => {
      g.strokeStyle = col
      g.lineWidth = w
      g.beginPath()
      g.moveTo(POLE_BASE.x, POLE_BASE.y + dy)
      g.quadraticCurveTo(mx, my + dy, tx, ty + dy)
      g.stroke()
    }
    pole(12, '#5E4C24')
    pole(9.5, '#A08A4C')
    pole(3, '#D9C68C', -2.5)
    // nodes
    for (let i = 1; i < 6; i++) {
      const u = i / 6
      const x = (1 - u) * (1 - u) * POLE_BASE.x + 2 * u * (1 - u) * mx + u * u * tx
      const y = (1 - u) * (1 - u) * POLE_BASE.y + 2 * u * (1 - u) * my + u * u * ty
      g.strokeStyle = '#4A3A18'
      g.lineWidth = 2.4
      g.beginPath()
      g.moveTo(x - 2.6, y - 6)
      g.lineTo(x + 2.6, y + 6)
      g.stroke()
      g.strokeStyle = '#E4D49C'
      g.lineWidth = 1
      g.beginPath()
      g.moveTo(x - 0.5, y - 5.5)
      g.lineTo(x + 0.8, y - 2.5)
      g.stroke()
    }
    // the tie: a red cord loop down to the string
    const ax = sim.px[0]
    const ay = sim.py[0]
    g.strokeStyle = '#9E1A14'
    g.lineWidth = 1.6
    g.beginPath()
    g.moveTo(tx - 3, ty)
    g.quadraticCurveTo(tx - 12, ty + 6, ax, ay)
    g.moveTo(tx + 3, ty + 1)
    g.quadraticCurveTo(tx + 2, ty + 8, ax, ay)
    g.stroke()
    const burning = sim.phase === 'tail' || sim.phase === 'run' || sim.phase === 'quiet'
    const done = sim.phase === 'after'
    const head = burning ? sim.headA : done ? 0 : STR_LEN + TAIL_LEN
    const C = sim.crackers
    // the back layer
    for (const c of C) if (!c.gone && c.layer === 0) this.cracker(g, sim, c.a, c.ang, this.sp.back)
    if (done) this.spent(g, sim)
    // the fuse core down to the burning point, then the tail
    if (head > 0) {
      g.strokeStyle = '#4E1410'
      g.lineWidth = 2.6
      g.lineCap = 'round'
      g.beginPath()
      const end = Math.min(head, STR_LEN)
      for (let a = 0; a <= end; a += 6) {
        const [x, y] = sim.at(a)
        a === 0 ? g.moveTo(x, y) : g.lineTo(x, y)
      }
      const [ex, ey] = sim.at(end)
      g.lineTo(ex, ey)
      g.stroke()
      if (head > STR_LEN) {
        // the tail: grey paper twisted
        g.strokeStyle = '#A29C90'
        g.lineWidth = 2.2
        g.beginPath()
        g.moveTo(ex, ey)
        const steps = Math.ceil((head - STR_LEN) / 4)
        for (let i = 1; i <= steps; i++) {
          const a = Math.min(head, STR_LEN + i * 4)
          const [x, y] = sim.at(a)
          g.lineTo(x, y)
        }
        g.stroke()
        g.strokeStyle = 'rgba(70,66,60,0.7)'
        g.lineWidth = 0.7
        g.beginPath()
        for (let a = STR_LEN + 3; a < head - 1; a += 4.5) {
          const [x, y, ux, uy] = sim.at(a)
          g.moveTo(x - uy * 1.2 - ux * 1.2, y + ux * 1.2 - uy * 1.2)
          g.lineTo(x + uy * 1.2 + ux * 1.2, y - ux * 1.2 + uy * 1.2)
        }
        g.stroke()
        // the twisted end
        if (!burning) {
          const [x, y, ux, uy] = sim.at(STR_LEN + TAIL_LEN)
          g.fillStyle = '#B4AEA2'
          g.beginPath()
          g.moveTo(x - uy * 2, y + ux * 2)
          g.lineTo(x + ux * 4, y + uy * 4)
          g.lineTo(x + uy * 2, y - ux * 2)
          g.fill()
        }
      }
      // a short burnt stub below the burning point
      if (burning && head < STR_LEN) {
        g.strokeStyle = '#1C1614'
        g.lineWidth = 1.4
        g.beginPath()
        const [x, y] = sim.at(head)
        g.moveTo(x, y)
        const [x2, y2] = sim.at(Math.min(STR_LEN, head + 10))
        g.lineTo(x2 + 1.5, y2)
        g.stroke()
      }
    }
    for (const c of C) if (!c.gone && c.layer === 1 && !c.big) this.cracker(g, sim, c.a, c.ang, this.sp.front)
    for (const c of C) if (!c.gone && c.layer === 2) this.cracker(g, sim, c.a, c.ang, this.sp.face, true)
    const big = C.find((c) => c.big)
    if (big && !big.gone) {
      const [x, y, ux, uy] = sim.at(big.a)
      this.spr(g, this.sp.big, x, y, Math.atan2(uy, ux) - Math.PI / 2, 0.5, 0)
    }
  }

  /** what a string leaves: the bare cord, charred, a few torn stubs, a frayed end */
  spent(g: CanvasRenderingContext2D, sim: Sim) {
    g.lineCap = 'round'
    g.strokeStyle = '#2A1A16'
    g.lineWidth = 2.4
    g.beginPath()
    for (let a = 0; a <= SPENT; a += 5) {
      const [x, y] = sim.at(a)
      a === 0 ? g.moveTo(x, y) : g.lineTo(x, y)
    }
    g.stroke()
    // the red paper still on the top of the cord
    g.strokeStyle = '#7A1A14'
    g.lineWidth = 2.8
    g.beginPath()
    for (let a = 0; a <= 14; a += 4) {
      const [x, y] = sim.at(a)
      a === 0 ? g.moveTo(x, y) : g.lineTo(x, y)
    }
    g.stroke()
    for (const s of sim.stubs) {
      const [x, y, ux, uy] = sim.at(s.a)
      const th = (s.ang * Math.PI) / 180
      const ax = ux * Math.cos(th) - uy * Math.sin(th)
      const ay = ux * Math.sin(th) + uy * Math.cos(th)
      // a scrap of tube, burst open and blackened at the end
      g.strokeStyle = '#6A1612'
      g.lineWidth = 4.5
      g.lineCap = 'butt'
      g.beginPath()
      g.moveTo(x, y)
      g.lineTo(x + ax * s.len, y + ay * s.len)
      g.stroke()
      g.strokeStyle = '#1A1210'
      g.lineWidth = 5
      g.beginPath()
      g.moveTo(x + ax * (s.len - 1.5), y + ay * (s.len - 1.5))
      g.lineTo(x + ax * (s.len + 1), y + ay * (s.len + 1))
      g.stroke()
    }
    // the frayed end
    const [ex, ey, ux, uy] = sim.at(SPENT)
    g.strokeStyle = '#3A2A24'
    g.lineWidth = 0.9
    g.beginPath()
    for (const k of [-0.6, 0, 0.7]) {
      g.moveTo(ex, ey)
      g.lineTo(ex + (ux - uy * k) * 6, ey + (uy + ux * k) * 6)
    }
    g.stroke()
  }

  cracker(g: CanvasRenderingContext2D, sim: Sim, a: number, ang: number, s: Sprite, facing = false) {
    const [x, y, ux, uy] = sim.at(a)
    const base = Math.atan2(uy, ux) - Math.PI / 2
    const th = (ang * Math.PI) / 180
    if (facing) {
      this.spr(g, s, x + Math.sin(th) * 3, y, base + th * 0.6, 0.5, 0.15)
      return
    }
    this.spr(g, s, x, y, base + th, 0.5, 0.06)
  }

  match(g: CanvasRenderingContext2D, sim: Sim) {
    const m = sim.m
    if (m.st === 'gone') return
    g.save()
    if (m.st === 'slide') {
      // it comes out of the box's side: hide what is still inside
      g.beginPath()
      g.rect(-200, -200, 566 - 0, 1400)
      g.clip()
    }
    g.translate(m.x, m.y)
    g.rotate(m.ang)
    const lit = sim.lit()
    const char = lit ? Math.min(m.t * 5, 45) : 0
    const bend = lit ? -((12 * Math.PI) / 180) * Math.min(1, m.t / BURN_T) : 0
    // a shadow on the box while it rests
    if (!lit) {
      g.fillStyle = 'rgba(0,0,0,0.25)'
      g.fillRect(0, 2.5, MATCH_LEN, 2)
    }
    this.stick(g, MATCH_LEN, char, true, false, bend)
    g.restore()
  }

  shreds(g: CanvasRenderingContext2D, sim: Sim, backlit = false) {
    const red = new Path2D()
    const pink = new Path2D()
    const gold = new Path2D()
    const ash = new Path2D()
    // thinned on a slow phone: a fixed share of them, chosen by when each was born, so none flickers
    const keep = this.lod >= 0.7 ? 1 : 0.5 + (this.lod - 0.4) * (0.5 / 0.3)
    for (const p of sim.shreds) {
      if (keep < 1 && ((p.born * 977.13 + p.shape * 0.37) % 1) > keep) continue
      const cphi = Math.cos(p.phi)
      const sy = Math.max(0.14, Math.abs(cphi))
      const c = Math.cos(p.rot)
      const s = Math.sin(p.rot)
      const sh = SHAPES[p.shape]
      const P = p.col === 1 ? gold : p.col === 2 ? ash : cphi > 0 ? red : pink
      for (let i = 0; i < sh.length; i += 2) {
        const x = sh[i] * p.w
        const y = sh[i + 1] * p.h * sy
        const X = p.x + x * c - y * s
        const Y = p.y + x * s + y * c
        i === 0 ? P.moveTo(X, Y) : P.lineTo(X, Y)
      }
      P.closePath()
    }
    g.fillStyle = backlit ? '#7A1410' : RED
    g.fill(red)
    g.fillStyle = backlit ? '#B0444A' : PINK
    g.fill(pink)
    g.fillStyle = backlit ? '#8A6418' : '#E2B54A'
    g.fill(gold)
    g.fillStyle = '#3C3836'
    g.fill(ash)
  }

  smoke(g: CanvasRenderingContext2D, sim: Sim) {
    const S = this.sp.smoke
    // the puffs come from the ready-sized blobs, copied 1:1 on whole device pixels (no filtering per puff)
    const m = g.getTransform()
    const puff = (set: HTMLCanvasElement[], src: HTMLCanvasElement, x: number, y: number, r: number) => {
      const i = Math.round(Math.log((2 * r * m.a) / BLOB0) / BLOB_LN)
      if (i >= set.length) {
        g.setTransform(m)
        g.drawImage(src, x - r, y - r, r * 2, r * 2)
        g.setTransform(1, 0, 0, 1, 0, 0)
        return
      }
      const c = set[Math.max(0, i)]
      g.drawImage(c, Math.round(m.a * x + m.e - c.width / 2), Math.round(m.d * y + m.f - c.height / 2))
    }
    g.setTransform(1, 0, 0, 1, 0, 0)
    const faint = (1 - this.lod) * 0.2
    for (const q of sim.puffs) {
      const u = q.t / q.life
      const r = q.r0 + (q.r1 - q.r0) * Math.sqrt(u)
      const a = Math.min(1, q.a0 * (1 - u * u) * 2.4)
      if (a < faint) continue
      g.globalAlpha = a
      puff(this.blobs[0], S.cv, q.x, q.y, r)
    }
    this.mark('puffs')
    // a bang lights its own smoke
    // (added light: the flashes' shares sum, so each puff is drawn once at the total)
    g.globalCompositeOperation = 'lighter'
    if (sim.flashes.length && this.lod >= 0.85)
      for (const q of sim.puffs) {
        let a = 0
        for (const f of sim.flashes) {
          const dd = Math.hypot(q.x - f.x, q.y - f.y)
          if (dd < 150) a += (1 - f.t / f.life) * (1 - dd / 150)
        }
        if (a <= 0) continue
        const r = q.r0 + (q.r1 - q.r0) * Math.sqrt(q.t / q.life)
        g.globalAlpha = Math.min(1, q.a0 * (1 - q.t / q.life) * a * 0.8)
        puff(this.blobs[1], this.sp.warm.cv, q.x, q.y, r)
      }
    g.setTransform(m)
    g.globalCompositeOperation = 'source-over'
    g.globalAlpha = 1
    this.mark('warm')
    // the thread of a match gone out
    if (sim.thread.length > 1) {
      g.lineWidth = 1.1
      g.lineCap = 'round'
      for (let i = 1; i < sim.thread.length; i++) {
        const a = sim.thread[i - 1]
        const b = sim.thread[i]
        g.strokeStyle = `rgba(200,200,205,${0.55 * (1 - b.t / 1.5)})`
        g.beginPath()
        g.moveTo(a.x, a.y)
        g.lineTo(b.x, b.y)
        g.stroke()
      }
    }
    // the haze over the top half after a string
    if (sim.haze > 0) {
      const e = this.edges()
      const gr = g.createLinearGradient(0, e.y0, 0, 520)
      gr.addColorStop(0, `rgba(150,156,172,${0.24 * sim.haze})`)
      gr.addColorStop(0.7, `rgba(150,156,172,${0.18 * sim.haze})`)
      gr.addColorStop(1, 'rgba(150,156,172,0)')
      g.fillStyle = gr
      g.fillRect(e.x0, e.y0, e.x1 - e.x0, 520 - e.y0)
      // and it is uneven: a few big slow banks drifting right
      g.globalAlpha = 0.32 * sim.haze
      for (let i = 0; i < 7; i++) {
        const r = 110 + (i % 3) * 40
        const x = ((i * 97 + sim.hazeT * 6) % 560) - 80
        const y = 90 + ((i * 53) % 300)
        g.drawImage(S.cv, x - r, y - r * 0.6, r * 2, r * 1.2)
      }
      g.globalAlpha = 1
    }
  }

  light(sim: Sim, shx: number, shy: number) {
    const g = this.lg
    const q = 0.25
    g.setTransform(1, 0, 0, 1, 0, 0)
    g.globalCompositeOperation = 'source-over'
    // the night: cool ambient, a little brighter low on the ground (sky bounce off the concrete)
    g.fillStyle = 'rgb(72,82,116)'
    g.fillRect(0, 0, this.lm.width, this.lm.height)
    g.setTransform(q * this.s, 0, 0, q * this.s, q * (this.ox + shx * this.s), q * (this.oy + shy * this.s))
    // the yard's corners fall off into the dark
    const e = this.edges()
    if (!this.vg) {
      this.vg = g.createRadialGradient(205, 470, 160, 205, 470, 640)
      this.vg.addColorStop(0, 'rgba(0,0,0,0)')
      this.vg.addColorStop(1, 'rgba(0,0,0,0.55)')
    }
    g.fillStyle = this.vg
    g.fillRect(e.x0 - 20, e.y0 - 20, e.x1 - e.x0 + 40, e.y1 - e.y0 + 40)
    g.globalCompositeOperation = 'lighter'
    const m = g.getTransform()
    const glow = (x: number, y: number, r: number, col: string, a: number) => {
      if (a <= 0.003) return
      if (a > 1) {
        // brighter than one: the stops clip, so this one is built as it is
        const gr = g.createRadialGradient(x, y, 0, x, y, r)
        gr.addColorStop(0, col.replace('A', String(a)))
        gr.addColorStop(0.35, col.replace('A', String(a * 0.6)))
        gr.addColorStop(1, col.replace('A', '0'))
        g.fillStyle = gr
        g.fillRect(x - r, y - r, r * 2, r * 2)
        return
      }
      // a unit glow per colour, built once, placed by the transform and faded by the alpha
      g.fillStyle = this.unit(g, col, [
        [0, col.replace('A', '1')],
        [0.35, col.replace('A', '0.6')],
        [1, col.replace('A', '0')],
      ])
      g.globalAlpha = a
      g.setTransform(m.a * r, 0, 0, m.d * r, m.a * x + m.e, m.d * y + m.f)
      g.fillRect(-1, -1, 2, 2)
      g.setTransform(m)
      g.globalAlpha = 1
    }
    // the lamp, top right
    glow(362, 34, 300, 'rgba(255,196,107,A)', 0.7)
    glow(362, 34, 110, 'rgba(255,210,140,A)', 0.45)
    // a little of it reaches the ground in front
    glow(300, 800, 260, 'rgba(255,196,120,A)', 0.14)
    // the window, when it is on
    if (sim.windowOn) glow(55, 100, 90, 'rgba(255,200,130,A)', 0.35)
    // the match
    if (sim.lit()) {
      const f = sim.flame()
      const fl = 0.92 + 0.08 * Math.sin(sim.now * 69)
      const flare = f.flare > 1.01
      glow(f.bx, f.by - 8, flare ? 180 : 90, 'rgba(255,170,80,A)', (flare ? 1 : 0.55 + 0.45 * sim.m.s) * fl)
    }
    // the fuse's spark head
    if (sim.phase === 'tail' || sim.phase === 'run' || sim.phase === 'quiet') {
      const [x, y] = sim.at(sim.headA)
      glow(x, y, 60, 'rgba(255,190,110,A)', 0.55)
    }
    // bangs: a warm fill on the wall
    for (const f of sim.flashes) {
      const u = 1 - f.t / f.life
      if (f.big) glow(f.x, f.y, 520, 'rgba(255,225,170,A)', 1.4 * u)
      else glow(f.x, f.y, 140, 'rgba(255,214,150,A)', 1.25 * u)
    }
    // scooter lamps
    sim.alarms.forEach((t, i) => {
      if (t >= 0 && this.blink(sim)) glow(SCOOTERS[i].lamp[0], SCOOTERS[i].lamp[1], 80, 'rgba(255,170,40,A)', 0.7)
    })
    // a dud's ember
    for (const t of sim.things) if (t.kind === 'dud' && t.lit > 0) glow(t.x, t.y, 14, 'rgba(255,120,60,A)', 0.4 * t.lit)
  }

  blink(sim: Sim) {
    return Math.floor(sim.now * 8) % 2 === 0
  }

  emissive(g: CanvasRenderingContext2D, sim: Sim) {
    // the lamp bulb
    g.globalCompositeOperation = 'lighter'
    if (!this.bulb) {
      this.bulb = g.createRadialGradient(362, 31, 0, 362, 31, 14)
      this.bulb.addColorStop(0, 'rgba(255,236,190,1)')
      this.bulb.addColorStop(0.3, 'rgba(255,200,120,0.6)')
      this.bulb.addColorStop(1, 'rgba(255,180,90,0)')
    }
    g.fillStyle = this.bulb
    g.fillRect(346, 15, 32, 32)
    g.globalCompositeOperation = 'source-over'
    // the window
    if (sim.windowOn) {
      const u = Math.min(1, sim.windowT / 0.15)
      const gr = g.createLinearGradient(23, 63, 87, 127)
      gr.addColorStop(0, `rgba(255,222,160,${0.95 * u})`)
      gr.addColorStop(1, `rgba(240,170,90,${0.95 * u})`)
      g.fillStyle = gr
      g.fillRect(23, 63, 64, 64)
      // a curtain half drawn, and a shadow moving behind it
      g.fillStyle = `rgba(190,110,70,${0.55 * u})`
      g.fillRect(23, 63, 22, 64)
      const sx = 58 + Math.sin(sim.windowT * 0.9) * 14
      const sg = g.createRadialGradient(sx, 100, 2, sx, 100, 20)
      sg.addColorStop(0, `rgba(60,30,20,${0.55 * u})`)
      sg.addColorStop(1, 'rgba(60,30,20,0)')
      g.fillStyle = sg
      g.fillRect(sx - 20, 72, 40, 56)
      g.fillStyle = '#3A3B42'
      g.fillRect(53, 63, 3, 64)
      g.fillRect(23, 92, 64, 3)
      g.strokeStyle = '#2A2C32'
      g.lineWidth = 1.4
      g.beginPath()
      for (let x = 26; x < 90; x += 9) {
        g.moveTo(x, 58)
        g.lineTo(x, 134)
      }
      g.stroke()
    }
    // scooters: mirror glints always, tail lamps when the alarm is on
    g.globalCompositeOperation = 'lighter'
    SCOOTERS.forEach((s, i) => {
      g.fillStyle = 'rgba(255,220,170,0.35)'
      g.beginPath()
      g.ellipse(s.mirror[0] + 1.5 * s.k, s.mirror[1] - 1 * s.k, 1.6 * s.k, 1 * s.k, -0.3, 0, Math.PI * 2)
      g.fill()
      const on = sim.alarms[i] >= 0 && this.blink(sim)
      const [lx, ly] = s.lamp
      if (on) {
        const gr = this.unit(g, 'lamp', [
          [0, 'rgba(255,230,150,1)'],
          [0.25, 'rgba(255,160,30,0.8)'],
          [1, 'rgba(255,120,0,0)'],
        ])
        this.disc(g, gr, lx, ly, 30)
        g.fillStyle = 'rgba(255,210,100,1)'
        g.fillRect(lx - 4 * s.k, ly - 5.5 * s.k, 8 * s.k, 11 * s.k)
      } else {
        g.fillStyle = 'rgba(120,40,20,0.5)'
        g.fillRect(lx - 4 * s.k, ly - 5.5 * s.k, 8 * s.k, 11 * s.k)
        g.fillStyle = 'rgba(255,200,160,0.3)'
        g.fillRect(lx - 2.5 * s.k, ly - 4 * s.k, 1.5 * s.k, 4 * s.k)
      }
    })
    // dud embers
    for (const t of sim.things)
      if (t.kind === 'dud' && t.lit > 0) {
        const ex = t.x - Math.cos(t.ang) * 10
        const ey = t.y - Math.sin(t.ang) * 10 * (t.resting ? 0.75 : 1)
        const gr = this.unit(g, 'ember', [
          [0, 'rgba(255,140,60,0.9)'],
          [1, 'rgba(255,80,20,0)'],
        ])
        this.disc(g, gr, ex, ey, 5, t.lit)
      }
    // the fuse's burning point
    if (sim.phase === 'tail' || sim.phase === 'run' || sim.phase === 'quiet') {
      const [x, y] = sim.at(sim.headA)
      const gr = this.unit(g, 'head', [
        [0, 'rgba(255,250,220,1)'],
        [0.3, 'rgba(255,190,90,0.8)'],
        [1, 'rgba(255,120,30,0)'],
      ])
      this.disc(g, gr, x, y, 9)
    }
    // sparks
    for (const s of sim.sparks) {
      const u = s.t / s.life
      g.strokeStyle = `rgba(255,${230 - 80 * u},${150 - 120 * u},${1 - u})`
      g.lineWidth = 1.6
      g.lineCap = 'round'
      g.beginPath()
      g.moveTo(s.x, s.y)
      g.lineTo(s.x - s.vx * 0.016, s.y - s.vy * 0.016)
      g.stroke()
    }
    // the flame
    if (sim.lit()) this.flame(g, sim)
    // bang flashes
    for (const f of sim.flashes) {
      const u = 1 - f.t / f.life
      const r = f.r * (f.big ? 1 + (1 - u) * 0.8 : 1)
      const gr = this.unit(g, 'flash', [
        [0, 'rgba(255,255,240,1)'],
        [0.25, 'rgba(255,235,170,0.85)'],
        [0.6, 'rgba(255,170,70,0.35)'],
        [1, 'rgba(255,120,40,0)'],
      ])
      this.disc(g, gr, f.x, f.y, r, u)
    }
    g.globalCompositeOperation = 'source-over'
  }

  flame(g: CanvasRenderingContext2D, sim: Sim) {
    const m = sim.m
    const f = sim.flame()
    const fl = 1 + 0.06 * Math.sin(sim.now * Math.PI * 2 * 11) + 0.03 * Math.sin(sim.now * 47)
    const h = f.hgt * fl
    const w = 14 * FLAME_VIS * f.flare * (0.55 + 0.45 * Math.sqrt(m.s))
    g.save()
    g.translate(f.bx, f.by)
    // the halo
    const halo = g.createRadialGradient(0, -h * 0.35, 0, 0, -h * 0.35, h * 1.3)
    halo.addColorStop(0, 'rgba(255,190,90,0.45)')
    halo.addColorStop(1, 'rgba(255,140,40,0)')
    g.fillStyle = halo
    g.fillRect(-h * 1.3, -h * 1.65, h * 2.6, h * 2.6)
    g.rotate(f.tx > f.bx ? Math.abs(m.lean) : -Math.abs(m.lean))
    const drop = (hh: number, ww: number) => {
      g.beginPath()
      g.moveTo(0, -hh)
      g.bezierCurveTo(ww * 0.25, -hh * 0.7, ww * 0.62, -hh * 0.32, ww * 0.5, -hh * 0.08)
      g.bezierCurveTo(ww * 0.42, hh * 0.1, -ww * 0.42, hh * 0.1, -ww * 0.5, -hh * 0.08)
      g.bezierCurveTo(-ww * 0.62, -hh * 0.32, -ww * 0.25, -hh * 0.7, 0, -hh)
      g.closePath()
    }
    g.globalCompositeOperation = 'lighter'
    const body = g.createLinearGradient(0, 0, 0, -h)
    body.addColorStop(0, 'rgba(70,110,255,0.55)')
    body.addColorStop(0.14, 'rgba(255,200,120,0.95)')
    body.addColorStop(0.45, 'rgba(255,170,60,0.9)')
    body.addColorStop(0.8, 'rgba(240,90,20,0.6)')
    body.addColorStop(1, 'rgba(200,50,10,0)')
    g.fillStyle = body
    drop(h, w)
    g.fill()
    const core = g.createLinearGradient(0, 0, 0, -h * 0.6)
    core.addColorStop(0, 'rgba(255,255,240,0.2)')
    core.addColorStop(0.3, 'rgba(255,250,225,0.95)')
    core.addColorStop(1, 'rgba(255,230,160,0)')
    g.fillStyle = core
    g.translate(0, -h * 0.04)
    drop(h * 0.6, w * 0.5)
    g.fill()
    g.restore()
    g.globalCompositeOperation = 'source-over'
  }
}
