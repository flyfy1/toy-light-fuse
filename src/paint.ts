// Light the Fuse: the painted pieces. The courtyard (wall, window, notice, ground, drain, scooters, matchbox)
// is baked once per resize as albedo: the colours under plain white light. draw.ts multiplies the frame by a
// light map (cool night ambient, the lamp, the match, every bang), so a bang really lights the bricks.
import { BOX, NOTICE, rng, STRIP } from './sim'

export const RED = '#D2201C'
export const RED_D = '#8E0F12'
export const GOLD = '#E8B84A'
export const PINK = '#F4BDB2'

const SONG = '"Songti SC", "STSong", "Noto Serif SC", "Source Han Serif SC", SimSun, serif'
const HAND = '"Xingkai SC", "STXingkai", "Kaiti SC", "STKaiti", KaiTi, "Marker Felt", "Comic Sans MS", cursive'
const HAND_EN = '"Marker Felt", "Chalkboard SE", "Comic Sans MS", "Segoe Print", cursive'

export type NoticeText = { lines: string[]; by: string; zh: boolean; strip1: string; strip2: string; ad: string }

function hex(c: string): [number, number, number] {
  const n = parseInt(c.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}
const rgb = (r: number, g: number, b: number, a = 1) => `rgba(${r | 0},${g | 0},${b | 0},${a})`

/** The courtyard, albedo. g is set to design px (transform applied by the caller); x0..x1 and y0..y1 are
 *  the design-space edges of the view (wider and taller than 390 x 844 on other screens). */
export function paintCourtyard(g: CanvasRenderingContext2D, x0: number, x1: number, y0: number, y1: number, txt: NoticeText) {
  const R = rng(11)
  // ---- the wall: grey brick, running bond ----
  g.fillStyle = '#C9C6BC'
  g.fillRect(x0, y0, x1 - x0, 700 - y0)
  const BW = 44
  const BH = 18
  const r0 = Math.floor(y0 / BH) - 1
  for (let r = r0; r * BH < 668; r++) {
    const off = r % 2 ? BW / 2 : 0
    const c0 = Math.floor((x0 - off) / BW) - 1
    for (let c = c0; c * BW + off < x1 + BW; c++) {
      const bx = c * BW + off
      const by = r * BH
      const h = R()
      const base = 160 + (R() - 0.5) * 26
      const warm = (R() - 0.5) * 14
      let cr = base + warm
      let cg = base + warm * 0.3 - 2
      let cb = base - warm * 0.4 - 8
      if (h < 0.07) {
        cr -= 34
        cg -= 32
        cb -= 26
      } else if (h > 0.95) {
        cr += 16
        cg += 14
        cb += 10
      }
      g.fillStyle = rgb(cr, cg, cb)
      g.fillRect(bx + 1, by + 1, BW - 2, BH - 2)
      // top lip catches light, the bottom sits in shadow
      g.fillStyle = rgb(cr + 16, cg + 15, cb + 14, 0.7)
      g.fillRect(bx + 1, by + 1, BW - 2, 1)
      g.fillStyle = rgb(cr - 34, cg - 34, cb - 30, 0.6)
      g.fillRect(bx + 1, by + BH - 2, BW - 2, 1)
      // pores and chips
      for (let k = 0; k < 7; k++) {
        g.fillStyle = R() < 0.5 ? rgb(cr - 30, cg - 30, cb - 26, 0.5) : rgb(cr + 22, cg + 20, cb + 18, 0.4)
        g.fillRect(bx + 2 + R() * (BW - 5), by + 2 + R() * (BH - 5), 1 + R(), 1)
      }
      if (R() < 0.08) {
        g.fillStyle = rgb(cr - 46, cg - 45, cb - 40, 0.7)
        const cx = bx + (R() < 0.5 ? 1 : BW - 7)
        g.beginPath()
        g.moveTo(cx, by + 1)
        g.lineTo(cx + 6, by + 1)
        g.lineTo(cx + 2, by + 6)
        g.fill()
      }
    }
  }
  // soot and damp: streaks under the window, a damp band above the plinth, a darker corner
  const streak = (x: number, y: number, w: number, h: number, a: number) => {
    const gr = g.createLinearGradient(0, y, 0, y + h)
    gr.addColorStop(0, `rgba(40,42,48,${a})`)
    gr.addColorStop(1, 'rgba(40,42,48,0)')
    g.fillStyle = gr
    g.fillRect(x, y, w, h)
  }
  streak(26, 134, 10, 120, 0.22)
  streak(70, 134, 6, 80, 0.18)
  streak(232, -40, 4, 300, 0.08)
  const damp = g.createLinearGradient(0, 600, 0, 668)
  damp.addColorStop(0, 'rgba(50,52,46,0)')
  damp.addColorStop(1, 'rgba(50,52,46,0.35)')
  g.fillStyle = damp
  g.fillRect(x0, 600, x1 - x0, 68)
  // ---- the plinth: cement render ----
  g.fillStyle = '#9E9C96'
  g.fillRect(x0, 668, x1 - x0, 32)
  g.fillStyle = 'rgba(255,255,255,0.18)'
  g.fillRect(x0, 668, x1 - x0, 2)
  for (let i = 0; i < (x1 - x0) * 0.6; i++) {
    g.fillStyle = R() < 0.5 ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.1)'
    g.fillRect(x0 + R() * (x1 - x0), 671 + R() * 28, 1.2, 1)
  }
  // ---- the ground: concrete ----
  const gy = 700
  const gr = g.createLinearGradient(0, gy, 0, y1)
  gr.addColorStop(0, '#7C7A74')
  gr.addColorStop(0.15, '#96938B')
  gr.addColorStop(1, '#A29F96')
  g.fillStyle = gr
  g.fillRect(x0, gy, x1 - x0, y1 - gy)
  g.fillStyle = 'rgba(0,0,0,0.45)'
  g.fillRect(x0, gy, x1 - x0, 2)
  for (let i = 0; i < (x1 - x0) * (y1 - gy) * 0.05; i++) {
    const v = R()
    g.fillStyle = v < 0.5 ? `rgba(40,38,34,${0.08 + R() * 0.16})` : `rgba(255,255,250,${0.06 + R() * 0.12})`
    g.fillRect(x0 + R() * (x1 - x0), gy + 2 + R() * (y1 - gy), 1 + R() * 1.5, 1)
  }
  // expansion joints, and a crack
  g.strokeStyle = 'rgba(30,28,26,0.35)'
  g.lineWidth = 1.2
  g.beginPath()
  g.moveTo(x0, 748)
  g.lineTo(x1, 748)
  for (let x = Math.floor(x0 / 160) * 160 + 40; x < x1; x += 160) {
    g.moveTo(x + 10, 748)
    g.lineTo(x - 30, y1)
  }
  g.stroke()
  g.strokeStyle = 'rgba(30,28,26,0.4)'
  g.lineWidth = 0.8
  g.beginPath()
  g.moveTo(150, 760)
  g.lineTo(166, 774)
  g.lineTo(162, 790)
  g.lineTo(184, 812)
  g.stroke()
  // ---- the drain cover, left ----
  g.save()
  g.translate(150, 808)
  g.fillStyle = '#3B3A38'
  g.fillRect(-36, -14, 72, 28)
  g.fillStyle = '#56544F'
  g.fillRect(-34, -12, 68, 24)
  g.fillStyle = '#161514'
  for (let i = 0; i < 9; i++) g.fillRect(-30 + i * 7.3, -9, 3.6, 18)
  g.fillStyle = 'rgba(255,255,255,0.14)'
  g.fillRect(-34, -12, 68, 1.5)
  g.restore()
  // ---- the window across the yard ----
  paintWindow(g)
  // ---- the lamp bracket, top right ----
  g.fillStyle = '#3A3B40'
  g.fillRect(360, 14, 22, 6)
  g.fillRect(376, 6, 6, 18)
  g.fillStyle = '#5A5B60'
  g.beginPath()
  g.moveTo(352, 20)
  g.lineTo(372, 20)
  g.lineTo(368, 30)
  g.lineTo(356, 30)
  g.fill()
  // a small ad sticker, the courtyard kind
  g.save()
  g.translate(306, 604)
  g.rotate(0.04)
  g.fillStyle = '#E9E3C9'
  g.fillRect(0, 0, 56, 22)
  g.fillStyle = 'rgba(0,0,0,0.12)'
  g.fillRect(0, 20, 56, 2)
  g.fillStyle = '#1F3F8C'
  g.font = `700 8px ${txt.zh ? SONG : 'sans-serif'}`
  g.textBaseline = 'top'
  g.fillText(txt.ad, 4, 3, 48)
  g.font = '600 6.5px ui-monospace, monospace'
  g.fillText('138 **** ****', 4, 13, 48)
  g.restore()
  paintNotice(g, txt)
  paintScooters(g)
  paintBox(g)
}

