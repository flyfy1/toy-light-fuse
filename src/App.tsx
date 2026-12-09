import { useEffect, useRef, useState } from 'react'
import { MoreMenu, pillClass } from './components/MoreMenu'
import { Hint } from './components/Hint'
import { Tag } from './components/Tag'
import { applyMeta, t, tx } from './i18n'
import { startAnalytics, track } from './analytics'
import { arrive, landing, live, peakEvery, trackLanding } from './share'
import { startGame, type GameApi } from './game'

const Q = new URLSearchParams(location.search)
const SHOT = import.meta.env.DEV && (Q.has('shot') || Q.has('bare'))
const OG = SHOT && Q.get('shot') === 'og'

type Line = { text: string; id: number }

export default function App() {
  const ref = useRef<HTMLCanvasElement>(null)
  const api = useRef<GameApi | null>(null)
  const [touched, setTouched] = useState(false)
  // the hint sits on the wall just above the pavement: its default place (80 px from the bottom) is on top of the
  // matchbox, the one thing it is telling you to use
  const [hintTop, setHintTop] = useState(() => Math.round(window.innerHeight * 0.745))
  useEffect(() => {
    const on = () => setHintTop(Math.round(window.innerHeight * 0.745))
    window.addEventListener('resize', on)
    return () => window.removeEventListener('resize', on)
  }, [])
  const [count, setCount] = useState<{ n: number; bump: number }>({ n: 0, bump: 0 })
  const [line, setLine] = useState<Line | null>(null)
  const [canNext, setCanNext] = useState(false)
  const lineTimer = useRef<number | undefined>(undefined)

  useEffect(() => {
    applyMeta('boom')
    startAnalytics('boom')
    trackLanding()
    // a portal visit (snip's red scraps on the floor): a tag where the line toast sits, before anything is lit
    arrive('boom', ['top-16', 'bg-[#FFF6E6] text-[#7E150F] font-medium'])
    const g = startGame(ref.current!, {
      onFirst() {
        setTouched(true)
        track('play_start')
      },
      onCount(n) {
        setCount((c) => ({ n, bump: c.bump + 1 }))
      },
      onLine(key) {
        setLine({ text: tx(key), id: performance.now() })
        window.clearTimeout(lineTimer.current)
        lineTimer.current = window.setTimeout(() => setLine(null), 3000)
      },
      onCanNext(on) {
        setCanNext(on)
      },
      onPeak(n, data, snap) {
        peakEvery('boom', n, { snap, data })
      },
      onData(fn, snap) {
        live.data = fn
        live.snap = snap
      },
    })
    api.current = g
    return () => g.dispose()
  }, [])

  const tag = landing.recipient ? t('boom_tag') : ''

  return (
    <>
      <canvas ref={ref} className="fixed inset-0" />
      {OG && (
        <div className="pointer-events-none fixed inset-y-0 right-0 flex w-[42%] flex-col justify-center gap-3 bg-gradient-to-l from-[#141926] via-[#141926]/85 to-transparent pl-16 pr-10 text-white">
          <div className="text-[64px] font-black leading-none">{t('name_boom')}</div>
          <div className="text-[26px] font-semibold text-[#F2C46A]">Light the Fuse · 禁放小区，放一挂</div>
          <div className="max-w-[20ch] text-[22px] leading-snug text-white/75">{t('hint_boom')}</div>
          <div className="mt-2 font-mono text-[18px] text-[#E0533F]">boom.integ.life</div>
        </div>
      )}
      {!OG && count.n > 0 && !Q.has('nopills') && (
        <div className="pointer-events-none fixed inset-x-0 top-3 z-10 flex justify-center select-none">
          <span key={count.bump} className={`${pillClass('boom')} boom-bump tabular-nums`}>
            {t('boom_count', { n: count.n })}
          </span>
        </div>
      )}
      {!SHOT && line && (
        <div key={line.id} className="boom-line pointer-events-none fixed inset-x-0 top-16 z-10 flex justify-center px-6 select-none">
          <span className="max-w-[340px] rounded-2xl bg-[#0E1018]/80 px-3.5 py-1.5 text-center text-[16px] font-medium tracking-wide text-white/90 shadow-[0_4px_14px_rgba(0,0,0,.35)]">
            {line.text}
          </span>
        </div>
      )}
      {!OG && canNext && (
        <div className="pointer-events-none fixed inset-x-0 bottom-[12.5rem] z-10 flex justify-center select-none">
          <button
            type="button"
            onClick={() => api.current?.next()}
            className="boom-next pointer-events-auto rounded-full border border-[#F2C46A]/40 bg-[#8E1A14]/90 px-5 py-2.5 text-[16px] font-semibold tracking-wide text-[#FFE9B8] shadow-[0_6px_20px_rgba(0,0,0,.45)] active:scale-95"
          >
            {t('boom_next')}
          </button>
        </div>
      )}
      {!SHOT && <Hint text={t('hint_boom')} hidden={touched} toy="boom" top={hintTop} />}
      {tag && <Tag text={tag} className="top-14" paper="bg-[#FFF6E6] text-[#7E150F] font-medium" />}
      {!SHOT && <MoreMenu current="boom" />}
    </>
  )
}
