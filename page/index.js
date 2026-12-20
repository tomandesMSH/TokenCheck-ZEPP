import { BasePage } from '@zeppos/zml/base-page'
import { createWidget, widget, prop, align, text_style, setStatusBarVisible } from '@zos/ui'
import { getDeviceInfo, SCREEN_SHAPE_ROUND } from '@zos/device'

const { width: W, height: H, screenShape } = getDeviceInfo()
const ROUND = screenShape === SCREEN_SHAPE_ROUND
// Scale everything from a 480px design; round screens get a little less to fit inside the circle.
const S = (W / 480) * (ROUND ? 0.85 : 1)
const px = (n) => Math.round(n * S)

// Round screens lose their corners, so keep content inside a narrower band.
const X = Math.round(ROUND ? W * 0.14 : W * 0.07)
const CW = W - 2 * X // content width
const BAR_H = px(18)

const COLOR_TRACK = 0x2a2a2a
const COLOR_OK = 0xd97757 // Claude orange
const COLOR_HIGH = 0xe5484d // >= 90%
const COLOR_TEXT = 0xffffff
const COLOR_DIM = 0x8a8a8a
const COLOR_PACE = 0xffffff

const FIVE_HOURS = 5 * 3600 * 1000
const SEVEN_DAYS = 7 * 24 * 3600 * 1000
const RESYNC_MINS = 5 // refetch automatically while the screen stays open

// "Resets in 2h 14m" / "Resets in 3d 4h"
function resetText(resetsAt) {
  if (!resetsAt) return 'Reset time unknown'
  const mins = Math.max(0, Math.round((resetsAt - Date.now()) / 60000))
  const d = Math.floor(mins / 1440)
  const h = Math.floor((mins % 1440) / 60)
  const m = mins % 60
  if (d > 0) return `Resets in ${d}d ${h}h`
  return h > 0 ? `Resets in ${h}h ${m}m` : `Resets in ${m}m`
}

// Share of the window that has already passed (0–1), or null if unknown.
function elapsedFraction(resetsAt, windowMs) {
  if (!resetsAt) return null
  const left = resetsAt - Date.now()
  return Math.max(0, Math.min(1, 1 - left / windowMs))
}

function text(opts) {
  return createWidget(widget.TEXT, {
    color: COLOR_TEXT,
    align_h: align.LEFT,
    align_v: align.CENTER_V,
    text_style: text_style.NONE,
    ...opts,
  })
}

// One usage block: label + big %, progress bar with a pace tick, reset line + pace note.
// Returns an update(window) function.
function usageBlock(label, y, windowMs) {
  const rowH = px(56)
  text({ x: X, y, w: CW, h: rowH, text_size: px(28), color: COLOR_DIM, text: label })
  const pct = text({ x: X, y, w: CW, h: rowH, text_size: px(48), align_h: align.RIGHT, text: '--%' })

  const barY = y + rowH + px(8)
  createWidget(widget.FILL_RECT, { x: X, y: barY, w: CW, h: BAR_H, radius: BAR_H / 2, color: COLOR_TRACK })
  const fill = createWidget(widget.FILL_RECT, { x: X, y: barY, w: 0, h: BAR_H, radius: BAR_H / 2, color: COLOR_OK })
  // Pace tick: where usage would be if spread evenly across the window.
  const tickW = Math.max(2, px(4))
  const pace = createWidget(widget.FILL_RECT, { x: X, y: barY - px(5), w: 0, h: BAR_H + px(10), radius: tickW / 2, color: COLOR_PACE })

  const infoY = barY + BAR_H + px(8)
  const infoH = px(32)
  const reset = text({ x: X, y: infoY, w: CW, h: infoH, text_size: px(22), color: COLOR_DIM, text: '' })
  const paceNote = text({ x: X, y: infoY, w: CW, h: infoH, text_size: px(22), color: COLOR_DIM, align_h: align.RIGHT, text: '' })

  return (win) => {
    const p = win && win.pct != null ? win.pct : null
    pct.setProperty(prop.TEXT, p == null ? '--%' : `${Math.round(p)}%`)
    fill.setProperty(prop.MORE, {
      x: X,
      y: barY,
      w: p == null ? 0 : Math.max(p > 0 ? BAR_H : 0, Math.round((CW * p) / 100)),
      h: BAR_H,
      color: p != null && p >= 90 ? COLOR_HIGH : COLOR_OK,
    })
    reset.setProperty(prop.TEXT, win ? resetText(win.resetsAt) : '')

    const f = win ? elapsedFraction(win.resetsAt, windowMs) : null
    pace.setProperty(prop.MORE, {
      x: f == null ? X : X + Math.min(CW - tickW, Math.round(CW * f)),
      y: barY - px(5),
      w: f == null ? 0 : tickW,
      h: BAR_H + px(10),
    })
    let note = ''
    if (f != null && p != null) {
      const diff = Math.round(p - f * 100)
      note = diff > 0 ? `${diff}% over pace` : diff < 0 ? `${-diff}% under` : 'on pace'
    }
    paceNote.setProperty(prop.TEXT, note)
  }
}