function paintWindow(g: CanvasRenderingContext2D) {
  // a render surround, a frame, four panes, a sill
  g.fillStyle = '#B4B0A6'
  g.fillRect(14, 54, 82, 82)
  g.fillStyle = '#5E6066'
  g.fillRect(20, 60, 70, 70)
  g.fillStyle = '#1E2330'
  g.fillRect(23, 63, 64, 64)
  // the curtain inside, a dull pattern
  g.fillStyle = '#2C2A33'
  g.fillRect(23, 63, 26, 64)
  g.fillStyle = 'rgba(255,255,255,0.04)'
  for (let y = 66; y < 127; y += 6) g.fillRect(23, y, 26, 2)
  g.fillStyle = '#5E6066'
  g.fillRect(53, 63, 3, 64)
  g.fillRect(23, 92, 64, 3)
  // a sky reflection
  g.fillStyle = 'rgba(120,140,180,0.16)'
  g.beginPath()
  g.moveTo(58, 63)
  g.lineTo(70, 63)
  g.lineTo(58, 85)
  g.fill()
  // the sill and an anti-theft grille, the courtyard kind
  g.fillStyle = '#C6C2B8'
  g.fillRect(12, 136, 86, 5)
  g.fillStyle = 'rgba(0,0,0,0.3)'
  g.fillRect(12, 141, 86, 2)
  g.strokeStyle = '#3E4048'
  g.lineWidth = 1.4
  g.beginPath()
  for (let x = 26; x < 90; x += 9) {
    g.moveTo(x, 58)
    g.lineTo(x, 134)
  }
  g.moveTo(18, 58)
  g.lineTo(92, 58)
  g.moveTo(18, 134)
  g.lineTo(92, 134)
  g.stroke()
}

