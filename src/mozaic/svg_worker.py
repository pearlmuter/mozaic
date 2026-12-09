"""Unlimited-SVG worker. Runs in the SVG engine's own Python (MLX + unlimited-svg-mlx), not in mozaic's.

Protocol: one JSON object per line.
  stdin:  {"cmd": "vectorize", "id": ..., "config": {"model_dir": ...}, "request": {...}, "output": "/path.svg"}
          {"cmd": "cancel", "id": ...}
          {"cmd": "unload"}
  stdout: {"type": "ready"} once, then per job
          {"type": "phase"|"progress"|"partial"|"done"|"error"|"cancelled", "id": ...}
The request: {"image": path, "temperature": 0..2, "max_tokens": n, "seed": n}. "done" carries the SVG path, a
PNG rendering of it (same name, .png) at the source image's size, the token count and whether it was cut off.

Baidu's reference code needs CUDA. On the Mac the model runs on Metal through unlimited-svg-mlx, a port that
loads Baidu's original checkpoint directly (PyTorch on MPS managed ~5 tokens/s; this does 100-200).
"""

from __future__ import annotations

import json
import math
import re
import sys
import threading
import time
import traceback
from pathlib import Path
from queue import Queue

_out_lock = threading.Lock()
_proto = sys.stdout  # the protocol channel; main() points sys.stdout at the log so the model's prints stay out

SIDE = 2048  # the model sees the image fitted onto a gray 2048² square


def send(**msg) -> None:
    with _out_lock:
        _proto.write(json.dumps(msg) + "\n")
        _proto.flush()


# ---------- SVG text handling (no model needed) ----------

_TAG = re.compile(r"<(/?)([A-Za-z][\w:.-]*)((?:\"[^\"]*\"|'[^']*'|[^'\">])*?)(/?)>|<!--.*?-->|<!\[CDATA\[.*?\]\]>",
                  re.S)


def close_partial(text: str) -> str | None:
    """Turns an SVG that is still being written into a well-formed one: drops the unfinished tail and closes
    every element still open. Used for the live preview and for an SVG cut off by the token limit."""
    start = text.find("<svg")
    if start < 0:
        return None
    body = text[start:]
    stack: list[str] = []
    end = 0
    for m in _TAG.finditer(body):
        end = m.end()
        if m.group(2) is None:
            continue
        closing, name, selfclose = m.group(1), m.group(2), m.group(4)
        if closing:
            while stack and stack[-1] != name:
                stack.pop()
            if stack:
                stack.pop()
            if not stack:
                return body[:end]
        elif not selfclose:
            stack.append(name)
    if not stack:
        return None
    out = body[:end]
    return out + "".join(f"</{n}>" for n in reversed(stack))


def _num(v: str | None) -> float | None:
    if v is None:
        return None
    m = re.match(r"\s*([-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?)", v)
    return float(m.group(1)) if m else None


def fit_to_source(svg: str, width: int, height: int) -> str:
    """The model draws on the padded 2048² square. Crops the SVG's viewBox back to where the source image
    sits on that square, and sizes it like the source, so the gray padding bars are gone."""
    m = re.match(r"<svg\b((?:\"[^\"]*\"|'[^']*'|[^'\">])*)>", svg)
    if not m:
        return svg
    attrs = m.group(1)

    def attr(name: str) -> str | None:
        a = re.search(rf"\s{name}\s*=\s*([\"'])(.*?)\1", attrs, re.S)
        return a.group(2) if a else None

    vb = attr("viewBox")
    if vb:
        try:
            vx, vy, vw, vh = (float(x) for x in re.split(r"[\s,]+", vb.strip())[:4])
        except ValueError:
            return svg
    else:
        vw, vh = _num(attr("width")) or SIDE, _num(attr("height")) or SIDE
        vx = vy = 0.0
    scale = SIDE / max(width, height)
    iw, ih = width * scale, height * scale  # the image on the 2048² square
    ox, oy = (SIDE - iw) / 2, (SIDE - ih) / 2
    sx, sy = vw / SIDE, vh / SIDE
    new_vb = f"{vx + ox * sx:.2f} {vy + oy * sy:.2f} {iw * sx:.2f} {ih * sy:.2f}"
    attrs = re.sub(r"\s(viewBox|width|height|preserveAspectRatio)\s*=\s*([\"']).*?\2", "", attrs, flags=re.S)
    head = f'<svg{attrs} viewBox="{new_vb}" width="{width}" height="{height}">'
    if "xmlns=" not in attrs:
        head = head.replace("<svg", '<svg xmlns="http://www.w3.org/2000/svg"', 1)
    return head + svg[m.end():]


def extract_svg(raw: str) -> tuple[str | None, bool]:
    """The finished SVG in the model's output, or a closed-up partial one (second value True)."""
    m = re.search(r"<svg\b.*?</svg>", raw, re.S)
    if m:
        return m.group(), False
    return close_partial(raw), True


# ---------- worker ----------

