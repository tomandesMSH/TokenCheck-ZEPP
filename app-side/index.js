import { BaseSideService } from '@zeppos/zml/base-side'

// The ONLY network endpoint this app ever talks to. The token is never sent anywhere else.
const USAGE_URL = 'https://api.anthropic.com/api/oauth/usage'

// Pull the token out of settingsStorage, tolerating a pasted "Bearer " prefix or whitespace.
function readToken(settings) {
  const raw = settings.getItem('token')
  if (!raw || typeof raw !== 'string') return ''
  return raw.trim().replace(/^Bearer\s+/i, '')
}

// Convert one usage window from the API into { pct, resetsAt } (resetsAt = epoch ms or null).
function parseWindow(w) {
  if (!w || typeof w !== 'object') return null
  const pct = Number(w.utilization)
  const resetsAt = w.resets_at ? Date.parse(w.resets_at) : NaN
  return {
    pct: Number.isFinite(pct) ? Math.max(0, Math.min(100, pct)) : null,
    resetsAt: Number.isFinite(resetsAt) ? resetsAt : null,
  }
}

function fail(error, message) {
  return { ok: false, error, message }
}

AppSideService(
  BaseSideService({
    onInit() {
      this.log('Token Check side service started')
    },

    onRequest(req, res) {
      // Only answer our own method; let zml's built-in plugins handle the rest.
      if (req.method !== 'usage.get') return
      this.getUsage().then((data) => res(null, data))
    },

    async getUsage() {
      const token = readToken(this.settings)
      if (!token) return fail('no_token', 'No token. Paste it in the Zepp app settings.')

      let resp
      try {
        resp = await this.fetch({
          url: USAGE_URL,
          method: 'GET',
          headers: {
            Authorization: `Bearer ${token}`,
            'anthropic-beta': 'oauth-2025-04-20',
            Accept: 'application/json',
          },
          timeout: 15000,
        })
      } catch (e) {
        this.error('fetch failed: %s', e && e.message)
        return fail('network', 'No network. Check phone internet.')
      }

      // Body may arrive as a string or as parsed JSON depending on the Zepp app version.
      let body = resp.body
      if (typeof body === 'string') {
        try {
          body = JSON.parse(body)
        } catch (e) {
          /* keep string for logging */
        }
      }
      // Raw response (never contains the token) so you can see its shape in the Zeus/phone log.
      console.log('[Token Check] HTTP ' + resp.status + ' raw: ' + JSON.stringify(body))

      if (resp.status === 401) return fail('auth', 'Token invalid or expired. Paste a fresh one.')
      if (resp.status === 403) return fail('auth', 'Token not allowed to read usage (403).')
      if (resp.status === 429) return fail('http', 'Rate limited. Try again shortly.')
      if (resp.status < 200 || resp.status >= 300) return fail('http', `Server error (HTTP ${resp.status}).`)
      if (!body || typeof body !== 'object') return fail('parse', 'Unexpected response format.')

      const fiveHour = parseWindow(body.five_hour)
      const weekly = parseWindow(body.seven_day)
      if (!fiveHour && !weekly) return fail('parse', 'Usage data missing in response.')

      return { ok: true, fiveHour, weekly, fetchedAt: Date.now() }
    },
  }),
)
