#!/usr/bin/env python3
"""
Generate 4 real, high-resolution animated tutorial GIFs for the RamPamPam GitHub README.
Renders crisp vector SVG frames with exact RamPamPam UI colors and squarified treemap math,
rasterizes via ffmpeg (librsvg) into optimized palette-dithered looping GIFs.
"""
import html
import math
import os
import shutil
import subprocess
import tempfile
from pathlib import Path

W, H = 960, 540
BG = "#0f1115"
PANEL = "#171a21"
SURFACE = "#1c212c"
BORDER = "#262b36"
FG = "#e6e9ef"
MUTED = "#8b93a7"
ACCENT = "#00d4ff"
SELECT = "#ffdf55"
BTN_BG = "#1f2531"
BTN_ACCENT = "#0369a1"
GREEN = "#22c55e"
PURPLE = "#a855f7"
PINK = "#ec4899"
RED = "#ef4444"
BLUE = "#3b82f6"
AMBER = "#f59e0b"
CYAN = "#06b6d4"
YELLOW = "#eab308"
SLATE = "#94a3b8"

FONT_SANS = "DejaVu Sans, sans-serif"
FONT_MONO = "JetBrains Mono, DejaVu Sans Mono, monospace"


def esc(s: str) -> str:
    return html.escape(str(s), quote=True)


def clamp(v: float, lo: float = 0.0, hi: float = 1.0) -> float:
    return max(lo, min(hi, v))


def ease_out(t: float) -> float:
    t = clamp(t)
    return 1.0 - (1.0 - t) ** 3


def ease_in_out(t: float) -> float:
    t = clamp(t)
    return 3 * t * t - 2 * t * t * t


def lerp(a: float, b: float, t: float) -> float:
    return a + (b - a) * t


def shade(hexcol: str, f: float = 0.55) -> str:
    r, g, b = (int(hexcol[i : i + 2], 16) for i in (1, 3, 5))
    return f"#{int(r * f):02x}{int(g * f):02x}{int(b * f):02x}"


def squarify(items, x, y, w, h):
    """Exact squarify algorithm from RAM_226ca14a.py."""
    if not items or w <= 0 or h <= 0:
        return
    if len(items) == 1:
        yield items[0][0], x, y, w, h
        return
    total = sum(a for _, a in items)
    if total <= 0:
        return
    acc, split = 0.0, 1
    for i, (_, a) in enumerate(items):
        acc += a
        if acc >= total / 2.0:
            split = i + 1
            break
    split = max(1, min(len(items) - 1, split))
    a_items, b_items = items[:split], items[split:]
    a_area = sum(a for _, a in a_items)
    frac = a_area / total
    if w >= h:
        yield from squarify(a_items, x, y, w * frac, h)
        yield from squarify(b_items, x + w * frac, y, w * (1 - frac), h)
    else:
        yield from squarify(a_items, x, y, w, h * frac)
        yield from squarify(b_items, x, y + h * frac, w, h * (1 - frac))


def cursor_svg(x: float, y: float, click_ring: float = 0.0) -> str:
    parts = []
    if click_ring > 0.01:
        r = 6 + click_ring * 18
        op = max(0.0, 1.0 - click_ring) * 0.85
        parts.append(
            f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{r:.1f}" fill="none" '
            f'stroke="{SELECT}" stroke-width="2.5" opacity="{op:.2f}"/>'
        )
    parts.append(
        f'<g transform="translate({x:.1f},{y:.1f})">'
        f'<path d="M0,0 L0,18 L4.5,14 L8.5,21 L11,19.6 L7,12.8 L13,12.8 Z" '
        f'fill="#ffffff" stroke="#0b0d12" stroke-width="1.6" stroke-linejoin="round"/>'
        f"</g>"
    )
    return "".join(parts)


def window_chrome(title: str, step_num: int, total_steps: int, caption: str) -> str:
    dots = (
        '<circle cx="22" cy="18" r="5" fill="#3a4254"/>'
        '<circle cx="38" cy="18" r="5" fill="#3a4254"/>'
        '<circle cx="54" cy="18" r="5" fill="#3a4254"/>'
    )
    step_dots = []
    for i in range(1, total_steps + 1):
        cx = W - 26 - (total_steps - i) * 18
        col = ACCENT if i == step_num else "#303849"
        w_rect = 14 if i == step_num else 8
        step_dots.append(
            f'<rect x="{cx - w_rect/2:.1f}" y="{H - 25}" width="{w_rect}" height="5" rx="2.5" fill="{col}"/>'
        )
    return (
        f'<rect width="{W}" height="{H}" fill="{BG}"/>'
        # Outer window frame
        f'<rect x="10" y="6" width="{W-20}" height="{H-50}" rx="8" fill="{BG}" stroke="{BORDER}" stroke-width="1.5"/>'
        # Title bar
        f'<path d="M10,14 a8,8 0 0 1 8,-8 h{W-36} a8,8 0 0 1 8,8 v18 h-{W-20} Z" fill="#131720"/>'
        f'<line x1="10" y1="32" x2="{W-10}" y2="32" stroke="{BORDER}" stroke-width="1"/>'
        f"{dots}"
        f'<text x="74" y="22" fill="{MUTED}" font-family="{FONT_SANS}" font-size="11.5" font-weight="600">{esc(title)}</text>'
        # Bottom tutorial narration bar
        f'<rect x="10" y="{H-38}" width="{W-20}" height="30" rx="6" fill="#131720" stroke="{BORDER}" stroke-width="1"/>'
        f'<rect x="18" y="{H-31}" width="64" height="16" rx="3" fill="#0d2a38"/>'
        f'<text x="50" y="{H-19.5}" text-anchor="middle" fill="{ACCENT}" font-family="{FONT_MONO}" font-size="10" font-weight="700">STEP {step_num}/{total_steps}</text>'
        f'<text x="94" y="{H-19}" fill="{FG}" font-family="{FONT_SANS}" font-size="12" font-weight="600">{esc(caption)}</text>'
        + "".join(step_dots)
    )


