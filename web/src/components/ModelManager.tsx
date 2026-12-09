import { useEffect } from 'react'
import { AlertTriangle, Check, Download, Loader2, Pause, Play, RotateCcw, Trash2 } from 'lucide-react'
import { api, type SetupStatus } from '../api'
import { MODEL_NAMES, MODELS, useStore, type ModelId } from '../store'

const gb = (b: number) => `${(b / 1e9).toFixed(b >= 10e9 ? 0 : 1)} GB`

const ABOUT: Record<ModelId, string> = {
  qwen: 'Create and edit: every Qwen tool (Create, Edit, Region, Expand, Cut out, Remix).',
  moss: 'Text to image and Layout, with strong text rendering.',
  svg: 'Vectorize: turns any image into editable SVG code.',
}

/** Settings › Models on this Mac: each model downloads and deletes on its own. */
export function ModelManager() {
  const setups = useStore((s) => s.setups)
  const activeModel = useStore((s) => s.activeModel)
  const mode = useStore((s) => s.settings?.comfy_mode ?? s.engines.qwen?.mode)
  const toast = useStore((s) => s.toast)
  useEffect(() => {
    // The setup states from the event stream can be stale for models nobody touched; fetch fresh ones.
    Promise.all(MODELS.map((m) => api.setup(m).then((st) => [m, st] as const))).then((all) =>
      useStore.getState().applyEngines(useStore.getState().activeModel, {}, Object.fromEntries(all)),
    )
  }, [])

  const remove = async (m: ModelId, st: SetupStatus) => {
    const extra = m === 'qwen' ? ' Files shared with another app (like Comfy Desktop) stay in that app.' : ''
    if (!confirm(`Delete ${MODEL_NAMES[m]} from this Mac? This frees about ${gb(st.installed_bytes + (st.engine_ready ? st.engine_size : 0))}. You can download it again here any time.${extra}`)) return
    try {
      const r = await api.setupRemove(m)
      const s = useStore.getState()
      s.applyEngines(r.active_model, r.engines, { [m]: r.setup })
      toast(`${MODEL_NAMES[m]} deleted`, 'success')
    } catch (e: any) {
      toast(e.message, 'error')
    }
  }

  return (
    <div className="model-list">
      {MODELS.map((m) => {
        const st = setups[m]
        if (!st) return null
        const managed = m !== 'qwen' || mode === 'bundled' || mode === undefined
        const ready = st.state === 'ready'
        const running = st.state === 'running'
        const partial = !ready && st.installed_bytes > 0
        const pct = st.to_download ? st.downloaded / st.to_download : st.engine_progress
        return (
          <div key={m} className="model-row">
            <div className="model-row-main">
              <div className="model-row-name">
                <b>{MODEL_NAMES[m]}</b>
                {activeModel === m && <span className="badge">Loaded</span>}
              </div>
              <span className="hint">{ABOUT[m]}</span>
              <span className="hint">
                {!managed
                  ? 'Runs on your own ComfyUI, so its files are managed there.'
                  : ready
                    ? `Installed · ${gb(st.installed_bytes)}${st.engine_ready ? ` + ${gb(st.engine_size)} engine` : ''}`
                    : running
                      ? `${st.detail || 'Installing'} · ${Math.round(pct * 100)}%`
                      : partial
                        ? `Partly downloaded · ${gb(st.installed_bytes)} of ${gb(st.total_bytes)}`
                        : `Not installed · about ${gb(st.total_bytes)}`}
              </span>
              {running && (
                <div className="bar wide">
                  <i style={{ width: `${Math.round(pct * 100)}%` }} />
                </div>
              )}
              {st.error && (
                <span className="hint err">
                  <AlertTriangle size={12} style={{ verticalAlign: -2 }} /> {st.error}
                </span>
              )}
            </div>
            {managed && (
              <div className="row" style={{ gap: 6 }}>
                {running ? (
                  <button className="btn sm" onClick={() => api.setupCancel(m)}>
                    <Pause size={13} /> Pause
                  </button>
                ) : ready ? (
                  <span className="hint" title="Installed">
                    <Check size={15} color="var(--accent)" />
                  </span>
                ) : (
                  <button className="btn sm primary" onClick={() => api.setupStart(m).catch((e) => toast(e.message, 'error'))}>
                    {st.error ? <RotateCcw size={13} /> : partial ? <Play size={13} /> : <Download size={13} />}
                    {st.error ? 'Retry' : partial ? 'Resume' : 'Download'}
                  </button>
                )}
                {(ready || partial) && !running && (
                  <button className="btn sm ghost icon danger" title={`Delete ${MODEL_NAMES[m]}`} onClick={() => remove(m, st)}>
                    <Trash2 size={14} />
                  </button>
                )}
                {running && <Loader2 size={14} className="spin" />}
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
