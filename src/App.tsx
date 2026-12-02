import { useEffect, useRef, useState } from 'react'
import { Hint } from './components/Hint'
import { t } from './i18n'
import { startGame } from './game'

export default function App() {
  const ref = useRef<HTMLCanvasElement>(null)
  const [touched, setTouched] = useState(false)
  const [count, setCount] = useState<{ n: number; bump: number }>({ n: 0, bump: 0 })
  const q = new URLSearchParams(location.search)
  const bare = import.meta.env.DEV && (q.has('shot') || q.has('bare'))

  useEffect(() => {
    return startGame(ref.current!, {
      onFirst() {
        setTouched(true)
      },
      onCount(n) {
        setCount((c) => ({ n, bump: c.bump + 1 }))
      },
    })
  }, [])

  return (
    <>
      <canvas ref={ref} className="fixed inset-0" />
      {count.n > 0 && !q.has('nopills') && (
        <div className="pointer-events-none fixed inset-x-0 top-3 z-10 flex justify-center select-none">
          <span key={count.bump} className="boom-bump rounded-full bg-[#0E1018]/70 px-3.5 py-1.5 text-[14px] font-medium tabular-nums text-white/85 shadow-[0_4px_14px_rgba(0,0,0,.35)] backdrop-blur-sm">
            {t('boom_count', { n: count.n })}
          </span>
        </div>
      )}
      {!bare && <Hint text={t('hint_boom')} hidden={touched} />}
    </>
  )
}