function tape(g: CanvasRenderingContext2D, x: number, y: number, a: number) {
  g.save()
  g.translate(x, y)
  g.rotate(a)
  g.fillStyle = 'rgba(232,222,186,0.78)'
  g.fillRect(-11, -4.5, 22, 9)
  g.fillStyle = 'rgba(255,255,255,0.25)'
  g.fillRect(-11, -4.5, 22, 1.5)
  g.restore()
}

/** the round red seal: no name in it, only a star and the word for the management */
function seal(g: CanvasRenderingContext2D, x: number, y: number, r: number, word: string, zh: boolean) {
  g.save()
  g.translate(x, y)
  g.rotate(-0.22)
  g.strokeStyle = 'rgba(206,30,34,0.82)'
  g.fillStyle = 'rgba(206,30,34,0.82)'
  g.lineWidth = 1.6
  g.beginPath()
  g.arc(0, 0, r, 0, Math.PI * 2)
  g.stroke()
  // a star
  g.beginPath()
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5
    const rr = i % 2 ? r * 0.16 : r * 0.38
    g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr - r * 0.05)
  }
  g.fill()
  // the arc text
  const arc = zh ? '物业服务中心专用章' : 'THE MANAGEMENT * OFFICE'
  const n = arc.length
  g.font = `700 ${zh ? r * 0.3 : r * 0.21}px ${zh ? SONG : 'serif'}`
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  const span = zh ? Math.PI * 1.35 : Math.PI * 1.5
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 - span / 2 + (span * (i + 0.5)) / n
    g.save()
    g.rotate(a + Math.PI / 2)
    g.fillText(arc[i], 0, -r * 0.72)
    g.restore()
  }
  g.font = `700 ${r * 0.26}px ${zh ? SONG : 'serif'}`
  g.fillText(word, 0, r * 0.46)
  // a stamp is never even
  g.globalCompositeOperation = 'destination-out'
  const R = rng(5)
  for (let i = 0; i < 40; i++) {
    g.globalAlpha = 0.5 + R() * 0.5
    g.fillRect((R() - 0.5) * r * 2, (R() - 0.5) * r * 2, 1 + R() * 2, 1)
  }
  g.restore()
}

