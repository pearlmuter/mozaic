import { create } from 'zustand'
import { api, type Asset, type EngineStatus, type Job, type ModelId, type Models, type Op, type Settings, type SetupStatus } from './api'
import { NEUTRAL, type Adjustments, type Histogram } from './develop'

export type Tool = 'create' | 'edit' | 'region' | 'expand' | 'cutout' | 'remix' | 'layout' | 'vectorize' | 'crop' | 'adjust' | 'resize'
export type { ModelId }
// What the top bar switches between: one of the models, or the traditional photo tools, which need none.
export type Workspace = ModelId | 'traditional'

export const MODEL_TOOLS: Record<Workspace, Tool[]> = {
  qwen: ['create', 'edit', 'region', 'expand', 'cutout', 'remix'],
  moss: ['create', 'layout'],
  svg: ['vectorize'],
  traditional: ['crop', 'adjust', 'resize'],
}
export const MODEL_NAMES: Record<ModelId, string> = { qwen: 'Qwen Image 2.1', moss: 'MOSS-Image', svg: 'Unlimited-SVG' }
export const WORKSPACE_NAMES: Record<Workspace, string> = { traditional: 'Edit', qwen: 'Qwen', moss: 'MOSS', svg: 'SVG' }
export const MODELS: ModelId[] = ['qwen', 'moss', 'svg']
export type View = 'studio' | 'library'

export type Sampling = {
  steps: number
  cfg: number
  sampler: string
  scheduler: string
  seed: number
  lockSeed: boolean
  count: number
  negative: string
  loras: { name: string; strength: number }[]
}

export type CreateForm = { prompt: string; aspect: string; megapixels: number; transparent: boolean; customW: number; customH: number }
export type EditForm = { prompt: string; images: string[]; resolution: string; transparent: boolean }
export type RegionForm = {
  image: string | null
  prompt: string
  method: 'outline' | 'mask' | 'repaint'
  references: string[]
  protect: boolean
  grow: number
  feather: number
  strength: number
}
// Sides above 0 grow the canvas, below 0 crop it. `angle` straightens (degrees, clockwise); with `fit` on, the
// frame shrinks to the largest crop of `ratio` (null: the photo's own) that the turned photo still fills.
export type ExpandForm = {
  image: string | null
  left: number
  top: number
  right: number
  bottom: number
  angle: number
  fit: boolean
  ratio: number | null
  leveling: boolean
  prompt: string
  fill: string
  protect: boolean
}
export type CutoutForm = { image: string | null; subject: string }
export type RemixForm = { image: string | null; prompt: string; strength: number; scale: number; useReference: boolean }
export type AdjustForm = Adjustments & { image: string | null; original: boolean }
export type ResizeForm = { image: string | null; width: number; height: number; lock: boolean }

export type MossForm = {
  prompt: string
  negative: string
  aspect: string
  megapixels: number
  customW: number
  customH: number
  checkpoint: 'sft' | 'base'
  turbo: boolean
  steps: number
  cfg: number
  shift: number
  seed: number
  lockSeed: boolean
  count: number
  loras: { name: string; strength: number }[]
}

// Layout boxes are stored in fractions of the canvas (0..1, top-left origin) so they survive size changes.
export type LayoutItem = { id: string; label: 'text' | 'object'; caption: string; text: string; box: [number, number, number, number] }
export type LayoutForm = { summary: string; items: LayoutItem[]; selected: string | null }

// Unlimited-SVG. `kind` picks Baidu's recommended temperature; `temperature` is only sent when `customTemp` is on.
export type SvgKind = 'graphic' | 'diagram' | 'illustration' | 'photo'
export type VectorizeForm = { image: string | null; kind: SvgKind; customTemp: boolean; temperature: number; maxTokens: number; count: number; seed: number }

export type MaskTool = 'brush' | 'eraser' | 'rect' | 'ellipse' | 'lasso'

export type Toast = { id: number; text: string; kind: 'info' | 'error' | 'success' }