def render_gif(frames_svg: list[str], out_path: Path, fps: int = 12):
    with tempfile.TemporaryDirectory() as tmp:
        tmp_dir = Path(tmp)
        for idx, svg_str in enumerate(frames_svg):
            svg_file = tmp_dir / f"frame_{idx:04d}.svg"
            png_file = tmp_dir / f"frame_{idx:04d}.png"
            svg_file.write_text(svg_str, encoding="utf-8")
            # Render crisp PNG from SVG using ffmpeg librsvg decoder
            subprocess.run(
                [
                    "ffmpeg",
                    "-y",
                    "-loglevel",
                    "error",
                    "-f",
                    "svg_pipe",
                    "-i",
                    str(svg_file),
                    "-frames:v",
                    "1",
                    str(png_file),
                ],
                check=True,
            )
        palette = tmp_dir / "palette.png"
        subprocess.run(
            [
                "ffmpeg",
                "-y",
                "-loglevel",
                "error",
                "-framerate",
                str(fps),
                "-i",
                str(tmp_dir / "frame_%04d.png"),
                "-vf",
                "palettegen=max_colors=128:stats_mode=diff",
                str(palette),
            ],
            check=True,
        )
        out_path.parent.mkdir(parents=True, exist_ok=True)
        subprocess.run(
            [
                "ffmpeg",
                "-y",
                "-loglevel",
                "error",
                "-framerate",
                str(fps),
                "-i",
                str(tmp_dir / "frame_%04d.png"),
                "-i",
                str(palette),
                "-lavfi",
                "paletteuse=dither=bayer:bayer_scale=3:diff_mode=rectangle",
                "-loop",
                "0",
                str(out_path),
            ],
            check=True,
        )
    print(f"Generated {out_path} ({out_path.stat().st_size / 1024:.1f} KB, {len(frames_svg)} frames)")


