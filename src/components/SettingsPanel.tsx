import { ChevronDown, Settings as Gear, Zap } from 'lucide-react'
import { useId } from 'react'
import { RATIOS, SIZES } from '../lib/sizes'
import type { Settings } from '../lib/types'
import { useApp } from '../store'
import { Glide } from './Glide'
import { AgentPicker, ModelPicker, RefinerPicker } from './Pickers'

export function Switch({ label, on, onChange, disabled }: { label: string; on: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return <button className="switch" role="switch" aria-checked={on} disabled={disabled} onClick={() => onChange(!on)}><span>{label}</span><i /></button>
}
function Pick<T extends string | number>({ label, value, options, onChange }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  const id = useId()
  return (
    <div className="field"><label htmlFor={id}>{label}</label>
      <span className="select"><select id={id} value={value} onChange={e => onChange(options[e.target.selectedIndex][0])}>{options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select><ChevronDown size={14} /></span>
    </div>
  )
}
/** How many to make at once. */
function Count() {
  const { kind, settings: { count }, setSettings } = useApp(), what = kind === 'image' ? 'image' : 'song'
  return (
    <div className="field"><span>Generations</span>
      <Glide className="seg count" role="group" aria-label="How many to make at once">
        {[1, 2, 3, 4, 5, 6, 7, 8].map(n => <button key={n} className={n === count ? 'on' : ''} aria-pressed={n === count} aria-label={`${n} ${what}${n > 1 ? 's' : ''}`} onClick={() => setSettings({ count: n })}>{n}</button>)}
      </Glide>
    </div>
  )
}
/** Cloud image models mostly draw about one megapixel. */
const CLOUD = 1024 * 1024
const LENGTHS: [number, string][] = [[30, '30 seconds'], [60, '1 minute'], [120, '2 minutes'], [180, '3 minutes'], [240, '4 minutes'], [360, '6 minutes'], [600, '10 minutes']]

export function SettingsPanel({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  const { kind, settings: s, setSettings, model, link, catalog } = useApp()
  const chosen = catalog.models.find(m => m.id === model.image), cloud = model.image.startsWith('cloud:')
  const [w, h] = s.resolution.split(' × ').map(Number), most = cloud ? CLOUD : chosen?.pixels, enlarged = !!most && w * h > most * 1.15
  return (
    <aside className={open ? 'card panel' : 'card panel shut'} aria-label="Generation settings">
      <button className="head" aria-expanded={open} onClick={onToggle}>
        <Gear size={18} /><b>Generation Settings</b>
        {kind === 'image' && <small className="dims" title={enlarged ? 'The model draws it smaller, then WineWood enlarges it to this size.' : 'The size of the finished image'}>{s.resolution}{enlarged && ', enlarged'}</small>}
        {s.count > 1 && <small className="times" key={s.count}>×{s.count}</small>}
        <span className="power"><Zap size={15} fill="currentColor" strokeWidth={0} /><small>Powered by</small>{model[kind].startsWith('cloud:') ? `FreeLLMAPI ${kind === 'image' ? 'images' : 'music'}` : 'Local models'}<i className={`dot ${link}`} /></span>
        <ChevronDown size={17} className="chev" />
      </button>
      <div className="fold" inert={!open}><div>
        <div className="choices"><ModelPicker /><RefinerPicker /><AgentPicker /></div>
        <div className="knobs" key={kind}>
          {kind === 'image' ? <>
            <Pick label="Ratio" value={s.ratio} options={RATIOS} onChange={ratio => setSettings({ ratio })} />
            <Pick label="Quality" value={s.size} options={(Object.keys(SIZES) as Settings['size'][]).map(x => [x, x])} onChange={size => setSettings({ size })} />
          </> : <Pick label="Length" value={s.length} options={LENGTHS} onChange={v => setSettings({ length: v })} />}
          <Count />
          {kind === 'image' && chosen?.workflow === 'hidream' && <Switch label="Smooth image seams" on={s.enhance} onChange={enhance => setSettings({ enhance })} />}
        </div>
      </div></div>
    </aside>
  )
}