export function paintNotice(g: CanvasRenderingContext2D, txt: NoticeText) {
  const N = NOTICE
  g.save()
  g.translate(N.x + N.w / 2, N.y + N.h / 2)
  g.rotate(N.rot)
  g.translate(-N.w / 2, -N.h / 2)
  // shadow on the wall, the sheet, a slight wave in the paper
  g.fillStyle = 'rgba(0,0,0,0.25)'
  g.fillRect(2, 3, N.w, N.h)
  g.fillStyle = '#F6F3EC'
  g.fillRect(0, 0, N.w, N.h)
  const w = g.createLinearGradient(0, 0, N.w, N.h)
  w.addColorStop(0, 'rgba(255,255,255,0.0)')
  w.addColorStop(0.45, 'rgba(120,110,90,0.08)')
  w.addColorStop(0.55, 'rgba(255,255,255,0.05)')
  w.addColorStop(1, 'rgba(120,110,90,0.12)')
  g.fillStyle = w
  g.fillRect(0, 0, N.w, N.h)
  // a header rule, the text
  g.fillStyle = '#1A1714'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  if (txt.zh) {
    g.font = `900 9px ${SONG}`
    g.fillText('通　　知', N.w / 2, 15)
    g.fillRect(14, 23, N.w - 28, 0.8)
    const sizes = [17, 17, 17]
    txt.lines.forEach((l, i) => {
      g.font = `900 ${sizes[i]}px ${SONG}`
      g.fillText(l, N.w / 2, 42 + i * 24, N.w - 12)
    })
    g.font = `600 7px ${SONG}`
    g.fillText('违者后果自负', N.w / 2, 106)
    g.font = `700 9px ${SONG}`
    g.textAlign = 'right'
    g.fillText(txt.by, N.w - 18, 124)
  } else {
    g.font = `700 8px Georgia, "Times New Roman", serif`
    g.fillText('NOTICE', N.w / 2, 15)
    g.fillRect(14, 23, N.w - 28, 0.8)
    txt.lines.forEach((l, i) => {
      g.font = `900 13px Georgia, "Times New Roman", serif`
      g.fillText(l, N.w / 2, 42 + i * 22, N.w - 10)
    })
    g.font = `italic 600 7.5px Georgia, serif`
    g.textAlign = 'right'
    g.fillText(txt.by, N.w - 10, 124, 70)
  }
  seal(g, N.w - 30, 114, 17, txt.zh ? '物业' : 'MGMT', txt.zh)
  g.restore()
  // tape at two corners
  const c = Math.cos(N.rot)
  const s = Math.sin(N.rot)
  const P = (x: number, y: number) => [N.x + N.w / 2 + (x - N.w / 2) * c - (y - N.h / 2) * s, N.y + N.h / 2 + (x - N.w / 2) * s + (y - N.h / 2) * c]
  const a = P(2, 2)
  const b = P(N.w - 2, 2)
  tape(g, a[0], a[1], -0.7)
  tape(g, b[0], b[1], 0.65)
}

/** the strips pasted under the notice later, in marker */
export function paintStrip(g: CanvasRenderingContext2D, n: 1 | 2, txt: NoticeText) {
  const S = n === 1 ? { x: 36, y: 398, w: 108, h: 22, rot: 0.025 } : { x: 46, y: 427, w: 92, h: 19, rot: -0.05 }
  g.save()
  g.translate(S.x + S.w / 2, S.y + S.h / 2)
  g.rotate(S.rot)
  g.fillStyle = 'rgba(0,0,0,0.25)'
  g.fillRect(-S.w / 2 + 1.5, -S.h / 2 + 2, S.w, S.h)
  g.fillStyle = n === 1 ? '#F2EEE4' : '#F7F0DC'
  g.fillRect(-S.w / 2, -S.h / 2, S.w, S.h)
  g.fillStyle = '#121212'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  const t = n === 1 ? txt.strip1 : txt.strip2
  g.font = txt.zh ? `${n === 1 ? 11 : 10}px ${HAND}` : `${n === 1 ? 8.5 : 7.5}px ${HAND_EN}`
  g.fillText(t, 0, 0.5, S.w - 6)
  g.restore()
  tape(g, S.x + 2, S.y + 2, -0.5)
  tape(g, S.x + S.w - 2, S.y + 3, 0.5)
}