# ============================================================================
# GIF 1: Hero Demo — Scan -> Treemap -> Synced Highlight -> Folder Zoom
# ============================================================================
def build_hero_frames() -> list[str]:
    root_items = [
        {"name": "AI_Models", "size": 118.4, "pct": 41.6, "files": 42, "col": PINK, "is_dir": True},
        {"name": "Media_Projects", "size": 74.2, "pct": 26.1, "files": 1248, "col": PURPLE, "is_dir": True},
        {"name": "Backups", "size": 46.8, "pct": 16.4, "files": 19, "col": RED, "is_dir": True},
        {"name": "Codebases", "size": 24.5, "pct": 8.6, "files": 62410, "col": BLUE, "is_dir": True},
        {"name": "Datasets", "size": 14.1, "pct": 5.0, "files": 18240, "col": CYAN, "is_dir": True},
        {"name": "Cache_Logs", "size": 6.6, "pct": 2.3, "files": 2353, "col": SLATE, "is_dir": True},
    ]
    ai_items = [
        {"name": "llama-3.1-70b-q4.gguf", "size": 42.6, "pct": 36.0, "files": 1, "col": PINK, "is_dir": False},
        {"name": "flux-dev-fp16.safetensors", "size": 23.8, "pct": 20.1, "files": 1, "col": PINK, "is_dir": False},
        {"name": "qwen2.5-coder-32b.gguf", "size": 19.9, "pct": 16.8, "files": 1, "col": PINK, "is_dir": False},
        {"name": "whisper-large-v3.bin", "size": 12.4, "pct": 10.5, "files": 1, "col": PINK, "is_dir": False},
        {"name": "llama-3.1-8b-q8.gguf", "size": 8.5, "pct": 7.2, "files": 1, "col": PINK, "is_dir": False},
        {"name": "embeddings-bge-m3.onnx", "size": 6.2, "pct": 5.2, "files": 1, "col": PINK, "is_dir": False},
        {"name": "checkpoints_v4.pt", "size": 5.0, "pct": 4.2, "files": 1, "col": PINK, "is_dir": False},
    ]

    map_x, map_y, map_w, map_h = 418, 148, 520, 326
    root_rects = list(squarify([(it, it["size"]) for it in root_items], map_x, map_y, map_w, map_h))
    ai_rects = list(squarify([(it, it["size"]) for it in ai_items], map_x, map_y, map_w, map_h))

    frames = []
    total = 64
    for f in range(total):
        # Phases:
        # 0..17: Clicking Scan + Live multi-threaded scanning progress
        # 18..31: Treemap & Tree populate cleanly
        # 32..45: Cursor clicks AI_Models tile -> synced #ffdf55 outline + row selection
        # 46..63: Double-click AI_Models -> Zoom into folder with updated breadcrumbs
        if f < 18:
            step, cap = 1, "Click Scan to run multi-threaded read-only directory indexing in memory"
            prog = ease_out(f / 17.0)
            scanning = f >= 3
        elif f < 32:
            step, cap = 2, "Squarified treemap renders proportionally by file type and folder size"
            prog = 1.0
            scanning = False
        elif f < 46:
            step, cap = 3, "Click any tile to synchronize selection with the paginated folder tree"
            prog = 1.0
            scanning = False
        else:
            step, cap = 4, "Double-click any folder tile to zoom in and inspect individual weights"
            prog = 1.0
            scanning = False

        zoomed = f >= 48
        selected_idx = 0 if (35 <= f < 48) else (1 if f >= 55 else -1)
        items = ai_items if zoomed else root_items
        rects = ai_rects if zoomed else root_rects

        parts = [
            f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">',
            window_chrome("RamPamPam  •  Read-only scanning  •  Session data stays in memory", step, 4, cap),
        ]

        # Top toolbar inside app
        parts.append(f'<text x="24" y="61" fill="{ACCENT}" font-family="{FONT_SANS}" font-size="16" font-weight="700">RamPamPam</text>')
        # Drive selector
        parts.append(f'<rect x="136" y="42" width="186" height="26" rx="4" fill="{PANEL}" stroke="{BORDER}"/>')
        parts.append(f'<text x="145" y="59" fill="{FG}" font-family="{FONT_MONO}" font-size="10.5">C:\\  142.8 GB free</text>')
        # Path entry
        path_txt = "C:\\Workstation\\AI_Models" if zoomed else "C:\\Workstation"
        parts.append(f'<rect x="330" y="42" width="388" height="26" rx="4" fill="{PANEL}" stroke="{BORDER}"/>')
        parts.append(f'<text x="340" y="59" fill="{FG}" font-family="{FONT_MONO}" font-size="11">{esc(path_txt)}</text>')
        # Scan button
        btn_col = "#0284c7" if f in (2, 3, 4) else (BTN_BG if scanning else BTN_ACCENT)
        parts.append(f'<rect x="726" y="42" width="82" height="26" rx="4" fill="{btn_col}"/>')
        parts.append(f'<text x="767" y="59" text-anchor="middle" fill="#ffffff" font-family="{FONT_SANS}" font-size="11" font-weight="700">SCAN</text>')
        # Stop button
        stop_fg = FG if scanning else "#4b5366"
        parts.append(f'<rect x="814" y="42" width="60" height="26" rx="4" fill="{BTN_BG}"/>')
        parts.append(f'<text x="844" y="59" text-anchor="middle" fill="{stop_fg}" font-family="{FONT_SANS}" font-size="10.5">Stop</text>')
        # Threads badge
        parts.append(f'<rect x="880" y="42" width="58" height="26" rx="4" fill="{PANEL}" stroke="{BORDER}"/>')
        parts.append(f'<text x="909" y="59" text-anchor="middle" fill="{MUTED}" font-family="{FONT_MONO}" font-size="10">4 thr</text>')

        # Second row: toolbar options + stats
        toolbar_btns = ["Up", "Root", "CSV", "JSON", "HTML", "RAM snapshot", "Compare"]
        bx = 24
        for lbl in toolbar_btns:
            bw = max(44, len(lbl) * 6.8 + 14)
            parts.append(f'<rect x="{bx:.0f}" y="76" width="{bw:.0f}" height="21" rx="3" fill="{BTN_BG}"/>')
            parts.append(f'<text x="{bx + bw/2:.0f}" y="90" text-anchor="middle" fill="{FG}" font-family="{FONT_SANS}" font-size="10">{lbl}</text>')
            bx += bw + 5

        if scanning:
            nf = int(84312 * prog)
            nd = int(4182 * prog)
            gb = 284.6 * prog
            stats = f"{nf:,} files · {nd:,} folders · {gb:.1f} GB · 19,420 files/s"
        elif f < 3:
            stats = "Choose a drive or folder and click Scan"
        else:
            stats = "84,312 files · 4,182 folders · 284.60 GB · 4.3s · 0 errors"
        parts.append(f'<text x="936" y="90" text-anchor="end" fill="{MUTED}" font-family="{FONT_MONO}" font-size="10">{esc(stats)}</text>')

        # Progress bar
        parts.append(f'<rect x="24" y="103" width="914" height="5" rx="2.5" fill="{PANEL}"/>')
        if scanning:
            bar_w = 220
            bar_x = 24 + ((f * 58) % (914 - bar_w))
            parts.append(f'<rect x="{bar_x}" y="103" width="{bar_w}" height="5" rx="2.5" fill="{ACCENT}"/>')
        elif f >= 18:
            parts.append(f'<rect x="24" y="103" width="914" height="5" rx="2.5" fill="#0e4a63"/>')

        # Breadcrumbs
        parts.append(f'<rect x="24" y="114" width="166" height="22" rx="3" fill="{BTN_BG}"/>')
        parts.append(f'<text x="32" y="129" fill="{FG}" font-family="{FONT_MONO}" font-size="10">C:\\Workstation (284.6 GB)</text>')
        if zoomed:
            parts.append(f'<text x="197" y="129" fill="{MUTED}" font-family="{FONT_SANS}" font-size="12">›</text>')
            parts.append(f'<rect x="208" y="114" width="142" height="22" rx="3" fill="#12384a" stroke="{ACCENT}" stroke-width="0.8"/>')
            parts.append(f'<text x="216" y="129" fill="{ACCENT}" font-family="{FONT_MONO}" font-size="10" font-weight="600">AI_Models (118.4 GB)</text>')

        # Left Panel: Paginated Treeview
        parts.append(f'<rect x="24" y="144" width="384" height="334" rx="4" fill="{PANEL}" stroke="{BORDER}"/>')
        parts.append(f'<rect x="24" y="144" width="384" height="24" rx="4" fill="{BTN_BG}"/>')
        parts.append(f'<text x="34" y="160" fill="{ACCENT}" font-family="{FONT_SANS}" font-size="10.5" font-weight="700">Name</text>')
        parts.append(f'<text x="275" y="160" text-anchor="end" fill="{ACCENT}" font-family="{FONT_SANS}" font-size="10.5" font-weight="700">Size</text>')
        parts.append(f'<text x="336" y="160" text-anchor="end" fill="{ACCENT}" font-family="{FONT_SANS}" font-size="10.5" font-weight="700">% Parent</text>')
        parts.append(f'<text x="398" y="160" text-anchor="end" fill="{ACCENT}" font-family="{FONT_SANS}" font-size="10.5" font-weight="700">Files</text>')

        if f >= 18:
            row_reveal = clamp((f - 18) / 8.0)
            visible_count = max(1, int(len(items) * row_reveal))
            for idx, it in enumerate(items[:visible_count]):
                ry = 172 + idx * 32
                is_sel = idx == selected_idx
                if is_sel:
                    parts.append(f'<rect x="26" y="{ry}" width="380" height="28" rx="3" fill="#164e63"/>')
                elif idx % 2 == 1:
                    parts.append(f'<rect x="26" y="{ry}" width="380" height="28" fill="#141820"/>')
                # Color swatch square
                parts.append(f'<rect x="34" y="{ry+9}" width="9" height="9" rx="2" fill="{it["col"]}"/>')
                nm = it["name"] if len(it["name"]) <= 23 else it["name"][:22] + "…"
                parts.append(f'<text x="50" y="{ry+18}" fill="{FG}" font-family="{FONT_SANS}" font-size="11" font-weight="{700 if is_sel else 500}">{esc(nm)}</text>')
                parts.append(f'<text x="275" y="{ry+18}" text-anchor="end" fill="{FG}" font-family="{FONT_MONO}" font-size="10.5">{it["size"]:.1f} GB</text>')
                parts.append(f'<text x="336" y="{ry+18}" text-anchor="end" fill="{MUTED}" font-family="{FONT_MONO}" font-size="10.5">{it["pct"]:.1f}%</text>')
                fcount = f'{it["files"]:,}' if it["is_dir"] else "1"
                parts.append(f'<text x="398" y="{ry+18}" text-anchor="end" fill="{MUTED}" font-family="{FONT_MONO}" font-size="10.5">{fcount}</text>')
        elif scanning:
            preview_rows = [
                ("llama-3.1-70b-q4.gguf", "42.60 GB"),
                ("raw_camera_a.mov", "18.40 GB"),
                ("backup_2026_q4.tar.gz", "26.10 GB"),
                ("flux-dev-fp16.safetensors", "23.80 GB"),
            ]
            for idx, (nm, sz) in enumerate(preview_rows[: max(1, (f - 2) // 3)]):
                ry = 174 + idx * 30
                parts.append(f'<text x="36" y="{ry+16}" fill="{MUTED}" font-family="{FONT_MONO}" font-size="10.5">{esc(nm)}</text>')
                parts.append(f'<text x="275" y="{ry+16}" text-anchor="end" fill="{MUTED}" font-family="{FONT_MONO}" font-size="10.5">{sz}</text>')
            parts.append(f'<text x="36" y="458" fill="{ACCENT}" font-family="{FONT_MONO}" font-size="10">Live scan preview…</text>')

        # Right Panel: Treemap + Caption
        parts.append(f'<rect x="414" y="144" width="528" height="334" rx="4" fill="{BG}" stroke="{BORDER}"/>')
        cap_txt = "Select a row or a treemap tile"
        if selected_idx >= 0:
            sel = items[selected_idx]
            cap_txt = f'{sel["size"]:.2f} GB  ({sel["pct"]:.1f}%)   |   {sel["name"]}'
        elif zoomed:
            cap_txt = "118.40 GB   |   C:\\Workstation\\AI_Models"
        parts.append(f'<rect x="414" y="144" width="528" height="24" rx="4" fill="{PANEL}"/>')
        parts.append(f'<text x="424" y="160" fill="{ACCENT}" font-family="{FONT_SANS}" font-size="10.5" font-weight="700">{esc(cap_txt)}</text>')

        if f >= 18:
            t_anim = ease_out(clamp((f - 18) / 10.0)) if not zoomed else ease_out(clamp((f - 48) / 7.0))
            for idx, (it, rx, ry, rw, rh) in enumerate(rects):
                adj_y = ry + 22
                adj_h = rh * (304.0 / 326.0)
                adj_ry = 170 + (ry - map_y) * (304.0 / 326.0)
                scale = 0.88 + 0.12 * t_anim
                cx_m = rx + rw / 2
                cy_m = adj_ry + adj_h / 2
                dw = max(2, rw * scale - 2)
                dh = max(2, adj_h * scale - 2)
                dx = cx_m - dw / 2
                dy = cy_m - dh / 2
                fill_c = shade(it["col"], 0.58) if it["is_dir"] else it["col"]
                parts.append(
                    f'<rect x="{dx:.1f}" y="{dy:.1f}" width="{dw:.1f}" height="{dh:.1f}" '
                    f'fill="{fill_c}" stroke="{BG}" stroke-width="1.5" opacity="{t_anim:.2f}"/>'
                )
                if dw > 74 and dh > 34:
                    nm = it["name"] if len(it["name"]) <= int(dw / 7.5) else it["name"][: int(dw / 7.5) - 1] + "…"
                    parts.append(
                        f'<text x="{dx+7:.1f}" y="{dy+17:.1f}" fill="#ffffff" font-family="{FONT_SANS}" '
                        f'font-size="10.5" font-weight="700" opacity="{t_anim:.2f}">{esc(nm)}</text>'
                    )
                    parts.append(
                        f'<text x="{dx+7:.1f}" y="{dy+31:.1f}" fill="#e6e9ef" font-family="{FONT_MONO}" '
                        f'font-size="9.5" opacity="{t_anim*0.9:.2f}">{it["size"]:.1f} GB</text>'
                    )
                if idx == selected_idx:
                    parts.append(
                        f'<rect x="{dx:.1f}" y="{dy:.1f}" width="{dw:.1f}" height="{dh:.1f}" '
                        f'fill="none" stroke="#07141d" stroke-width="5"/>'
                    )
                    parts.append(
                        f'<rect x="{dx:.1f}" y="{dy:.1f}" width="{dw:.1f}" height="{dh:.1f}" '
                        f'fill="none" stroke="{SELECT}" stroke-width="2.8"/>'
                    )
        else:
            msg = "Indexing directory tree with 4 worker threads…" if scanning else "Treemap appears after scanning"
            parts.append(f'<text x="678" y="320" text-anchor="middle" fill="{MUTED}" font-family="{FONT_SANS}" font-size="13">{esc(msg)}</text>')

        # Animated cursor path
        if f < 8:
            t = ease_in_out(f / 4.0)
            cx, cy = lerp(520, 766, t), lerp(280, 56, t)
            ring = clamp((f - 2) / 4.0) if 2 <= f <= 6 else 0.0
        elif f < 36:
            t = ease_in_out((f - 24) / 10.0)
            cx, cy = lerp(766, 520, t), lerp(56, 260, t)
            ring = clamp((f - 34) / 4.0) if 34 <= f <= 38 else 0.0
        elif f < 52:
            cx, cy = 520.0, 260.0
            ring = clamp((f - 46) / 4.0) if 46 <= f <= 50 else 0.0
        else:
            t = ease_in_out((f - 52) / 5.0)
            cx, cy = lerp(520, 725, t), lerp(260, 235, t)
            ring = clamp((f - 55) / 4.0) if 55 <= f <= 59 else 0.0

        parts.append(cursor_svg(cx, cy, ring))
        parts.append("</svg>")
        frames.append("".join(parts))
    return frames


# ============================================================================
# GIF 2: Visual Installation & Zero-Trace Read-Only Boot
# ============================================================================
def build_install_frames() -> list[str]:
    frames = []
    total = 56
    cmd1 = "git clone https://github.com/your-org/RamPamPam.git && cd RamPamPam"
    cmd2 = "python3 RAM_226ca14a.py \"C:\\Workstation\""

    checks = [
        ("sys.dont_write_bytecode = True", "Blocks .pyc & __pycache__ creation on disk", GREEN),
        ("sys.addaudithook(read_only)", "Guards 23 write, delete, exec & registry hooks", ACCENT),
        ("_fix_tcl_env()", "Auto-resolves Tcl/Tk paths inside Python venvs", PURPLE),
        ("Zero pip dependencies", "Runs purely on the Python 3 standard library", AMBER),
    ]

    for f in range(total):
        if f < 16:
            step, cap = 1, "Clone the single-file repository — zero third-party packages needed"
        elif f < 30:
            step, cap = 2, "Run directly with Python 3 and an optional target folder or archive"
        elif f < 44:
            step, cap = 3, "Read-only audit hook and no-bytecode guards engage before imports"
        else:
            step, cap = 4, "Desktop interface opens immediately with session data kept in RAM"

        parts = [
            f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">',
            window_chrome("Terminal — RamPamPam Visual Setup & Startup Verification", step, 4, cap),
        ]

        # Left column: Terminal emulator
        parts.append(f'<rect x="24" y="46" width="522" height="432" rx="6" fill="#0b0d12" stroke="{BORDER}"/>')
        parts.append(f'<rect x="24" y="46" width="522" height="28" rx="6" fill="#141821"/>')
        parts.append(f'<text x="38" y="64" fill="{MUTED}" font-family="{FONT_MONO}" font-size="10.5">bash — ~/projects</text>')

        # Typing command 1
        c1_len = int(len(cmd1) * clamp(f / 11.0))
        c1_vis = cmd1[:c1_len]
        parts.append(f'<text x="38" y="100" fill="{GREEN}" font-family="{FONT_MONO}" font-size="11.5" font-weight="700">$</text>')
        parts.append(f'<text x="52" y="100" fill="{FG}" font-family="{FONT_MONO}" font-size="11">{esc(c1_vis)}</text>')
        if f < 12 and f % 2 == 0:
            parts.append(f'<rect x="{54 + c1_len * 6.6:.1f}" y="89" width="7" height="14" fill="{ACCENT}"/>')

        if f >= 12:
            parts.append(f'<text x="38" y="122" fill="{MUTED}" font-family="{FONT_MONO}" font-size="10.5">Cloning into \'RamPamPam\'... done (1 single Python file, 28 KB).</text>')

        if f >= 17:
            c2_len = int(len(cmd2) * clamp((f - 17) / 10.0))
            c2_vis = cmd2[:c2_len]
            parts.append(f'<text x="38" y="156" fill="{GREEN}" font-family="{FONT_MONO}" font-size="11.5" font-weight="700">$</text>')
            parts.append(f'<text x="52" y="156" fill="{ACCENT}" font-family="{FONT_MONO}" font-size="11.5" font-weight="600">{esc(c2_vis)}</text>')
            if f < 28 and f % 2 == 0:
                parts.append(f'<rect x="{54 + c2_len * 6.9:.1f}" y="145" width="7" height="14" fill="{ACCENT}"/>')

        if f >= 29:
            boot_logs = [
                ("[BOOT] sys.dont_write_bytecode = True", GREEN),
                ("[GUARD] sys.addaudithook(read_only) active — 23 ops blocked", ACCENT),
                ("[TK] Tcl/Tk environment verified (venv-safe)", FG),
                ("[GUI] Launching RamPamPam window (1440×900)...", FG),
            ]
            for idx, (line, col) in enumerate(boot_logs):
                if f >= 29 + idx * 3:
                    parts.append(
                        f'<text x="38" y="{190 + idx * 24}" fill="{col}" font-family="{FONT_MONO}" font-size="10.5">{esc(line)}</text>'
                    )

        # Mini GUI preview box popping into terminal bottom on step 4
        if f >= 43:
            t_pop = ease_out(clamp((f - 43) / 6.0))
            py = lerp(320, 296, t_pop)
            parts.append(f'<g opacity="{t_pop:.2f}">')
            parts.append(f'<rect x="38" y="{py:.1f}" width="494" height="166" rx="6" fill="{PANEL}" stroke="{ACCENT}" stroke-width="1.2"/>')
            parts.append(f'<rect x="38" y="{py:.1f}" width="494" height="24" rx="6" fill="#131720"/>')
            parts.append(f'<text x="50" y="{py+16:.1f}" fill="{ACCENT}" font-family="{FONT_SANS}" font-size="10.5" font-weight="700">RamPamPam  •  Ready to scan C:\\Workstation</text>')
            # Mini treemap blocks
            mini_cols = [(PINK, 150, 120), (PURPLE, 110, 72), (RED, 110, 44), (BLUE, 92, 66), (CYAN, 92, 50)]
            coords = [
                (238, py + 34, 134, 120, PINK, "AI_Models"),
                (376, py + 34, 144, 68, PURPLE, "Media"),
                (376, py + 106, 86, 48, RED, "Backups"),
                (466, py + 106, 54, 48, BLUE, "Code"),
            ]
            # Mini tree lines on left
            for r_i, (nm, sz) in enumerate([("AI_Models", "118.4 GB"), ("Media", "74.2 GB"), ("Backups", "46.8 GB"), ("Codebases", "24.5 GB")]):
                parts.append(f'<text x="52" y="{py+52+r_i*24:.1f}" fill="{FG}" font-family="{FONT_MONO}" font-size="10">{nm}</text>')
                parts.append(f'<text x="220" y="{py+52+r_i*24:.1f}" text-anchor="end" fill="{MUTED}" font-family="{FONT_MONO}" font-size="10">{sz}</text>')
            for bx, by, bw, bh, bc, bl in coords:
                parts.append(f'<rect x="{bx}" y="{by:.1f}" width="{bw}" height="{bh}" rx="2" fill="{shade(bc, 0.65)}"/>')
                parts.append(f'<text x="{bx+6}" y="{by+16:.1f}" fill="#ffffff" font-family="{FONT_SANS}" font-size="9.5" font-weight="700">{bl}</text>')
            parts.append("</g>")

        # Right column: Read-Only Protection Checklist
        parts.append(f'<rect x="562" y="46" width="374" height="432" rx="6" fill="{PANEL}" stroke="{BORDER}"/>')
        parts.append(f'<text x="582" y="76" fill="{FG}" font-family="{FONT_SANS}" font-size="14" font-weight="700">Runtime Safeguards</text>')
        parts.append(f'<text x="582" y="96" fill="{MUTED}" font-family="{FONT_SANS}" font-size="11">Enabled automatically before the UI loads</text>')

        for idx, (title, desc, col) in enumerate(checks):
            cy = 122 + idx * 82
            active = f >= 30 + idx * 3
            op = 1.0 if active else 0.35
            stroke_c = col if active else BORDER
            parts.append(f'<rect x="582" y="{cy}" width="334" height="68" rx="5" fill="{SURFACE}" stroke="{stroke_c}" stroke-width="1" opacity="{op:.2f}"/>')
            parts.append(f'<rect x="596" y="{cy+16}" width="20" height="20" rx="4" fill="{col if active else BTN_BG}" opacity="{op:.2f}"/>')
            if active:
                parts.append(f'<path d="M{601},{cy+26} l3.5,3.5 l6.5,-7" fill="none" stroke="#0f1115" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>')
            parts.append(f'<text x="626" y="{cy+27}" fill="{FG}" font-family="{FONT_MONO}" font-size="11" font-weight="700" opacity="{op:.2f}">{esc(title)}</text>')
            parts.append(f'<text x="626" y="{cy+47}" fill="{MUTED}" font-family="{FONT_SANS}" font-size="10.5" opacity="{op:.2f}">{esc(desc)}</text>')

        # Platform footer note
        parts.append(f'<text x="582" y="462" fill="{MUTED}" font-family="{FONT_MONO}" font-size="10">Works on Windows 10/11 · macOS · Linux</text>')
        parts.append("</svg>")
        frames.append("".join(parts))
    return frames


# ============================================================================
# GIF 3: Duplicate Detection (2-stage BLAKE2b) + Reclaimable Space
# ============================================================================
def build_duplicates_frames() -> list[str]:
    frames = []
    total = 56
    groups = [
        ("llama-3.1-8b-q8.gguf ×3", "8.54 GB", "17.08 GB", "C:\\Workstation\\AI_Models\\llama-3.1-8b-q8.gguf", PINK),
        ("raw_footage_4k.mov ×2", "11.40 GB", "11.40 GB", "C:\\Workstation\\Media_Projects\\raw_footage_4k.mov", PURPLE),
        ("dataset_v2.tar.gz ×2", "6.84 GB", "6.84 GB", "C:\\Workstation\\Backups\\dataset_v2.tar.gz", RED),
        ("model_weights_backup.bin ×2", "4.20 GB", "4.20 GB", "C:\\Workstation\\AI_Models\\model_weights_backup.bin", PINK),
    ]

    for f in range(total):
        if f < 14:
            step, cap = 1, "Open the Duplicates tab and set a minimum file size threshold"
        elif f < 28:
            step, cap = 2, "Stage 1 & 2: Group identical sizes, then hash first + last 64 KB with BLAKE2b"
        elif f < 40:
            step, cap = 3, "Stage 3: Confirm true duplicates with streaming 32-byte full BLAKE2b digests"
        else:
            step, cap = 4, "Inspect duplicate groups, reclaimable space, and exact file paths"

        parts = [
            f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">',
            window_chrome("RamPamPam  •  Two-Stage BLAKE2b Duplicate Finder", step, 4, cap),
        ]

        # Pipeline visualizer at top
        stages = [
            ("1. Size Grouping", "84,312 → 186 candidates", f >= 14),
            ("2. Partial BLAKE2b (128 KB)", "186 → 14 matches", f >= 22),
            ("3. Full BLAKE2b (32 B)", "4 confirmed groups", f >= 32),
        ]
        for idx, (st_title, st_sub, active) in enumerate(stages):
            sx = 24 + idx * 312
            sc = ACCENT if active else BORDER
            parts.append(f'<rect x="{sx}" y="44" width="290" height="62" rx="5" fill="{PANEL}" stroke="{sc}" stroke-width="1.2"/>')
            parts.append(f'<text x="{sx+14}" y="68" fill="{ACCENT if active else MUTED}" font-family="{FONT_SANS}" font-size="12" font-weight="700">{esc(st_title)}</text>')
            parts.append(f'<text x="{sx+14}" y="90" fill="{FG if active else MUTED}" font-family="{FONT_MONO}" font-size="10.5">{esc(st_sub)}</text>')
            if idx < 2:
                parts.append(f'<text x="{sx+301}" y="80" text-anchor="middle" fill="{ACCENT if active else MUTED}" font-family="{FONT_SANS}" font-size="16">→</text>')

        # Notebook tabs
        tabs = ["Top 200 files", "Extensions", "Duplicates", "Search", "Analysis / Diff"]
        tx = 24
        for tname in tabs:
            tw = len(tname) * 7.6 + 24
            sel = tname == "Duplicates"
            parts.append(f'<rect x="{tx:.0f}" y="120" width="{tw:.0f}" height="28" rx="4" fill="{PANEL if sel else BTN_BG}"/>')
            parts.append(f'<text x="{tx + tw/2:.0f}" y="138" text-anchor="middle" fill="{ACCENT if sel else MUTED}" font-family="{FONT_SANS}" font-size="11" font-weight="{700 if sel else 500}">{tname}</text>')
            tx += tw + 4

        # Main tab body
        parts.append(f'<rect x="24" y="148" width="912" height="330" rx="4" fill="{PANEL}" stroke="{BORDER}"/>')

        # Controls bar
        parts.append(f'<text x="38" y="174" fill="{FG}" font-family="{FONT_SANS}" font-size="11">Minimum size (MB):</text>')
        parts.append(f'<rect x="156" y="157" width="60" height="24" rx="3" fill="{BG}" stroke="{BORDER}"/>')
        parts.append(f'<text x="166" y="173" fill="{FG}" font-family="{FONT_MONO}" font-size="11">1.0</text>')
        btn_fill = "#0284c7" if f in (9, 10, 11) else BTN_ACCENT
        parts.append(f'<rect x="226" y="157" width="122" height="24" rx="4" fill="{btn_fill}"/>')
        parts.append(f'<text x="287" y="173" text-anchor="middle" fill="#ffffff" font-family="{FONT_SANS}" font-size="11" font-weight="700">Find duplicates</text>')

        if f < 11:
            dstat = "Compare file contents by hash"
        elif f < 22:
            dstat = "Grouping files by identical byte size…"
        elif f < 34:
            dstat = "Comparing partial 64 KB head+tail hashes, then verifying full matches…"
        else:
            dstat = "4 duplicate groups  •  Reclaimable: 39.52 GB"
        parts.append(f'<text x="364" y="173" fill="{ACCENT if f >= 34 else MUTED}" font-family="{FONT_MONO}" font-size="11" font-weight="{700 if f >= 34 else 400}">{esc(dstat)}</text>')

        # Table header
        parts.append(f'<rect x="36" y="192" width="888" height="24" rx="3" fill="{BTN_BG}"/>')
        parts.append(f'<text x="48" y="208" fill="{ACCENT}" font-family="{FONT_SANS}" font-size="10.5" font-weight="700">Name</text>')
        parts.append(f'<text x="350" y="208" text-anchor="end" fill="{ACCENT}" font-family="{FONT_SANS}" font-size="10.5" font-weight="700">Size × copies</text>')
        parts.append(f'<text x="460" y="208" text-anchor="end" fill="{ACCENT}" font-family="{FONT_SANS}" font-size="10.5" font-weight="700">Reclaimable</text>')
        parts.append(f'<text x="482" y="208" fill="{ACCENT}" font-family="{FONT_SANS}" font-size="10.5" font-weight="700">Path</text>')

        if 11 <= f < 34:
            # Progress bar inside table
            p_pct = clamp((f - 11) / 23.0)
            parts.append(f'<rect x="210" y="310" width="540" height="8" rx="4" fill="{BG}"/>')
            parts.append(f'<rect x="210" y="310" width="{540 * p_pct:.1f}" height="8" rx="4" fill="{ACCENT}"/>')
            parts.append(f'<text x="480" y="342" text-anchor="middle" fill="{MUTED}" font-family="{FONT_MONO}" font-size="11">BLAKE2b hashing candidates ({int(p_pct * 100)}%) — read-only stream</text>')
        elif f >= 34:
            for idx, (nm, sz, rec, path_s, col) in enumerate(groups):
                ry = 224 + idx * 58
                is_sel = idx == 0 and f >= 44
                if is_sel:
                    parts.append(f'<rect x="36" y="{ry}" width="888" height="50" rx="3" fill="#164e63"/>')
                else:
                    parts.append(f'<rect x="36" y="{ry}" width="888" height="50" rx="3" fill="#141820"/>')
                parts.append(f'<rect x="46" y="{ry+11}" width="8" height="8" rx="2" fill="{col}"/>')
                parts.append(f'<text x="62" y="{ry+19}" fill="{FG}" font-family="{FONT_SANS}" font-size="11.5" font-weight="700">{esc(nm)}</text>')
                parts.append(f'<text x="350" y="{ry+19}" text-anchor="end" fill="{FG}" font-family="{FONT_MONO}" font-size="11">{sz}</text>')
                parts.append(f'<text x="460" y="{ry+19}" text-anchor="end" fill="{SELECT}" font-family="{FONT_MONO}" font-size="11" font-weight="700">{rec}</text>')
                parts.append(f'<text x="482" y="{ry+19}" fill="{MUTED}" font-family="{FONT_MONO}" font-size="10">{esc(path_s)}</text>')
                # Child duplicate path preview
                copy_path = path_s.replace("Workstation", "Workstation\\Archive_Copy")
                parts.append(f'<text x="68" y="{ry+39}" fill="{MUTED}" font-family="{FONT_MONO}" font-size="9.5">↳ Copy 2: {esc(copy_path)}</text>')

        # Cursor
        if f < 16:
            t = ease_in_out(f / 9.0)
            cx, cy = lerp(480, 286, t), lerp(310, 169, t)
            ring = clamp((f - 9) / 4.0) if 9 <= f <= 13 else 0.0
        else:
            t = ease_in_out(clamp((f - 36) / 8.0))
            cx, cy = lerp(286, 220, t), lerp(169, 245, t)
            ring = clamp((f - 44) / 4.0) if 44 <= f <= 48 else 0.0
        parts.append(cursor_svg(cx, cy, ring))
        parts.append("</svg>")
        frames.append("".join(parts))
    return frames


# ============================================================================
# GIF 4: RAM Snapshot, F5 Rescan, Diff Report & In-Memory Export
# ============================================================================
def build_snapshot_frames() -> list[str]:
    frames = []
    total = 56
    diff_lines = [
        ("RAM snapshot  2026-12-20 12:14:08  •  C:\\Workstation", ACCENT),
        ("Added 42  •  Size changed 11  •  Removed 8", FG),
        ("Net change +4,815,982,592 B  (+4.49 GB)", SELECT),
        ("", FG),
        ("Top 80 changes", MUTED),
        ("added        +3,420,118,016 B  C:\\Workstation\\AI_Models\\qwen2.5-7b.gguf", GREEN),
        ("changed      +1,610,612,736 B  C:\\Workstation\\Docker\\ext4.vhdx", AMBER),
        ("removed        -214,748,364 B  C:\\Workstation\\Temp\\old_installer.msi", RED),
        ("added          +142,606,336 B  C:\\Workstation\\Codebases\\dist\\bundle.map", GREEN),
        ("removed        -142,606,336 B  C:\\Workstation\\Cache_Logs\\trace_04.log", RED),
    ]

    for f in range(total):
        if f < 14:
            step, cap = 1, "Save a lightweight file-size snapshot directly into RAM (zero disk writes)"
        elif f < 26:
            step, cap = 2, "Press F5 after installs or builds to rescan the same location"
        elif f < 42:
            step, cap = 3, "Click Compare to inspect Added, Changed, and Removed files in Analysis / Diff"
        else:
            step, cap = 4, "Preview paginated CSV, JSON, or HTML reports strictly in memory"

        parts = [
            f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">',
            window_chrome("RamPamPam  •  RAM Snapshot & In-Memory Export Preview", step, 4, cap),
        ]

        # Toolbar row with highlighted buttons
        btns = [
            ("CSV", 24, 52, f >= 43),
            ("JSON", 82, 56, False),
            ("HTML", 144, 58, False),
            ("RAM snapshot", 216, 110, 6 <= f < 16),
            ("Compare", 332, 80, 27 <= f < 36),
            ("Clear snapshot", 418, 108, False),
        ]
        for lbl, bx, bw, active in btns:
            fill = BTN_ACCENT if active else BTN_BG
            parts.append(f'<rect x="{bx}" y="44" width="{bw}" height="26" rx="4" fill="{fill}"/>')
            parts.append(f'<text x="{bx + bw/2:.1f}" y="61" text-anchor="middle" fill="#ffffff" font-family="{FONT_SANS}" font-size="11" font-weight="{700 if active else 500}">{lbl}</text>')

        if f < 8:
            st_msg = "84,312 files scanned  •  Ready for RAM snapshot"
        elif f < 16:
            st_msg = "RAM snapshot • 84,312 files • Press F5 to rescan"
        elif f < 26:
            st_msg = "Rescanning C:\\Workstation (F5)…"
        elif f < 30:
            st_msg = "Rescan complete • 84,346 files • Click Compare"
        else:
            st_msg = "Added 42  •  Size changed 11  •  Removed 8"
        parts.append(f'<text x="936" y="61" text-anchor="end" fill="{ACCENT if f >= 8 else MUTED}" font-family="{FONT_MONO}" font-size="10.5">{esc(st_msg)}</text>')

        # F5 keycap badge during step 2
        if 15 <= f <= 25:
            parts.append(f'<rect x="24" y="78" width="912" height="6" rx="3" fill="{PANEL}"/>')
            prog = clamp((f - 15) / 10.0)
            parts.append(f'<rect x="24" y="78" width="{912 * prog:.1f}" height="6" rx="3" fill="{ACCENT}"/>')

        # Analysis / Diff panel
        parts.append(f'<rect x="24" y="94" width="912" height="384" rx="5" fill="{PANEL}" stroke="{BORDER}"/>')
        parts.append(f'<rect x="24" y="94" width="912" height="28" rx="5" fill="{BTN_BG}"/>')
        parts.append(f'<text x="38" y="112" fill="{ACCENT}" font-family="{FONT_SANS}" font-size="11.5" font-weight="700">Analysis / Diff  (In-Memory Comparison)</text>')

        if f < 30:
            # Show baseline summary
            base_lines = [
                ("REPORT C:\\Workstation", ACCENT),
                ("Total 284.60 GB | 84,312 files | 4,182 folders", FG),
                ("", FG),
                ("Files unchanged for over a year: 19,204  (68.40 GB)", MUTED),
                ("Empty folders: 84    Zero-byte files: 19", MUTED),
                ("", FG),
                ("RAM Snapshot Status: " + ("CAPTURED (84,312 file paths in memory)" if f >= 8 else "Not yet captured"), GREEN if f >= 8 else MUTED),
            ]
            for i, (txt, col) in enumerate(base_lines):
                parts.append(f'<text x="40" y="{148 + i * 24}" fill="{col}" font-family="{FONT_MONO}" font-size="11.5">{esc(txt)}</text>')
            if 16 <= f <= 24:
                parts.append(f'<rect x="380" y="348" width="200" height="44" rx="6" fill="#0d2a38" stroke="{ACCENT}" stroke-width="1.2"/>')
                parts.append(f'<text x="480" y="375" text-anchor="middle" fill="{ACCENT}" font-family="{FONT_MONO}" font-size="13" font-weight="700">[ F5 ] Rescanning…</text>')
        else:
            reveal = int(len(diff_lines) * clamp((f - 30) / 8.0))
            for i, (txt, col) in enumerate(diff_lines[: max(1, reveal)]):
                parts.append(f'<text x="40" y="{148 + i * 26}" fill="{col}" font-family="{FONT_MONO}" font-size="11.2">{esc(txt)}</text>')

        # In-Memory CSV Preview floating window on Step 4
        if f >= 43:
            t_mod = ease_out(clamp((f - 43) / 5.0))
            my = lerp(250, 210, t_mod)
            parts.append(f'<g opacity="{t_mod:.2f}">')
            parts.append(f'<rect x="260" y="{my:.1f}" width="650" height="248" rx="6" fill="#0b0e14" stroke="{ACCENT}" stroke-width="1.5"/>')
            parts.append(f'<rect x="260" y="{my:.1f}" width="650" height="28" rx="6" fill="#17202e"/>')
            parts.append(f'<text x="276" y="{my+18:.1f}" fill="{ACCENT}" font-family="{FONT_SANS}" font-size="11" font-weight="700">CSV  •  in-memory preview  •  read-only  (Page 1 · 200 entries)</text>')
            csv_rows = [
                "path,dir,size_bytes,allocated,files,mtime",
                "C:\\Workstation,True,305586847744,305900126208,84346,1766232848",
                "C:\\Workstation\\AI_Models,True,127131031961,127141220352,43,1766232810",
                "C:\\Workstation\\AI_Models\\llama-3.1-70b-q4.gguf,False,45741400064,45741404160,0,1765011200",
                "C:\\Workstation\\AI_Models\\qwen2.5-7b.gguf,False,3420118016,3420119040,0,1766232801",
                "C:\\Workstation\\Media_Projects,True,79671640064,79690112000,1248,1765921044",
            ]
            for i, row in enumerate(csv_rows):
                col = ACCENT if i == 0 else FG
                parts.append(f'<text x="274" y="{my+52+i*28:.1f}" fill="{col}" font-family="{FONT_MONO}" font-size="9.5">{esc(row)}</text>')
            parts.append(f'<text x="274" y="{my+232:.1f}" fill="{MUTED}" font-family="{FONT_MONO}" font-size="9.5">Read-only preview — copy rows without writing temporary files to disk</text>')
            parts.append("</g>")

        # Cursor
        if f < 16:
            t = ease_in_out(f / 6.0)
            cx, cy = lerp(420, 270, t), lerp(200, 57, t)
            ring = clamp((f - 6) / 4.0) if 6 <= f <= 10 else 0.0
        elif f < 38:
            t = ease_in_out(clamp((f - 23) / 5.0))
            cx, cy = lerp(270, 372, t), lerp(57, 57, t)
            ring = clamp((f - 28) / 4.0) if 28 <= f <= 32 else 0.0
        else:
            t = ease_in_out(clamp((f - 38) / 5.0))
            cx, cy = lerp(372, 50, t), lerp(57, 57, t)
            ring = clamp((f - 43) / 4.0) if 43 <= f <= 47 else 0.0
        parts.append(cursor_svg(cx, cy, ring))
        parts.append("</svg>")
        frames.append("".join(parts))
    return frames


def main():
    root = Path(__file__).resolve().parent.parent
    pub_dir = root / "public" / "docs" / "media"
    doc_dir = root / "docs" / "media"
    pub_dir.mkdir(parents=True, exist_ok=True)
    doc_dir.mkdir(parents=True, exist_ok=True)

    jobs = [
        ("rampampam-hero-demo.gif", build_hero_frames, 12),
        ("install-walkthrough.gif", build_install_frames, 11),
        ("treemap-duplicates-tutorial.gif", build_duplicates_frames, 11),
        ("ram-snapshot-diff.gif", build_snapshot_frames, 11),
    ]
    for name, fn, fps in jobs:
        out_pub = pub_dir / name
        render_gif(fn(), out_pub, fps=fps)
        shutil.copy2(out_pub, doc_dir / name)

    print("All 4 animated tutorial GIFs generated successfully.")


if __name__ == "__main__":
    main()
