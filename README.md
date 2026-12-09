<p align="center">
  <img src="web/public/mark.png" width="112" alt="Mozaic">
</p>

<h1 align="center">Mozaic</h1>

<p align="center">
  A local image studio for the Mac: create, edit, crop and straighten images with open models,<br>
  <b>Qwen Image 2.1</b> and <b>MOSS-Image</b>, and turn any image into editable SVG with <b>Unlimited-SVG</b>,<br>
  all on your own machine. AI agents can use it too, over MCP. Free and open source (MIT).
</p>

---

- **Everything runs locally.** No account, no cloud, no per-image cost. Your images stay in `~/Pictures/Mozaic`.
- **Self-contained.** One app. On first launch it installs its own engine and downloads the models, and
  you never deal with Python, ComfyUI or a terminal.
- **Three models, one switch.** Qwen Image 2.1 for generation and every kind of editing; MOSS-Image for
  generation with strong text rendering and layout-to-image; Unlimited-SVG to redraw images as SVG code.
  Only one is loaded at a time, and you download only the ones you want.
- **No filtering.** Neither model has a safety checker, and Mozaic adds no filtering or prompt rewriting.
- **Built for agents as well as people.** An MCP server lets Claude Code, Claude Desktop or any MCP client
  create and edit images, and their jobs show up live in the app.

## Install

**You need:** a Mac with Apple Silicon, macOS 14 or later, and disk space for the models you pick:
about 20 GB for Qwen, 21 GB for MOSS-Image and 7 GB for Unlimited-SVG. Qwen and MOSS want 32 GB of
memory or more (they run on less, but slowly); Unlimited-SVG is happy with 16 GB.

### Build it from GitHub