/** one e-bike in profile, facing left (front wheel at the left); local px, the ground at y 101 */
function paintScooter(g: CanvasRenderingContext2D, x: number, y: number, k: number, body: string, rim: string) {
  g.save()
  g.translate(x, y - 101 * k)
  g.scale(k, k)
  g.lineCap = 'round'
  g.lineJoin = 'round'
  // a part: once in the rim colour nudged toward the lamp (top right), then in its own colour
  const part = (path: () => void, col: string, rimCol = rim) => {
    g.save()
    g.translate(1.1, -1.1)
    g.fillStyle = rimCol
    path()
    g.fill()
    g.restore()
    g.fillStyle = col
    path()
    g.fill()
  }
  const wheelAt = (cx: number) => {
    g.fillStyle = '#121316'
    g.beginPath()
    g.arc(cx, 86, 15, 0, Math.PI * 2)
    g.fill()
    g.strokeStyle = rim
    g.globalAlpha = 0.55
    g.lineWidth = 1.2
    g.beginPath()
    g.arc(cx, 86, 14.4, -Math.PI * 0.55, -Math.PI * 0.05)
    g.stroke()
    g.globalAlpha = 1
    g.fillStyle = '#4C4F58'
    g.beginPath()
    g.arc(cx, 86, 8.5, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = '#1C1D22'
    g.beginPath()
    g.arc(cx, 86, 6, 0, Math.PI * 2)
    g.fill()
    // spokes of a cast wheel
    g.strokeStyle = '#4C4F58'
    g.lineWidth = 1.6
    g.beginPath()
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.3
      g.moveTo(cx, 86)
      g.lineTo(cx + Math.cos(a) * 7, 86 + Math.sin(a) * 7)
    }
    g.stroke()
    g.fillStyle = '#8A8E98'
    g.beginPath()
    g.arc(cx, 86, 2, 0, Math.PI * 2)
    g.fill()
  }
  wheelAt(106)
  // the fork and the front wheel
  g.strokeStyle = '#3A3C42'
  g.lineWidth = 4
  g.beginPath()
  g.moveTo(22, 86)
  g.lineTo(31, 32)
  g.stroke()
  wheelAt(22)
  // mudguards
  g.strokeStyle = body
  g.lineWidth = 3.5
  g.beginPath()
  g.arc(22, 86, 18, Math.PI * 1.08, Math.PI * 1.78)
  g.stroke()
  g.beginPath()
  g.arc(106, 86, 18.5, Math.PI * 1.15, Math.PI * 1.95)
  g.stroke()
  // the floorboard
  part(() => {
    g.beginPath()
    g.moveTo(40, 70)
    g.lineTo(86, 70)
    g.lineTo(86, 78)
    g.lineTo(38, 78)
    g.closePath()
  }, '#26272C')
  // the leg shield
  part(() => {
    g.beginPath()
    g.moveTo(30, 22)
    g.lineTo(45, 24)
    g.quadraticCurveTo(50, 50, 45, 73)
    g.lineTo(37, 77)
    g.quadraticCurveTo(26, 60, 28, 38)
    g.closePath()
  }, body)
  // the rear body
  part(() => {
    g.beginPath()
    g.moveTo(80, 78)
    g.quadraticCurveTo(82, 58, 98, 54)
    g.lineTo(134, 54)
    g.quadraticCurveTo(141, 56, 139, 64)
    g.lineTo(129, 74)
    g.quadraticCurveTo(112, 78, 96, 78)
    g.closePath()
  }, body)
  // a body seam
  g.strokeStyle = 'rgba(0,0,0,0.35)'
  g.lineWidth = 0.8
  g.beginPath()
  g.moveTo(90, 64)
  g.lineTo(134, 62)
  g.stroke()
  // the seat
  part(() => {
    g.beginPath()
    g.moveTo(86, 55)
    g.quadraticCurveTo(88, 44, 101, 44)
    g.lineTo(127, 45)
    g.quadraticCurveTo(134, 46, 133, 55)
    g.closePath()
  }, '#1B1B1F')
  // the tail box
  part(() => {
    g.beginPath()
    g.roundRect(106, 19, 34, 27, 6)
  }, '#2B2C31')
  g.fillStyle = 'rgba(255,255,255,0.08)'
  g.fillRect(110, 30, 26, 1.2)
  // the head unit, the bars, the mirror
  part(() => {
    g.beginPath()
    g.roundRect(25, 13, 24, 13, 5)
  }, body)
  g.fillStyle = '#9AA0AC'
  g.beginPath()
  g.ellipse(27, 21, 2.6, 4, 0.15, 0, Math.PI * 2)
  g.fill()
  g.strokeStyle = '#1A1B1F'
  g.lineWidth = 3
  g.beginPath()
  g.moveTo(24, 14)
  g.lineTo(52, 12)
  g.stroke()
  g.lineWidth = 1.5
  g.beginPath()
  g.moveTo(44, 13)
  g.lineTo(48, 1)
  g.stroke()
  part(() => {
    g.beginPath()
    g.ellipse(49, -2, 6, 4.2, -0.25, 0, Math.PI * 2)
  }, '#1A1B1F')
  g.fillStyle = '#5E6676'
  g.beginPath()
  g.ellipse(49, -2, 4.4, 3, -0.25, 0, Math.PI * 2)
  g.fill()
  // the tail lamp lens (unlit: dull amber-red)
  g.fillStyle = '#5A2A1A'
  g.beginPath()
  g.roundRect(136, 56, 5, 8, 1.5)
  g.fill()
  g.restore()
}

