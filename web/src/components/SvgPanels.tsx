import { Dice5 } from 'lucide-react'
import { useStore, type SvgKind } from '../store'
import { Details, ImageSlot, Seg, Slider, Toggle } from './ui'

// Baidu's guidance for Unlimited-SVG: keep the temperature low (0–0.3) where geometry and text must stay exact,
// raise it (0.5–0.8) for photos and natural scenes, where greedy decoding tends to loop. Mirrors jobs.SVG_KINDS.
export const SVG_KINDS: { v: SvgKind; label: string; temperature: number; hint: string }[] = [
  { v: 'graphic', label: 'Logo / icon', temperature: 0, hint: 'Logos, icons, flat art and UI. Exact shapes, colours and text; the same result every time.' },
  { v: 'diagram', label: 'Diagram', temperature: 0.2, hint: 'Charts, diagrams, CAD drawings, screenshots and text-heavy images. Precise geometry and labels.' },
  { v: 'illustration', label: 'Illustration', temperature: 0.4, hint: 'Drawings, comics and detailed artwork. A little freedom keeps long drawings from repeating.' },
  { v: 'photo', label: 'Photo', temperature: 0.7, hint: 'Photos and natural scenes, redrawn as a vector illustration. Lower temperatures tend to get stuck repeating.' },
]

export function svgTemperature(f: { kind: SvgKind; customTemp: boolean; temperature: number }) {
  return f.customTemp ? f.temperature : (SVG_KINDS.find((k) => k.v === f.kind)?.temperature ?? 0)
}

function Title() {
  return (
    <div className="panel-title">
      <div>
        <h2>
          Vectorize <span className="model-tag">SVG</span>
        </h2>
        <p>Redraw any image as clean, editable SVG code</p>
      </div>
    </div>
  )
}

export function VectorizePanel() {
  const f = useStore((s) => s.vectorize)
  const patch = useStore((s) => s.patch)
  const p = (v: Partial<typeof f>) => patch('vectorize', v)
  const kind = SVG_KINDS.find((k) => k.v === f.kind) ?? SVG_KINDS[0]
  const temp = svgTemperature(f)
  return (
    <>
      <Title />
      <ImageSlot big id={f.image} label="Image to vectorize" onSet={(id) => (p({ image: id }), useStore.getState().show(id))} />
      <div className="field">
        <label>What kind of image is it?</label>
        <Seg
          wrap
          value={f.kind}
          options={SVG_KINDS.map((k) => ({ v: k.v, label: k.label, title: `Temperature ${k.temperature}` }))}
          onChange={(v) => p({ kind: v })}
        />
        <span className="hint">
          {kind.hint} Recommended temperature <b>{kind.temperature}</b>.
        </span>
      </div>
      <Toggle on={f.customTemp} onChange={(v) => p({ customTemp: v, temperature: v ? f.temperature || kind.temperature : f.temperature })} label="Set the temperature myself" hint="0–0.3 keeps detail exact · 0.5–0.8 for photos and scenes" />
      {f.customTemp && <Slider label="Temperature" value={f.temperature} min={0} max={1.2} step={0.05} onChange={(v) => p({ temperature: v })} format={(v) => (v === 0 ? '0 · greedy' : v.toFixed(2))} />}
      {temp > 0 ? (
        <Slider label="Variations" value={f.count} min={1} max={4} step={1} onChange={(v) => p({ count: v })} />
      ) : (
        <span className="hint">At temperature 0 the result is deterministic, so there is one version.</span>
      )}
      <div className="tip">
        Unlimited-SVG writes real SVG code (named groups, paths, gradients and text you can edit) rather than tracing pixels. It runs at about 100–200 tokens a second on Apple Silicon: a logo takes seconds,
        a detailed photo one to three minutes. Watch it draw live; the result is saved in the library as an <b>.svg</b>.
      </div>
      <Details title="Advanced">
        <Slider label="Token limit" value={f.maxTokens} min={2000} max={30000} step={1000} onChange={(v) => p({ maxTokens: v })} format={(v) => v.toLocaleString()} />
        <span className="hint">The longest SVG it may write. Detailed photos use 10,000–20,000 tokens; a drawing cut off at the limit is closed up and kept.</span>
        {temp > 0 && (
          <div className="field">
            <label>Seed</label>
            <div className="row" style={{ gap: 6 }}>
              <input type="number" value={f.seed} onChange={(e) => p({ seed: Number(e.target.value) })} />
              <button className="btn sm ghost icon" title="Random each time" onClick={() => p({ seed: -1 })}>
                <Dice5 size={14} />
              </button>
            </div>
            <span className="hint">-1 picks a new one each run.</span>
          </div>
        )}
      </Details>
    </>
  )
}

export function runVectorize() {
  const s = useStore.getState()
  const f = s.vectorize
  const temperature = svgTemperature(f)
  return s.run('vectorize', {
    model: 'svg',
    image: f.image,
    kind: f.kind,
    temperature,
    max_tokens: f.maxTokens,
    count: temperature > 0 ? f.count : 1,
    seed: temperature > 0 ? f.seed : -1,
  })
}

export function canRunVectorize(): string | null {
  return useStore.getState().vectorize.image ? null : 'Choose an image'
}