Page(
  BasePage({
    state: { data: null, timer: null, busy: false },

    build() {
      // Hide the system title + clock bar (square screens only; no-op elsewhere).
      setStatusBarVisible(false)

      const blockH = px(56 + 8 + 18 + 8 + 32) // label row + bar + info line
      const blockGap = px(34)
      const statusH = px(52) // room for a two-line error
      const btnW = px(200)
      const btnH = px(68)

      // Center the whole stack vertically.
      const total = 2 * blockH + blockGap + px(22) + statusH + px(14) + btnH
      const y0 = Math.max(Math.round(ROUND ? H * 0.13 : px(16)), Math.round((H - total) / 2))

      this.updateFive = usageBlock('5-hour', y0, FIVE_HOURS)
      this.updateWeek = usageBlock('Weekly', y0 + blockH + blockGap, SEVEN_DAYS)

      const statusY = y0 + 2 * blockH + blockGap + px(22)
      this.status = text({
        x: X,
        y: statusY,
        w: CW,
        h: statusH,
        text_size: px(20),
        color: COLOR_DIM,
        align_h: align.CENTER_H,
        text_style: text_style.WRAP,
        text: 'Loading…',
      })

      this.button = createWidget(widget.BUTTON, {
        x: Math.round((W - btnW) / 2),
        y: statusY + statusH + px(14),
        w: btnW,
        h: btnH,
        radius: btnH / 2,
        text: 'Sync',
        text_size: px(28),
        color: COLOR_TEXT,
        normal_color: COLOR_OK,
        press_color: 0xb85f42,
        click_func: () => this.sync(),
      })

      // Fetch on open, then keep the countdown fresh and refetch every few minutes.
      this.sync()
      this.state.timer = setInterval(() => this.tick(), 30 * 1000)
    },

    setStatus(msg, isError) {
      this.status.setProperty(prop.MORE, { text: msg, color: isError ? COLOR_HIGH : COLOR_DIM })
    },

    sync() {
      if (this.state.busy) return
      this.state.busy = true
      this.setStatus('Syncing…')

      this.request({ method: 'usage.get' }, { timeout: 20000 })
        .then((res) => {
          if (res && res.ok) {
            this.state.data = res
            this.render()
            this.setStatus('Updated just now')
          } else {
            this.setStatus((res && res.message) || 'Unknown error', true)
          }
        })
        .catch(() => {
          this.setStatus('Phone not reachable. Is Zepp app open?', true)
        })
        .finally(() => {
          this.state.busy = false
        })
    },

    tick() {
      const d = this.state.data
      if (d && Date.now() - d.fetchedAt >= RESYNC_MINS * 60000) return this.sync()
      this.render()
    },

    render() {
      const d = this.state.data
      if (!d) return
      this.updateFive(d.fiveHour)
      this.updateWeek(d.weekly)
      const mins = Math.round((Date.now() - d.fetchedAt) / 60000)
      if (mins > 0 && !this.state.busy) this.setStatus(`Updated ${mins}m ago`)
    },

    onDestroy() {
      if (this.state.timer) clearInterval(this.state.timer)
    },
  }),
)
