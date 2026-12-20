import { BasePage } from '@zeppos/zml/base-page'
import { createWidget, widget, prop, align, text_style } from '@zos/ui'
import { getDeviceInfo, SCREEN_SHAPE_ROUND } from '@zos/device'

const { width: W, height: H, screenShape } = getDeviceInfo()
const ROUND = screenShape === SCREEN_SHAPE_ROUND
const S = W / 480 // scale everything from a 480px design

// Round screens lose their corners, so keep content inside a narrower, lower band.
const X = Math.round(ROUND ? W * 0.14 : W * 0.06)
const CW = W - 2 * X // content width
const TOP = Math.round(ROUND ? H * 0.12 : H * 0.05)
const BAR_H = Math.round(16 * S)

const COLOR_TRACK = 0x333333
const COLOR_OK = 0xd97757 // Claude orange
const COLOR_HIGH = 0xe5484d // >= 90%
const COLOR_DIM = 0x999999

// "Resets in 2h 14m" / "Resets in 3d 4h"
function resetText(resetsAt) {
  if (!resetsAt) return 'Reset time unknown'
  const mins = Math.max(0, Math.round((resetsAt - Date.now()) / 60000))
  const d = Math.floor(mins / 1440)
  const h = Math.floor((mins % 1440) / 60)
  const m = mins % 60
  return d > 0 ? `Resets in ${d}d ${h}h` : `Resets in ${h}h ${m}m`
}

function text(opts) {
  return createWidget(widget.TEXT, {
    color: 0xffffff,
    align_h: align.LEFT,
    align_v: align.CENTER_V,
    text_style: text_style.NONE,
    ...opts,
  })
}

// One usage block: title + %, progress bar, reset line. Returns an update(window) function.
function usageBlock(title, y) {
  text({ x: X, y, w: CW, h: Math.round(40 * S), text_size: Math.round(28 * S), text: title })
  const pct = text({
    x: X,
    y,
    w: CW,
    h: Math.round(40 * S),
    text_size: Math.round(28 * S),
    align_h: align.RIGHT,
    text: '--%',
  })
  const barY = y + Math.round(46 * S)
  createWidget(widget.FILL_RECT, { x: X, y: barY, w: CW, h: BAR_H, radius: BAR_H / 2, color: COLOR_TRACK })
  const fill = createWidget(widget.FILL_RECT, { x: X, y: barY, w: 0, h: BAR_H, radius: BAR_H / 2, color: COLOR_OK })
  const reset = text({
    x: X,
    y: barY + BAR_H + Math.round(6 * S),
    w: CW,
    h: Math.round(34 * S),
    text_size: Math.round(22 * S),
    color: COLOR_DIM,
    text: '',
  })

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
  }
}

Page(
  BasePage({
    state: { data: null, timer: null, busy: false },

    build() {
      const blockGap = Math.round(110 * S)
      const y0 = TOP + Math.round(10 * S)
      this.updateFive = usageBlock('Current 5h', y0)
      this.updateWeek = usageBlock('Weekly', y0 + blockGap)

      // Status / error line
      this.status = text({
        x: X,
        y: y0 + 2 * blockGap,
        w: CW,
        h: Math.round(64 * S),
        text_size: Math.round(20 * S),
        color: COLOR_DIM,
        align_h: align.CENTER_H,
        text_style: text_style.WRAP,
        text: 'Loading…',
      })

      const btnW = Math.round(180 * S)
      const btnH = Math.round(64 * S)
      createWidget(widget.BUTTON, {
        x: Math.round((W - btnW) / 2),
        y: Math.min(H - btnH - Math.round((ROUND ? 30 : 16) * S), y0 + 2 * blockGap + Math.round(72 * S)),
        w: btnW,
        h: btnH,
        radius: btnH / 2,
        text: 'Sync',
        text_size: Math.round(26 * S),
        normal_color: COLOR_OK,
        press_color: 0xb85f42,
        click_func: () => this.sync(),
      })

      // Auto-refresh on open, then keep the "Resets in" countdown fresh.
      this.sync()
      this.state.timer = setInterval(() => this.render(), 30 * 1000)
    },

    sync() {
      if (this.state.busy) return
      this.state.busy = true
      this.status.setProperty(prop.TEXT, 'Syncing…')

      this.request({ method: 'usage.get' }, { timeout: 20000 })
        .then((res) => {
          if (res && res.ok) {
            this.state.data = res
            this.render()
            this.status.setProperty(prop.TEXT, 'Updated just now')
          } else {
            this.status.setProperty(prop.TEXT, (res && res.message) || 'Unknown error')
          }
        })
        .catch(() => {
          this.status.setProperty(prop.TEXT, 'Phone not reachable. Is Zepp app open?')
        })
        .finally(() => {
          this.state.busy = false
        })
    },

    render() {
      const d = this.state.data
      if (!d) return
      this.updateFive(d.fiveHour)
      this.updateWeek(d.weekly)
      const mins = Math.round((Date.now() - d.fetchedAt) / 60000)
      if (mins > 0 && !this.state.busy) this.status.setProperty(prop.TEXT, `Updated ${mins}m ago`)
    },

    onDestroy() {
      if (this.state.timer) clearInterval(this.state.timer)
    },
  }),
)