def looping(text: str) -> bool:
    """True when the output has turned into one short pattern repeated over and over (greedy decoding on
    photos does this: "0 0 0 0 ..." until the token limit)."""
    tail = text[-1500:]
    if len(tail) < 1500:
        return False
    for k in range(1, 41):
        unit = tail[-k:]
        if (unit * (1500 // k + 1))[-1500:] == tail:
            return True
    return False


class Stop(Exception):
    pass


def main() -> None:
    import os

    sys.stdout = sys.stderr
    os.environ.setdefault("HF_HUB_OFFLINE", "1")
    import mlx.core as mx
    from PIL import Image, ImageOps

    from unlimited_svg_mlx import UnlimitedSVG

    jobs: Queue = Queue()
    cancelled: set = set()

    def reader() -> None:
        for line in sys.stdin:
            try:
                msg = json.loads(line)
            except json.JSONDecodeError:
                continue
            if msg.get("cmd") == "cancel":
                cancelled.add(msg.get("id"))
            else:
                jobs.put(msg)
        jobs.put({"cmd": "exit"})

    threading.Thread(target=reader, daemon=True).start()
    model = None
    model_key = None
    send(type="ready")

    while True:
        msg = jobs.get()
        cmd = msg.get("cmd")
        if cmd == "exit":
            return
        if cmd == "unload":
            model = model_key = None
            mx.clear_cache()
            continue
        if cmd != "vectorize":
            continue
        jid = msg["id"]
        if jid in cancelled:
            send(type="cancelled", id=jid)
            continue
        req, cfg = msg["request"], msg["config"]
        try:
            key = json.dumps(cfg, sort_keys=True)
            if model is None or key != model_key:
                send(type="phase", id=jid, phase="Loading model")
                model = None
                mx.clear_cache()
                model = UnlimitedSVG(precision=cfg.get("precision", "bf16"), model_dir=cfg["model_dir"],
                                     archive_dir=cfg["archive_dir"])
                model_key = key
            started = time.time()
            max_tokens = int(req.get("max_tokens") or 30000)
            send(type="phase", id=jid, phase="Reading image")
            with Image.open(req["image"]) as image:
                image = ImageOps.exif_transpose(image)
                image.load()
            src_w, src_h = image.size
            state = {"text": "", "tokens": 0, "last_partial": 0.0, "stopped": ""}

            def progress(d: dict) -> None:
                state["text"], state["tokens"] = d["text"], d["tokens"]
                if jid in cancelled:
                    state["stopped"] = "cancelled"
                    raise Stop()
                if looping(d["text"]):
                    state["stopped"] = "loop"
                    raise Stop()
                if d["tokens"] <= 1:
                    send(type="phase", id=jid, phase="Drawing")
                send(type="progress", id=jid, tokens=d["tokens"], max_tokens=max_tokens,
                     rate=round(d.get("tokens_per_second") or 0, 1))
                now = time.time()
                if now - state["last_partial"] > 1.5:
                    state["last_partial"] = now
                    partial = close_partial(d["text"])
                    if partial:
                        send(type="partial", id=jid, svg=fit_to_source(partial, src_w, src_h), tokens=d["tokens"])

            raw, note = None, ""
            try:
                temperature = float(req.get("temperature") or 0)
                seed = req.get("seed")
                raw = model.generate(image, temperature=temperature, max_tokens=max_tokens,
                                     seed=None if seed is None or temperature == 0 else int(seed), progress=progress)
            except Stop:
                if state["stopped"] == "cancelled":
                    send(type="cancelled", id=jid)
                    continue
                note = "Stopped a repeating loop; the SVG is what was drawn before it. A higher temperature helps."
            except ValueError as e:
                if "Incomplete SVG" not in str(e):
                    raise
                note = f"Cut off at the {max_tokens:,}-token limit; open elements were closed."
            svg, truncated = extract_svg(raw if raw is not None else state["text"])
            if not svg:
                raise RuntimeError(note or "The model didn't produce an SVG for this image")
            svg = fit_to_source(svg, src_w, src_h)
            out = Path(msg["output"])
            out.parent.mkdir(parents=True, exist_ok=True)
            out.write_text(svg, encoding="utf-8")
            send(type="phase", id=jid, phase="Rendering preview")
            import resvg_py

            # Rendered at the source size (capped), so the library has pixels for thumbnails and other tools.
            scale = min(1.0, math.sqrt(4_200_000 / (src_w * src_h)))
            png = resvg_py.svg_to_bytes(svg_string=svg, width=max(1, round(src_w * scale)),
                                        height=max(1, round(src_h * scale)))
            out.with_suffix(".png").write_bytes(bytes(png))
            send(type="done", id=jid, output=str(out), png=str(out.with_suffix(".png")), tokens=state["tokens"],
                 truncated=truncated or bool(note), note=note, seconds=round(time.time() - started, 1))
        except Exception as e:
            send(type="error", id=jid, error=f"{e.__class__.__name__}: {e}", trace=traceback.format_exc()[-2000:])
            model = model_key = None
            mx.clear_cache()
        finally:
            cancelled.discard(jid)


if __name__ == "__main__":
    main()
