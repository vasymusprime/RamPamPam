<div align="center">

# RamPamPam

.[![RamPamPam.py](https://github.com/vasymusprime/RamPamPam/blob/main/public/assets/aistudio/RamPamPam.py)

**Read-only, in-memory Python disk space analyzer with interactive squarified treemaps, two-stage BLAKE2b duplicate detection, archive inspection, and RAM snapshot diffs.**

*Zero external dependencies · Zero bytecode written · Session data stays in memory*

[![Python 3.9+](https://img.shields.io/badge/Python-3.9%2B-3776ab?style=flat-square&logo=python&logoColor=white)](#requirements)
[![Dependencies: None](https://img.shields.io/badge/Dependencies-Standard%20Library%20Only-22c55e?style=flat-square)](#visual-installation-guide)
[![Read-Only Guard](https://img.shields.io/badge/Audit%20Hook-Read--Only%20Active-00d4ff?style=flat-square)](#read-only-security-architecture)
[![Platforms](https://img.shields.io/badge/Platform-Windows%20%7C%20macOS%20%7C%20Linux-1f2531?style=flat-square)](#visual-installation-guide)

<br />

![RamPamPam Animated Walkthrough — Scan, Treemap, Selection & Zoom](docs/media/rampampam-hero-demo.gif)

</div>

---

## Table of Contents

1. [Why RamPamPam?](#why-rampampam)
2. [Visual Installation Guide](#visual-installation-guide)
3. [Animated Usage Tutorials](#animated-usage-tutorials)
   - [Tutorial 1: Scanning, Treemap Exploration & Folder Zoom](#tutorial-1-scanning-treemap-exploration--folder-zoom)
   - [Tutorial 2: Two-Stage BLAKE2b Duplicate Detection](#tutorial-2-two-stage-blake2b-duplicate-detection)
   - [Tutorial 3: RAM Snapshots, F5 Diffs & In-Memory Reports](#tutorial-3-ram-snapshots-f5-diffs--in-memory-reports)
4. [Complete Feature Reference](#complete-feature-reference)
5. [Extension Color Legend](#extension-color-legend)
6. [Read-Only Security Architecture](#read-only-security-architecture)
7. [Keyboard Shortcuts & Context Actions](#keyboard-shortcuts--context-actions)
8. [Troubleshooting](#troubleshooting)

---

## Why RamPamPam?

Most disk analyzers install background services, cache SQLite indexes to your drive, or pull in dozens of packages. **RamPamPam** is a single self-contained Python file built purely on the standard library (`tkinter`, `os.scandir`, `hashlib`, `zipfile`, `tarfile`, `threading`).

| Capability | How RamPamPam Implements It |
| :--- | :--- |
| **Read-Only by Default** | Registers `sys.addaudithook(read_only)` at process start, blocking 23 write/delete/exec/registry Python audit events and disabling `.pyc` bytecode generation. |
| **Multi-Threaded Scanner** | Configurable worker pool (`1–64` threads) using `os.scandir`, Windows long-path (`\\?\`) support, reparse-point junction safety, and optional hardlink deduplication. |
| **Direct Archive Inspection** | Scan `.zip`, `.tar`, `.tar.gz`, `.tgz`, `.tar.bz2`, and `.tar.xz` archives directly without extracting a single byte to disk. |
| **Synchronized Squarified Treemap** | Balanced-area squarified layout color-coded by file category. Clicking any tile highlights the exact row in the paginated treeview (200 rows/page) and vice versa. |
| **Two-Stage BLAKE2b Duplicates** | Groups files by exact size, prunes with a 64 KB head + 64 KB tail `blake2b(digest_size=16)` partial hash, then confirms matches with streaming 32-byte full `blake2b` digests. |
| **RAM Snapshots & Diffs** | Capture the current file-size map in memory, press `F5` after installs or builds, and compare `Added`, `Changed`, `Removed`, and `Net change` without creating temp files. |
| **Safe Windows Recycle Bin** | Optional right-click **Move to Recycle Bin…** uses Windows `IFileOperation` with `FOFX_RECYCLEONDELETE` (`0x00080000`) — strictly no permanent-delete fallback. |

---

## Visual Installation Guide

RamPamPam requires **zero `pip install` commands**. All functionality runs on Python 3 with `tkinter` from the standard library.

![RamPamPam Visual Installation & Zero-Trace Boot](docs/media/install-walkthrough.gif)

### Requirements

- **Python 3.9+** (tested on Python 3.9 – 3.13)
- **Tkinter** (bundled by default with Windows and macOS Python installers; one package on Debian/Ubuntu Linux)

### Step-by-Step Setup by Platform

#### Windows 10 / 11 (Full native Shell & Recycle Bin support)

```powershell
# 1. Verify Python 3 and Tkinter are available
python --version
python -m tkinter -c "print('Tkinter ready')"

# 2. Clone the repository (or download RAM_226ca14a.py directly)
git clone https://github.com/your-org/RamPamPam.git
cd RamPamPam

# 3. Launch the GUI (optionally pass a starting drive, folder, or archive)
python RAM_226ca14a.py
python RAM_226ca14a.py "C:\Workstation"
python RAM_226ca14a.py "D:\Backups\release.tar.gz"
```

> **Windows Virtual Environment (`venv`) Support:** RamPamPam includes an automatic `_fix_tcl_env()` resolver that locates `TCL_LIBRARY` and `TK_LIBRARY` from `sys.base_prefix`, preventing the common Tcl/Tk crash inside Python virtual environments.

#### macOS

```bash
# 1. Ensure Python 3 with Tk is installed (python.org installer or Homebrew)
brew install python-tk

# 2. Clone and run
git clone https://github.com/your-org/RamPamPam.git
cd RamPamPam
python3 RAM_226ca14a.py "$HOME"
```

#### Linux (Debian / Ubuntu / Fedora / Arch)

```bash
# 1. Install Tkinter if not already bundled with your distro's Python
sudo apt update && sudo apt install -y python3-tk   # Debian / Ubuntu
# sudo dnf install -y python3-tkinter               # Fedora
# sudo pacman -S tk                                 # Arch Linux

# 2. Clone and run
git clone https://github.com/your-org/RamPamPam.git
cd RamPamPam
python3 RAM_226ca14a.py "/home/$USER"
```

---

## Animated Usage Tutorials

### Tutorial 1: Scanning, Treemap Exploration & Folder Zoom

![RamPamPam Hero Walkthrough](docs/media/rampampam-hero-demo.gif)

1. **Select a target**: Pick a mounted drive from the drive dropdown (with live free/total space), type any path, click **Folder**, or click **Archive…** to inspect a `.zip` / `.tar.*` file.
2. **Tune scan options**:
   - **Threads (`1–64`)**: Default is `2` (ideal for HDDs / balanced I/O); increase to `4–16` on NVMe SSDs.
   - **Follow symlinks**: Off by default to prevent symlink cycles (when enabled, tracks `(st_dev, st_ino)` pairs to avoid infinite loops).
   - **Dedup hardlinks**: On by default so multiply-linked inodes are only counted once.
3. **Click `SCAN` (or press `Enter`)**: Watch live file counts, throughput (`files/s`), and a live scan preview while worker threads index the tree.
4. **Navigate visually**:
   - **Single-click** any treemap block or tree row to highlight both views with a synchronized `#ffdf55` indicator.
   - **Double-click** a folder tile or row to zoom in and update the breadcrumb bar; press **`Backspace`** or click **Up** / **Root** to zoom back out.

---

### Tutorial 2: Two-Stage BLAKE2b Duplicate Detection

![RamPamPam Two-Stage BLAKE2b Duplicate Detection Tutorial](docs/media/treemap-duplicates-tutorial.gif)

1. Open the **Duplicates** tab in the bottom notebook.
2. Set **Minimum size (MB)** (default `1.0` MB) to focus on high-impact space recovery.
3. Click **Find duplicates**. RamPamPam executes a fast three-step verification pipeline in a background thread:
   - **Stage 1 — Size Grouping**: Eliminates every file whose exact byte length is unique.
   - **Stage 2 — Partial Hash (`blake2b`, 16-byte digest)**: Reads only the first 64 KB and last 64 KB of size-matched candidates.
   - **Stage 3 — Full Hash (`blake2b`, 32-byte digest)**: Streams 1 MB chunks to guarantee cryptographic equality before reporting duplicates.
4. Groups are sorted by **Reclaimable** space (`size × (copies - 1)`). Clicking any duplicate row immediately locates and highlights it in the main folder tree and treemap.

---

### Tutorial 3: RAM Snapshots, F5 Diffs & In-Memory Reports

![RamPamPam RAM Snapshot, Diff & In-Memory Export Tutorial](docs/media/ram-snapshot-diff.gif)

1. After a complete scan (`0` errors, not cancelled), click **RAM snapshot** in the toolbar. RamPamPam stores `{path: size}` exclusively in memory — nothing is written to disk.
2. Perform system updates, builds, or cleanup outside the app, then press **`F5`** to rescan the same location.
3. Click **Compare** to jump straight to the **Analysis / Diff** tab, displaying:
   - Total **Added**, **Size changed**, and **Removed** file counts.
   - Exact **Net change** in bytes.
   - The **Top 80 changes** ranked by absolute byte delta.
4. Click **CSV**, **JSON**, or **HTML** at any time to open a **read-only in-memory report preview** paginated at 200 entries per page.

---

## Complete Feature Reference

| Tab / Control | Purpose |
| :--- | :--- |
| **Folder Tree (Paginated)** | Lazy-expanded tree sorted by `Size`, `Allocated`, `% of parent`, `Files`, `Folders`, or `Modified` with 200-row pagination (`\|◀`, `◀`, `▶`, `▶\|`). |
| **Squarified Treemap** | Recursive balanced-area map capped at a 900-rectangle render budget for instant resize responsiveness, with hover telemetry and `#ffdf55` selection borders. |
| **Top 200 files** | Instant `heapq.nlargest(200)` list of the largest individual files across the entire scan. |
| **Extensions** | Aggregates total bytes, file count, and percentage share for the top 200 file extensions. |
| **Duplicates** | Read-only two-stage BLAKE2b duplicate scanner showing copies and total reclaimable storage. |
| **Search** | Background thread path search supporting case-insensitive substrings, **Regex** mode, and `> MB` minimum size thresholds with paginated hits. |
| **Analysis / Diff** | Flags files unchanged for over 1 year, empty folders, zero-byte files, largest folders, stale files `> 100 MB`, top extensions, and RAM snapshot diffs. |
| **CSV / JSON / HTML** | Opens a paginated, read-only in-memory export viewer so you can inspect or copy structured output without writing files. |

---

## Extension Color Legend

RamPamPam assigns deterministic, high-contrast colors to file categories in the treemap:

| Category | Color | Extensions |
| :--- | :--- | :--- |
| **AI Models** | `#ec4899` Pink | `.gguf` `.bin` `.safetensors` `.pt` `.pth` `.onnx` `.ckpt` |
| **Video** | `#a855f7` Purple | `.mp4` `.mkv` `.avi` `.mov` `.webm` `.wmv` `.flv` `.m4v` |
| **Images** | `#22c55e` Green | `.jpg` `.jpeg` `.png` `.gif` `.webp` `.bmp` `.svg` `.tiff` `.raw` `.heic` |
| **Audio** | `#f59e0b` Amber | `.mp3` `.wav` `.flac` `.ogg` `.m4a` `.aac` `.opus` |
| **Archives** | `#ef4444` Red | `.zip` `.rar` `.7z` `.tar` `.gz` `.bz2` `.xz` `.iso` `.img` |
| **Executables** | `#eab308` Yellow | `.exe` `.msi` `.dll` `.sys` `.bat` `.cmd` `.com` |
| **Source Code** | `#3b82f6` Blue | `.py` `.js` `.ts` `.c` `.cpp` `.h` `.java` `.rs` `.go` `.html` `.css` `.json` `.xml` |
| **Documents** | `#06b6d4` Cyan | `.pdf` `.doc` `.docx` `.xls` `.xlsx` `.ppt` `.pptx` `.txt` `.md` `.odt` |
| **Data & Temp** | `#94a3b8` Slate | `.db` `.sqlite` `.mdb` `.log` `.tmp` `.cache` |

---

## Read-Only Security Architecture

RamPamPam implements defense-in-depth protections directly at module startup before importing standard I/O or GUI modules:

1. **No Bytecode Writes**: `sys.dont_write_bytecode = True` prevents Python from creating `__pycache__` folders.
2. **Python Audit Hook (`sys.addaudithook`)**: Intercepts `open` calls carrying write/create/append/truncate flags (`O_WRONLY`, `O_RDWR`, `O_CREAT`, `O_TRUNC`, `O_APPEND`, or modes `w`, `a`, `x`, `+`) and blocks 23 mutating OS/process/registry events (`os.remove`, `os.rename`, `os.rmdir`, `os.mkdir`, `os.chmod`, `os.chown`, `os.truncate`, `os.link`, `os.symlink`, `os.utime`, `os.system`, `os.startfile`, `os.setxattr`, `os.removexattr`, `os.exec`, `os.spawn`, `os.posix_spawn`, `subprocess.Popen`, `tempfile.mkstemp`, `tempfile.mkdtemp`, `winreg.*`).
3. **Startup Script Isolation**: Overrides `tk.Tk.readprofile` as a no-op so untrusted user `.Tk.py` / `.Tk.tcl` startup hooks are skipped.
4. **Explicit Recycle-Only Deletion (Windows 10+)**: The optional **Move to Recycle Bin…** context action verifies `os.lstat` identity before and after user confirmation, rejects reparse points and mount points, restricts to local fixed drives (`GetDriveTypeW == 3`), and invokes `IFileOperation` with `FOFX_RECYCLEONDELETE` without a permanent-delete fallback.

---

## Keyboard Shortcuts & Context Actions

| Input | Action |
| :--- | :--- |
| `Enter` (in path bar) | Start scanning the entered path or archive |
| `F5` | Rescan the current target location |
| `Backspace` | Navigate up one folder level |
| `Click` (treemap or tree) | Synchronize selection across treemap, tree, and open tabs |
| `Double-click` (folder) | Zoom into folder and update breadcrumbs |
| `Double-click` (file) | Inspect full path / properties dialog |
| `Right-click` | Context menu: *Open*, *Show in Explorer*, *Copy Path*, *Properties*, *Zoom to Folder*, *Rescan Folder*, *Move to Recycle Bin…* |

---

## Troubleshooting

- **`Cannot start Tkinter` on Linux**: Install your distribution's Tk package (`sudo apt install python3-tk`).
- **Tcl/Tk missing inside a Python `venv`**: RamPamPam automatically resolves `TCL_LIBRARY` and `TK_LIBRARY` from `sys.base_prefix`. If you use a custom portable Python build, set `TCL_LIBRARY` and `TK_LIBRARY` manually before launch.
- **High skipped/error count on system drives**: Protected OS folders (such as `System Volume Information`) return permission errors to non-elevated scans and are safely skipped without aborting the scan.
- **RAM Snapshot says "Incomplete scan"**: Snapshots require a full scan (`0` errors, not cancelled) so diff comparisons stay accurate.
