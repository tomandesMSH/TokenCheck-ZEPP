// Settings page shown inside the Zepp phone app (Profile > your watch > App settings > Token Check).
// Tokens are stored in settingsStorage, which is only readable by this app's side service.
// Writing to settingsStorage re-renders this page, so the status card updates right after saving.

const ORANGE = '#d97757'
const INK = '#1f1e1d'
const MUTED = '#6b6a68'
const LINE = '#e3e1dc'

// Accepts the whole .credentials.json, or either token on its own.
// Returns { token, refreshToken }, each possibly undefined.
function parsePaste(val) {
  const s = (val || '').trim()
  const access = s.match(/sk-ant-oat01-[A-Za-z0-9_-]+/)
  const refresh = s.match(/sk-ant-ort01-[A-Za-z0-9_-]+/)
  if (access || refresh) return { token: access && access[0], refreshToken: refresh && refresh[0] }
  const bare = s.replace(/^Bearer\s+/i, '')
  return { token: bare || undefined }
}

function card(children, extra) {
  return View(
    {
      style: {
        background: '#ffffff',
        border: `1px solid ${LINE}`,
        borderRadius: '12px',
        padding: '16px',
        margin: '0 16px 16px',
        ...extra,
      },
    },
    children,
  )
}

function p(text, style) {
  return Text({ paragraph: true, style: { fontSize: '14px', lineHeight: '20px', color: MUTED, ...style } }, [text])
}

AppSettingsPage({
  build(props) {
    const storage = props.settingsStorage
    const saved = storage.getItem('token') || ''
    const refresh = storage.getItem('refreshToken') || ''
    const looksRight = !saved || saved.startsWith('sk-ant-oat')

    const status = saved || refresh
      ? card(
          [
            Text({ style: { fontSize: '15px', fontWeight: 'bold', color: INK } }, [saved ? 'Token saved' : 'Refresh token saved']),
            saved ? p(`••••${saved.slice(-4)}`, { fontFamily: 'monospace', marginTop: '4px' }) : null,
            refresh
              ? p('Auto-renew on: the app gets a new token by itself when this one expires.', { marginTop: '8px' })
              : p('Auto-renew off: no refresh token, so you will need to paste a new token when this one expires.', {
                  marginTop: '8px',
                }),
            looksRight
              ? null
              : p('This does not start with sk-ant-oat. Make sure you copied claudeAiOauth.accessToken.', {
                  color: '#c2410c',
                  marginTop: '8px',
                }),
            View({ style: { marginTop: '12px' } }, [
              Button({
                label: 'Remove tokens',
                style: { fontSize: '14px', borderRadius: '8px', color: INK, background: '#f1efea' },
                onClick: () => {
                  storage.removeItem('token')
                  storage.removeItem('refreshToken')
                },
              }),
            ]),
          ].filter(Boolean),
          { borderLeft: `4px solid ${ORANGE}` },
        )
      : card([
          Text({ style: { fontSize: '15px', fontWeight: 'bold', color: INK } }, ['No token yet']),
          p('Add one below, then open Token Check on your watch and tap Sync.', { marginTop: '4px' }),
        ])

    return View({ style: { background: '#f7f6f3', minHeight: '100vh', paddingTop: '16px' } }, [
      View({ style: { margin: '0 16px 16px' } }, [
        Text({ style: { fontSize: '22px', fontWeight: 'bold', color: INK } }, ['Token Check']),
        p('Your Claude plan usage on your watch.', { marginTop: '4px' }),
      ]),

      status,

      card([
        Text({ style: { fontSize: '15px', fontWeight: 'bold', color: INK } }, [saved || refresh ? 'Replace credentials' : 'Add credentials']),
        p('Tap the box, paste the whole .credentials.json file (or just a token) and confirm. It saves right away.', { marginTop: '4px', marginBottom: '12px' }),
        TextInput({
          label: 'Tap to paste credentials',
          placeholder: '{"claudeAiOauth":{…}}',
          value: '',
          maxLength: 4096,
          labelStyle: { fontSize: '15px', color: ORANGE },
          subStyle: {
            border: `1px dashed ${ORANGE}`,
            borderRadius: '8px',
            padding: '14px',
            textAlign: 'center',
          },
          onChange: (val) => {
            const { token, refreshToken } = parsePaste(val)
            if (token) storage.setItem('token', token)
            if (refreshToken) storage.setItem('refreshToken', refreshToken)
            // A pasted access token alone replaces the old login, so drop its stale refresh token.
            else if (token) storage.removeItem('refreshToken')
          },
        }),
      ]),

      card([
        Text({ style: { fontSize: '15px', fontWeight: 'bold', color: INK } }, ['Where to find it']),
        p('Give the watch its own Claude Code login, so renewing it never logs out Claude Code on your computer. In PowerShell:', {
          marginTop: '4px',
        }),
        p('$env:CLAUDE_CONFIG_DIR="$HOME\\.claude-watch"; claude', {
          fontFamily: 'monospace',
          fontSize: '12px',
          color: INK,
          marginTop: '4px',
        }),
        p('Log in, type /exit, then open this file and copy everything in it:', { marginTop: '8px' }),
        p('%USERPROFILE%\\.claude-watch\\.credentials.json', {
          fontFamily: 'monospace',
          fontSize: '12px',
          color: INK,
          marginTop: '4px',
        }),
        p('Don\'t use that login for anything else. If you do, the watch\'s refresh token stops working and you\'ll need to paste the file again.', {
          marginTop: '8px',
        }),
      ]),

      p('Tokens are only ever sent to api.anthropic.com and platform.claude.com.', { margin: '0 16px 24px', fontSize: '12px', textAlign: 'center' }),
    ])
  },
})