type State = {
  view: View
  tool: Tool
  engine: EngineStatus | null
  setup: SetupStatus | null
  activeModel: ModelId
  workspace: Workspace
  engines: Partial<Record<ModelId, EngineStatus>>
  setups: Partial<Record<ModelId, SetupStatus>>
  mossInfo: { loras: string[] } | null
  layoutView: 'edit' | 'result'
  moss: MossForm
  layout: LayoutForm
  vectorize: VectorizeForm
  connected: boolean
  jobs: Job[]
  assets: Asset[]
  assetMap: Record<string, Asset>
  viewing: string | null
  live: string | null // job id the viewer is following
  previews: Record<string, string>
  compare: boolean
  models: Models | null
  settings: Settings | null
  settingsOpen: boolean
  queueOpen: boolean
  pickerFor: null | { title: string; onPick: (id: string) => void }
  toasts: Toast[]
  sampling: Sampling
  create: CreateForm
  edit: EditForm
  region: RegionForm
  expand: ExpandForm
  cutout: CutoutForm
  remix: RemixForm
  adjust: AdjustForm
  resize: ResizeForm
  histogram: Histogram | null
  mask: { tool: MaskTool; size: number; version: number; hasMask: boolean }

  set: (p: Partial<State>) => void
  patch: <K extends 'create' | 'edit' | 'region' | 'expand' | 'cutout' | 'remix' | 'adjust' | 'resize' | 'sampling' | 'mask' | 'moss' | 'layout' | 'vectorize'>(k: K, v: Partial<State[K]>) => void
  toast: (text: string, kind?: Toast['kind']) => void
  upsertAsset: (a: Asset) => void
  removeAsset: (id: string) => void
  upsertJob: (j: Job) => void
  show: (id: string | null) => void
  useImage: (tool: Tool, id: string) => void
  newImage: () => void
  loadAssets: () => Promise<void>
  loadSettings: () => Promise<void>
  loadModels: () => Promise<void>
  applyEngines: (active: ModelId, engines: Partial<Record<ModelId, EngineStatus>>, setups?: Partial<Record<ModelId, SetupStatus>>) => void
  switchModel: (m: ModelId) => Promise<void>
  setWorkspace: (w: Workspace) => void
  run: (op: Op, params: Record<string, any>) => Promise<Job | null>
}

const saved = (() => {
  try {
    return JSON.parse(localStorage.getItem('mozaic.ui') || '{}')
  } catch {
    return {}
  }
})()

let toastId = 0

/** True while any job is running or waiting, so a new one joins the queue. */
export function isBusy() {
  return useStore.getState().jobs.some((j) => j.status === 'running' || j.status === 'queued')
}

// Follow a new job in the viewer, unless it joined a queue: then stay on the running one.
function follow(job: Job, queued: boolean) {
  const s = useStore.getState()
  if (!queued) return s.set({ live: job.id, compare: false })
  const ahead = s.jobs.filter((j) => (j.status === 'running' || j.status === 'queued') && j.id !== job.id).length
  s.toast(`Added to the queue (${ahead} ahead)`, 'success')
}

