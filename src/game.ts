// Light the Fuse: the loop, the pointer, sound, haptics, the lines, GA, the share peak, the portal objects,
// and the scripted ?shot= states (dev only). The sim is stepped at a fixed 1/60 s both in play and in the
// shots, so a shot is the same physics a player sees.
import { Renderer } from './draw'
import { H0, N_ALL, Sim, W0, type Ev } from './sim'
import { locale, t } from './i18n'
import * as snd from './sound'
import { act, track } from './analytics'
import { offer } from './share'

export interface GameHooks {
  onFirst(): void
  onCount(n: number): void
  /** a line (toast) by key */
  onLine(key: string): void
  /** the spent string can be swapped for a new one (the 「再挂一串」 button) */
  onCanNext(on: boolean): void
  onPeak(n: number, data: Record<string, number>, snap: HTMLCanvasElement | null): void
  onData(fn: () => Record<string, number>, snap: () => HTMLCanvasElement | null): void
}
export interface GameApi {
  next(): void
  dispose(): void
}

const DEV = import.meta.env.DEV
const Q = new URLSearchParams(location.search)
const SEED = Number(Q.get('seed')) || 7
const DT = 1 / 60
const REDUCED = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
const KEY = 'boom.n'

function saved(): number {
  try {
    return Math.max(0, Math.floor(Number(localStorage.getItem(KEY)) || 0))
  } catch {
    return 0
  }
}

