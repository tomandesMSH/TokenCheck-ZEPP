# Token Check

A Zepp OS mini-app that shows your Claude plan usage (5-hour and weekly windows) on your watch.

```
app.js              App entry (zml BaseApp)
page/index.js       Watch screen: two progress bars, % used, "Resets in…", Sync button
app-side/index.js   Side Service (runs in the Zepp phone app): calls the Anthropic usage API
setting/index.js    Settings App (in the Zepp phone app): paste + save your credentials
app.json            Manifest: round ("r") and square ("s") screens, API 3.0+
```

On the watch, each bar shows % used. The thin white tick marks where you would be if you
spread usage evenly over the window, and the note beside "Resets in…" says how far over or
under that pace you are. The screen refetches every 5 minutes while it stays open.

How it works: when you open the app (or tap **Sync**), the watch asks the phone. The
Side Service reads the token from `settingsStorage`, calls
`GET https://api.anthropic.com/api/oauth/usage`, and sends back `{ pct, resetsAt }` for each
window. If the access token has expired (HTTP 401) and a refresh token is saved, the Side Service
gets a new token from `https://platform.claude.com/v1/oauth/token`, saves the new pair and retries
once. The watch never sees the tokens.

## Privacy

- The tokens are stored only in the Zepp app's `settingsStorage` for this mini-app.
- The only network requests are to `https://api.anthropic.com/api/oauth/usage` (`USAGE_URL`) and,
  to renew an expired token, `https://platform.claude.com/v1/oauth/token` (`TOKEN_URL`), both in
  `app-side/index.js`. No analytics and no other hosts.
- The raw usage response is logged so you can check its shape. Tokens are never logged.
- Note: the **Zeus CLI** (the developer tool on your computer, not this app) talks to Zepp's own
  servers to download device configs and sends its own usage analytics.

## Getting your token

Claude Code's access tokens (`sk-ant-oat01-…`) expire after about 8 hours. Claude Code renews them
with a refresh token (`sk-ant-ort01-…`). If you give the app the refresh token too, it renews the
access token by itself and you only paste once.

Refresh tokens can only be used once: every renewal replaces the refresh token with a new one. If
the app and Claude Code on your computer shared a login, each would invalidate the other's refresh
token. So give the watch **its own login**:

```powershell
# Windows (PowerShell)
$env:CLAUDE_CONFIG_DIR="$HOME\.claude-watch"; claude
```

```bash
# macOS / Linux
CLAUDE_CONFIG_DIR=~/.claude-watch claude
```

Log in, type `/exit`, and copy the whole contents of `~/.claude-watch/.credentials.json`. On macOS
the credentials may be in the Keychain instead (`security find-generic-password -s "Claude Code-credentials" -w`).
Don't use the `.claude-watch` login for anything else.

You can also paste just an access token (for example `claudeAiOauth.accessToken` from your normal
`~/.claude/.credentials.json`). That works until the token expires, and then you paste a new one.

`claude setup-token` does **not** work: its long-lived token can only run models and gets a 403 from
the usage endpoint.

## Setup

### 1. Install the tools

You need Node.js 18 or newer.

```bash
npm i -g @zeppos/zeus-cli
cd TokenCheck-ZEPP
npm install
```

### 2. Turn on developer mode in the Zepp app

1. In the Zepp app on your phone, go to **Profile → Settings → About**.
2. Tap the Zepp logo 7 times. A **Developer Mode** entry appears under Profile → Settings.
3. Make sure your watch is paired and connected.

### 3. Run it

- **Simulator:** install the Zepp OS Simulator from the Zepp developer docs, start it, then
  run `zeus dev`. Pick a round device (e.g. Balance) or a square one (e.g. GTS 4) to check both
  layouts.
- **Real watch:** run `zeus preview`, log in to your Zepp developer account when asked, pick your
  device, then scan the QR code with **Zepp app → Profile → Settings → Developer Mode → Scan**.
  The app installs on the watch.

(`zeus create my-app` is how you start a new project from a template. You don't need it here
because this repo is already a project.)

### 4. Add your credentials

Zepp app → **Profile → your watch → App Settings → Token Check**. Tap the dashed
**Tap to paste credentials** box, paste the whole `.credentials.json` (or just a token) and
confirm. It saves right away, and the page shows **Token saved ••••abcd** and whether auto-renew
is on.

### 5. Check the response shape

With `zeus dev` running, or in the Zepp app's developer log, look for:

```
[Token Check] HTTP 200 raw: {"five_hour":{"utilization":12,"resets_at":"…"},"seven_day":{…},…}
```

The app reads `five_hour` and `seven_day`, using `utilization` (percent, 0–100) and `resets_at`
(ISO time) from each. If your response looks different, change `parseWindow()` and the two keys
in `getUsage()` in `app-side/index.js`.

## Errors on the watch

| Message | Meaning |
| --- | --- |
| No token. Paste it in the Zepp app settings. | Nothing saved yet |
| Token invalid or expired. Paste a fresh one. | HTTP 401 and no refresh token saved |
| Login expired. Paste fresh credentials in the Zepp app. | The refresh token was rejected: it was already used (for example by Claude Code with the same login) or revoked. Log in again with `.claude-watch` and paste the file |
| Token refresh failed (HTTP …). | The renewal endpoint returned something unexpected |
| Token not allowed to read usage (403). | The token doesn't have the right scope. Use the token from Claude Code's credentials |
| No network. Check phone internet. | The phone couldn't reach api.anthropic.com |
| Phone not reachable. Is Zepp app open? | The watch couldn't reach the Side Service (Bluetooth, or the Zepp app was closed) |

## Notes

- `appId` in `app.json` is a placeholder. If `zeus preview` complains, create an app in the Zepp
  developer console and paste its ID here.
- The usage and token endpoints are unofficial ones that Claude Code uses. The token endpoint is
  called with Claude Code's public OAuth client ID.
- The usage endpoint is sent with the header
  `anthropic-beta: oauth-2025-04-20`, which it currently requires. It can change without notice.
