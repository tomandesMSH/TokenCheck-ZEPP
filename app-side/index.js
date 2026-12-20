import { BaseSideService } from '@zeppos/zml/base-side'

// The ONLY two network endpoints this app ever talks to. Tokens are never sent anywhere else.
const USAGE_URL = 'https://api.anthropic.com/api/oauth/usage'
// Where Claude Code itself renews its access token (unofficial, may change without notice).
const TOKEN_URL = 'https://platform.claude.com/v1/oauth/token'
const CLIENT_ID = '9d1c250a-e61b-44d9-88ed-5944d1962f5e' // Claude Code's public OAuth client ID

// Read a stored token, tolerating a pasted "Bearer " prefix or whitespace.
function readItem(settings, key) {
  const raw = settings.getItem(key)
  if (!raw || typeof raw !== 'string') return ''
  return raw.trim().replace(/^Bearer\s+/i, '')
}

// Body may arrive as a string or as parsed JSON depending on the Zepp app version.
function parseBody(body) {
  if (typeof body !== 'string') return body
  try {
    return JSON.parse(body)
  } catch (e) {
    return body
  }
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
      this.refreshing = null
    },

    onRequest(req, res) {
      // Only answer our own method; let zml's built-in plugins handle the rest.
      if (req.method !== 'usage.get') return
      this.getUsage().then((data) => res(null, data))
    },

    async getUsage() {
      let token = readItem(this.settings, 'token')
      const canRefresh = !!readItem(this.settings, 'refreshToken')
      if (!token && !canRefresh) return fail('no_token', 'No token. Paste it in the Zepp app settings.')

      // No access token yet (only a refresh token was pasted): get one first.
      if (!token) {
        const r = await this.refresh()
        if (!r.ok) return r
        token = r.token
      }

      let resp = await this.fetchUsage(token)
      if (resp.ok === false) return resp

      // Access token expired: renew it once with the refresh token and retry.
      if (resp.status === 401 && canRefresh) {
        const r = await this.refresh()
        if (!r.ok) return r
        resp = await this.fetchUsage(r.token)
        if (resp.ok === false) return resp
      }

      const body = resp.body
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

    async fetchUsage(token) {
      try {
        const resp = await this.fetch({
          url: USAGE_URL,
          method: 'GET',
          headers: {
            Authorization: `Bearer ${token}`,
            'anthropic-beta': 'oauth-2025-04-20',
            Accept: 'application/json',
          },
          timeout: 15000,
        })
        return { status: resp.status, body: parseBody(resp.body) }
      } catch (e) {
        this.error('usage fetch failed: %s', e && e.message)
        return fail('network', 'No network. Check phone internet.')
      }
    },

    // Refresh tokens are single-use: each refresh returns a new one that replaces the old.
    // Share one in-flight refresh so two requests at once can't burn the same refresh token.
    refresh() {
      if (!this.refreshing) {
        const done = (r) => {
          this.refreshing = null
          return r
        }
        this.refreshing = this.doRefresh().then(done, (e) => done(fail('http', `Token refresh failed (${e && e.message}).`)))
      }
      return this.refreshing
    },

    async doRefresh() {
      const refreshToken = readItem(this.settings, 'refreshToken')
      let resp
      try {
        resp = await this.fetch({
          url: TOKEN_URL,
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({ grant_type: 'refresh_token', refresh_token: refreshToken, client_id: CLIENT_ID }),
          timeout: 15000,
        })
      } catch (e) {
        this.error('token refresh failed: %s', e && e.message)
        return fail('network', 'No network. Check phone internet.')
      }

      const body = parseBody(resp.body)
      // Log only the status and error code, never the tokens.
      console.log('[Token Check] refresh HTTP ' + resp.status + (body && body.error ? ' ' + body.error : ''))

      if (resp.status === 400 || resp.status === 401) {
        return fail('auth', 'Login expired. Paste fresh credentials in the Zepp app.')
      }
      if (resp.status < 200 || resp.status >= 300 || !body || !body.access_token) {
        return fail('http', `Token refresh failed (HTTP ${resp.status}).`)
      }

      this.settings.setItem('token', body.access_token)
      if (body.refresh_token) this.settings.setItem('refreshToken', body.refresh_token)
      return { ok: true, token: body.access_token }
    },
  }),
)
