// Light the Fuse: the loop, the pointer, and the scripted ?shot= states (dev only). The sim is stepped at a
// fixed 1/60 s both in play and in the shots, so a shot is the same physics a player sees.
import { Renderer } from './draw'
import { H0, N_ALL, Sim, W0, type Ev } from './sim'
import { locale, t } from './i18n'

export interface GameHooks {
  onFirst(): void
  onCount(n: number): void
  onEv?(e: Ev): void
}

const DEV = import.meta.env.DEV
const Q = new URLSearchParams(location.search)
const SEED = Number(Q.get('seed')) || 7
const DT = 1 / 60
const REDUCED = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

export function startGame(cv: HTMLCanvasElement, hooks: GameHooks) {
  const sim = new Sim(SEED)
  sim.reduced = REDUCED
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
  const dprCap = DEV && Q.get('dpr') ? Number(Q.get('dpr')) : 2
  const resize = () => r.resize(innerWidth, innerHeight, Math.min(devicePixelRatio || 1, dprCap))
  resize()
  let shown = -1
  const drain = () => {
    for (const e of sim.ev) hooks.onEv?.(e)
    sim.ev.length = 0
    if (sim.total !== shown) {
      shown = sim.total
      hooks.onCount(shown)
    }
  }

  // ---------- pointer ----------
  let first = false
  let pid = -1
  const toDesign = (e: PointerEvent): [number, number] => [(e.clientX - r.ox) / r.s, (e.clientY - r.oy) / r.s]
  const onDown = (e: PointerEvent) => {
    if (pid !== -1 && e.pointerType !== 'mouse') return
    pid = e.pointerId
    if (!first) {
      first = true
      hooks.onFirst()
    }
    const [x, y] = toDesign(e)
    sim.down(x, y, e.pointerType === 'mouse')
  }
  const onMove = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse' && e.pointerId !== pid) return
    const [x, y] = toDesign(e)
    sim.move(x, y, e.pointerType === 'mouse')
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
    last = now
    while (acc >= DT) {
      sim.step(DT)
      acc -= DT
    }
    drain()
    r.frame(sim, REDUCED)
    cv.style.cursor = sim.m.mouse && sim.lit() ? 'none' : ''
  }

  // ---------- ?shot= states (dev harness): scripted, stepped, frozen ----------
  const shot = DEV ? Q.get('shot') : null
  if (shot) {
    frozen = true
    runShot(shot)
    drain()
    r.frame(sim, REDUCED)
  } else {
    sim.step(DT)
    raf = requestAnimationFrame(frame)
  }
  if (DEV) (window as unknown as { __boom: unknown }).__boom = { sim, ready: true }

  cv.addEventListener('pointerdown', onDown)
  addEventListener('pointermove', onMove)
  addEventListener('pointerup', onUp)
  addEventListener('pointercancel', onUp)
  addEventListener('resize', () => {
    resize()
    if (frozen) r.frame(sim, REDUCED)
  })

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
    const untilSwap = () => run(4, () => sim.phase === 'hang')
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
          untilSwap()
        }
        run(Number(Q.get('t')) || 1.3)
        // on a lamp-on beat of the blink
        run(1, () => r.blink(sim))
        break
      }
    }
  }

  return () => {
    cancelAnimationFrame(raf)
    cv.removeEventListener('pointerdown', onDown)
    removeEventListener('pointermove', onMove)
    removeEventListener('pointerup', onUp)
    removeEventListener('pointercancel', onUp)
  }
}

const BOXX = 350
export const DESIGN = { W0, H0 }
