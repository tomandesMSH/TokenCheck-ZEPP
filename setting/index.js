// Settings page shown inside the Zepp phone app (Profile > your watch > App settings > TokenCheck).
// The token is stored in settingsStorage, which is only readable by this app's side service.

let draft = '' // what's typed in the field but not yet saved

function mask(token) {
  if (!token) return 'No token saved'
  return `Saved: ••••${token.slice(-4)}`
}

AppSettingsPage({
  build(props) {
    const storage = props.settingsStorage
    const saved = storage.getItem('token') || ''

    return Section({}, [
      Text({ paragraph: true, style: { fontSize: '14px', margin: '12px' } }, [
        'Paste your Claude OAuth access token. It is only ever sent to api.anthropic.com.',
      ]),
      TextInput({
        label: 'Claude OAuth access token',
        placeholder: 'sk-ant-oat01-…',
        value: draft,
        maxLength: 4096,
        onChange: (val) => {
          draft = val
        },
      }),
      View({ style: { display: 'flex', justifyContent: 'center', gap: '12px', margin: '12px' } }, [
        Button({
          label: 'Save',
          color: 'primary',
          onClick: () => {
            const token = (draft || '').trim().replace(/^Bearer\s+/i, '')
            if (!token) return
            storage.setItem('token', token)
            draft = ''
          },
        }),
        Button({
          label: 'Clear',
          color: 'default',
          onClick: () => {
            storage.removeItem('token')
            draft = ''
          },
        }),
      ]),
      Text({ style: { fontSize: '14px', margin: '12px', color: '#888' } }, [mask(saved)]),
    ])
  },
})
