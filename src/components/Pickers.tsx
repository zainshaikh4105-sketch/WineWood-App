import { Check, ChevronDown, Box, WandSparkles, type LucideIcon } from 'lucide-react'
import { useEffect } from 'react'
import { AGENTS, agentById } from '../lib/agents'
import { details, modelName, warning } from '../lib/models'
import { useApp } from '../store'
import { usePopover } from './usePopover'

/** The button that shows what is chosen, and opens the list. */
const Choice = ({ open, onClick, title, icon: Icon, label, value }: { open: boolean; onClick: () => void; title: string; icon: LucideIcon; label: string; value: string }) => (
  <button className="choice" aria-haspopup="dialog" aria-expanded={open} onClick={onClick} title={title}><span className="face"><Icon size={18} /></span><span className="which"><small>{label}</small><b key={value}>{value}</b></span><ChevronDown size={15} className="turn" /></button>
)

export function AgentPicker() {
  const { kind, agent, pickAgent } = useApp()
  const { open, setOpen, ref, shown, menu } = usePopover(true)
  const now = agentById(agent[kind]), Icon = now.icon
  return (
    <div className="picker" ref={ref}>
      <Choice open={open} onClick={() => setOpen(!open)} title="Choose agent" icon={Icon} label="Agent" value={now.name} />
      {shown && (
        <div {...menu} className={`${menu.className} agents-menu`} role="dialog" aria-label="Choose agent">
          <h3>{kind === 'image' ? 'Image agents' : 'Song agents'}</h3>
          <div className="agent-grid">
            {AGENTS.filter(a => a.kind === kind).map(a => (
              <button key={a.id} className={a.id === now.id ? 'tile on' : 'tile'} aria-pressed={a.id === now.id} title={a.makes} onClick={() => { pickAgent(a.id); setOpen(false) }}><a.icon size={21} /><span>{a.name}</span></button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

/** Opens this picker when something else, such as the list of missing things, asks for it. */
function useAsked(name: 'refiner' | 'model', setOpen: (v: boolean) => void) {
  const { menu, setMenu } = useApp()
  useEffect(() => { if (menu === name) { setOpen(true); setMenu(null) } }, [menu]) // eslint-disable-line react-hooks/exhaustive-deps
}
const Row = ({ on, name, note, onPick, disabled }: { on: boolean; name: string; note: string; onPick: () => void; disabled?: boolean }) => (
  <button className={on ? 'row on' : 'row'} aria-pressed={on} disabled={disabled} onClick={onPick}><span style={{ overflowWrap: 'anywhere' }}><b>{name}</b><small>{note}</small></span>{on && <Check size={16} />}</button>
)
const SetUp = ({ text, onGo }: { text: string; onGo: () => void }) => <div className="none"><span>{text}</span><button className="pill" onClick={onGo}>Set up</button></div>

/** Who improves the prompt: a model on this computer, or one in the cloud. */
export function RefinerPicker() {
  const { llm, ollama, provider, set, pick, catalog, scanning, cloud, cloudModels, setPage } = useApp()
  const { open, setOpen, ref, shown, menu } = usePopover(true)
  useAsked('refiner', setOpen)
  const local = catalog.models.filter(m => m.kind === 'llm'), here = llm === 'local', there = llm === 'api'
  const done = () => setOpen(false), setUp = () => { done(); setPage('settings') }
  const web = (id: string) => { set({ llm: 'api', provider: id }); done() }
  return (
    <div className="picker" ref={ref}>
      <Choice open={open} onClick={() => setOpen(!open)} title="Choose who refines your prompt" icon={WandSparkles} label="Refiner" value={here ? ollama || 'Choose refiner' : provider || 'Cloud, Auto'} />
      {shown && <div {...menu} className={menu.className + ' models-menu'} role="dialog" aria-label="Choose prompt refiner">
        <h3>On this computer, with Ollama</h3>
        {local.map(m => <Row key={m.id} on={here && ollama === m.id} name={m.name} note={!m.memory ? 'Memory needs unknown' : `Needs about ${m.memory} GB${!catalog.device.vram ? '' : warning(m, catalog.device) ? ', may run slowly here' : ', runs well here'}`} onPick={() => { pick(m); done() }} />)}
        {!local.length && (scanning ? <p className="none">Looking for models…</p> : <SetUp text="No Ollama models found" onGo={setUp} />)}
        <h3>In the cloud, with FreeLLMAPI</h3>
        {cloud === 'ok' || cloud === 'unknown' || there ? <Row on={there && !provider} name="Auto" note="Lets WineWood pick a chat model" onPick={() => web('')} /> : null}
        {cloud === 'ok' ? cloudModels.map(id => <Row key={id} on={there && provider === id} name={id} note="Sends your prompt to the cloud" onPick={() => web(id)} />) : cloud !== 'unknown' && <SetUp text="Not connected yet" onGo={setUp} />}
      </div>}
    </div>
  )
}

export function ModelPicker() {
  const { kind, model, pick, catalog, scanning, setPage, photoMode, useModel, cloud } = useApp()
  const { open, setOpen, ref, shown, menu } = usePopover(true)
  useAsked('model', setOpen)
  const local = catalog.models.filter(m => m.kind === kind), now = model[kind], web = now.startsWith('cloud:')
  const done = () => setOpen(false), setUp = () => { done(); setPage('settings') }
  return (
    <div className="picker" ref={ref}>
      <Choice open={open} onClick={() => setOpen(!open)} title={`Choose what makes the ${kind === 'image' ? 'image' : 'music'}`} icon={Box} label="Model" value={modelName(now)} />
      {shown && <div {...menu} className={menu.className + ' models-menu'} role="dialog" aria-label="Choose model">
        <h3>On this computer, with ComfyUI</h3>
        {local.map(m => <Row key={m.id} on={m.id === now} name={m.name} note={photoMode && !m.photos && m.workflow !== 'unsupported' ? 'Cannot use photos. Remove the photo to choose it' : details(m)} disabled={m.workflow === 'unsupported' || (!!photoMode && !m.photos)} onPick={() => { pick(m); done() }} />)}
        {!local.length && (scanning ? <p className="none">Looking for models…</p> : <SetUp text={`No ${kind} models found`} onGo={setUp} />)}
        <h3>In the cloud, with FreeLLMAPI</h3>
        <Row on={now === 'cloud:'} name="Auto" note={kind === 'image' ? 'Sends your prompt and photos to the cloud' : 'Uses a music model in FreeLLMAPI'} onPick={() => { useModel(kind, 'cloud:'); done() }} />
        {web && now !== 'cloud:' && <Row on name={now.slice(6)} note="The one you named in Models" onPick={done} />}
        {cloud !== 'ok' && cloud !== 'unknown' && <SetUp text="Not connected yet" onGo={setUp} />}
        <button className="link" onClick={() => { done(); setPage('models') }}>All models</button>
      </div>}
    </div>
  )
}
