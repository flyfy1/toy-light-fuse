// Light the Fuse: the simulation. Everything is in design px (390 x 844) and seconds, stepped at a fixed
// 1/60 s from game.ts (play and the ?shot= states run the same steps). No drawing here.

export const W0 = 390
export const H0 = 844
export const ANCHOR = { x: 195, y: 130 }
export const STR_LEN = 436
export const NODES = 16
export const SEG = STR_LEN / (NODES - 1)
export const TAIL_N = 3
export const TAIL_SEG = 20
export const TAIL_LEN = TAIL_N * TAIL_SEG
export const N_ALL = NODES + TAIL_N
export const BOX = { x0: 236, y0: 704, x1: 366, y1: 788 }
export const STRIP = { x0: 241, x1: 361, y0: 771, y1: 787 }
export const NOTICE = { x: 38, y: 250, w: 104, h: 140, rot: (-2 * Math.PI) / 180 }
export const POLE_BASE = { x: -40, y: -16 }
export const POLE_TIP = { x: 204, y: 119 }
export const MATCH_LEN = 50
export const BURN_T = 9
/** where a match rests on the box: head on the striker strip, stick up and to the right over the label */
export const REST = { x: 268, y: 779, ang: -0.62 }
/** the demo stroke: every DEMO_EVERY seconds the resting match runs DEMO_PX along the strip in DEMO_S (about
 *  490 px/s: a scratch and a few sparks, not quite fast enough to light) and eases back */
const DEMO_EVERY = 3
const DEMO_S = 0.13
const DEMO_PX = 64
/** the angle a lit match is held at: head up and to the left, stick down to the fingers */
const HOLD_ANG = 1.05
/** a tube's angle off the string's axis (deg) */
const SPREAD = 55
export const FLAME_VIS = 1.5
/** the bare cord left after a string (arc length from the tie) */
export const SPENT = 110
/** the scooters (two): where each one stands, design px; the ground under its wheels is y */
export const SCOOTERS_AT = [
  { x: -30, y: 750, k: 1.02 },
  { x: -6, y: 774, k: 1.08 },
]
/** a scooter's tap box */
export const scooterBox = (i: number) => {
  const s = SCOOTERS_AT[i]
  return { x0: Math.max(0, s.x + 10 * s.k), x1: s.x + 145 * s.k, y0: s.y - 110 * s.k, y1: s.y }
}
export const WINDOW = { x0: 14, y0: 54, x1: 96, y1: 140 }