Mozaic is open source under the MIT licence. To build the app yourself you need
[uv](https://docs.astral.sh/uv/), [Node.js](https://nodejs.org) and the Xcode command line tools
(`xcode-select --install`):

```bash
git clone https://github.com/pearlmuter/mozaic.git
cd mozaic
scripts/build_app.sh
```

This makes `dist/Mozaic.app` (and a `.dmg`). Drag the app to Applications and open it.

### Install the app

1. Download `Mozaic-<version>.dmg` (or build it as above) and drag Mozaic to Applications.
2. Open it. The build isn't signed with an Apple Developer ID, so macOS blocks it the first time: go to
   **System Settings › Privacy & Security** and click **Open Anyway** (or run
   `xattr -dr com.apple.quarantine /Applications/Mozaic.app`).
3. The first launch sets up Python (about a minute), then shows a setup screen while it installs the
   engine (about 2 GB) and downloads Qwen Image 2.1 (about 17 GB) from Hugging Face. Downloads resume if
   interrupted and are checked against their SHA-256.

Picking **MOSS-Image** in the top bar the first time installs its MLX engine (about 0.4 GB) and downloads
its weights (about 20 GB). Picking **SVG** does the same for Unlimited-SVG (about 0.5 GB of engine and
6.7 GB of weights).

### Choose your models

**Settings › Models on this Mac** lists every model with its size. **Download** fetches one on its own
(you don't have to use the top bar), **Pause** and **Resume** work mid-download, and the bin icon
deletes a model and its engine to free the space; you can download it again any time. Files Mozaic
borrowed from another app by hard link stay in that app.

If the model files are already on your Mac (from Comfy Desktop, for example), Mozaic hard-links them
instead of downloading: no download, no extra disk space, and Mozaic keeps working if the other app is
uninstalled.

## What it does

### Qwen Image 2.1

| Tool | What it's for |
| --- | --- |
| **Create** | Text to image at any aspect ratio up to native 2K, 1–8 images per run, and transparent PNGs from text. |
| **Edit** | Instruction editing with up to 10 images. `<image1>` is edited and `<image2>`… are references: outfit swaps, product placement, group shots from portraits, style transfer. |
| **Region** | Paint a mask (brush, eraser, rectangle, ellipse, lasso) and change only that area. Three methods: a red **outline** marked on the image, a separate **mask image**, or classic latent **repaint** with a strength slider. "Protect the rest" keeps every pixel outside the mask exact. |
| **Expand** | Crop, straighten and outpaint in one tool. Drag the edges in to crop or out to grow, pick an aspect, and straighten with a slider or by drawing a line along the horizon. Crops and straightens apply instantly at full resolution; only new canvas goes to the model, starting as a blurred stretch of the image, with the original pixels kept. |
| **Cut out** | Background removal, or "keep only the red car", with a real alpha channel. |
| **Remix** | Variations and upscaling (image to image with a strength slider, up to about 2048×2048). Restyling works best in Edit. |

### MOSS-Image

OpenMOSS's 5B text-to-image model, run with [moss-image-mlx](https://github.com/felix-ab/moss-image-mlx).
It only generates images (no editing), but it renders long text in English and Chinese well.

| Tool | What it's for |
| --- | --- |
| **Create** | Prompts up to 4K tokens with a real negative prompt, SFT or Base checkpoint, Turbo (about 6× faster, SFT only), steps / CFG / shift, LoRAs, 256² to 1456². |
| **Layout** | Draw text and object boxes on a canvas, and MOSS composes the image around them. |

SFT is the polished fine-tune; Base is the rawer, less curated pretrained model.

### Unlimited-SVG

Baidu's [Unlimited-SVG](https://github.com/baidu/Unlimited-SVG) (MIT) redraws an image as structured,
editable SVG code: named groups, paths, gradients and real text, not a bitmap trace. It handles logos,
icons, charts, diagrams, CAD drawings, illustrations and photos (as a vector illustration) up to
2048×2048. It runs on Apple's GPU through [unlimited-svg-mlx](https://github.com/Anionex/unlimited-svg-mlx),
an MLX port that loads Baidu's original weights: about 100–200 tokens a second on an M1 Max, so a logo
takes seconds and a detailed photo one to three minutes. (Baidu's own code needs an NVIDIA GPU; PyTorch
on the Mac managed about 5 tokens a second.)

| Tool | What it's for |
| --- | --- |
| **Vectorize** | Pick the kind of image and Mozaic uses Baidu's recommended temperature: **Logo / icon** 0, **Diagram** 0.2, **Illustration** 0.4, **Photo** 0.7. Low temperatures keep geometry and text exact; photos need more, or the model starts repeating itself. You can set the temperature yourself, ask for variations, and change the token limit. The SVG draws live as it is written. |

The result is an `.svg` in the library. Copy pastes it as SVG (into Figma, Illustrator or a code editor),
and Save as… exports the `.svg`. Mozaic also keeps a PNG rendering of it, so SVGs work as inputs to every
other tool. If the model gets stuck repeating, Mozaic stops it and keeps what it drew so far, with a note.

### Edit

The first switch in the top bar, and where the app opens. These are plain photo tools that need no
model, so they work while the queue keeps generating. The toolbar above the image rotates it 90° left
or right. Pasted or dropped HEIC photos are converted to JPEG on import. The main button saves your edit as a
copy; ⌘S saves it over the image you're editing, and the previous version goes to the Trash.

| Tool | What it's for |
| --- | --- |
| **Crop** | Aspect presets or a free crop by dragging the edges, straighten with a slider or a drawn level line, and rotate 90° or flip. Instant, at full resolution. |
| **Adjust** | Exposure, contrast, highlights, shadows, whites, blacks; temperature, tint, vibrance, saturation, hue and black & white; clarity and sharpening; vignette and grain. A live histogram, **Auto** tone, and **Original** (or `\`) to compare. Double-click a slider to reset it. |
| **Resize** | Scale by percent, to a long edge, or to an exact width and height. |

Each tool saves a new image and keeps the original. An adjusted image remembers its settings: **Reuse
these settings** opens the original in Adjust with them, ready to tweak.

### The queue

Jobs run one at a time. While one is running, the Generate button becomes **Add to queue**, so you can
line up more images and edits while you wait, and the viewer stays on the job that's running. The
**Queue** button in the top bar shows what's running, everything waiting in order, and recent
results. Drag waiting jobs to change their order. **Pause** holds a waiting job until you resume it.
Pausing the running job stops it and puts it back first in line: it keeps the images it finished, and
the one in progress starts over. Each job shows an estimate of how long it takes and when it starts,
learned from how long past jobs took on this Mac. Jobs that were waiting when Mozaic quit come back
paused. Switching models while a job runs waits for it to finish, since only one model is loaded at a
time. Jobs queued by an AI agent wait in the same queue and are marked **Agent**. Crops and
straightens skip the queue: they're instant.

### And also

Live previews while Qwen samples, before/after compare, reuse any image's settings
with the seed locked, a library you can star, search and filter, drag-and-drop or paste images anywhere,
and LoRA support (anything in `models/loras`).

### Keys

| | |
| --- | --- |
| `⌘↵` run · `⌘N` new image · `⌘L` library · `⌘,` settings | `1`–`6` switch tools |
| `←` `→` browse · `S` star · `C` compare · `F` fit to window | Painting: `B` brush, `E` eraser, `R` rectangle, `O` ellipse, `L` lasso, `[` `]` size, `⌘Z` undo, space to pan |

## Speed

On an M1 Max (64 GB):

- **Qwen Image 2.1** (int8), measured per sampling step, plus roughly a minute to load the model for the
  first job:

  | Job | Per step | 45 steps | Memory (ComfyUI) |
  | --- | --- | --- | --- |
  | Generate, 1 MP | 18 s | about 14 min | 18 GB |
  | Generate, 4.2 MP (2752×1536) | 101 s | about 1¼ h | 24 GB |
  | Cut out or edit a 3.4 MP photo | 133 s | about 1¾ h | 41 GB |

  Edits cost more than their size suggests because the model also attends over the input image. For a
  quick result, pick a smaller **Output size** or fewer steps.
- **MOSS-Image**: a 1 MP image takes about 2½ minutes with Turbo and 12–15 minutes at the official
  50 steps.
- **Unlimited-SVG**: about 100–200 tokens a second and about 7 GB of memory. A logo (a few hundred
  tokens) takes seconds; a detailed photo (15,000 tokens) about two minutes.

Mozaic caps how much memory the GPU side may use below the Mac's RAM, and keeps an edit's cached
reference image in ordinary RAM (int8 above 2 MP), so a large job runs without swapping. A job too big
for the Mac stops with an out-of-memory message instead of grinding for hours. When other apps fill the
memory, steps still slow down; **Settings › Free memory** unloads the models between sessions.

## Use it from an AI agent (MCP)

While Mozaic is open, its MCP endpoint is `http://127.0.0.1:47811/mcp`:

```bash
claude mcp add --transport http mozaic http://127.0.0.1:47811/mcp
```

Or over stdio, which also works when Mozaic is closed: it starts a headless Mozaic that quits after
30 idle minutes. **Settings › MCP** shows the exact command for your install, and for the app it is:

```bash
claude mcp add mozaic -- "$HOME/Library/Application Support/Mozaic/runtime/venv/bin/python" -m mozaic mcp
```

**Tools:** `generate_image` (with `model`: `qwen` or `moss`), `generate_layout` (MOSS), `edit_image`,
`edit_region`, `expand_image` (also crops and straightens), `remove_background`, `remix_image`,
`vectorize_image` (Unlimited-SVG: `kind` sets the recommended temperature, `return_svg` returns the code),
`list_jobs`, `wait_for_jobs`, `get_job`, `cancel_job`, `pause_job`, `resume_job`, `move_job`, `list_images`, `get_image`, `import_image`,
`set_favorite` and `mozaic_status`, plus a `mozaic://guide` resource with prompting tips.

Image arguments take a library id, an absolute path, a URL or a data URI. Tools wait for the result,
sending progress notifications, and return file paths plus small previews.

### Batches and overnight work

An agent can queue many jobs at once by calling the tools with `wait: false`. Each call returns a job
id and its place in the queue straight away. `wait_for_jobs` then returns as soon as the next job
finishes, with its images, so the agent can review each result and queue fixes while the rest keep
running. `list_jobs` shows the queue with time estimates, `cancel_job` removes one job from it,
`pause_job` and `resume_job` hold a job and let it go again, and `move_job` changes its place in line.

Over stdio, Mozaic can also tell an idle Claude Code session when a job it queued has finished, using
Claude Code's [channels](https://code.claude.com/docs/en/channels) (a research preview). Start Claude
Code with Mozaic's channel enabled (`mozaic` is the name you gave the server in `claude mcp add`):

```bash
claude --dangerously-load-development-channels server:mozaic
```

Each finished job then arrives in the session as a message with its job id, and Claude can pick up the
images and carry on, even overnight. Without the flag, everything else works the same, and agents use
`wait_for_jobs`.

## Where things live

- **Images:** `~/Pictures/Mozaic/YYYY-MM/`, with painted masks and other inputs in `.inputs/`.
  Deleting an image in Mozaic moves the file to the Trash.
- **Everything else** (engine, models, Python, index, thumbnails, settings and logs):
  `~/Library/Application Support/Mozaic/`.

**Uninstall:** delete Mozaic.app and `~/Library/Application Support/Mozaic`. Your images stay in
`~/Pictures/Mozaic`.

## Build from source

You need [uv](https://docs.astral.sh/uv/), Node.js and the Xcode command line tools.

```bash
scripts/build_app.sh
```

This builds `dist/Mozaic.app` and `dist/Mozaic-<version>.dmg`. The app carries the backend source, the
web UI and the uv installer; everything else is installed on first launch, so the `.dmg` is about 20 MB.

To ship a signed, notarized build:

```bash
MOZAIC_SIGN_ID="Developer ID Application: Your Name (TEAMID)" MOZAIC_NOTARY_PROFILE=mozaic scripts/build_app.sh
```

`MOZAIC_NOTARY_PROFILE` is a profile saved with `xcrun notarytool store-credentials`.

**Development:** `uv run mozaic serve` runs the server from source on http://127.0.0.1:47811, and
`npm --prefix web run dev` serves the UI with hot reload on :5178. `uv run python scripts/mcp_smoke.py http`
checks the MCP endpoint.

### Layout

- `src/mozaic/`: the Python backend.
  - `installer.py`: engine installs, model downloads and deletes for each model, pinned in `engine/`.
  - `comfy.py`: runs and talks to ComfyUI.
  - `moss.py`: worker-process engines (MOSS-Image and Unlimited-SVG) and model switching.
  - `moss_worker.py` and `svg_worker.py`: the workers, run in each engine's own Python.
  - `graphs.py`: the Qwen 2.1 workflows, built from ComfyUI core nodes.
  - `jobs.py`: the queue and operations.
  - `estimate.py`: queue time estimates, calibrated from past jobs.
  - `library.py`: the image library.
  - `imaging.py`: masks, outlines, cropping, straightening and compositing.
  - `server.py`: the HTTP API and events.
  - `mcp_server.py`: the MCP server.
- `web/`: the React UI. `web/src/develop.ts` is the WebGL shader behind Edit › Adjust.
- `macos/main.swift`: the native window.
- `scripts/`: build, icon and MCP smoke-test scripts.

## Licences

Mozaic's own code is released under the [MIT licence](LICENSE).

Mozaic ships none of the models or engines below in the app. Each user's Mac downloads them on first
use from their official sources, and each keeps its own licence. **Settings › Licences** lists them in
the app too.

| Component | Licence | Notes |
| --- | --- | --- |
| [Qwen Image 2.1](https://huggingface.co/Qwen/Qwen-Image-2.1) | [Qwen Research License Agreement](https://huggingface.co/Qwen/Qwen-Image-2.1/blob/main/LICENSE) | **Non-commercial research and evaluation only.** Commercial use needs a separate licence from the Qwen team. |
| [MOSS-Image](https://github.com/OpenMOSS/MOSS-Image) and its Turbo adapters | Apache-2.0 | Includes the Qwen3.5-9B text encoder (Alibaba Cloud) and the FLUX.2 VAE and small decoder (Black Forest Labs), both Apache-2.0. |
| [moss-image-mlx](https://github.com/felix-ab/moss-image-mlx) | Apache-2.0 | |
| [Unlimited-SVG](https://github.com/baidu/Unlimited-SVG) (Baidu ERNIE Multimodal Team) | MIT | Built on DeepSeek-OCR (MIT). |
| [unlimited-svg-mlx](https://github.com/Anionex/unlimited-svg-mlx) | MIT | Uses [MLX-VLM](https://github.com/Blaizzy/mlx-vlm) (MIT). |
| [resvg](https://github.com/linebender/resvg) (via resvg-py) | Apache-2.0 / MIT | Renders SVG previews. |
| [MLX](https://github.com/ml-explore/mlx) and mlx-lm | MIT | |
| [ComfyUI](https://github.com/Comfy-Org/ComfyUI) | GPL-3.0 | Downloaded from its official release and run as a separate program. |
| [PyTorch](https://github.com/pytorch/pytorch) | BSD-3-Clause | |

Qwen is licensed under the Qwen RESEARCH LICENSE AGREEMENT, Copyright (c) 2026 Hangzhou Tongyi
Laboratory Technology Co., Ltd. All Rights Reserved.

Mozaic is an independent project and is not affiliated with Alibaba, the Qwen team, OpenMOSS, Baidu or
Comfy Org.