/** the scooters: where each one's tail lamp and mirror are, in design px (for the emissive pass) */
export const SCOOTERS = [
  { x: -38, y: 738, k: 0.84 },
  { x: -20, y: 754, k: 0.86 },
  { x: -2, y: 770, k: 0.88 },
].map((s) => ({
  ...s,
  lamp: [s.x + 138.5 * s.k, s.y - 101 * s.k + 60 * s.k] as [number, number],
  mirror: [s.x + 49 * s.k, s.y - 101 * s.k - 2 * s.k] as [number, number],
}))

function paintScooters(g: CanvasRenderingContext2D) {
  // a contact shadow for the row
  g.save()
  g.translate(48, 760)
  g.scale(1, 0.25)
  const sh = g.createRadialGradient(0, 0, 4, 0, 0, 120)
  sh.addColorStop(0, 'rgba(0,0,0,0.55)')
  sh.addColorStop(1, 'rgba(0,0,0,0)')
  g.fillStyle = sh
  g.fillRect(-120, -120, 240, 240)
  g.restore()
  // a white one at the back, a red one, a dark blue one in front
  const cols = [
    ['#B8B6AE', '#E4E2DA'],
    ['#8E2A26', '#D07060'],
    ['#2E3646', '#8C9AB4'],
  ]
  SCOOTERS.forEach((s, i) => paintScooter(g, s.x, s.y, s.k, cols[i][0], cols[i][1]))
}

