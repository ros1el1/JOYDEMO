import { useState, type FormEvent } from 'react'
import { Cloud, Mail, Smartphone } from 'lucide-react'
import { cloud } from './cloud'
import { Segmented } from './ui'

export function AuthForm({ title, onAuth, onError }: { title?: string; onAuth?: () => void; onError?: (message: string) => void }) {
  const [type, setType] = useState('Email')
  const [value, setValue] = useState('')
  const [code, setCode] = useState('')
  const [allowed, setAllowed] = useState(false)
  const [stage, setStage] = useState<'entry' | 'verify' | 'sent'>('entry')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const redirectTo = location.origin + location.pathname + location.search
  async function submit(event: FormEvent) {
    event.preventDefault()
    setError(''); setBusy(true)
    if (!allowed || !cloud) { setError('Confirm you are 18 or older.'); setBusy(false); return }
    try {
      if (stage === 'verify') {
        const result = await cloud.auth.verifyOtp({ phone: value.trim(), token: code, type: 'sms' })
        if (result.error) throw result.error
        onAuth?.()
      } else if (type === 'Email') {
        const result = await cloud.auth.signInWithOtp({ email: value.trim(), options: { emailRedirectTo: redirectTo, data: { age_confirmed: true } } })
        if (result.error) throw result.error
        setStage('sent')
      } else {
        const result = await cloud.auth.signInWithOtp({ phone: value.trim(), options: { data: { age_confirmed: true } } })
        if (result.error) throw result.error
        setStage('verify')
      }
    } catch (error) { setError(error instanceof Error ? error.message : 'Couldn’t sign in. Try again.') } finally { setBusy(false) }
  }
  async function oauth(provider: 'google' | 'apple') {
    if (!cloud || !allowed) return
    sessionStorage.setItem('joliday-age-confirmed', 'true')
    const result = await cloud.auth.signInWithOAuth({ provider, options: { redirectTo } })
    if (result.error) { setError(result.error.message); onError?.(result.error.message) }
  }
  return <div className="stack">
    {title && <h2>{title}</h2>}
    <p className="muted">Sign in to share trips and plan with friends.</p>
    <Segmented options={['Email', 'Phone']} value={type} onChange={method => { setType(method); setStage('entry'); setError(''); setValue('') }} />
    {stage === 'sent' ? <p role="status">Check your inbox for a Joliday sign-in link.</p> : <form className="form-stack" onSubmit={event => void submit(event)}>
      {stage === 'entry' ? <label>{type === 'Email' ? 'Email address' : 'Phone number with country code'}<input required type={type === 'Email' ? 'email' : 'tel'} value={value} placeholder={type === 'Email' ? 'you@example.com' : '+1 555 123 4567'} onChange={event => setValue(event.target.value)} /></label> :
        <label>Text message code<input required inputMode="numeric" autoComplete="one-time-code" value={code} onChange={event => setCode(event.target.value)} /></label>}
      {stage === 'entry' && <label className="checkbox"><input type="checkbox" required checked={allowed} onChange={event => setAllowed(event.target.checked)} /> I’m 18 or older</label>}
      <button type="submit" className="primary" disabled={busy}>{type === 'Email' ? <Mail size={18} /> : <Smartphone size={18} />}{stage === 'verify' ? 'Verify code' : type === 'Email' ? 'Send sign-in link' : 'Send text code'}</button>
    </form>}
    {stage === 'entry' && <div className="button-row"><button className="btn-outline" disabled={!allowed} onClick={() => void oauth('google')}><Cloud size={16} /> Google</button><button className="btn-outline" disabled={!allowed} onClick={() => void oauth('apple')}>Apple</button></div>}
    {error && <p role="alert" className="form-error">{error}</p>}
  </div>
}