export function startGame(cv: HTMLCanvasElement, hooks: GameHooks): GameApi {
  const shot = DEV ? Q.get('shot') : null
  const sim = new Sim(SEED)
  sim.reduced = REDUCED
  if (!shot) {
    sim.clock = () => performance.now() / 1000
    sim.total = sim.totalBefore = saved()
    // until a match has been lit, the one on the box shows the stroke by itself (not in stills, not with reduced motion)
    sim.demo = !REDUCED
  }
  if (DEV && Q.get('kick')) sim.kick = Number(Q.get('kick'))
  const zh = locale === 'zh-CN'
  const r = new Renderer(cv, {
    lines: t('boom_notice').split('\n'),
    by: t('boom_notice_by'),
    zh: zh || locale === 'ja',
    strip1: t('boom_strip1'),
    strip2: t('boom_strip2'),
    ad: zh ? '专业开锁 疏通管道' : locale === 'ja' ? '鍵開け・水道修理' : 'LOCKSMITH · DRAINS',
  })
  // dev: the governor's level, forced (in play it is set from the frame times)
  if (DEV && Q.get('lod')) r.lod = Number(Q.get('lod'))
  const dprCap = DEV && Q.get('dpr') ? Number(Q.get('dpr')) : 2
  const resize = () => r.resize(innerWidth, innerHeight, Math.min(devicePixelRatio || 1, dprCap))
  resize()

  // ---------- what the events do ----------
  const said = new Set<string>()
  const once = (key: string) => {
    if (said.has(key)) return
    said.add(key)
    hooks.onLine(key)
  }
  const css = (x: number, y: number) => [x * r.s + r.ox, y * r.s + r.oy] as const
  const snapshot = () => {
    const c = document.createElement('canvas')
    c.width = cv.width
    c.height = cv.height
    c.getContext('2d')!.drawImage(cv, 0, 0)
    return c
  }
  let duds = 0
  let peakDue = false
  const alarmStop: ((() => void) | null)[] = [null, null]
  const data = () => ({ n: sim.total, e: sim.woken, d: duds })
  hooks.onData(data, () => snapshot())
  const onEv = (e: Ev) => {
    switch (e.k) {
      case 'strike':
        snd.strike()
        act('strike')
        break
      case 'scratch':
        snd.scratch()
        break
      case 'finger':
        snd.tick()
        once('boom_finger')
        break
      case 'snap':
        snd.snap()
        break
      case 'out':
        if (e.why !== 'snap') snd.out()
        track('match_out', { why: e.why })
        if (e.why === 'fast') once('boom_fast')
        if (e.why === 'burnt') once('boom_burnt')
        break
      case 'fuse':
        act('fuse')
        break
      case 'bang':
        snd.bang(e.big)
        if (e.big) peakDue = true
        break
      case 'string': {
        act('string')
        try {
          localStorage.setItem(KEY, String(sim.total))
        } catch {
          /* private mode */
        }
        const s = sim.firstTouch >= 0 ? Math.round(sim.now - sim.firstTouch) : 0
        track('string_done', { len: e.len, n: e.n, s })
        break
      }
      case 'alarm':
        alarmStop[e.i]?.()
        alarmStop[e.i] = snd.alarm(6)
        once('boom_alarm')
        break
      case 'hush':
        alarmStop[e.i]?.()
        alarmStop[e.i] = null
        snd.chirp()
        act('hush')
        break
      case 'alarmEnd':
        track('alarm', { hushed: e.hushed })
        break
      case 'dudfall':
        duds++
        break
      case 'dudbang':
        snd.bang()
        snd.dud()
        act('dud')
        track('dud', { bang: 1 })
        hooks.onLine('boom_dud_bang')
        break
      case 'dudreal': {
        snd.dud()
        act('dud')
        track('dud', { bang: 0 })
        hooks.onLine('boom_dud_real')
        const [x, y] = [e.x, e.y]
        offer('boom', 'dud', () => css(x, y - 10))
        break
      }
      case 'roll': {
        snd.tick()
        const th = sim.things.find((x) => x.id === e.id)
        if (th) {
          const p = th
          offer('boom', 'dud', () => (sim.things.includes(p) ? css(p.x, p.y - 10) : null))
        }
        break
      }
      case 'wintap':
        snd.tick()
        offer('boom', 'window', () => css(55, 140))
        break
      case 'next':
        snd.creak()
        break
    }
  }
  let shown = -1
  let canNext = false
  const drain = () => {
    for (const e of sim.ev) onEv(e)
    sim.ev.length = 0
    if (sim.total !== shown) {
      shown = sim.total
      hooks.onCount(shown)
    }
    const cn = sim.canNext()
    if (cn !== canNext) {
      canNext = cn
      hooks.onCanNext(cn)
    }
    snd.hiss(sim.phase === 'tail' || sim.phase === 'run' || sim.phase === 'quiet')
  }

  // ---------- pointer ----------
  let first = false
  let pid = -1
  const toDesign = (e: PointerEvent): [number, number] => [(e.clientX - r.ox) / r.s, (e.clientY - r.oy) / r.s]
  const stamp = (e: PointerEvent) => (e.timeStamp > 0 ? e.timeStamp : performance.now()) / 1000
  const onDown = (e: PointerEvent) => {
    if (pid !== -1 && e.pointerType !== 'mouse') return
    pid = e.pointerId
    snd.unlock()
    if (!first) {
      first = true
      hooks.onFirst()
    }
    const [x, y] = toDesign(e)
    sim.down(x, y, e.pointerType === 'mouse', stamp(e))
  }
  // A finger that lands on the yard but within a fingertip of the Share or More pill is handed to the pill by the
  // browser (Chrome's touch adjustment), and the striker strip is right above them on a phone: a strike that starts
  // on the match head never reached the canvas. If the touch's own point is outside the control it was given to and
  // the canvas is what lies under it, it is ours; the click that would follow a short one is dropped.
  let adoptedAt = -1e9
  const onDownElsewhere = (e: PointerEvent) => {
    if (e.pointerType !== 'touch' || e.target === cv || !(e.target instanceof Element)) return
    // a new touch on a control: whatever was adopted before is over (a dragged one never got its click)
    adoptedAt = -1e9
    const b = e.target.getBoundingClientRect()
    if (e.clientX >= b.left && e.clientX <= b.right && e.clientY >= b.top && e.clientY <= b.bottom) return
    if (document.elementFromPoint(e.clientX, e.clientY) !== cv) return
    adoptedAt = performance.now()
    onDown(e)
  }
  const onClickElsewhere = (e: MouseEvent) => {
    if (performance.now() - adoptedAt > 800 || e.target === cv) return
    adoptedAt = -1e9
    e.preventDefault()
    e.stopPropagation()
  }
  const onMove = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse' && e.pointerId !== pid) return
    const evs = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : []
    for (const c of evs.length ? evs : [e]) {
      const [x, y] = toDesign(c)
      sim.move(x, y, e.pointerType === 'mouse', stamp(c))
    }
  }
  const onUp = (e: PointerEvent) => {
    if (e.pointerId !== pid) return
    pid = -1
    sim.up()
  }

  // ---------- the loop ----------
  let raf = 0
  let last = performance.now()
  let acc = 0
  let frozen = false
  const frame = (now: number) => {
    raf = requestAnimationFrame(frame)
    acc += Math.min(0.1, (now - last) / 1000)
    if (!document.hidden) r.govern(now - last)
    last = now
    while (acc >= DT) {
      sim.step(DT)
      acc -= DT
    }
    drain()
    r.frame(sim, REDUCED)
    // the share peak: the frame of the big bang
    if (peakDue) {
      peakDue = false
      hooks.onPeak(sim.strings, data(), snapshot())
    }
    cv.style.cursor = sim.m.mouse && sim.lit() ? 'none' : ''
  }

  // ---------- ?shot= states (dev harness): scripted, stepped, frozen ----------
  if (shot) {
    frozen = true
    runShot(shot)
    sim.ev.length = 0
    drain()
    r.frame(sim, REDUCED)
  } else {
    sim.step(DT)
    raf = requestAnimationFrame(frame)
  }
  if (DEV) (window as unknown as { __boom: unknown }).__boom = { sim, ready: true }

  cv.addEventListener('pointerdown', onDown)
  addEventListener('pointerdown', onDownElsewhere, true)
  addEventListener('click', onClickElsewhere, true)
  addEventListener('pointermove', onMove)
  addEventListener('pointerup', onUp)
  addEventListener('pointercancel', onUp)
  const onResize = () => {
    resize()
    if (frozen) r.frame(sim, REDUCED)
  }
  addEventListener('resize', onResize)
  // the alarms stop when the page goes away
  const onHide = () => {
    if (document.visibilityState === 'hidden') alarmStop.forEach((s) => s?.())
  }
  document.addEventListener('visibilitychange', onHide)

  function runShot(name: string) {
    const run = (sec: number, each?: () => boolean | void) => {
      const n = Math.round(sec * 60)
      for (let i = 0; i < n; i++) {
        sim.step(DT)
        if (each && each()) return true
      }
      return false
    }
    const strike = () => {
      sim.down(BOXX, 779, false)
      for (let i = 1; i <= 8 && !sim.lit(); i++) {
        sim.move(BOXX - 14 * i, 779, false)
        sim.step(DT)
      }
      sim.up()
      run(0.3)
    }
    // relative drag of the match head to (x, y) at v px/s
    const drag = (x: number, y: number, v: number) => {
      let fx = 200
      let fy = 760
      sim.down(fx, fy, false)
      for (let i = 0; i < 600; i++) {
        const dx = x - sim.m.x
        const dy = y - sim.m.y
        const d = Math.hypot(dx, dy)
        if (d < 0.5 || !sim.lit()) break
        const st = Math.min(d, v * DT)
        fx += (dx / d) * st
        fy += (dy / d) * st
        sim.move(fx, fy, false)
        sim.step(DT)
      }
      sim.up()
    }
    const lightFuse = () => {
      strike()
      const tx = () => sim.px[N_ALL - 1]
      const ty = () => sim.py[N_ALL - 1] + 24
      drag(tx(), ty(), 300)
      log.push(`drag ${sim.m.st} s=${sim.m.s.toFixed(2)} phase=${sim.phase}`)
      let fx = 200
      let fy = 760
      sim.down(fx, fy, false)
      run(3, () => {
        if (!sim.lit()) return true
        // follow the tail, never faster than a calm hand (6 px a frame)
        const dx = tx() - sim.m.x
        const dy = ty() - sim.m.y
        const d = Math.hypot(dx, dy)
        const st = Math.min(d * 0.3, 6)
        if (d > 0.01) {
          fx += (dx / d) * st
          fy += (dy / d) * st
        }
        sim.move(fx, fy, false)
      })
      sim.up()
      log.push(`hold ${sim.m.st} phase=${sim.phase} strings=${sim.strings}`)
    }
    const log: string[] = []
    ;(window as unknown as { __boomLog: string[] }).__boomLog = log
    const untilEv = (pred: (e: Ev) => boolean, max = 30) => {
      run(max, () => {
        const hit = sim.ev.some(pred)
        sim.ev.length = 0
        return hit
      })
    }
    // the player asks for the next string once the spent one has hung a moment
    const untilSwap = () => {
      run(1.6)
      sim.nextString()
      run(4, () => sim.phase === 'hang')
    }
    switch (name) {
      case 'idle':
        run(2.5)
        break
      case 'swing':
        sim.hang(18)
        run(Number(Q.get('t')) || 1)
        break
      case 'carry': {
        strike()
        drag(318, 596, 220)
        run(Math.max(0, 3 - sim.m.t))
        // now left at 500 px/s
        let fx = 200
        sim.down(fx, 700, false)
        for (let i = 0; i < 8; i++) {
          fx -= 500 * DT
          sim.move(fx, 700, false)
          sim.step(DT)
        }
        break
      }
      case 'chain':
        lightFuse()
        untilEv((e) => e.k === 'bang' && e.i === (Number(Q.get('n')) || 30))
        break
      case 'big':
        lightFuse()
        untilEv((e) => e.k === 'bang' && e.big)
        run((Number(Q.get('f')) || 1) / 60)
        break
      case 'perf': {
        // the sim's cost per step through the 200 string (the third), and the draw at its peak
        for (let n = 0; n < 2; n++) {
          for (let k = 0; k < 4 && sim.phase === 'hang'; k++) lightFuse()
          untilEv((e) => e.k === 'bang' && e.big)
          untilSwap()
          run(5)
        }
        for (let k = 0; k < 4 && sim.phase === 'hang'; k++) lightFuse()
        const steps: number[] = []
        const draws: number[] = []
        // the frame plus its rasterisation: a 1 px read makes the canvas play its recorded ops now
        const rasters: number[] = []
        let things = 0
        let puffs = 0
        r.prof = {}
        r.profFlush = Q.get('flush') === '1'
        for (let i = 0; i < 60 * 20 && sim.phase !== 'after'; i++) {
          const t0 = performance.now()
          sim.step(DT)
          steps.push(performance.now() - t0)
          if (sim.phase === 'run' && sim.next > sim.order.length * 0.7) {
            const t1 = performance.now()
            r.frame(sim, REDUCED)
            draws.push(performance.now() - t1)
            r.g.getImageData(0, 0, 1, 1)
            rasters.push(performance.now() - t1)
            things = Math.max(things, sim.things.length)
            puffs = Math.max(puffs, sim.puffs.length)
          }
        }
        const run1 = steps.slice(-90)
        const stat = (a: number[]) => ({ n: a.length, mean: a.reduce((s, x) => s + x, 0) / Math.max(1, a.length), p95: [...a].sort((p, q) => p - q)[Math.floor(a.length * 0.95)] ?? 0, max: Math.max(0, ...a) })
        ;(window as unknown as { __boomPerf: unknown }).__boomPerf = { len: sim.len, simLastSecond: stat(run1), simAll: stat(steps), draw: stat(draws), raster: stat(rasters), things, puffs, shreds: sim.shreds.length, prof: r.prof }
        r.prof = null
        break
      }
      case 'og':
        // the link preview: mid-string, the wall lit at a bang
        lightFuse()
        untilEv((e) => e.k === 'bang' && e.i === 24)
        break
      case 'fuse':
        lightFuse()
        run(Number(Q.get('t')) || 0.5)
        break
      case 'after': {
        for (let n = 0; n < 3; n++) {
          // let the new string settle from its swing first
          if (n) run(5)
          for (let k = 0; k < 4 && sim.phase === 'hang'; k++) lightFuse()
          untilEv((e) => e.k === 'bang' && e.big)
          // the third one stays spent: nobody has asked for the next
          if (n < 2) untilSwap()
        }
        run(Number(Q.get('t')) || 1.9)
        // on a lamp-on beat of the blink
        run(1, () => r.blink(sim))
        break
      }
    }
  }

  return {
    next() {
      sim.nextString()
    },
    dispose() {
      cancelAnimationFrame(raf)
      alarmStop.forEach((s) => s?.())
      cv.removeEventListener('pointerdown', onDown)
      removeEventListener('pointerdown', onDownElsewhere, true)
      removeEventListener('click', onClickElsewhere, true)
      removeEventListener('pointermove', onMove)
      removeEventListener('pointerup', onUp)
      removeEventListener('pointercancel', onUp)
      removeEventListener('resize', onResize)
      document.removeEventListener('visibilitychange', onHide)
    },
  }
}

const BOXX = 350
export const DESIGN = { W0, H0 }