export function rng(seed: number) {
  let a = seed >>> 0 || 1
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export type Len = 60 | 100 | 200
/** layer: 0 back (darker), 1 front tube, 2 facing the viewer */
export interface Cracker {
  a: number
  ang: number
  layer: 0 | 1 | 2
  big: boolean
  gone: boolean
  dud: boolean
}
export interface Shred {
  x: number
  y: number
  vx: number
  vy: number
  rot: number
  vr: number
  phi: number
  vphi: number
  sway: number
  ph: number
  w: number
  h: number
  shape: number
  col: number // 0 red/pink, 1 gold, 2 ash
  land: number
  born: number
}
export interface Puff {
  x: number
  y: number
  r0: number
  r1: number
  t: number
  life: number
  vx: number
  vy: number
  a0: number
}
export interface Spark {
  x: number
  y: number
  vx: number
  vy: number
  t: number
  life: number
}
export interface Flash {
  x: number
  y: number
  t: number
  life: number
  r: number
  big: boolean
}
export interface Thing {
  kind: 'match' | 'half' | 'dud'
  x: number
  y: number
  vx: number
  vy: number
  ang: number
  va: number
  len: number
  char: number // burnt length (match)
  rest: number // the y it comes to rest at
  resting: boolean
  t: number
  lit: number // a dud's ember (0..1), a match's smoke
  id: number
  head: boolean // a half that has the head
  taps?: number // a dud: taps so far
  gone?: boolean // a dud that went off late
}
export interface Scuff {
  x0: number
  x1: number
  a: number
}
export interface ThreadPt {
  x: number
  y: number
  t: number
  ph: number
}
export type Ev =
  | { k: 'strike' }
  /** a bare finger on the string with no match lit */
  | { k: 'finger' }
  | { k: 'scratch' }
  | { k: 'snap' }
  | { k: 'out'; why: 'fast' | 'burnt' | 'snap' }
  | { k: 'fuse' }
  | { k: 'bang'; x: number; y: number; big: boolean; i: number; len: Len }
  | { k: 'string'; len: Len; n: number }
  | { k: 'alarm'; i: number }
  | { k: 'strip'; n: number }
  | { k: 'window' }
  | { k: 'dudfall' }
  | { k: 'next' }
  | { k: 'hush'; i: number }
  | { k: 'alarmEnd'; hushed: number }
  | { k: 'dudbang'; x: number; y: number }
  | { k: 'dudreal'; x: number; y: number }
  | { k: 'roll'; id: number }
  | { k: 'wintap'; on: boolean }

type StrPhase = 'hang' | 'tail' | 'run' | 'quiet' | 'after'
type MatchSt = 'box' | 'strike' | 'flare' | 'carry' | 'gone' | 'slide'

export class Sim {
  rnd: () => number
  now = 0
  ev: Ev[] = []
  // ---- the chain ----
  px = new Float32Array(N_ALL)
  py = new Float32Array(N_ALL)
  ox = new Float32Array(N_ALL)
  oy = new Float32Array(N_ALL)
  /** the sideways kick of a bang on its node (px/s); the spec's 120 read stiff, so its fallback 200 */
  kick = 200
  // ---- the pole: the tip's offset is a damped spring ----
  pole = { dx: 0, dy: 0, vx: 0, vy: 0, dip: -1 }
  // ---- the string ----
  len: Len = 60
  strings = 0 // finished this visit
  crackers: Cracker[] = []
  order: number[] = []
  next = 0
  phase: StrPhase = 'hang'
  phaseT = 0
  headA = STR_LEN + TAIL_LEN // the burning point along the string (arc length from the tie)
  nextBang = 0
  bangsThis = 0
  total = 0 // bangs shown on the counter
  firstTouch = -1
  /** the match shows how it is struck until one has been lit (play only: off in stills and with reduced motion) */
  demo = false
  everLit = false
  /** seconds since the last demo stroke or the last touch; the first stroke comes sooner */
  demoT = DEMO_EVERY - 1.6
  // ---- particles ----
  shreds: Shred[] = []
  puffs: Puff[] = []
  sparks: Spark[] = []
  flashes: Flash[] = []
  things: Thing[] = []
  thread: ThreadPt[] = []
  threadSrc: { x: number; y: number; t: number } | null = null
  scuffs: Scuff[] = []
  /** shreds ready to be baked into the ground (or stuck to the wall) by the renderer */
  bakeGround: Shred[] = []
  bakeWall: Shred[] = []
  bakeThing: Thing[] = []
  haze = 0
  hazeT = 0
  shake = { amp: 0, t: 0, dur: 0.08 }
  stop = 0 // hit-stop seconds left
  bigFlash = 0
  // ---- the courtyard ----
  strips = 0
  windowOn = false
  windowT = 0
  alarms = [-1, -1] // seconds left on each scooter's alarm (-1 off)
  alarmDelay = [-1, -1]
  woken = 0
  hushed = 0
  windowSeen = false
  windowTaps = 0
  /** the clock pointer timestamps are in (s): the sim's own in the shots, performance.now() in play */
  clock: (() => number) | null = null
  tnow() {
    return this.clock ? this.clock() : this.now
  }

  // ================= taps on the courtyard =================
  /** a tap that is not the match: a scooter, a dud, the window, the spent cord. true if it hit something */
  tap(x: number, y: number) {
    for (let i = 0; i < 2; i++) {
      const b = scooterBox(i)
      if (this.alarms[i] >= 0 && x >= b.x0 - 6 && x <= b.x1 && y >= b.y0 && y <= b.y1 + 8) {
        this.alarms[i] = -1
        this.hushed++
        this.ev.push({ k: 'hush', i })
        return true
      }
    }
    for (const t of this.things) {
      if (t.kind !== 'dud' || !t.resting || Math.hypot(x - t.x, y - t.y) > 26) continue
      t.taps = (t.taps ?? 0) + 1
      if (t.taps === 1) {
        if (this.rnd() < 0.6) {
          // it goes off late
          t.gone = true
          this.flashes.push({ x: t.x, y: t.y - 4, t: 0, life: 0.05, r: 30, big: false })
          for (let i = 0; i < 9; i++) this.shred(t.x, t.y - 4, -Math.PI / 2 + this.r(-1.3, 1.3), this.r(200, 480), 0)
          this.puffs.push({ x: t.x, y: t.y - 6, r0: 10, r1: 44, t: 0, life: 1.4, vx: 0, vy: -30, a0: 0.4 })
          this.addShake(6)
          this.ev.push({ k: 'dudbang', x: t.x, y: t.y })
        } else {
          t.lit = 0
          this.ev.push({ k: 'dudreal', x: t.x, y: t.y })
        }
      } else {
        // a real dud rolls over with a tick
        t.resting = false
        t.vy = -90
        t.vx = this.r(-40, 40)
        t.va = this.r(-9, 9)
        this.ev.push({ k: 'roll', id: t.id })
      }
      return true
    }
    if (this.windowSeen && x >= WINDOW.x0 && x <= WINDOW.x1 && y >= WINDOW.y0 && y <= WINDOW.y1) {
      this.windowTaps++
      this.windowOn = !this.windowOn
      if (this.windowOn) this.windowT = 0
      this.ev.push({ k: 'wintap', on: this.windowOn })
      return true
    }
    // the spent cord or the pole: the next string
    if (this.phase === 'after') {
      const [cx, cy] = this.at(SPENT / 2)
      if ((Math.abs(x - cx) < 50 && y > 90 && y < cy + 70) || (y < 150 && x > 60 && x < 240)) return this.nextString()
    }
    return false
  }
  duds = 0
  // ---- the match ----
  m = {
    st: 'box' as MatchSt,
    x: REST.x,
    y: REST.y,
    ang: REST.ang,
    t: 0, // seconds lit
    s: 1,
    vx: 0,
    vy: 0,
    lean: 0,
    stT: 0,
    slow: 0,
    near: 0,
    lx: 0,
    ly: 0,
    down: false,
    mouse: false,
    fx: 0, // the finger, for relative drag
    fy: 0,
    stroke: [] as { t: number; x: number }[],
    trail: [] as { t: number; x: number; y: number }[],
    sx0: 0,
    sx1: 0,
    dir: 0,
    dist: 0,
    hold: 0, // 0..1: from the box angle to the carry angle
    id: 1,
  }
  reduced = false

  constructor(seed: number) {
    this.rnd = rng(seed)
    this.hang(0)
    this.build(60)
  }

  r(a: number, b: number) {
    return a + this.rnd() * (b - a)
  }

  // ================= the chain =================
  anchor() {
    return { x: ANCHOR.x + this.pole.dx, y: ANCHOR.y + this.pole.dy }
  }

  hang(deg: number) {
    const an = this.anchor()
    const s = Math.sin((deg * Math.PI) / 180)
    const c = Math.cos((deg * Math.PI) / 180)
    for (let i = 0; i < N_ALL; i++) {
      const d = i < NODES ? i * SEG : STR_LEN + (i - NODES + 1) * TAIL_SEG
      this.px[i] = this.ox[i] = an.x + s * d
      this.py[i] = this.oy[i] = an.y + c * d
    }
  }

  /** arc length of node i */
  nodeA(i: number) {
    return i < NODES ? i * SEG : STR_LEN + (i - NODES + 1) * TAIL_SEG
  }

  /** a point on the string at arc length a, and the unit tangent there (pointing down the string) */
  at(a: number): [number, number, number, number] {
    let i: number
    let f: number
    if (a <= STR_LEN) {
      const u = Math.max(0, a) / SEG
      i = Math.min(NODES - 2, Math.floor(u))
      f = u - i
    } else {
      const u = (a - STR_LEN) / TAIL_SEG
      i = Math.min(N_ALL - 2, NODES - 1 + Math.floor(u))
      f = u - Math.floor(u)
      if (i === N_ALL - 2 && u >= TAIL_N) f = 1
    }
    const x0 = this.px[i]
    const y0 = this.py[i]
    const x1 = this.px[i + 1]
    const y1 = this.py[i + 1]
    const dx = x1 - x0
    const dy = y1 - y0
    const l = Math.hypot(dx, dy) || 1
    return [x0 + dx * f, y0 + dy * f, dx / l, dy / l]
  }

  /** the last node still carrying something: below the burning point the string is consumed */
  liveEnd() {
    if (this.phase === 'hang') return N_ALL - 1
    for (let i = 1; i < N_ALL; i++) if (this.nodeA(i) >= this.headA) return Math.max(2, i)
    return N_ALL - 1
  }

  stepChain(dt: number) {
    const an = this.anchor()
    const g = 900 * dt * dt
    const E = this.liveEnd()
    for (let i = 1; i <= E; i++) {
      const vx = (this.px[i] - this.ox[i]) * 0.985
      const vy = (this.py[i] - this.oy[i]) * 0.985
      this.ox[i] = this.px[i]
      this.oy[i] = this.py[i]
      this.px[i] += vx
      this.py[i] += vy + g
    }
    this.px[0] = this.ox[0] = an.x
    this.py[0] = this.oy[0] = an.y
    // 3 passes (the spec) let a long swing whip the bottom round; 10 keep it a string (19 nodes, cheap)
    for (let pass = 0; pass < 10; pass++) {
      for (let i = 1; i <= E; i++) {
        const L = i < NODES ? SEG : TAIL_SEG
        const dx = this.px[i] - this.px[i - 1]
        const dy = this.py[i] - this.py[i - 1]
        const d = Math.hypot(dx, dy) || 1e-6
        const k = (d - L) / d
        if (i === 1) {
          this.px[i] -= dx * k
          this.py[i] -= dy * k
        } else {
          this.px[i] -= dx * k * 0.5
          this.py[i] -= dy * k * 0.5
          this.px[i - 1] += dx * k * 0.5
          this.py[i - 1] += dy * k * 0.5
        }
      }
    }
    // the braid is stiff: a node never closes in on the one two along (no folding back on itself)
    for (let i = 2; i <= E; i++) {
      const L = (i < NODES ? SEG : TAIL_SEG) * 2 * 0.86
      const dx = this.px[i] - this.px[i - 2]
      const dy = this.py[i] - this.py[i - 2]
      const d = Math.hypot(dx, dy) || 1e-6
      if (d >= L) continue
      const k = ((L - d) / d) * 0.5
      this.px[i] += dx * k
      this.py[i] += dy * k
      if (i - 2 > 0) {
        this.px[i - 2] -= dx * k
        this.py[i - 2] -= dy * k
      }
    }
    // a last pass from the tie down keeps the string from stretching (it may go slack, never longer)
    for (let i = 1; i <= E; i++) {
      const L = i < NODES ? SEG : TAIL_SEG
      const dx = this.px[i] - this.px[i - 1]
      const dy = this.py[i] - this.py[i - 1]
      const d = Math.hypot(dx, dy) || 1e-6
      if (d <= L * 1.01) continue
      // move the node and its last position together: the fix adds no speed
      const nx = this.px[i - 1] + (dx / d) * L
      const ny = this.py[i - 1] + (dy / d) * L
      this.ox[i] += nx - this.px[i]
      this.oy[i] += ny - this.py[i]
      this.px[i] = nx
      this.py[i] = ny
    }
    // the consumed part just trails the live end (nothing is drawn there)
    const ux = this.px[E] - this.px[E - 1]
    const uy = this.py[E] - this.py[E - 1]
    const ul = Math.hypot(ux, uy) || 1
    for (let i = E + 1; i < N_ALL; i++) {
      const d = this.nodeA(i) - this.nodeA(E)
      this.px[i] = this.ox[i] = this.px[E] + (ux / ul) * d
      this.py[i] = this.oy[i] = this.py[E] + (uy / ul) * d
    }
  }

  kickAt(a: number, v: number, dt = 1 / 60) {
    const i = Math.max(1, Math.min(N_ALL - 1, Math.round(a / SEG)))
    this.ox[i] -= v * dt
    if (i + 1 < N_ALL) this.ox[i + 1] -= v * 0.5 * dt
    if (i - 1 > 0) this.ox[i - 1] -= v * 0.5 * dt
  }

  // ================= the string =================
  build(len: Len) {
    this.len = len
    const cs: Cracker[] = []
    const rings = len === 60 ? 30 : 33
    const top = 52
    const bottom = STR_LEN - 5
    const sp = (bottom - top) / (rings - 1)
    for (let k = 0; k < rings; k++) {
      const a = top + k * sp
      const alt = k % 2 ? 1 : -1
      const j = () => this.r(-4, 4)
      // SPREAD: the tubes stand out 35 degrees below the horizontal, as a real braided string does
      if (len === 200) {
        cs.push({ a: a - 4, ang: SPREAD + 14 + j(), layer: 0, big: false, gone: false, dud: false })
        cs.push({ a: a - 4, ang: -SPREAD - 14 + j(), layer: 0, big: false, gone: false, dud: false })
        cs.push({ a: a - 4, ang: 22 * alt, layer: 0, big: false, gone: false, dud: false })
      }
      cs.push({ a, ang: SPREAD + 5 * alt + j(), layer: 1, big: false, gone: false, dud: false })
      cs.push({ a: a + (len === 60 ? 0 : 1), ang: -SPREAD + 5 * alt + j(), layer: 1, big: false, gone: false, dud: false })
      if (len !== 60) cs.push({ a: a + 3, ang: 12 * alt, layer: 2, big: false, gone: false, dud: false })
    }
    cs.push({ a: 4, ang: 0, layer: 1, big: true, gone: false, dud: false })
    this.crackers = cs
    // bottom to top; inside a ring in a random order
    const idx = cs.map((_, i) => i).filter((i) => !cs[i].big)
    const key = idx.map((i) => cs[i].a + this.rnd() * 0.9)
    const ord = idx.map((i, n) => [i, key[n]] as const).sort((p, q) => q[1] - p[1])
    this.order = ord.map((p) => p[0])
    // 1 or 2 duds, never in the last stretch
    const nd = this.rnd() < 0.5 ? 1 : 2
    for (let d = 0; d < nd; d++) {
      const at = Math.floor(this.r(4, this.order.length * 0.7))
      cs[this.order[at]].dud = true
    }
    this.next = 0
    this.phase = 'hang'
    this.phaseT = 0
    this.headA = STR_LEN + TAIL_LEN
    this.bangsThis = 0
    this.firstTouch = -1
  }

  rate() {
    const p = this.next / Math.max(1, this.order.length)
    const top = this.len === 200 ? 30 : 22
    return 9 + (top - 9) * p
  }

  stepString(dt: number) {
    this.phaseT += dt
    if (this.phase === 'tail') {
      this.headA -= 60 * dt
      const first = this.crackers[this.order[0]].a
      if (this.headA <= STR_LEN) {
        this.headA = Math.max(this.headA, first)
        this.phase = 'run'
        this.phaseT = 0
        this.nextBang = 0
      }
    } else if (this.phase === 'run') {
      this.nextBang -= dt
      // the burning point creeps toward the next cracker
      const nx = this.next < this.order.length ? this.crackers[this.order[this.next]].a : 4
      this.headA += (nx - this.headA) * Math.min(1, dt * 14)
      while (this.nextBang <= 0 && this.next < this.order.length) {
        const ci = this.order[this.next++]
        this.fire(ci)
        this.nextBang += (1 / this.rate()) * this.r(0.7, 1.3)
      }
      if (this.next >= this.order.length && this.nextBang <= 0) {
        this.phase = 'quiet'
        this.phaseT = 0
      }
    } else if (this.phase === 'quiet') {
      this.headA += (20 - this.headA) * Math.min(1, dt * 6)
      if (this.phaseT >= 0.3) {
        const bi = this.crackers.findIndex((c) => c.big)
        this.fire(bi)
        this.phase = 'after'
        this.phaseT = 0
        this.strings++
        const nominal = this.len
        this.total = this.totalBefore + nominal
        this.ev.push({ k: 'string', len: this.len, n: this.strings })
        this.haze = 1
        this.hazeT = 0
        // what is left: the bare cord with a few charred stubs on it
        this.headA = SPENT
        this.stubs = []
        for (let i = 0; i < 5; i++) this.stubs.push({ a: 16 + i * 19 + this.r(-4, 4), ang: (i % 2 ? 1 : -1) * this.r(40, 70), len: this.r(5, 10) })
      }
    } else if (this.phase === 'after') {
      // the strips go up while nobody is looking
      if (this.phaseT >= 1.5) {
        if (this.strings >= 1 && this.strips < 1) {
          this.strips = 1
          this.ev.push({ k: 'strip', n: 1 })
        }
        if (this.strings >= 3 && this.strips < 2) {
          this.strips = 2
          this.ev.push({ k: 'strip', n: 2 })
        }
      }
      // a wisp off the spent cord
      if (this.phaseT < 10 && this.rnd() < dt * 3) {
        const [x, y] = this.at(SPENT)
        this.puffs.push({ x: x + this.r(-2, 2), y, r0: 3, r1: 14, t: 0, life: 1.8, vx: this.r(-5, 5), vy: -22, a0: 0.18 })
      }
    }
  }
  totalBefore = 0
  stubs: { a: number; ang: number; len: number }[] = []

  /** the spent string is there until the player asks for the next one */
  canNext() {
    return this.phase === 'after' && this.phaseT >= 0.8 && this.pole.dip < 0
  }
  nextString() {
    if (!this.canNext()) return false
    this.pole.dip = 0
    this.ev.push({ k: 'next' })
    return true
  }

  /** the n-th string of the visit: 60, 100, 200, then 100 and 200 by turns */
  lenFor(n: number): Len {
    if (n === 0) return 60
    if (n === 1) return 100
    if (n === 2) return 200
    return n % 2 ? 100 : 200
  }

  swapString() {
    this.totalBefore = this.total
    this.build(this.lenFor(this.strings))
    this.hang(18)
  }

  fire(ci: number) {
    const c = this.crackers[ci]
    c.gone = true
    const [x0, y0, tx, ty] = this.at(c.a)
    const th = (c.ang * Math.PI) / 180
    const cs = Math.cos(th)
    const sn = Math.sin(th)
    // tube axis: the tangent turned by the cracker's angle
    const axx = tx * cs - ty * sn
    const axy = tx * sn + ty * cs
    const L = c.big ? 44 : 26
    const cx = c.big ? x0 + tx * 24 : x0 + axx * (c.layer === 2 ? 6 : L / 2)
    const cy = c.big ? y0 + ty * 24 : y0 + axy * (c.layer === 2 ? 6 : L / 2)
    if (c.dud) {
      this.things.push({
        kind: 'dud',
        x: cx,
        y: cy,
        vx: axx * 60 + this.r(-30, 30),
        vy: -40,
        ang: Math.atan2(axy, axx),
        va: this.r(-8, 8),
        len: 26,
        char: 0,
        rest: this.r(784, 826),
        resting: false,
        t: 0,
        lit: 1,
        id: this.m.id++,
        head: false,
      })
      this.kickAt(c.a, this.r(-40, 40))
      this.ev.push({ k: 'dudfall' })
      return
    }
    this.bangsThis++
    if (!c.big) this.total++
    this.ev.push({ k: 'bang', x: cx, y: cy, big: c.big, i: this.bangsThis, len: this.len })
    // outward: away from the string's axis
    let ox = cx - x0
    let oy = cy - y0
    const ol = Math.hypot(ox, oy)
    if (ol < 1) {
      ox = c.ang >= 0 ? -ty : ty
      oy = c.ang >= 0 ? tx : -tx
    } else {
      ox /= ol
      oy /= ol
    }
    const out = Math.atan2(oy, ox)
    if (c.big) {
      this.flashes.push({ x: cx, y: cy, t: 0, life: 0.09, r: 70, big: true })
      this.bigFlash = 0.06
      this.stop = 0.06
      this.addShake(10)
      for (let i = 0; i < 60; i++) {
        const a = (i / 60) * Math.PI * 2 + this.r(-0.06, 0.06)
        const r0 = this.r(10, 26)
        this.shred(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0 * 1.2, a, this.r(300, 650), i % 9 === 0 ? 1 : 0, 1.4)
      }
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2
        this.puffs.push({ x: cx, y: cy, r0: 14, r1: 46, t: 0, life: 2.0, vx: Math.cos(a) * 70, vy: Math.sin(a) * 50 - 25, a0: 0.4 })
      }
      this.pole.vy -= 140
      this.pole.vx += this.rnd() < 0.5 ? -70 : 70
      this.pole.dy -= 10
      this.kickAt(c.a + 40, this.r(-1, 1) > 0 ? 400 : -400)
      // the scooters: one, then the other 300 ms later
      if (this.alarms.every((a) => a < 0) && this.alarmDelay.every((a) => a < 0)) {
        const first = this.rnd() < 0.5 ? 0 : 1
        this.alarmDelay[first] = 0.05
        this.alarmDelay[1 - first] = 0.35
        this.hushed = 0
      }
      return
    }
    this.flashes.push({ x: cx, y: cy, t: 0, life: 0.04, r: 26, big: false })
    const n = 6 + Math.floor(this.rnd() * 5)
    for (let i = 0; i < n; i++) {
      const a = out + this.r(-1, 1) * ((150 * Math.PI) / 180)
      this.shred(cx, cy, a, this.r(150, 500), this.rnd() < 0.07 ? 1 : this.rnd() < 0.06 ? 2 : 0)
    }
    this.puffs.push({ x: cx, y: cy, r0: 10, r1: 40, t: 0, life: 1.2, vx: this.r(-10, 10), vy: -30, a0: 0.35 })
    this.kickAt(c.a, (this.rnd() < 0.5 ? -1 : 1) * this.kick * this.r(0.7, 1.15))
    this.addShake(2)
  }

  addShake(px: number) {
    if (this.reduced) return
    if (px >= this.shake.amp * (1 - this.shake.t / this.shake.dur)) {
      this.shake.amp = px
      this.shake.t = 0
      this.shake.dur = px > 4 ? 0.25 : 0.08
    }
  }

  shred(x: number, y: number, a: number, v: number, col: number, size = 1) {
    if (this.shreds.length >= 400) {
      const old = this.shreds.shift()!
      this.bakeGround.push(old)
    }
    const big = this.rnd() < 0.18
    const k = size
    this.shreds.push({
      x,
      y,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v,
      rot: this.r(0, Math.PI * 2),
      vr: this.r(-6, 6),
      phi: this.r(0, Math.PI * 2),
      vphi: this.r(4, 14) * (this.rnd() < 0.5 ? -1 : 1),
      sway: 20,
      ph: this.r(0, 6.28),
      w: k * (big ? this.r(6, 9) : this.r(3.4, 6)),
      h: k * (big ? this.r(3, 4.2) : this.r(2.4, 4.2)),
      shape: Math.floor(this.rnd() * 16),
      col,
      land: this.r(772, 832),
      born: this.now,
    })
  }

  stepParticles(dt: number) {
    const drag = Math.exp(-2.2 * dt)
    const sh = this.shreds
    let w = 0
    for (let i = 0; i < sh.length; i++) {
      const p = sh[i]
      p.vy += 900 * dt
      p.vx *= drag
      p.vy *= drag
      // paper flutters: it falls slower edge-on and sways
      const flat = Math.abs(Math.cos(p.phi))
      if (p.vy > 0) p.vy *= 1 - 1.6 * dt * flat
      p.x += (p.vx + Math.sin(p.ph + this.now * 5) * p.sway) * dt
      p.y += p.vy * dt
      p.rot += p.vr * dt
      p.phi += p.vphi * dt
      if (p.vy > 0 && p.y >= p.land) {
        this.bakeGround.push(p)
        continue
      }
      // over the notice: now and then one sticks
      if (p.vy > 0 && p.col === 0 && this.onNotice(p.x, p.y) && this.rnd() < 0.012) {
        this.bakeWall.push(p)
        continue
      }
      sh[w++] = p
    }
    sh.length = w
    let k = 0
    for (const q of this.puffs) {
      q.t += dt
      q.x += q.vx * dt
      q.y += q.vy * dt
      q.vx *= Math.exp(-1.5 * dt)
      if (q.t < q.life) this.puffs[k++] = q
    }
    this.puffs.length = k
    k = 0
    for (const s of this.sparks) {
      s.t += dt
      s.vy += 500 * dt
      s.x += s.vx * dt
      s.y += s.vy * dt
      if (s.t < s.life) this.sparks[k++] = s
    }
    this.sparks.length = k
    k = 0
    for (const f of this.flashes) {
      f.t += dt
      if (f.t < f.life) this.flashes[k++] = f
    }
    this.flashes.length = k
    // the smoke thread of a match gone out
    if (this.threadSrc) {
      this.threadSrc.t += dt
      if (this.threadSrc.t < 1.1) this.thread.push({ x: this.threadSrc.x, y: this.threadSrc.y, t: 0, ph: this.now })
      else this.threadSrc = null
    }
    k = 0
    for (const p of this.thread) {
      p.t += dt
      p.y -= 40 * dt
      p.x += Math.sin(p.ph * 3 + p.t * 2.2) * 9 * dt
      if (p.t < 1.5) this.thread[k++] = p
    }
    this.thread.length = k
    // falling things
    k = 0
    for (const t of this.things) {
      t.t += dt
      if (!t.resting) {
        t.vy += 900 * dt
        t.x += t.vx * dt
        t.y += t.vy * dt
        t.ang += t.va * dt
        if (t.y >= t.rest && t.vy > 0) {
          if (Math.abs(t.vy) > 160) {
            t.vy *= -0.25
            t.vx *= 0.5
            t.va *= 0.5
          } else {
            t.resting = true
            t.y = t.rest
            t.ang = Math.round(t.ang / Math.PI) * Math.PI + (t.ang % 0.4)
          }
        }
      }
      if (t.kind === 'dud') {
        t.lit = t.taps ? 0 : Math.max(0.15, t.lit - dt * 0.08)
        if (t.resting && !t.taps && this.rnd() < dt * 2.2)
          this.puffs.push({ x: t.x + this.r(-3, 3), y: t.y - 3, r0: 3, r1: 12, t: 0, life: 1.6, vx: this.r(-4, 4), vy: -16, a0: 0.16 })
      }
      // spent matches and halves join the ground after a while
      if (t.kind !== 'dud' && t.resting && t.t > 1.4) {
        this.bakeThing.push(t)
        continue
      }
      if (t.gone) continue
      this.things[k++] = t
    }
    this.things.length = k
  }

  onNotice(x: number, y: number) {
    return x > NOTICE.x + 3 && x < NOTICE.x + NOTICE.w - 3 && y > NOTICE.y + 3 && y < NOTICE.y + NOTICE.h + (this.strips ? 40 : 0)
  }

  stepCourtyard(dt: number) {
    const was = this.alarms.some((a) => a >= 0) || this.alarmDelay.some((a) => a >= 0)
    for (let i = 0; i < 2; i++) {
      if (this.alarmDelay[i] >= 0) {
        this.alarmDelay[i] -= dt
        if (this.alarmDelay[i] < 0) {
          this.alarms[i] = 6
          this.woken++
          this.ev.push({ k: 'alarm', i })
        }
      } else if (this.alarms[i] >= 0) {
        this.alarms[i] -= dt
        if (this.alarms[i] < 0) this.alarms[i] = -1
      }
    }
    if (was && this.alarms.every((a) => a < 0) && this.alarmDelay.every((a) => a < 0)) this.ev.push({ k: 'alarmEnd', hushed: this.hushed })
    if (this.strings >= 2 && !this.windowOn && !this.windowSeen && this.phase === 'after' && this.phaseT > 0.8) {
      this.windowOn = true
      this.windowSeen = true
      this.ev.push({ k: 'window' })
    }
    if (this.windowOn) this.windowT += dt
    if (this.haze > 0) {
      this.hazeT += dt
      // it hangs a while, then clears: gone 6 s after the string
      this.haze = this.hazeT < 2 ? 1 : Math.max(0, 1 - (this.hazeT - 2) / 4)
    }
    // the pole: a spring for the tip, and the dip that brings the next string
    const P = this.pole
    let ty = 0
    if (P.dip >= 0) {
      P.dip += dt
      const u = P.dip / 0.5
      ty = u < 1 ? Math.sin(u * Math.PI) * 22 : 0
      if (P.dip >= 0.25 && this.phase === 'after') this.swapString()
      if (u >= 1) P.dip = -1
    }
    const k = 160
    const c = 16
    P.vx += (-k * P.dx - c * P.vx) * dt
    P.vy += (-k * (P.dy - ty) - c * P.vy) * dt
    P.dx += P.vx * dt
    P.dy += P.vy * dt
    // bangs shake the pole a little through the string
    if (this.shake.t < this.shake.dur) this.shake.t += dt
  }

  // ================= the match =================
  head() {
    // the burning point: the char line along the stick from the head
    const m = this.m
    return { x: m.x, y: m.y }
  }

  /** the flame's base and its tip (design px) */
  flame() {
    const m = this.m
    const c = Math.min(m.t * 5, 45)
    const bx = m.x + Math.cos(m.ang) * c * 0.15
    const by = m.y + Math.sin(m.ang) * c * 0.15
    const flare = m.st === 'flare' ? 2.2 - 1.2 * Math.min(1, m.stT / 0.25) : 1
    // 14 x 30 in the spec, drawn 1.25 x so it reads on a phone
    const hgt = 30 * FLAME_VIS * (0.4 + 0.6 * m.s) * flare
    const tx = bx + Math.sin(m.lean) * hgt
    const ty = by - Math.cos(m.lean) * hgt
    return { bx, by, tx, ty, hgt, flare }
  }

  lit() {
    const st = this.m.st
    return st === 'flare' || st === 'carry'
  }

  /** a finger or the mouse goes down (design px; t: its timestamp in the clock's seconds) */
  down(x: number, y: number, mouse: boolean, t = this.tnow()) {
    const m = this.m
    m.down = true
    m.mouse = mouse
    m.fx = x
    m.fy = y
    this.demoT = 0
    const pad = 26
    const onBox = x > BOX.x0 - pad && x < BOX.x1 + pad && y > BOX.y0 - pad - 20 && y < BOX.y1 + pad
    if (m.st === 'box' && onBox) {
      m.st = 'strike'
      m.stroke = [{ t, x }]
      m.sx0 = m.sx1 = m.x
      m.dir = 0
      m.dist = 0
      if (this.firstTouch < 0) this.firstTouch = this.now
      return
    }
    // a lit match on a phone follows the finger from wherever it lands, so a tap is a carry, not a tap
    if (!this.lit() || mouse) {
      const hit = this.tap(x, y)
      // a bare finger on the hanging string or its fuse: it does not light that way
      if (!hit && !this.lit() && this.phase === 'hang' && this.onString(x, y)) this.ev.push({ k: 'finger' })
    }
    if (m.st === 'carry') m.trail = [{ t, x: m.x, y: m.y }]
  }

  /** within a fingertip (30 px) of the string or the fuse hanging under it */
  onString(x: number, y: number) {
    for (let i = 0; i < N_ALL; i++) if (Math.hypot(x - this.px[i], y - this.py[i]) < 30) return true
    return false
  }

  /** the head's speed over the last 50 ms of pointer samples (px/s), 0 once the pointer has been still */
  trailSpeed(now: number): [number, number, number] {
    const tr = this.m.trail
    if (tr.length < 2) return [0, 0, 0]
    const last = tr[tr.length - 1]
    if (now - last.t > 0.06) return [0, 0, 0]
    let j = tr.length - 2
    while (j > 0 && last.t - tr[j].t < 0.05) j--
    const a = tr[j]
    const dt = last.t - a.t
    if (dt < 0.008) return [0, 0, 0]
    const vx = (last.x - a.x) / dt
    const vy = (last.y - a.y) / dt
    return [Math.hypot(vx, vy), vx, vy]
  }

  move(x: number, y: number, mouse: boolean, t = this.tnow()) {
    this.moveAt(x, y, mouse, t)
  }

  private moveAt(x: number, y: number, mouse: boolean, t: number) {
    const m = this.m
    m.mouse = mouse
    const dx = x - m.fx
    const dy = y - m.fy
    m.fx = x
    m.fy = y
    if (m.st === 'strike') {
      if (!m.down) return
      if (Math.abs(dx) > 1.5) {
        const d = Math.sign(dx)
        if (m.dir && d !== m.dir) {
          this.endStroke()
          m.stroke = [{ t, x: x - dx }]
          m.sx0 = m.sx1 = m.x
        }
        m.dir = d
      }
      m.dist += Math.abs(dx)
      m.x = Math.max(STRIP.x0 + 6, Math.min(STRIP.x1 - 4, m.x + dx))
      m.sx0 = Math.min(m.sx0, m.x)
      m.sx1 = Math.max(m.sx1, m.x)
      m.stroke.push({ t, x })
      // lit: some window ending now covers 60 px or more at 600 px/s or faster
      for (const s of m.stroke) {
        const d = Math.abs(x - s.x)
        const tt = t - s.t
        if (d >= 60 && tt <= d / 600 + 1e-6) {
          this.light()
          return
        }
      }
      return
    }
    if (m.st === 'carry') {
      const px = m.x
      const py = m.y
      if (mouse) {
        m.x = x
        m.y = y
      } else if (m.down) {
        m.x += dx
        m.y += dy
      }
      m.x = Math.max(-60, Math.min(W0 + 60, m.x))
      m.y = Math.max(20, Math.min(H0 - 20, m.y))
      // the flame pays by distance: every px travelled faster than 450 px/s (timed by the pointer, not the frame)
      m.trail.push({ t, x: m.x, y: m.y })
      while (m.trail.length > 2 && t - m.trail[0].t > 0.15) m.trail.shift()
      const [sp] = this.trailSpeed(t)
      if (sp > 450) m.s -= Math.hypot(m.x - px, m.y - py) / 120
    }
  }

  up() {
    const m = this.m
    m.down = false
    if (m.st === 'strike') {
      this.endStroke()
      if (m.st === 'strike') {
        m.st = 'box'
        // dragged from the box up to the string without striking: the finger arrives with nothing lit
        if (this.phase === 'hang' && this.onString(m.fx, m.fy)) this.ev.push({ k: 'finger' })
      }
    }
  }

  endStroke() {
    const m = this.m
    const span = m.sx1 - m.sx0
    if (span >= 14 || m.dist >= 30) {
      this.scuffs.push({ x0: m.sx0 - 3, x1: m.sx1 + 3, a: 0.5 })
      if (this.scuffs.length > 14) this.scuffs.shift()
      for (let i = 0; i < 3 + Math.floor(this.rnd() * 2); i++)
        this.sparks.push({ x: m.x + this.r(-2, 2), y: m.y - 2, vx: this.r(-90, 90), vy: this.r(-160, -40), t: 0, life: this.r(0.08, 0.16) })
      this.ev.push({ k: 'scratch' })
      m.slow++
      if (m.slow >= 3) this.snap()
    }
    m.dist = 0
    m.stroke = []
  }

  light() {
    const m = this.m
    m.st = 'flare'
    this.everLit = true
    m.stT = 0
    m.t = 0
    m.s = 1
    m.slow = 0
    m.vx = m.vy = 0
    m.lean = 0
    m.hold = 0
    m.lx = m.x
    m.ly = m.y
    for (let i = 0; i < 7; i++)
      this.sparks.push({ x: m.x, y: m.y - 3, vx: this.r(-160, 120), vy: this.r(-220, -40), t: 0, life: this.r(0.1, 0.22) })
    this.ev.push({ k: 'strike' })
  }

  snap() {
    const m = this.m
    const cx = m.x + Math.cos(m.ang) * MATCH_LEN * 0.5
    const cy = m.y + Math.sin(m.ang) * MATCH_LEN * 0.5
    for (let h = 0; h < 2; h++) {
      this.things.push({
        kind: 'half',
        x: h ? (cx + m.x) / 2 : cx + Math.cos(m.ang) * MATCH_LEN * 0.25,
        y: h ? (cy + m.y) / 2 : cy + Math.sin(m.ang) * MATCH_LEN * 0.25,
        vx: this.r(-60, 60),
        vy: this.r(-160, -90),
        ang: m.ang + this.r(-0.3, 0.3),
        va: this.r(-10, 10),
        len: MATCH_LEN / 2,
        char: 0,
        rest: this.r(792, 830),
        resting: false,
        t: 0,
        lit: 0,
        id: m.id++,
        head: !!h,
      })
    }
    m.slow = 0
    this.ev.push({ k: 'snap' })
    this.ev.push({ k: 'out', why: 'snap' })
    this.gone()
  }

  gone() {
    const m = this.m
    m.st = 'gone'
    m.stT = 0
  }

  dropMatch(smoke: boolean) {
    const m = this.m
    this.things.push({
      kind: 'match',
      x: m.x,
      y: m.y,
      vx: m.vx * 0.3,
      vy: Math.min(0, m.vy * 0.3),
      ang: m.ang,
      va: this.r(-5, 5),
      len: MATCH_LEN,
      char: Math.min(m.t * 5, 45),
      rest: this.r(790, 830),
      resting: false,
      t: 0,
      lit: smoke ? 1 : 0,
      id: m.id++,
      head: true,
    })
    if (smoke) {
      const f = this.flame()
      this.threadSrc = { x: f.bx, y: f.by, t: 0 }
    }
    this.gone()
  }

  stepMatch(dt: number) {
    const m = this.m
    m.stT += dt
    if (m.st === 'gone') {
      // a new match slides out of the box (300 ms)
      m.st = 'slide'
      m.stT = 0
      m.x = REST.x + 46
      m.y = REST.y
      m.ang = REST.ang
      m.t = 0
      m.s = 1
      m.lean = 0
      m.hold = 0
      m.near = 0
    }
    if (m.st === 'slide') {
      const u = Math.min(1, m.stT / 0.3)
      const e = 1 - (1 - u) * (1 - u)
      m.x = REST.x + 46 * (1 - e)
      if (u >= 1) m.st = 'box'
      return
    }
    if (m.st === 'box') {
      if (this.demo && !this.everLit && !m.down && this.phase === 'hang') {
        this.demoT += dt
        const u = (this.demoT - DEMO_EVERY) / DEMO_S
        if (u >= 1) {
          // the end of the stroke: a few sparks off the strip (silent, no scuff: nobody touched it), and back it goes
          this.demoT = 0
          m.x = REST.x + DEMO_PX
          for (let i = 0; i < 7; i++)
            this.sparks.push({ x: m.x + this.r(-2, 2), y: m.y - 2, vx: this.r(-40, 170), vy: this.r(-200, -40), t: 0, life: this.r(0.14, 0.3) })
          return
        }
        if (u >= 0) {
          m.x = REST.x + DEMO_PX * u * u * (3 - 2 * u)
          return
        }
      }
      m.x += (REST.x - m.x) * Math.min(1, dt * 10)
      return
    }
    if (!this.lit()) return
    m.t += dt
    if (m.st === 'flare') {
      if (m.stT >= 0.25) {
        m.st = 'carry'
        m.stT = 0
        m.lx = m.x
        m.ly = m.y
        m.trail = []
      }
      return
    }
    // carry: the hold angle eases in, the speed sets the lean and the strength
    m.hold = Math.min(1, m.hold + dt / 0.22)
    const e = m.hold * m.hold * (3 - 2 * m.hold)
    m.ang = REST.ang + (HOLD_ANG - REST.ang) * e
    m.lx = m.x
    m.ly = m.y
    // speed from the pointer's own timestamps (a dropped frame does not look like a dash)
    const [sp, vx, vy] = this.trailSpeed(this.tnow())
    const kk = 1 - Math.exp(-dt / 0.08)
    m.vx += (vx - m.vx) * kk
    m.vy += (vy - m.vy) * kk
    const ss = Math.hypot(m.vx, m.vy)
    const target = ss > 1 ? -Math.min((70 * Math.PI) / 180, (ss / 900) * ((70 * Math.PI) / 180)) * (m.vx / ss) : 0
    m.lean += (target - m.lean) * kk
    if (sp <= 450) m.s = Math.min(1, m.s + 1.5 * dt)
    if (m.s <= 0) {
      m.s = 0
      this.ev.push({ k: 'out', why: 'fast' })
      this.dropMatch(true)
      return
    }
    if (m.t >= BURN_T) {
      this.ev.push({ k: 'out', why: 'burnt' })
      this.dropMatch(true)
      return
    }
    // the fuse: hold the tip within 18 px of the tail's end for 250 ms
    if (this.phase === 'hang') {
      const f = this.flame()
      const ex = this.px[N_ALL - 1]
      const ey = this.py[N_ALL - 1]
      const d = Math.min(Math.hypot(f.tx - ex, f.ty - ey), Math.hypot((f.tx + f.bx) / 2 - ex, (f.ty + f.by) / 2 - ey))
      if (d <= 18) {
        m.near += dt
        if (m.near >= 0.25) {
          this.phase = 'tail'
          this.phaseT = 0
          this.ev.push({ k: 'fuse' })
          this.dropMatch(false)
        }
      } else m.near = Math.max(0, m.near - dt)
    }
  }

  // ================= one step =================
  step(dt: number) {
    this.now += dt
    if (this.shake.t < this.shake.dur) this.shake.t += dt
    if (this.bigFlash > 0) this.bigFlash -= dt
    if (this.stop > 0) {
      // hit-stop: the string and the hand freeze; the paper is already flying
      this.stop -= dt
      this.stepParticles(dt)
      return
    }
    this.stepMatch(dt)
    this.stepString(dt)
    this.stepChain(dt)
    this.stepParticles(dt)
    this.stepCourtyard(dt)
    // fuse sparks at the burning point
    if (this.phase === 'tail' || this.phase === 'run' || this.phase === 'quiet') {
      const [hx, hy] = this.at(this.headA)
      const want = 8 + Math.floor(this.rnd() * 5)
      let live = 0
      for (const s of this.sparks) if (s.life <= 0.2) live++
      for (let i = live; i < want; i++) {
        const a = this.r(0, Math.PI * 2)
        const v = this.r(40, 170)
        this.sparks.push({ x: hx, y: hy, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, t: this.r(0, 0.1), life: 0.2 })
      }
    }
    if (this.m.st === 'flare' || this.m.st === 'carry') {
      if (this.rnd() < dt * 3) {
        const f = this.flame()
        this.sparks.push({ x: f.bx, y: f.by - 4, vx: this.r(-20, 20), vy: this.r(-80, -30), t: 0, life: 0.25 })
      }
    }
  }

  shakeXY(): [number, number] {
    const sh = this.shake
    if (sh.t >= sh.dur || sh.amp <= 0) return [0, 0]
    const k = sh.amp * (1 - sh.t / sh.dur)
    const a = this.now * 97
    return [Math.sin(a * 1.3) * k, Math.cos(a * 1.7) * k]
  }
}
