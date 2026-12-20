# Token Check

A Zepp OS mini-app that shows your Claude plan usage (5-hour and weekly windows) on your watch.

```
app.js              App entry (zml BaseApp)
page/index.js       Watch screen: two progress bars, % used, "Resets in…", Sync button
app-side/index.js   Side Service (runs in the Zepp phone app): calls the Anthropic usage API
setting/index.js    Settings App (in the Zepp phone app): paste + save your token
app.json            Manifest: round ("r") and square ("s") screens, API 3.0+
```

On the watch, each bar shows % used. The thin white tick marks where you would be if you
spread usage evenly over the window, and the note beside "Resets in…" says how far over or
under that pace you are. The screen refetches every 5 minutes while it stays open.

How it works: when you open the app (or tap **Sync**), the watch asks the phone. The
Side Service reads the token from `settingsStorage`, calls
`GET https://api.anthropic.com/api/oauth/usage`, and sends back `{ pct, resetsAt }` for each
window. The watch never sees the token.

## Privacy

- The token is stored only in the Zepp app's `settingsStorage` for this mini-app.
- The only network request is to `https://api.anthropic.com/api/oauth/usage` (see `USAGE_URL` in
  `app-side/index.js`). No analytics and no other hosts.
- The raw response is logged so you can check its shape. The token itself is never logged.
- Note: the **Zeus CLI** (the developer tool on your computer, not this app) talks to Zepp's own
  servers to download device configs and sends its own usage analytics.

## Getting your token

Claude Code keeps its OAuth credentials locally:

- **macOS:** Keychain item `Claude Code-credentials`, or run
  `security find-generic-password -s "Claude Code-credentials" -w`
- **Linux/Windows:** `~/.claude/.credentials.json`

Copy the `claudeAiOauth.accessToken` value (it starts with `sk-ant-oat01-`). These access tokens
expire after a while. When the watch shows "Token invalid or expired", paste a fresh one.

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

### 4. Add your token

Zepp app → **Profile → your watch → App Settings → Token Check**. Tap the dashed
**Tap to paste token** box, paste the token and confirm. It saves right away, and the page shows
**Token saved ••••abcd**.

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
| Token invalid or expired. Paste a fresh one. | HTTP 401 |
| Token not allowed to read usage (403). | The token doesn't have the right scope. Use the token from Claude Code's credentials |
| No network. Check phone internet. | The phone couldn't reach api.anthropic.com |
| Phone not reachable. Is Zepp app open? | The watch couldn't reach the Side Service (Bluetooth, or the Zepp app was closed) |

## Notes

- `appId` in `app.json` is a placeholder. If `zeus preview` complains, create an app in the Zepp
  developer console and paste its ID here.
- The endpoint is an unofficial one that Claude Code uses. It is sent with the header
  `anthropic-beta: oauth-2025-04-20`, which it currently requires. It can change without notice.