function paintBox(g: CanvasRenderingContext2D) {
  const B = BOX
  // contact shadow
  const sh = g.createRadialGradient(301, 792, 10, 301, 792, 90)
  sh.addColorStop(0, 'rgba(0,0,0,0.5)')
  sh.addColorStop(1, 'rgba(0,0,0,0)')
  g.fillStyle = sh
  g.fillRect(200, 760, 200, 50)
  // the top face: yellow card with a red flame and a border
  g.fillStyle = '#E2B934'
  g.fillRect(B.x0, B.y0, B.x1 - B.x0, 66)
  g.fillStyle = 'rgba(255,255,255,0.18)'
  g.fillRect(B.x0, B.y0, B.x1 - B.x0, 2)
  g.strokeStyle = '#9C2318'
  g.lineWidth = 1.5
  g.strokeRect(B.x0 + 5, B.y0 + 5, B.x1 - B.x0 - 10, 56)
  g.lineWidth = 0.6
  g.strokeRect(B.x0 + 8, B.y0 + 8, B.x1 - B.x0 - 16, 50)
  // the flame drawing, left half of the label
  g.save()
  g.translate(B.x0 + 32, B.y0 + 36)
  g.fillStyle = '#C8231A'
  g.beginPath()
  g.moveTo(0, -24)
  g.bezierCurveTo(14, -8, 14, 8, 0, 16)
  g.bezierCurveTo(-14, 8, -12, -8, 0, -24)
  g.fill()
  g.fillStyle = '#F2D05A'
  g.beginPath()
  g.moveTo(0, -8)
  g.bezierCurveTo(7, 0, 6, 9, 0, 12)
  g.bezierCurveTo(-6, 9, -6, 0, 0, -8)
  g.fill()
  g.restore()
  g.fillStyle = '#9C2318'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.font = `900 15px ${SONG}`
  g.fillText('安全火柴', B.x0 + 88, B.y0 + 28, 66)
  g.font = '700 6.5px Georgia, serif'
  g.fillText('SAFETY MATCHES', B.x0 + 88, B.y0 + 44, 66)
  // the long side: the striker strip with grain
  g.fillStyle = '#B48C22'
  g.fillRect(B.x0, B.y0 + 66, B.x1 - B.x0, 18)
  g.fillStyle = '#4B2A1A'
  g.fillRect(STRIP.x0, STRIP.y0, STRIP.x1 - STRIP.x0, STRIP.y1 - STRIP.y0)
  const R = rng(3)
  for (let i = 0; i < 520; i++) {
    g.fillStyle = R() < 0.5 ? 'rgba(20,10,6,0.6)' : 'rgba(150,100,70,0.45)'
    g.fillRect(STRIP.x0 + R() * (STRIP.x1 - STRIP.x0), STRIP.y0 + R() * (STRIP.y1 - STRIP.y0), 1, 1)
  }
  g.fillStyle = 'rgba(0,0,0,0.3)'
  g.fillRect(B.x0, B.y0 + 66, B.x1 - B.x0, 1)
  g.fillRect(B.x0, B.y1 - 1, B.x1 - B.x0, 1)
}

// ================= sprites (drawn along +y, the inner end at y 0) =================
export interface Sprite {
  cv: HTMLCanvasElement
  k: number // px per design px
  w: number // design px
  h: number
}
function sprite(w: number, h: number, k: number, fn: (g: CanvasRenderingContext2D) => void): Sprite {
  const cv = document.createElement('canvas')
  cv.width = Math.ceil(w * k)
  cv.height = Math.ceil(h * k)
  const g = cv.getContext('2d')!
  g.scale(k, k)
  fn(g)
  return { cv, k, w, h }
}

function tube(g: CanvasRenderingContext2D, w: number, h: number, dark: number, bands: number[]) {
  const [r, gg, b] = hex(RED)
  const [rd, gd, bd] = hex(RED_D)
  const f = (v: number) => Math.round(v * (1 - dark))
  const gr = g.createLinearGradient(0, 0, w, 0)
  gr.addColorStop(0, rgb(f(rd * 0.8), f(gd), f(bd)))
  gr.addColorStop(0.28, rgb(f(r), f(gg), f(b)))
  gr.addColorStop(0.45, rgb(f(Math.min(255, r + 40)), f(gg + 40), f(b + 30)))
  gr.addColorStop(0.62, rgb(f(r), f(gg), f(b)))
  gr.addColorStop(1, rgb(f(rd * 0.7), f(gd * 0.7), f(bd * 0.7)))
  g.fillStyle = gr
  g.beginPath()
  g.roundRect(0, 1, w, h - 2, w * 0.18)
  g.fill()
  // the paper spiral, faint
  g.strokeStyle = `rgba(255,220,200,${0.18 * (1 - dark)})`
  g.lineWidth = 0.35
  g.beginPath()
  for (let y = 2; y < h - 3; y += 2.6) {
    g.moveTo(0.5, y)
    g.lineTo(w - 0.5, y + 1.2)
  }
  g.stroke()
  // gold bands
  for (const by of bands) {
    const gb = g.createLinearGradient(0, 0, w, 0)
    gb.addColorStop(0, rgb(f(150), f(105), f(30)))
    gb.addColorStop(0.45, rgb(f(255), f(226), f(140)))
    gb.addColorStop(1, rgb(f(140), f(96), f(28)))
    g.fillStyle = gb
    g.fillRect(0, by, w, h > 30 ? 3.2 : 2.4)
  }
  // the crimped outer end with its clay plug
  g.fillStyle = rgb(f(rd * 0.6), f(gd * 0.5), f(bd * 0.5))
  g.beginPath()
  g.roundRect(w * 0.12, h - 3, w * 0.76, 3, 1)
  g.fill()
  g.fillStyle = `rgba(0,0,0,${0.25 + dark * 0.2})`
  g.fillRect(0, 0, w, 1.4)
}

