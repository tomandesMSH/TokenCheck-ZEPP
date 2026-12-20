// Settings page shown inside the Zepp phone app (Profile > your watch > App settings > Token Check).
// The token is stored in settingsStorage, which is only readable by this app's side service.
// Writing to settingsStorage re-renders this page, so the status card updates right after saving.

const ORANGE = '#d97757'
const INK = '#1f1e1d'
const MUTED = '#6b6a68'
const LINE = '#e3e1dc'

function clean(val) {
  return (val || '').trim().replace(/^Bearer\s+/i, '')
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
    const looksRight = saved.startsWith('sk-ant-oat')

    const status = saved
      ? card(
          [
            Text({ style: { fontSize: '15px', fontWeight: 'bold', color: INK } }, ['Token saved']),
            p(`••••${saved.slice(-4)}`, { fontFamily: 'monospace', marginTop: '4px' }),
            looksRight
              ? null
              : p('This does not start with sk-ant-oat. Make sure you copied claudeAiOauth.accessToken.', {
                  color: '#c2410c',
                  marginTop: '8px',
                }),
            View({ style: { marginTop: '12px' } }, [
              Button({
                label: 'Remove token',
                style: { fontSize: '14px', borderRadius: '8px', color: INK, background: '#f1efea' },
                onClick: () => storage.removeItem('token'),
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
        Text({ style: { fontSize: '15px', fontWeight: 'bold', color: INK } }, [saved ? 'Replace token' : 'Add token']),
        p('Tap the box, paste the token and confirm. It saves right away.', { marginTop: '4px', marginBottom: '12px' }),
        TextInput({
          label: 'Tap to paste token',
          placeholder: 'sk-ant-oat01-…',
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
            const token = clean(val)
            if (token) storage.setItem('token', token)
          },
        }),
      ]),

      card([
        Text({ style: { fontSize: '15px', fontWeight: 'bold', color: INK } }, ['Where to find it']),
        p('On the computer where you use Claude Code, open:', { marginTop: '4px' }),
        p('%USERPROFILE%\\.claude\\.credentials.json  (Windows/Linux: ~/.claude/.credentials.json)', {
          fontFamily: 'monospace',
          fontSize: '12px',
          color: INK,
          marginTop: '4px',
        }),
        p('Copy the value of claudeAiOauth.accessToken. On a Mac it is in the Keychain item "Claude Code-credentials".', {
          marginTop: '8px',
        }),
        p('These tokens expire. When the watch says "Token invalid or expired", paste a fresh one here.', {
          marginTop: '8px',
        }),
      ]),

      p('The token is only ever sent to api.anthropic.com.', { margin: '0 16px 24px', fontSize: '12px', textAlign: 'center' }),
    ])
  },
})