export const useStore = create<State>((set, get) => ({
  view: 'studio',
  tool: MODEL_TOOLS.traditional.includes(saved.tool) ? saved.tool : 'adjust',
  engine: null,
  setup: null,
  activeModel: 'qwen',
  workspace: 'traditional',
  engines: {},
  setups: {},
  mossInfo: null,
  layoutView: 'edit',
  moss: {
    prompt: '', negative: '', aspect: '1:1', megapixels: 1, customW: 1024, customH: 1024, checkpoint: 'sft', turbo: true,
    steps: 50, cfg: 3, shift: 5, seed: -1, lockSeed: false, count: 1, loras: [],
    ...(saved.moss ?? {}),
  },
  layout: {
    summary: '',
    selected: null,
    items: [],
    ...(saved.layout ?? {}),
  },
  vectorize: { kind: 'graphic', customTemp: false, temperature: 0, maxTokens: 30000, count: 1, seed: -1, ...(saved.vectorize ?? {}), image: null },
  connected: false,
  jobs: [],
  assets: [],
  assetMap: {},
  viewing: null,
  live: null,
  previews: {},
  compare: false,
  models: null,
  settings: null,
  settingsOpen: false,
  queueOpen: false,
  pickerFor: null,
  toasts: [],
  sampling: {
    steps: 30, cfg: 1, sampler: 'euler', scheduler: 'simple', seed: -1, lockSeed: false, count: 1, negative: '', loras: [],
    ...(saved.sampling ?? {}),
  },
  create: { prompt: '', aspect: '1:1', megapixels: 1, transparent: false, customW: 1024, customH: 1024, ...(saved.create ?? {}) },
  edit: { prompt: '', images: [], resolution: 'match', transparent: false },
  region: { image: null, prompt: '', method: 'outline', references: [], protect: true, grow: 8, feather: 12, strength: 1 },
  expand: { image: null, left: 0, top: 0, right: 0, bottom: 0, angle: 0, fit: true, ratio: null, leveling: false, prompt: '', fill: 'blur', protect: true },
  cutout: { image: null, subject: '' },
  remix: { image: null, prompt: '', strength: 0.45, scale: 1, useReference: false },
  adjust: { ...NEUTRAL, image: null, original: false },
  resize: { image: null, width: 0, height: 0, lock: true },
  histogram: null,
  mask: { tool: 'brush', size: 60, version: 0, hasMask: false },

  set: (p) => set(p),
  patch: (k, v) => set((s) => ({ [k]: { ...(s[k] as object), ...v } }) as Partial<State>),
  toast: (text, kind = 'info') => {
    const id = ++toastId
    set((s) => ({ toasts: [...s.toasts, { id, text, kind }] }))
    setTimeout(() => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })), kind === 'error' ? 7000 : 3500)
  },
  upsertAsset: (a) =>
    set((s) => {
      const exists = !!s.assetMap[a.id]
      const assetMap = { ...s.assetMap, [a.id]: a }
      if (a.hidden) return { assetMap }
      const assets = exists ? s.assets.map((x) => (x.id === a.id ? a : x)) : [a, ...s.assets]
      return { assetMap, assets }
    }),
  removeAsset: (id) =>
    set((s) => {
      const assetMap = { ...s.assetMap }
      delete assetMap[id]
      const assets = s.assets.filter((a) => a.id !== id)
      const viewing = s.viewing === id ? (assets[0]?.id ?? null) : s.viewing
      return { assetMap, assets, viewing }
    }),
  upsertJob: (j) =>
    set((s) => {
      const exists = s.jobs.some((x) => x.id === j.id)
      const jobs = exists ? s.jobs.map((x) => (x.id === j.id ? j : x)) : [j, ...s.jobs]
      const out: Partial<State> = { jobs: jobs.slice(0, 200) }
      if (j.status === 'running' && s.live === j.id && s.tool === 'layout') out.layoutView = 'result'
      if (j.status === 'done' && s.live === j.id && j.outputs.length) {
        out.viewing = j.outputs[0]
        out.live = null
        out.layoutView = 'result'
      }
      if ((j.status === 'error' || j.status === 'cancelled') && s.live === j.id) out.live = null
      if (j.status !== 'running' && s.previews[j.id]) {
        const previews = { ...s.previews }
        delete previews[j.id]
        out.previews = previews
      }
      return out
    }),
  show: (id) => set({ viewing: id, live: null, compare: false, layoutView: 'result' }),
  useImage: (tool, id) => {
    const s = get()
    if (tool === 'edit') s.patch('edit', { images: [id, ...s.edit.images.filter((x) => x !== id)].slice(0, 10) })
    else if (tool === 'region') s.patch('region', { image: id })
    else if (tool === 'expand' || tool === 'crop') s.patch('expand', { image: id, left: 0, top: 0, right: 0, bottom: 0, angle: 0, ratio: null, leveling: false, ...(tool === 'crop' ? { fit: true } : {}) })
    else if (tool === 'adjust') s.patch('adjust', { image: id, original: false })
    else if (tool === 'resize') s.patch('resize', { image: id, width: 0, height: 0 })
    else if (tool === 'cutout') s.patch('cutout', { image: id })
    else if (tool === 'remix') s.patch('remix', { image: id })
    else if (tool === 'vectorize') s.patch('vectorize', { image: id })
    const workspace = MODEL_TOOLS.traditional.includes(tool) ? 'traditional' : s.workspace === 'traditional' ? s.activeModel : s.workspace
    set({ tool, workspace, view: 'studio', viewing: id, live: null, compare: false })
  },
  // A blank stage for the next prompt; the previous image stays in the library and the prompt is kept to tweak.
  newImage: () => {
    const s = get()
    set({ tool: s.workspace === 'traditional' || s.tool === 'layout' ? s.tool : 'create', view: 'studio', viewing: null, live: null, compare: false, layoutView: 'edit' })
    requestAnimationFrame(() => window.dispatchEvent(new Event('mozaic:focus-prompt')))
  },
  loadAssets: async () => {
    const res = await api.assets({ limit: 400 })
    const assetMap: Record<string, Asset> = { ...get().assetMap }
    res.items.forEach((a) => (assetMap[a.id] = a))
    set({ assets: res.items, assetMap, viewing: get().viewing ?? (get().assets.length ? null : (res.items[0]?.id ?? null)) })
  },
  loadSettings: async () => set({ settings: await api.settings() }),
  loadModels: async () => {
    try {
      if (get().activeModel === 'moss') set({ mossInfo: await api.mossInfo() })
      else if (get().activeModel === 'qwen') set({ models: await api.models() })
    } catch {
      /* engine not ready yet */
    }
  },
  applyEngines: (active, engines, setups) => {
    const s = get()
    const allEngines = { ...s.engines, ...engines }
    const allSetups = { ...s.setups, ...(setups ?? {}) }
    const out: Partial<State> = { activeModel: active, engines: allEngines, setups: allSetups, engine: allEngines[active] ?? null, setup: allSetups[active] ?? null }
    // The traditional tools don't depend on the model, so a model change leaves that workspace alone.
    if (s.workspace !== 'traditional') {
      out.workspace = active
      if (!MODEL_TOOLS[active].includes(s.tool)) out.tool = MODEL_TOOLS[active][0]
    }
    set(out)
  },
  switchModel: async (m) => {
    const s = get()
    if (s.workspace !== m) set({ workspace: m, tool: MODEL_TOOLS[m].includes(s.tool) ? s.tool : MODEL_TOOLS[m][0] })
    if (s.activeModel === m) return
    s.applyEngines(m, {})
    try {
      const r = await api.setModel(m)
      if (r.switch_after) {
        // The running job keeps its model; the switch follows when it's done. Its tools are ready meanwhile.
        set({ workspace: m })
        return s.toast(`${MODEL_NAMES[m]} loads when the running job finishes`, 'info')
      }
      get().applyEngines(r.active_model, r.engines)
      get().loadModels()
    } catch (e: any) {
      s.toast(e.message, 'error')
    }
  },
  setWorkspace: (w) => {
    if (w !== 'traditional') return void get().switchModel(w)
    const s = get()
    set({ workspace: w, view: 'studio', tool: MODEL_TOOLS.traditional.includes(s.tool) ? s.tool : 'adjust' })
  },
  run: async (op, params) => {
    const s = get()
    if (params.model === 'moss' || params.model === 'svg') {
      try {
        const busy = isBusy()
        const job = await api.submit(op, params)
        s.upsertJob(job)
        follow(job, busy)
        if (params.model === 'moss' && !s.moss.lockSeed && s.moss.seed !== -1) s.patch('moss', { seed: -1 })
        return job
      } catch (e: any) {
        s.toast(e.message, 'error')
        return null
      }
    }
    const smp = s.sampling
    const full = {
      steps: smp.steps, cfg: smp.cfg, sampler: smp.sampler, scheduler: smp.scheduler,
      seed: smp.seed, count: smp.count, negative_prompt: smp.negative, loras: smp.loras,
      ...params,
    }
    try {
      const busy = isBusy()
      const job = await api.submit(op, full)
      s.upsertJob(job)
      // Plain crops come back already done: open the result in Expand, ready to crop or straighten again.
      if (job.status === 'done' && job.outputs[0]) {
        await ensureAsset(job.outputs[0])
        get().useImage(s.tool, job.outputs[0])
        return job
      }
      if (job.status === 'error') throw new Error(job.error ?? 'Failed')
      follow(job, busy)
      if (!smp.lockSeed && smp.seed !== -1) s.patch('sampling', { seed: -1 })
      return job
    } catch (e: any) {
      s.toast(e.message, 'error')
      return null
    }
  },
}))

// Persist a few UI preferences between launches.
useStore.subscribe((s) => {
  try {
    localStorage.setItem('mozaic.ui', JSON.stringify({ tool: s.tool, sampling: s.sampling, create: s.create, moss: s.moss, layout: { ...s.layout, selected: null }, vectorize: { ...s.vectorize, image: null } }))
  } catch {
    /* storage unavailable */
  }
})

export function assetOf(id: string | null | undefined): Asset | undefined {
  return id ? useStore.getState().assetMap[id] : undefined
}

export async function ensureAsset(id: string) {
  const s = useStore.getState()
  if (s.assetMap[id]) return s.assetMap[id]
  const a = await api.asset(id)
  s.upsertAsset(a)
  return a
}