export function paintSprites() {
  const K = 4
  const front = sprite(11, 28, K, (g) => {
    g.translate(1, 1)
    tube(g, 9, 26, 0, [19])
  })
  const back = sprite(11, 28, K, (g) => {
    g.translate(1, 1)
    tube(g, 9, 26, 0.42, [19])
  })
  const big = sprite(18, 46, K, (g) => {
    g.translate(1, 1)
    tube(g, 16, 44, 0, [8, 34])
    // a gold lozenge with 福 on it
    g.fillStyle = '#F2CF6E'
    g.save()
    g.translate(8, 21)
    g.rotate(Math.PI / 4)
    g.fillRect(-4.6, -4.6, 9.2, 9.2)
    g.restore()
    g.fillStyle = '#A0140F'
    g.font = `900 7px ${SONG}`
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText('福', 8, 21.5)
  })
  // a cracker pointing at the viewer: a short tube and its end cap
  const face = sprite(11, 13, K, (g) => {
    g.translate(1, 0)
    const gr = g.createLinearGradient(0, 0, 9, 0)
    gr.addColorStop(0, RED_D)
    gr.addColorStop(0.45, '#E44A38')
    gr.addColorStop(1, '#7A0C10')
    g.fillStyle = gr
    g.fillRect(0, 0, 9, 8)
    g.fillStyle = '#B21812'
    g.beginPath()
    g.ellipse(4.5, 8, 4.5, 4.3, 0, 0, Math.PI * 2)
    g.fill()
    g.strokeStyle = GOLD
    g.lineWidth = 0.8
    g.beginPath()
    g.ellipse(4.5, 8, 3.8, 3.6, 0, 0, Math.PI * 2)
    g.stroke()
    g.fillStyle = '#C9A57A'
    g.beginPath()
    g.ellipse(4.5, 8, 1.8, 1.7, 0, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = 'rgba(0,0,0,0.35)'
    g.beginPath()
    g.ellipse(4.5, 8.3, 0.7, 0.6, 0, 0, Math.PI * 2)
    g.fill()
  })
  // a soft smoke blob, lumpy (night-lit: a cool grey), and the warm one a bang adds to it
  const blob = (c: string) =>
    sprite(64, 64, 2, (g) => {
      const R = rng(c.length * 7)
      for (let i = 0; i < 6; i++) {
        const x = 32 + (R() - 0.5) * 22
        const y = 32 + (R() - 0.5) * 22
        const r = 14 + R() * 14
        const gr = g.createRadialGradient(x, y, 0, x, y, r)
        gr.addColorStop(0, c.replace('A', '0.7'))
        gr.addColorStop(0.55, c.replace('A', '0.35'))
        gr.addColorStop(1, c.replace('A', '0'))
        g.fillStyle = gr
        g.fillRect(0, 0, 64, 64)
      }
    })
  const smoke = blob('rgba(184,188,200,A)')
  const warm = blob('rgba(255,186,110,A)')
  return { front, back, big, face, smoke, warm }
}
export type Sprites = ReturnType<typeof paintSprites>

/** torn-edge outlines for the shreds: 16 variants of a rough quad (unit square, centred) */
export const SHAPES: number[][] = (() => {
  const R = rng(19)
  const out: number[][] = []
  for (let s = 0; s < 16; s++) {
    const pts: number[] = []
    const n = 7
    for (let i = 0; i < n; i++) {
      // walk round the rectangle, the edge points jittered (torn), the corners less
      const u = i / n
      let x: number
      let y: number
      if (u < 0.25) {
        x = -0.5 + u * 4
        y = -0.5
      } else if (u < 0.5) {
        x = 0.5
        y = -0.5 + (u - 0.25) * 4
      } else if (u < 0.75) {
        x = 0.5 - (u - 0.5) * 4
        y = 0.5
      } else {
        x = -0.5
        y = 0.5 - (u - 0.75) * 4
      }
      x += (R() - 0.5) * 0.36
      y += (R() - 0.5) * 0.36
      pts.push(x, y)
    }
    out.push(pts)
  }
  return out
})()
