import { useEffect, useState } from 'react'
import { Download } from 'lucide-react'

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }

export function useInstalled() {
  const display = window.matchMedia('(display-mode: standalone)')
  const check = () => display.matches || (navigator as Navigator & { standalone?: boolean }).standalone === true
  const [installed, setInstalled] = useState(check)
  useEffect(() => {
    const update = () => setInstalled(check())
    display.addEventListener('change', update)
    return () => display.removeEventListener('change', update)
  }, [])
  return installed
}

export function InviteInstall() {
  const [prompt, setPrompt] = useState<InstallEvent>()
  const [installedNow, setInstalledNow] = useState(false)
  useEffect(() => {
    const handle = (event: Event) => { event.preventDefault(); setPrompt(event as InstallEvent) }
    const installed = () => setInstalledNow(true)
    window.addEventListener('beforeinstallprompt', handle)
    window.addEventListener('appinstalled', installed)
    return () => { window.removeEventListener('beforeinstallprompt', handle); window.removeEventListener('appinstalled', installed) }
  }, [])
  return <section className="card compact stack"><h3>Join from the Joliday app</h3>
    <p>Install Joliday, then open the app and paste this invite under <strong>You → Join a trip</strong>. Set up your profile to join.</p>
    <label>Invite link<input value={location.href} readOnly onFocus={event => event.currentTarget.select()} /></label>
    <div className="button-row"><button className="btn-outline" onClick={event => {
      const field = event.currentTarget.closest('section')?.querySelector('input')
      field?.select()
      void navigator.clipboard?.writeText(location.href).catch(() => {})
    }}>Copy invite</button>
    {prompt && !installedNow && <button className="primary" onClick={() => {
      void prompt.prompt().then(() => prompt.userChoice).then(result => { if (result.outcome === 'accepted') setInstalledNow(true) }).catch(() => {})
    }}><Download size={17} /> Install Joliday</button>}</div>
    <small>{installedNow ? 'Open the installed app to continue.' : 'On iPhone, use Safari’s Share menu and choose Add to Home Screen. On desktop, look for Install in your browser’s menu.'}</small>
  </section>
}
