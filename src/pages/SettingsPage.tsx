import { Cpu, Gpu, MemoryStick, type LucideIcon } from 'lucide-react'
import { Glide } from '../components/Glide'
import { ServiceCard } from '../components/Setup'
import { Switch } from '../components/SettingsPanel'
import { services } from '../lib/setup'
import { useApp } from '../store'

const STYLES = [['normal', 'Normal prompt'], ['random', 'Random mix']] as const
const gb = (n: number | null) => (n ? `${n.toFixed(1)} GB` : null)

export function SettingsPage() {
  const { catalog: { device }, scanning, known, missing, settings, setSettings } = useApp()
  const all = services(known), need = missing.map(m => m.id)
  const parts: [string, string | null, LucideIcon][] = [['Graphics card', device.gpu, Gpu], ['Graphics memory', gb(device.vram), Cpu], ['Memory', gb(device.ram), MemoryStick]]
  return (
    <div className="inner narrow">
      <div className="title"><div><h1>Settings</h1></div></div>
      <section className="card block setup"><h2>Setup</h2>
        <p>{scanning ? 'Checking what is already here…' : missing.length && missing.every(m => !('steps' in m)) ? 'Everything you need is here. You only have to choose your models, in Generation Settings on Home.' : missing.length ? 'Something is still missing for what you chose on Home. Open steps show what to do, and tick themselves off.' : 'Everything you chose on Home is ready. The others are only needed if you want to use them.'}</p>
        <ul>{[all.api, all.gateway, all.ollama, all.comfy].map(s => <ServiceCard key={s.id} s={s} open={!scanning && need[0] === s.id} needed={need.includes(s.id)} />)}</ul></section>
      <section className="card block"><h2>Refining your prompt</h2>
        <p>The Refine button beside your prompt lets the AI improve it. Generate always uses your prompt exactly as you wrote it.</p>
        <div className="line"><span>Start Refine with</span>
          <Glide className="seg" role="group" aria-label="Start Refine with">{STYLES.map(([id, name]) => <button key={id} className={settings.style === id ? 'on' : ''} aria-pressed={settings.style === id} onClick={() => setSettings({ style: id })}>{name}</button>)}</Glide></div>
        <Switch label="Let me check the refined prompt first" on={settings.check} onChange={v => setSettings({ check: v })} />
        <p>{settings.check ? 'You see the refined prompt, can change it, and start when you are happy with it.' : 'Your prompt is refined, and your image or music starts right away.'}</p></section>
      <section className="card block"><h2>Your hardware</h2>
        <ul className="parts">{parts.map(([name, value, Icon]) => <li key={name}><span className="face"><Icon size={19} /></span><span><small>{name}</small><b>{value ?? (scanning ? 'Checking…' : 'Not detected')}</b></span></li>)}</ul>
        <p>WineWood runs one local model at a time, so they do not compete for this memory.</p></section>
    </div>
  )
}
