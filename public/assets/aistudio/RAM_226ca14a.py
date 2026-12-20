import sys
if __name__ == "__main__":
    sys.dont_write_bytecode = True
import os

WRITE_FLAGS = os.O_WRONLY | os.O_RDWR | os.O_CREAT | os.O_TRUNC | os.O_APPEND
BLOCKED = frozenset({
    "os.remove", "os.rename", "os.rmdir", "os.mkdir", "os.chmod", "os.chown",
    "os.truncate", "os.link", "os.symlink", "os.utime", "os.system", "os.startfile",
    "os.setxattr", "os.removexattr", "os.exec", "os.spawn", "os.posix_spawn",
    "subprocess.Popen", "tempfile.mkstemp", "tempfile.mkdtemp",
    "winreg.CreateKey", "winreg.DeleteKey", "winreg.DeleteValue", "winreg.SetValue"
})

def read_only(event, args):
    # Defense in depth for audited Python operations, not an OS sandbox.
    if event == "open":
        _, mode, flags = args
        if not ((flags or 0) & WRITE_FLAGS or any(c in (mode or "") for c in "wax+")):
            return
    elif event not in BLOCKED:
        return
    raise PermissionError("RamPamPam • operation blocked: " + event)

if __name__ == "__main__":
    sys.addaudithook(read_only)

import stat, csv, io, html, hashlib, heapq, json, queue, re, shutil
import string, tarfile, threading, time, zipfile
from collections import defaultdict
from datetime import datetime
from pathlib import Path

def _fix_tcl_env():
    """In venv, tkinter cauta tcl8.x in venv si crapa. Il gasim in instalarea de baza."""
    searches = {"TCL_LIBRARY": ("tcl/tcl8.*", "lib/tcl8.*"),
                "TK_LIBRARY": ("tcl/tk8.*", "lib/tk8.*")}
    for var, patterns in searches.items():
        if os.environ.get(var):
            continue
        for base in dict.fromkeys((sys.base_prefix, sys.prefix)):
            for pattern in patterns:
                found = sorted(Path(base).glob(pattern), reverse=True)
                if found and found[0].is_dir():
                    os.environ[var] = str(found[0])
                    break
            if os.environ.get(var):
                break

_fix_tcl_env()

import tkinter as tk
from tkinter import ttk, filedialog, messagebox

# ---------------------------------------------------------------- utilitare
def human(n):
    n = float(n or 0)
    for u in ("B", "KB", "MB", "GB", "TB", "PB"):
        if abs(n) < 1024 or u == "PB":
            return f"{n:,.0f} {u}" if u == "B" else f"{n:,.2f} {u}"
        n /= 1024

def fmt_date(ts):
    try: return datetime.fromtimestamp(ts).strftime("%Y-%m-%d %H:%M")
    except Exception: return "-"

EXT_COLORS = {}
for exts, col in [
    (".mp4 .mkv .avi .mov .webm .wmv .flv .m4v", "#a855f7"),          # video
    (".jpg .jpeg .png .gif .webp .bmp .svg .tiff .raw .heic", "#22c55e"),# imagini
    (".mp3 .wav .flac .ogg .m4a .aac .opus", "#f59e0b"),               # audio
    (".zip .rar .7z .tar .gz .bz2 .xz .iso .img", "#ef4444"),          # arhive
    (".exe .msi .dll .sys .bat .cmd .com", "#eab308"),                 # executabile
    (".py .js .ts .c .cpp .h .java .rs .go .html .css .json .xml", "#3b82f6"), # cod
    (".pdf .doc .docx .xls .xlsx .ppt .pptx .txt .md .odt", "#06b6d4"),# documente
    (".gguf .bin .safetensors .pt .pth .onnx .ckpt", "#ec4899"),       # modele AI
    (".db .sqlite .mdb .log .tmp .cache", "#94a3b8"),                  # date/temp
]:
    for e in exts.split(): EXT_COLORS[e] = col
PALETTE = ["#38bdf8","#818cf8","#34d399","#fbbf24","#f87171","#a78bfa",
           "#2dd4bf","#fb923c","#e879f9","#a3e635","#60a5fa","#f472b6"]

def color_for(node):
    if node.is_dir:
        return PALETTE[abs(hash(node.name.lower())) % len(PALETTE)]
    if node.ext in EXT_COLORS: return EXT_COLORS[node.ext]
    return PALETTE[abs(hash(node.ext or node.name)) % len(PALETTE)]

def shade(hexcol, f=0.72):
    r,g,b = (int(hexcol[i:i+2],16) for i in (1,3,5))
    return f"#{int(r*f):02x}{int(g*f):02x}{int(b*f):02x}"

# ---------------------------------------------------------------- model
class Node:
    __slots__ = ("name","path","size","allocated","files","folders",
                 "children","parent","is_dir","ext","mtime","atime")
    def __init__(self, name, path, is_dir, parent=None):
        self.name, self.path, self.is_dir, self.parent = name, path, is_dir, parent
        self.size = self.allocated = self.files = self.folders = 0
        self.children = [] if is_dir else None
        self.ext = "" if is_dir else os.path.splitext(name)[1].lower()
        self.mtime = self.atime = 0
    @property
    def pct_parent(self):
        return 100.0*self.size/self.parent.size if self.parent and self.parent.size else 100.0
    def walk(self):
        stack = [self]
        while stack:
            n = stack.pop(); yield n
            if n.children: stack.extend(n.children)

# ---------------------------------------------------------------- scanner
PAGE = 200

def page(items, start):
    return items[start:start + PAGE]

class Scanner:
    def __init__(self, threads=2, follow_links=False, dedup_hardlinks=True,
                 cancel=None, progress=None, preview=None):
        self.threads = max(1, min(64, threads))
        self.follow, self.dedup = follow_links, dedup_hardlinks
        self.cancel = cancel or threading.Event()
        self.progress = progress
        self.preview = preview
        self._sent_first = False
        self.n_files = self.n_dirs = self.n_bytes = self.n_errors = 0
        self._lock = threading.Lock(); self._seen_links = set(); self._last = 0

    def _report(self, path=""):
        now = time.time()
        if self.progress and now - self._last > 0.12:
            self._last = now
            self.progress(self.n_files, self.n_dirs, self.n_bytes, self.n_errors, path)

    def scan(self, root_path):
        root_path = os.path.abspath(root_path)
        if os.path.isfile(root_path) and root_path.lower().endswith(
                (".zip",".tar",".tar.gz",".tgz",".tar.bz2",".tar.xz")):
            return self._scan_archive(root_path)
        root = Node(root_path, root_path, True)
        if self.follow:
            st = os.stat(root_path)
            self._dirs = {(st.st_dev, st.st_ino)}
        failures = queue.SimpleQueue()
        work = queue.Queue(); work.put((root, root_path))
        def worker():
            while True:
                item = work.get()
                try:
                    if item is None: return
                    if self.cancel.is_set(): continue
                    node, scan_path = item
                    self._scan_dir(node, scan_path, work)
                except Exception as exc:
                    failures.put(exc)
                    self.cancel.set()
                finally:
                    work.task_done()
        threads = [threading.Thread(target=worker, daemon=True)
                   for _ in range(self.threads)]
        for t in threads: t.start()
        work.join()
        for _ in threads: work.put(None)
        for t in threads: t.join(timeout=2)
        if not failures.empty():
            raise failures.get()
        self._aggregate(root)
        return root

    def _scan_dir(self, node, scan_path, work):
        # cale lunga Windows
        sp = scan_path
        if os.name == "nt" and len(sp) > 240 and not sp.startswith("\\\\?\\"):
            sp = "\\\\?\\" + sp
        lf = ld = lb = le = 0
        try:
            with os.scandir(sp) as it:
                for entry in it:
                    if self.cancel.is_set(): break
                    try:
                        st = entry.stat(follow_symlinks=self.follow)
                        is_dir = stat.S_ISDIR(st.st_mode)
                        if not self.follow and os.name == "nt" and is_dir and getattr(st, "st_reparse_tag", 0) == stat.IO_REPARSE_TAG_MOUNT_POINT:
                            is_dir = False
                        if self.follow and is_dir:
                            if not st.st_ino:
                                st = os.stat(entry.path)
                            key = (st.st_dev, st.st_ino)
                            with self._lock:
                                if key in self._dirs:
                                    le += 1
                                    continue
                                self._dirs.add(key)
                    except OSError:
                        le += 1; continue
                    child_path = entry.path if sp == node.path else os.path.join(node.path, entry.name)
                    if is_dir:
                        child = Node(entry.name, child_path, True, node)
                        child.mtime, child.atime = st.st_mtime, st.st_atime
                        node.children.append(child); ld += 1
                        work.put((child, child_path))
                    elif not is_dir:
                        child = Node(entry.name, child_path, False, node)
                        child.mtime, child.atime = st.st_mtime, st.st_atime
                        size = st.st_size
                        if self.dedup and getattr(st, "st_nlink", 1) > 1:
                            key = (st.st_dev, st.st_ino)
                            with self._lock:
                                if key in self._seen_links: size = 0
                                else: self._seen_links.add(key)
                        child.size = size
                        child.allocated = 0 if size == 0 else (st.st_blocks*512 if hasattr(st,"st_blocks")
                                           and st.st_blocks else
                                           ((size + 4095)//4096)*4096 if size else 0)
                        node.children.append(child); lf += 1; lb += size
                        if self.preview and lf in (1, 32):
                            with self._lock:
                                if self.preview and (lf == 32 or not self._sent_first):
                                    self._sent_first = True
                                    self.preview(tuple((c.name, c.size, c.path) for c in node.children[-32:] if not c.is_dir))
                                    if lf == 32:
                                        self.preview = None
                        if lf % 2000 == 0: self._flush(lf,ld,lb,le,child_path); lf=ld=lb=le=0
        except OSError:
            le += 1
        self._flush(lf, ld, lb, le, scan_path)

    def _flush(self, f, d, b, e, path):
        with self._lock:
            self.n_files += f; self.n_dirs += d; self.n_bytes += b; self.n_errors += e
        self._report(path)

    @staticmethod
    def _aggregate(root):
        order, stack = [], [root]
        while stack:
            n = stack.pop(); order.append(n)
            if n.children: stack.extend(c for c in n.children if c.is_dir)
        for n in reversed(order):
            if n.is_dir and n.children is not None:
                n.children.sort(key=lambda c: c.size, reverse=True)
                n.size = sum(c.size for c in n.children)
                n.allocated = sum(c.allocated for c in n.children)
                n.files = sum(1 if not c.is_dir else c.files for c in n.children)
                n.folders = sum(1 + c.folders if c.is_dir else 0 for c in n.children)

    def _scan_archive(self, path):
        root = Node(os.path.basename(path), path, True)
        nodes = {"": root}
        def ensure(parts):
            cur, key = root, ""
            for p in parts:
                key = f"{key}/{p}" if key else p
                if key not in nodes:
                    nd = Node(p, f"{path}!/{key}", True, cur)
                    cur.children.append(nd); nodes[key] = nd
                cur = nodes[key]
            return cur
        try:
            if path.lower().endswith(".zip"):
                with zipfile.ZipFile(path) as z:
                    for info in z.infolist():
                        if info.is_dir(): continue
                        parts = info.filename.replace("\\","/").strip("/").split("/")
                        parent = ensure(parts[:-1])
                        f = Node(parts[-1], f"{path}!/{info.filename}", False, parent)
                        f.size = info.file_size; f.allocated = info.compress_size
                        try: f.mtime = datetime(*info.date_time).timestamp()
                        except Exception: pass
                        parent.children.append(f); self.n_files += 1; self.n_bytes += f.size
            else:
                with tarfile.open(path) as t:
                    for m in t.getmembers():
                        if not m.isfile(): continue
                        parts = m.name.strip("/").split("/")
                        parent = ensure(parts[:-1])
                        f = Node(parts[-1], f"{path}!/{m.name}", False, parent)
                        f.size = f.allocated = m.size; f.mtime = m.mtime
                        parent.children.append(f); self.n_files += 1; self.n_bytes += f.size
        except Exception as e:
            raise RuntimeError(f"Cannot read archive: {e}")
        self._aggregate(root); self._report(path)
        return root

# ---------------------------------------------------------------- treemap
def squarify(items, x, y, w, h):
    """items: [(node, area)] sortat desc. Yield (node, x, y, w, h)."""
    if not items or w <= 0 or h <= 0: return
    if len(items) == 1:
        yield items[0][0], x, y, w, h; return
    total = sum(a for _, a in items)
    if total <= 0: return
    # imparte in doua grupuri cat mai echilibrate ca arie
    acc, split = 0, 1
    for i, (_, a) in enumerate(items):
        acc += a
        if acc >= total/2: split = i+1; break
    split = max(1, min(len(items)-1, split))
    a_items, b_items = items[:split], items[split:]
    a_area = sum(a for _, a in a_items); frac = a_area/total
    if w >= h:
        yield from squarify(a_items, x, y, w*frac, h)
        yield from squarify(b_items, x+w*frac, y, w*(1-frac), h)
    else:
        yield from squarify(a_items, x, y, w, h*frac)
        yield from squarify(b_items, x, y+h*frac, w, h*(1-frac))

# ---------------------------------------------------------------- actiuni OS
def shell_open(path, reveal=False):
    import ctypes as c
    shell = c.WinDLL("shell32", use_last_error=True)
    if reveal:
        pidl = c.c_void_p()
        parse = shell.SHParseDisplayName
        parse.argtypes = [c.c_wchar_p, c.c_void_p, c.POINTER(c.c_void_p), c.c_uint, c.c_void_p]
        if parse(path, None, c.byref(pidl), 0, None) < 0:
            raise OSError("Explorer could not locate the item.")
        try:
            if shell.SHOpenFolderAndSelectItems(pidl, 0, None, 0) < 0:
                raise OSError("Explorer could not select the item.")
        finally:
            c.windll.ole32.CoTaskMemFree(pidl)
    else:
        launch = shell.ShellExecuteW
        launch.argtypes = [c.c_void_p, c.c_wchar_p, c.c_wchar_p, c.c_wchar_p, c.c_wchar_p, c.c_int]
        launch.restype = c.c_ssize_t
        code = launch(None, "open", path, None, None, 1)
        if code <= 32:
            raise OSError(f"Windows could not open this item (Shell error {code}).")


def recycle_windows(path, hwnd):
    """IFileOperation with FOFX_RECYCLEONDELETE. No permanent-delete fallback."""
    import ctypes as c
    import uuid
    if sys.getwindowsversion().major < 10:
        raise OSError("This action requires Windows 10 or later.")
    P, U = c.c_void_p, c.c_uint32
    ole, shell = c.windll.ole32, c.windll.shell32
    if c.windll.kernel32.GetDriveTypeW(c.c_wchar_p(os.path.splitdrive(path)[0] + os.sep)) != 3:
        raise OSError("Only local fixed drives are supported.")
    def guid(value):
        return c.create_string_buffer(uuid.UUID(value).bytes_le, 16)
    def check(hr):
        if hr < 0:
            raise OSError(f"Windows Shell error 0x{hr & 0xffffffff:08X}")
    def method(obj, index, *types):
        table = c.cast(obj, c.POINTER(c.POINTER(P))).contents
        return c.WINFUNCTYPE(c.c_long, P, *types)(table[index])
    op, item = P(), P()
    check(ole.CoInitializeEx(None, 2))
    try:
        cls = guid("3ad05575-8857-4850-9277-11b85bdb8e09")
        interface = guid("947aab5f-0a5c-4c13-b4d6-4bf7836fc9f8")
        check(ole.CoCreateInstance(cls, None, 1, interface, c.byref(op)))
        iid = guid("43826d1e-e718-42ee-bc55-a1e261c37bfe")
        check(shell.SHCreateItemFromParsingName(c.c_wchar_p(path), None, iid, c.byref(item)))
        check(method(op, 9, P)(op, hwnd))  # SetOwnerWindow
        check(method(op, 5, U)(op, 0x00080000 | 0x0040 | 0x0400 | 0x00100000))
        check(method(op, 18, P, P)(op, item, None))  # DeleteItem
        check(method(op, 21)(op))  # PerformOperations
        aborted = c.c_int()
        check(method(op, 22, P)(op, c.byref(aborted)))
        if aborted.value or os.path.lexists(path):
            raise OSError("Move cancelled or unavailable. No further action was attempted.")
    finally:
        if item: method(item, 2)(item)
        if op: method(op, 2)(op)
        ole.CoUninitialize()


def list_drives():
    drives = []
    if os.name == "nt":
        for letter in string.ascii_uppercase:
            p = f"{letter}:\\"
            if os.path.exists(p):
                try:
                    u = shutil.disk_usage(p)
                    drives.append((f"{p}  {human(u.free)} free / {human(u.total)}", p))
                except OSError: drives.append((p, p))
    else:
        drives.append(("/ (root)", "/")); drives.append((str(Path.home()), str(Path.home())))
    return drives

# ---------------------------------------------------------------- GUI
BG, PANEL, FG, MUTED, ACCENT = "#0f1115", "#171a21", "#e6e9ef", "#8b93a7", "#00d4ff"

class App(tk.Tk):
    def readprofile(self, *args):
        # Skip user .Tk.py and .Tk.tcl startup scripts.
        pass

    def __init__(self, start_path=""):
        super().__init__()
        self.title("RamPamPam  •  Read-only scanning  •  Session data stays in memory")
        self.geometry("1440x900"); self.minsize(1000, 640); self.configure(bg=BG)
        self.root_node = self.current = self.selected = None
        self.snapshot = None
        self.complete = False
        self.cancel = threading.Event(); self.scanning = False
        self.events = queue.Queue(); self.rects = []; self.hover = None
        self.sort_key, self.sort_rev = "size", True
        self._iid_node = {}
        self._pending_tabs = set()
        self._hits = []
        self._job = 0
        self._offset = 0
        self._order = None
        self._style(); self._build()
        self._timer = self.after(8 if self.scanning else 50, self._poll)
        if start_path:
            self.path_var.set(start_path); self.after_idle(self.start_scan)

    # ---------- stil / layout
    def _style(self):
        s = ttk.Style(self); s.theme_use("clam")
        s.configure(".", background=BG, foreground=FG, fieldbackground=PANEL,
                    bordercolor="#262b36", font=("Segoe UI", 9))
        s.configure("TFrame", background=BG); s.configure("TLabel", background=BG)
        s.configure("TButton", background="#1f2531", foreground=FG, padding=(10,5),
                    borderwidth=0)
        s.map("TButton", background=[("active","#2a3244")])
        s.configure("Accent.TButton", background="#0369a1", foreground="white",
                    font=("Segoe UI",10,"bold"))
        s.map("Accent.TButton", background=[("active","#0284c7")])
        s.configure("Treeview", background=PANEL, fieldbackground=PANEL,
                    foreground=FG, rowheight=21, borderwidth=0)
        s.configure("Treeview.Heading", background="#1f2531", foreground=ACCENT,
                    font=("Segoe UI",9,"bold"), borderwidth=0)
        s.map("Treeview", background=[("selected","#164e63")])
        s.configure("TNotebook", background=BG, borderwidth=0)
        s.configure("TNotebook.Tab", background="#1f2531", foreground=MUTED, padding=(14,6))
        s.map("TNotebook.Tab", background=[("selected",PANEL)], foreground=[("selected",ACCENT)])
        s.configure("TEntry", fieldbackground=PANEL, foreground=FG, insertcolor=FG)
        s.configure("TCombobox", fieldbackground=PANEL, foreground=FG)
        s.configure("TCheckbutton", background=BG, foreground=FG)
        s.configure("Horizontal.TProgressbar", background=ACCENT, troughcolor=PANEL)

    def _build(self):
        top = ttk.Frame(self, padding=8); top.pack(fill="x")
        ttk.Label(top, text="RamPamPam", font=("Segoe UI",15,"bold"),
                  foreground=ACCENT).pack(side="left", padx=(2,14))
        self.drive_var = tk.StringVar()
        self.drives = list_drives()
        drive_cb = ttk.Combobox(top, textvariable=self.drive_var, width=30,
                                values=[d[0] for d in self.drives], state="readonly")
        drive_cb.pack(side="left"); drive_cb.bind("<<ComboboxSelected>>", self._pick_drive)
        self.path_var = tk.StringVar(value=os.getcwd())
        entry = ttk.Entry(top, textvariable=self.path_var, font=("Consolas",10))
        entry.pack(side="left", fill="x", expand=True, padx=6)
        entry.bind("<Return>", lambda e: self.start_scan())
        ttk.Button(top, text="📁 Folder", command=self._browse).pack(side="left")
        ttk.Button(top, text="Archive…", command=lambda: self._browse(True)).pack(side="left", padx=(3,0))
        self.scan_btn = ttk.Button(top, text="▶ SCAN", style="Accent.TButton",
                                   command=self.start_scan)
        self.scan_btn.pack(side="left", padx=6)
        self.cancel_btn = ttk.Button(top, text="■ Stop", command=self._cancel,
                                     state="disabled")
        self.cancel_btn.pack(side="left")

        opt = ttk.Frame(self, padding=(8,0)); opt.pack(fill="x")
        self.follow_var = tk.BooleanVar(value=False)
        self.dedup_var = tk.BooleanVar(value=True)
        ttk.Checkbutton(opt, text="Follow symlinks", variable=self.follow_var).pack(side="left")
        ttk.Checkbutton(opt, text="Dedup hardlinks", variable=self.dedup_var).pack(side="left", padx=10)
        ttk.Label(opt, text="Threads:").pack(side="left")
        self.threads_var = tk.IntVar(value=2)
        ttk.Spinbox(opt, from_=1, to=64, width=4, textvariable=self.threads_var).pack(side="left", padx=4)
        for label, cmd in [("⬆ Up", self._up), ("🏠 Root", self._home),
                           ("CSV", lambda: self._export("csv")),
                           ("JSON", lambda: self._export("json")),
                           ("HTML", lambda: self._export("html")),
                           ("RAM snapshot", self._save_snapshot),
                           ("Compare", self._compare_snapshot),
                           ("Clear snapshot", self._forget_snapshot)]:
            ttk.Button(opt, text=label, command=cmd).pack(side="left", padx=2)
        self.stats_var = tk.StringVar(value="Choose a drive or folder and click Scan")
        ttk.Label(opt, textvariable=self.stats_var, foreground=MUTED).pack(side="right")

        self.progress = ttk.Progressbar(self, mode="indeterminate")
        self.progress.pack(fill="x", padx=8, pady=(6,0))
        self.crumb = ttk.Frame(self, padding=(8,4)); self.crumb.pack(fill="x")

        paned = ttk.PanedWindow(self, orient="vertical"); paned.pack(fill="both", expand=True, padx=8)
        upper = ttk.PanedWindow(paned, orient="horizontal"); paned.add(upper, weight=3)

        left = ttk.Frame(upper); upper.add(left, weight=2)
        nav = ttk.Frame(left)
        nav.pack(fill="x")
        self.page_info = tk.StringVar()
        self._nav(nav, self.page_info, self._change_page)
        cols = ("size","alloc","pct","files","folders","modified")
        self.tree = ttk.Treeview(left, columns=cols, show="tree headings")
        self.tree.heading("#0", text="Name", command=lambda: self._sort("name"))
        for c, t, w in [("size","Size",110),("alloc","Allocated",100),("pct","% of parent",80),
                        ("files","Files",80),("folders","Folders",80),("modified","Modified",130)]:
            self.tree.heading(c, text=t, command=lambda c=c: self._sort(c))
            self.tree.column(c, width=w, anchor="e")
        self.tree.column("#0", width=340)
        vs = ttk.Scrollbar(left, orient="vertical", command=self.tree.yview)
        self.tree.configure(yscrollcommand=vs.set)
        self.tree.pack(side="left", fill="both", expand=True); vs.pack(side="right", fill="y")
        self.tree.bind("<<TreeviewOpen>>", self._tree_open)
        self.tree.bind("<<TreeviewSelect>>", self._tree_select)
        self.tree.bind("<Double-1>", self._tree_double)
        self.tree.bind("<Button-3>", lambda e: self._context(e, self._node_at_tree(e)))

        right = ttk.Frame(upper); upper.add(right, weight=3)
        self.caption = tk.StringVar(value="Select a row or a treemap tile")
        tk.Label(right, textvariable=self.caption, bg=PANEL, fg=ACCENT,
                 font=("Segoe UI", 10, "bold"), anchor="w", padx=8, pady=5,
                 width=1).pack(fill="x")
        self.canvas = tk.Canvas(right, bg=BG, highlightthickness=0)
        self.canvas.pack(fill="both", expand=True)
        self.canvas.bind("<Configure>", lambda e: self._draw_treemap())
        self.canvas.bind("<Motion>", self._hover)
        self.canvas.bind("<Button-1>", self._click_map)
        self.canvas.bind("<Double-Button-1>", self._dbl_map)
        self.canvas.bind("<Button-3>", lambda e: self._context(e, self._node_at_xy(e.x, e.y)))
        self.canvas.create_text(400, 200, fill=MUTED, font=("Segoe UI",14),
                                text="The treemap appears after scanning\n(Click to select, double-click to zoom or view details)")

        bottom = ttk.Notebook(paned); paned.add(bottom, weight=1)
        self.top_tree = self._make_tab(bottom, "🏆 Top 200 files",
            [("size","Size",110),("path","Path",900),("modified","Modified",130)])
        self.ext_tree = self._make_tab(bottom, "🧩 Extensions",
            [("size","Total size",130),("count","File count",110),("pct","% of total",100)])
        dup_frame = ttk.Frame(bottom); bottom.add(dup_frame, text="👯 Duplicates")
        bar = ttk.Frame(dup_frame); bar.pack(fill="x", pady=4)
        ttk.Label(bar, text="Minimum size (MB):").pack(side="left")
        self.dup_min = tk.DoubleVar(value=1.0)
        ttk.Entry(bar, textvariable=self.dup_min, width=8).pack(side="left", padx=4)
        ttk.Button(bar, text="Find duplicates", command=self._find_duplicates).pack(side="left")
        self.dup_status = tk.StringVar(value="Compare file contents by hash")
        ttk.Label(bar, textvariable=self.dup_status, foreground=MUTED).pack(side="left", padx=10)
        self.dup_tree = self._tree_in(dup_frame,
            [("size","Size × copies",150),("wasted","Reclaimable",120),("path","Path",850)])
        search_frame = ttk.Frame(bottom); bottom.add(search_frame, text="🔎 Search")
        bar2 = ttk.Frame(search_frame); bar2.pack(fill="x", pady=4)
        self.search_var = tk.StringVar()
        e = ttk.Entry(bar2, textvariable=self.search_var, width=42); e.pack(side="left")
        e.bind("<Return>", lambda ev: self._search())
        self.regex_var = tk.BooleanVar(value=False)
        ttk.Checkbutton(bar2, text="Regex", variable=self.regex_var).pack(side="left", padx=6)
        ttk.Label(bar2, text="> MB:").pack(side="left")
        self.search_min = tk.DoubleVar(value=0)
        ttk.Entry(bar2, textvariable=self.search_min, width=8).pack(side="left", padx=4)
        ttk.Button(bar2, text="Search", command=self._search).pack(side="left")
        self.hit_info = tk.StringVar()
        nav2 = ttk.Frame(search_frame)
        nav2.pack(fill="x")
        self._nav(nav2, self.hit_info, self._show_hits)
        self.search_tree = self._tree_in(search_frame,
            [("size","Size",110),("path","Path",900),("modified","Modified",130)])
        ana = ttk.Frame(bottom); bottom.add(ana, text="📊 Analysis / Diff")
        self.analysis = tk.Text(ana, bg=PANEL, fg=FG, font=("Consolas",9),
                                insertbackground=FG, borderwidth=0)
        self.tabs = bottom
        bottom.bind("<<NotebookTabChanged>>", self._tab_changed)
        self.analysis.pack(fill="both", expand=True)
        self._tabs_by_id = {}
        self._tabs_by_node = {}
        self.tree.configure(selectmode="browse")
        for t in (self.top_tree, self.search_tree, self.dup_tree):
            self._reset_rows(t)
            t.configure(selectmode="browse")
            t.bind("<<TreeviewSelect>>", lambda e, t=t: self._tab_select(t))
            t.bind("<Double-1>", lambda e, t=t: self._open_from_tab(t))
            t.bind("<Button-3>", lambda e, t=t: self._tab_context(e, t))
        self.status_var = tk.StringVar(value="Ready. Enter to scan, Backspace to go up, F5 to rescan")
        ttk.Label(self, textvariable=self.status_var, foreground=MUTED,
                  padding=(8,4)).pack(fill="x")
        self.bind("<F5>", lambda e: self.start_scan())
        self.bind("<BackSpace>", lambda e: self._up() if self.focus_get() not in
                  (entry,) and not isinstance(self.focus_get(), (ttk.Entry, tk.Entry)) else None)

    def _tree_in(self, parent, cols):
        t = ttk.Treeview(parent, columns=[c[0] for c in cols], show="tree headings")
        t.heading("#0", text="Name"); t.column("#0", width=280)
        for c, title, w in cols:
            t.heading(c, text=title); t.column(c, width=w, anchor="e" if c!="path" else "w")
        vs = ttk.Scrollbar(parent, orient="vertical", command=t.yview)
        t.configure(yscrollcommand=vs.set)
        t.pack(side="left", fill="both", expand=True); vs.pack(side="right", fill="y")
        return t

    def _make_tab(self, nb, title, cols):
        f = ttk.Frame(nb); nb.add(f, text=title); return self._tree_in(f, cols)

    # ---------- scanare
    def _pick_drive(self, _=None):
        for label, path in self.drives:
            if label == self.drive_var.get(): self.path_var.set(path)
    def _browse(self, archive=False):
        current = self.path_var.get().strip().strip('"')
        initial = os.path.abspath(current or os.getcwd())
        if not os.path.isdir(initial):
            initial = os.path.dirname(initial)
        if not os.path.isdir(initial):
            initial = os.getcwd()
        options = dict(parent=self, initialdir=initial)
        try:
            if archive:
                selected = filedialog.askopenfilename(
                    **options, title="Select an archive",
                    filetypes=[("ZIP and TAR archives", "*.zip *.tar *.tar.gz *.tgz *.tar.bz2 *.tar.xz"),
                               ("ZIP", "*.zip"), ("TAR", "*.tar *.tar.gz *.tgz *.tar.bz2 *.tar.xz")])
            else:
                selected = filedialog.askdirectory(
                    **options, title="Select a folder to scan", mustexist=True)
        except tk.TclError as exc:
            messagebox.showerror("File picker unavailable", str(exc), parent=self)
            return
        if selected:
            self.path_var.set(os.path.normpath(selected))

    def _cancel(self): self.cancel.set(); self.status_var.set("Stopping scan…")

    def start_scan(self):
        if self.scanning: return
        path = self.path_var.get().strip().strip('"')
        if not os.path.exists(path):
            messagebox.showerror("Invalid path", f"Path does not exist:\n{path}"); return
        try:
            count = max(1, min(64, self.threads_var.get()))
        except tk.TclError:
            count = 2
        self.threads_var.set(count)
        self._job += 1
        self._hits = []
        self._show_hits(0)
        self._order = self.selected = None
        self._paint_selection()
        self.page_info.set("Live scan preview")
        self._iid_node.clear()
        self.tree.delete(*self.tree.get_children())
        self.scanning = True; self.cancel = threading.Event()
        self.scan_btn.config(state="disabled"); self.cancel_btn.config(state="normal")
        self.after_cancel(self._timer)
        self._timer = self.after(4, self._poll)
        self.progress.start(12); self.t0 = time.time()
        scanner = Scanner(threads=count, preview=lambda rows: self.events.put(("preview", rows)), follow_links=self.follow_var.get(),
                          dedup_hardlinks=self.dedup_var.get(), cancel=self.cancel,
                          progress=lambda f,d,b,e,p: self.events.put(("prog",f,d,b,e,p)))
        def run():
            try:
                root = scanner.scan(path)
                self.events.put(("done", root, scanner))
            except Exception as ex:
                self.events.put(("error", str(ex)))
        threading.Thread(target=run, daemon=True).start()
        self.status_var.set(f"Scanning {path} with {self.threads_var.get()} threads…")

    def _poll(self):
        try:
            while True:
                ev = self.events.get_nowait()
                if ev[0] == "preview":
                    self.tree.delete(*self.tree.get_children())
                    for name, size, path in ev[1]:
                        self.tree.insert("", "end", text=name, values=(human(size),))
                elif ev[0] == "hits":
                    if ev[1] == self._job:
                        self._hits = ev[2]
                        self._show_hits(0)
                elif ev[0] == "prog":
                    _, f, d, b, e, p = ev
                    el = max(time.time()-getattr(self,"t0",time.time()), .01)
                    self.stats_var.set(f"{f:,} files • {d:,} folders • {human(b)} • "
                                       f"{f/el:,.0f} files/s • errors {e}")
                    self.status_var.set(p[-140:])
                elif ev[0] == "done":
                    _, root, scanner = ev
                    self.scanning = False; self.progress.stop()
                    self.scan_btn.config(state="normal"); self.cancel_btn.config(state="disabled")
                    self.complete = not self.cancel.is_set() and not scanner.n_errors
                    self.root_node = self.current = root
                    self._offset = 0
                    el = time.time()-self.t0
                    self.stats_var.set(f"✅ {root.files:,} files • {root.folders:,} folders • "
                        f"{human(root.size)} (allocated {human(root.allocated)}) • {el:.1f}s • "
                        f"{root.files/max(el,.01):,.0f} files/s")
                    self.status_var.set(("Scan stopped • partial results" if self.cancel.is_set() else "Scan complete") + f" • errors / skipped {scanner.n_errors}")
                    self._refresh_all()
                elif ev[0] == "error":
                    self.scanning = False; self.progress.stop()
                    self.scan_btn.config(state="normal"); self.cancel_btn.config(state="disabled")
                    self._build_tree()
                    messagebox.showerror("Scan error", ev[1])
                elif ev[0] == "dup_done":
                    if ev[2] is self.root_node: self._show_duplicates(ev[1])
                elif ev[0] == "msg":
                    self.dup_status.set(ev[1]); self.status_var.set(ev[1])
        except queue.Empty: pass
        self._timer = self.after(8 if self.scanning else 50, self._poll)

    # ---------- afisare
    def _refresh_all(self):
        self._order = None
        self._job += 1
        self._hits = []
        self._show_hits(0)
        self._build_tree()
        self._breadcrumbs()
        self._reset_rows(self.top_tree)
        self._reset_rows(self.dup_tree)
        self.dup_status.set("Find duplicates in the current scan")
        self._pending_tabs = {0, 1, 4}
        self.after_idle(self._draw_treemap)
        self.after_idle(self._tab_changed)

    def _tab_changed(self, event=None):
        idx = self.tabs.index("current")
        if idx in self._pending_tabs:
            self._pending_tabs.remove(idx)
            {0:self._fill_top, 1:self._fill_ext, 4:self._fill_analysis}[idx]()

    def _nav(self, parent, label, action):
        for text, step in (("|◀", -2), ("◀", -1), ("▶", 1), ("▶|", 2)):
            ttk.Button(parent, width=4, text=text,
                       command=lambda d=step: action(d)).pack(side="left")
        ttk.Label(parent, textvariable=label).pack(side="left", padx=8)

    @staticmethod
    def _move(start, count, step):
        last = max(0, (count-1)//PAGE * PAGE)
        if abs(step) == 2:
            return last if step > 0 else 0
        return min(last, max(0, start + PAGE * step))

    def _change_page(self, step):
        if self.current and not self.scanning:
            self._match_tabs(None)
            self._offset = self._move(self._offset, len(self.current.children), step)
            self._build_tree()

    def _sorted_children(self, node):
        if self.sort_key == "size" and self.sort_rev:
            return node.children or []
        kids = node.children or []
        key = {"size": lambda n: n.size, "alloc": lambda n: n.allocated,
               "pct": lambda n: n.size, "files": lambda n: n.files,
               "folders": lambda n: n.folders, "modified": lambda n: n.mtime,
               "name": lambda n: n.name.lower()}[self.sort_key]
        return sorted(kids, key=key, reverse=self.sort_rev if self.sort_key!="name" else not self.sort_rev)

    def _sort(self, col):
        if self.sort_key == col: self.sort_rev = not self.sort_rev
        else: self.sort_key, self.sort_rev = col, True
        self._offset = 0
        self._order = None
        if self.root_node:
            saved = self.selected
            self._build_tree()
            if saved: self._select_node(saved)

    def _insert_node(self, parent_iid, node):
        icon = "📁" if node.is_dir else "📄"
        iid = self.tree.insert(parent_iid, "end", text=f"{icon} {node.name}",
            values=(human(node.size), human(node.allocated), f"{node.pct_parent:.1f}%",
                    f"{node.files:,}" if node.is_dir else "",
                    f"{node.folders:,}" if node.is_dir else "", fmt_date(node.mtime)))

        if node.is_dir and node.children:
            self.tree.insert(iid, "end", text="…")  # placeholder lazy
        return iid

    def _build_tree(self):
        if self.scanning: return
        self.selected = None
        self._paint_selection()
        self.page_info.set("")
        self.tree.delete(*self.tree.get_children()); self._iid_node = {}
        if not self.current: return
        root_iid = self._insert_node("", self.current)
        self._iid_node[root_iid] = self.current
        # desfa primul nivel imediat
        self._expand(root_iid); self.tree.item(root_iid, open=True)

    def _expand(self, iid):
        node = self._iid_node.get(iid)
        if not node or not node.is_dir: return
        kids = self.tree.get_children(iid)
        if kids and self.tree.item(kids[0], "text") != "…": return
        self.tree.delete(*kids)
        if node is self.current:
            if self._order is None:
                self._order = self._sorted_children(node)
            rows = self._order
            start = self._offset = self._move(self._offset, len(rows), 0)
            self.page_info.set(f"{start+1 if rows else 0}–{min(start+PAGE,len(rows))} of {len(rows):,}")
        else:
            rows, start = self._sorted_children(node), 0
        for child in page(rows, start):
            ci = self._insert_node(iid, child)
            self._iid_node[ci] = child
        if node is not self.current and len(rows) > PAGE:
            more = self.tree.insert(iid, "end", text="Double-click to browse all pages…")
            self._iid_node[more] = node

    def _tree_open(self, _):
        iid = self.tree.focus()
        if iid: self._expand(iid)
    def _node_at_tree(self, event):
        iid = self.tree.identify_row(event.y)
        return self._iid_node.get(iid) if iid else None
    def _reset_rows(self, tree):
        self._tabs_by_id[tree] = {}
        self._tabs_by_node[tree] = {}
        tree.delete(*tree.get_children())

    def _row(self, tree, node, *args, **kwargs):
        iid = tree.insert(*args, **kwargs)
        self._tabs_by_id[tree][iid] = node
        self._tabs_by_node[tree][node] = iid
        return iid

    def _match_tabs(self, node, source=None):
        for tree, mapping in self._tabs_by_node.items():
            if tree is source: continue
            iid = mapping.get(node)
            previous = tree.selection()
            if iid:
                if previous != (iid,):
                    tree.focus(iid)
                    tree.selection_set(iid)
                if tree.winfo_ismapped():
                    tree.see(iid)
            elif previous:
                tree.selection_remove(*previous)

    def _tab_select(self, tree):
        rows = tree.selection()
        if rows:
            self._select_node(self._tabs_by_id[tree].get(rows[0]), tree)

    def _tree_select(self, _):
        rows = self.tree.selection()
        if rows:
            self._select_node(self._iid_node.get(rows[0]), self.tree)

    def _reveal(self, node):
        # Keep the existing map when expanding a nested row.
        chain = []
        p = node
        while p is not None and p is not self.current:
            chain.append(p)
            p = p.parent
        if p is not None:
            visible = {n:i for i,n in reversed(self._iid_node.items())}
            parent = visible.get(self.current)
            if parent:
                for part in reversed(chain):
                    if part not in visible:
                        self._expand(parent)
                        visible = {n:i for i,n in reversed(self._iid_node.items())}
                    if part not in visible: break
                    parent = visible[part]
                else:
                    return parent
        # A different page or a result outside the current zoom.
        folder = node.parent or node
        changed = folder is not self.current
        if changed or self._order is None:
            self._order = self._sorted_children(folder)
        self.current = folder
        self._offset = (self._order.index(node)//PAGE)*PAGE if node.parent else 0
        self._build_tree()
        if changed:
            self._breadcrumbs()
            self._draw_treemap()
        return next((i for i,n in self._iid_node.items() if n is node), None)

    def _select_node(self, node, source=None):
        if not node or self.scanning: return
        if node is self.selected and source is not None: return
        if source is not self.tree:
            iid = self._reveal(node)
            if not iid: return
            self.tree.focus(iid)
            if self.tree.selection() != (iid,):
                self.tree.selection_set(iid)
            self.tree.see(iid)
        self.selected = node
        self._match_tabs(node, source)
        self._paint_selection()
        self.status_var.set(f"{node.path}  •  {human(node.size)}  •  {node.pct_parent:.1f}% of parent")

    def _paint_selection(self):
        canvas = self.canvas
        canvas.delete("selection")
        n = self.selected
        if n is None:
            self.caption.set("Select a row or a treemap tile")
            return
        w, h = canvas.winfo_width(), canvas.winfo_height()
        bounds = next((r[:4] for r in self.rects if r[4] is n), None)
        if n is self.current and n.size:
            bounds = (2, 2, w-2, h-2)
        note = ""
        if bounds:
            x,y,u,v = bounds
            for width, color in ((5,"#07141d"), (3,"#ffdf55")):
                canvas.create_rectangle(x,y,u,v,outline=color,width=width,tags="selection")
            if min(u-x,v-y) < 12:
                cx,cy = (x+u)/2,(y+v)/2
                canvas.create_oval(cx-8,cy-8,cx+8,cy+8,outline="#ffdf55",width=2,tags="selection")
        else:
            note = "  •  no separate tile"
            if w > 90 and h > 45:
                canvas.create_rectangle(5,h-35,w-5,h-5,fill=PANEL,outline="#ffdf55",width=2,tags="selection")
                limit = max(4,(w-32)//9)
                title = n.name if len(n.name)<=limit else n.name[:limit-1]+"…"
                canvas.create_text(14,h-20,anchor="w",fill="#ffdf55",text=title,tags="selection")
        self.caption.set(f"{human(n.size)}{note}   |   {n.name}")

    def _tree_double(self, event):
        node = self._node_at_tree(event)
        if node and node.is_dir: self._zoom(node)
        elif node: self._inspect(node.path)

    def _breadcrumbs(self):
        for w in self.crumb.winfo_children(): w.destroy()
        if not self.current: return
        chain, n = [], self.current
        while n: chain.append(n); n = n.parent
        for node in reversed(chain):
            ttk.Button(self.crumb, text=f"{node.name}  ({human(node.size)})",
                       command=lambda nd=node: self._zoom(nd)).pack(side="left", padx=1)
            ttk.Label(self.crumb, text="›", foreground=MUTED).pack(side="left")
    def _zoom(self, node):
        if self.scanning or not node.is_dir: return
        self._offset = 0
        self._order = None
        self._match_tabs(None)
        self.current = node; self._build_tree(); self._draw_treemap(); self._breadcrumbs()
    def _up(self):
        if self.current and self.current.parent: self._zoom(self.current.parent)
    def _home(self):
        if self.root_node: self._zoom(self.root_node)

    # ---------- treemap
    def _draw_treemap(self):
        if not hasattr(self, "canvas"): return
        self.canvas.delete("all"); self.rects = []; self.hover = None
        self._budget = 900
        if not self.current or not self.current.children:
            self._paint_selection()
            return
        w, h = self.canvas.winfo_width(), self.canvas.winfo_height()
        if w < 50 or h < 50: return
        self._draw_node(self.current, 2, 2, w-4, h-4, depth=0)
        self._paint_selection()
    def _draw_node(self, node, x, y, w, h, depth):
        if not self._budget or not node.size or w < 3 or h < 3: return
        kids = node.children[:min(500, self._budget)]
        items = [(c, c.size/node.size*w*h) for c in kids if c.size]
        rest = node.size - sum(c.size for c in kids)
        if rest > 0:
            items.append((None, rest/node.size*w*h))
        for child, cx, cy, cw, ch in squarify(items, x, y, w, h):
            if not self._budget: return
            self._budget -= 1
            if child is None:
                self.canvas.create_rectangle(cx,cy,cx+cw,cy+ch,fill=PANEL,outline=BG)
                if cw > 90 and ch > 26:
                    self.canvas.create_text(cx+cw/2,cy+ch/2,fill=MUTED,text=f"Other ({len(node.children)-len(kids):,})")
                continue
            if cw < 2 or ch < 2: continue
            col = color_for(child)
            self.canvas.create_rectangle(cx, cy, cx+cw, cy+ch,
                fill=shade(col, .55) if child.is_dir else col, outline=BG, width=1)
            self.rects.append((cx, cy, cx+cw, cy+ch, child))
            if child.is_dir and depth < 4 and cw > 90 and ch > 55:
                self.canvas.create_text(cx+5, cy+9, anchor="w", fill="white",
                    font=("Segoe UI",8,"bold"), text=f"{child.name}  {human(child.size)}")
                self._draw_node(child, cx+2, cy+18, cw-4, ch-20, depth+1)
            elif cw > 70 and ch > 26:
                self.canvas.create_text(cx+4, cy+4, anchor="nw", fill="white",
                    font=("Segoe UI",8), width=cw-8,
                    text=f"{child.name}\n{human(child.size)}")
    def _node_at_xy(self, x, y):
        hit = None
        for x1,y1,x2,y2,node in self.rects:   # ultimele = cele mai adanci
            if x1 <= x <= x2 and y1 <= y <= y2: hit = node
        return hit
    def _hover(self, e):
        node = self._node_at_xy(e.x, e.y); self.hover = node
        if node:
            self.status_var.set(f"{node.path}  •  {human(node.size)}  •  "
                                f"{node.pct_parent:.1f}% of parent"
                                + (f"  •  {node.files:,} files" if node.is_dir else ""))
    def _click_map(self, e):
        node = self._node_at_xy(e.x, e.y)
        if node: self._select_node(node)
    def _dbl_map(self, e):
        node = self._node_at_xy(e.x, e.y)
        if node and node.is_dir: self._zoom(node)
        elif node: self._inspect(node.path)

    # ---------- tab-uri
    def _fill_top(self):
        self._reset_rows(self.top_tree)
        files = (n for n in self.root_node.walk() if not n.is_dir)
        for n in heapq.nlargest(200, files, key=lambda x: x.size):
            self._row(self.top_tree, n, "", "end", text=n.name,
                values=(human(n.size), n.path, fmt_date(n.mtime)))
        self._match_tabs(self.selected)
    def _ext_stats(self):
        stats = defaultdict(lambda: [0,0])
        for n in self.root_node.walk():
            if not n.is_dir:
                s = stats[n.ext or "(no extension)"]; s[0] += n.size; s[1] += 1
        return sorted(stats.items(), key=lambda kv: -kv[1][0])
    def _fill_ext(self):
        self.ext_tree.delete(*self.ext_tree.get_children())
        total = self.root_node.size or 1
        for ext, (size, count) in self._ext_stats()[:200]:
            self.ext_tree.insert("", "end", text=ext,
                values=(human(size), f"{count:,}", f"{100*size/total:.2f}%"))
    def _fill_analysis(self):
        now, year = time.time(), 365*86400
        old = [n for n in self.root_node.walk() if not n.is_dir and n.mtime and now-n.mtime > year]
        empty_dirs = [n for n in self.root_node.walk() if n.is_dir and not n.children and n is not self.root_node]
        empty_files = [n for n in self.root_node.walk() if not n.is_dir and n.size == 0]
        biggest_dirs = heapq.nlargest(15, (n for n in self.root_node.walk() if n.is_dir and n is not self.root_node),
                                      key=lambda x: x.size)
        lines = [f"REPORT {self.root_node.path}",
                 f"Total {human(self.root_node.size)} | {self.root_node.files:,} files | "
                 f"{self.root_node.folders:,} folders", "",
                 f"🕰  Files unchanged for over a year: {len(old):,}  ({human(sum(n.size for n in old))})",
                 f"📭 Empty folders: {len(empty_dirs):,}    Zero-byte files: {len(empty_files):,}", "",
                 "Largest folders:"]
        lines += [f"  {human(n.size):>12}  {n.path}" for n in biggest_dirs]
        lines += ["", "Large old files (>100 MB, >1 year):"]
        lines += [f"  {human(n.size):>12}  {fmt_date(n.mtime)}  {n.path}"
                  for n in heapq.nlargest(20, (n for n in old if n.size > 100*1024**2),
                                          key=lambda x: x.size)]
        lines += ["", "Top extensions:"]
        lines += [f"  {ext:<14} {human(s):>12}  {c:,} files" for ext,(s,c) in self._ext_stats()[:15]]
        self.analysis.delete("1.0","end"); self.analysis.insert("1.0", "\n".join(lines))

    # ---------- cautare / duplicate
    def _search(self):
        if not self.root_node: return
        q, min_b = self.search_var.get().strip(), self.search_min.get()*1024**2
        try: pat = re.compile(q, re.I) if self.regex_var.get() and q else None
        except re.error as e: messagebox.showerror("Invalid regex", str(e)); return
        if self.scanning: return
        self._job += 1
        self._hits = []
        self._show_hits(0)
        job, root = self._job, self.root_node
        self.hit_info.set("Searching…")
        needle = q.lower()
        def run():
            hits = []
            for n in root.walk():
                if self._job != job: return
                if n.size >= min_b and (not q or (pat.search(n.path) if pat else needle in n.path.lower())):
                    hits.append(n)
            hits.sort(key=lambda n: n.size, reverse=True)
            self.events.put(("hits", job, hits))
        threading.Thread(target=run, daemon=True).start()

    def _show_hits(self, step):
        hits = self._hits
        start = self._hit_start = self._move(self._hit_start if step else 0, len(hits), step)
        self._reset_rows(self.search_tree)
        for n in page(hits, start):
            self._row(self.search_tree, n, "", "end", text=("📁 " if n.is_dir else "📄 ")+n.name,
                values=(human(n.size), n.path, fmt_date(n.mtime)))
        self._match_tabs(self.selected)
        self.hit_info.set(f"{start+1 if hits else 0}–{min(start+PAGE,len(hits))} of {len(hits):,} results")

    def _find_duplicates(self):
        if not self.root_node: return
        root = self.root_node
        min_b = int(self.dup_min.get()*1024**2)
        self.dup_status.set("Comparing partial hashes, then verifying full matches…")
        def run():
            by_size = defaultdict(list)
            for n in root.walk():
                if not n.is_dir and n.size >= max(min_b,1) and "!/" not in n.path:
                    by_size[n.size].append(n)
            def partial_hash(p):
                h = hashlib.blake2b(digest_size=16)
                with open(p,"rb") as f:
                    h.update(f.read(65536)); f.seek(max(0, os.path.getsize(p)-65536))
                    h.update(f.read(65536))
                return h.digest()
            def full_hash(p):
                h = hashlib.blake2b(digest_size=32)
                with open(p,"rb") as f:
                    for chunk in iter(lambda: f.read(1024*1024), b""): h.update(chunk)
                return h.digest()
            groups = []
            for size, nodes in by_size.items():
                if len(nodes) < 2: continue
                by_partial = defaultdict(list)
                for n in nodes:
                    try: by_partial[partial_hash(n.path)].append(n)
                    except OSError: pass
                for cand in by_partial.values():
                    if len(cand) < 2: continue
                    by_full = defaultdict(list)
                    for n in cand:
                        try: by_full[full_hash(n.path)].append(n)
                        except OSError: pass
                    groups += [g for g in by_full.values() if len(g) > 1]
            groups.sort(key=lambda g: -g[0].size*(len(g)-1))
            self.events.put(("dup_done", groups, root))
        threading.Thread(target=run, daemon=True).start()

    def _show_duplicates(self, groups):
        self._reset_rows(self.dup_tree)
        wasted = sum(g[0].size*(len(g)-1) for g in groups)
        for g in groups[:500]:
            parent = self._row(self.dup_tree, g[0], "", "end", text=f"👯 {g[0].name} ×{len(g)}",
                values=(human(g[0].size), human(g[0].size*(len(g)-1)), g[0].path))
            for n in g:
                self._row(self.dup_tree, n, parent, "end", text=n.name,
                    values=(human(n.size), "", n.path))
        self._match_tabs(self.selected)
        self.dup_status.set(f"{len(groups):,} duplicate groups • 💾 reclaimable: {human(wasted)}")

    # ---------- context menu / actiuni
    def _context(self, event, node):
        if not node or self.scanning: return
        self._select_node(node)
        virtual = "!/" in node.path
        native = os.name == "nt" and not virtual
        if "_popup_menu" in vars(self):
            self._popup_menu.destroy()
        self._popup_menu = menu = tk.Menu(self, tearoff=0, bg=PANEL, fg=FG, activebackground="#164e63",
                       activeforeground="white", disabledforeground=MUTED)
        def add(label, action, enabled=True):
            menu.add_command(label=label, command=action, state="normal" if enabled else "disabled")
        add("Open", lambda: self._shell_action(node), native)
        add("Show in Explorer", lambda: self._shell_action(node, True), native)
        add("Copy Path", lambda: self._copy_path(node.path))
        menu.add_separator()
        add("Properties", lambda: self._properties(node))
        if node.is_dir and not virtual:
            menu.add_separator()
            add("Zoom to Folder", lambda: self._zoom(node))
            add("Rescan Folder", lambda: self._rescan(node.path))
        menu.add_separator()
        add("Move to Recycle Bin…", lambda: self._recycle(node), native and node is not self.root_node)
        try:
            menu.tk_popup(event.x_root, event.y_root)
        finally:
            menu.grab_release()

    def _properties(self, node):
        messagebox.showinfo("Properties", f"Name: {node.name}\nPath: {node.path}\n"
            f"Type: {'Folder' if node.is_dir else node.ext or 'File'}\n"
            f"Size: {human(node.size)} ({node.size:,} B)\nAllocated: {human(node.allocated)}\n"
            f"Share of parent: {node.pct_parent:.2f}%\n"
            + (f"Files: {node.files:,}\nFolders: {node.folders:,}\n" if node.is_dir else "")
            + f"Modified: {fmt_date(node.mtime)}", parent=self)

    def _copy_path(self, path):
        self.clipboard_clear()
        self.clipboard_append(path)
        self.status_var.set("Copied path: " + path)

    def _shell_action(self, node, reveal=False):
        if os.name != "nt" or "!/" in node.path: return
        try:
            shell_open(os.path.normpath(node.path), reveal)
        except OSError as exc:
            messagebox.showerror("Explorer" if reveal else "Open", str(exc), parent=self)

    def _rescan(self, path):
        self.path_var.set(path)
        self.start_scan()

    def _recycle(self, node):
        if self.scanning or node is self.root_node or "!/" in node.path or os.name != "nt": return
        path = os.path.normpath(node.path)
        if not os.path.isabs(path) or os.path.ismount(path): return
        root = self.root_node
        try:
            before = os.lstat(path)
            if (before.st_mtime != node.mtime or stat.S_ISDIR(before.st_mode) != node.is_dir
                    or getattr(before, "st_file_attributes", 0) & stat.FILE_ATTRIBUTE_REPARSE_POINT):
                raise OSError("Item changed or is a link. Rescan and select a regular item.")
            kind = "folder and its contents" if node.is_dir else "file"
            if not messagebox.askyesno("Move to Recycle Bin",
                    f"Move this {kind} to the Recycle Bin?\n\n{path}\n\n"
                    "This changes the drive. The scan will refresh afterward.",
                    icon="warning", default="no", parent=self):
                return
            after = os.lstat(path)
            if (self.scanning or self.root_node is not root or not os.path.samestat(before, after)
                    or before.st_mtime_ns != after.st_mtime_ns):
                raise OSError("Item or scan changed. Please rescan.")
            recycle_windows(path, self.winfo_id())
        except OSError as exc:
            messagebox.showerror("Recycle Bin", str(exc), parent=self)
            return
        self._rescan(root.path)

    def _inspect(self, path):
        messagebox.showinfo("Path", path, parent=self)

    def _open_from_tab(self, tree):
        node = self._tabs_by_id[tree].get(tree.focus())
        if node: self._properties(node)

    def _tab_context(self, event, tree):
        iid = tree.identify_row(event.y)
        if iid:
            tree.focus(iid)
            tree.selection_set(iid)
            self._context(event, self._tabs_by_id[tree].get(iid))

    def _need_scan(self):
        if self.scanning or not self.root_node:
            self.status_var.set("Run a scan and wait for it to finish.")
            return False
        return True

    @staticmethod
    def _report_page(kind, rows):
        if kind == "csv":
            out = io.StringIO(newline="")
            w = csv.writer(out)
            w.writerow(["path", "dir", "size_bytes", "allocated", "files", "mtime"])
            for n in rows:
                w.writerow([n.path, n.is_dir, n.size, n.allocated, n.files, n.mtime])
            return out.getvalue()
        if kind == "json":
            return json.dumps([dict(path=n.path, dir=n.is_dir, size=n.size,
                allocated=n.allocated, files=n.files, mtime=n.mtime) for n in rows],
                ensure_ascii=False, indent=1)
        return "<table>\n" + "".join(
            f"<tr><td>{human(n.size)}</td><td>{html.escape(n.path)}</td></tr>\n"
            for n in rows) + "</table>"

    def _export(self, kind):
        if not self._need_scan(): return
        from itertools import islice
        win = tk.Toplevel(self)
        win.title(kind.upper() + " • in-memory preview • read-only")
        bar = ttk.Frame(win)
        bar.pack(fill="x")
        label = ttk.Label(bar)
        body = tk.Text(win, bg=PANEL, fg=FG, wrap="none", exportselection=False)
        for side, orient, view, axis in [("bottom","horizontal",body.xview,"x"),
                                        ("right","vertical",body.yview,"y")]:
            scroll = ttk.Scrollbar(win, orient=orient, command=view)
            scroll.pack(side=side, fill=axis)
            body.configure(**{axis+"scrollcommand":scroll.set})
        body.pack(fill="both", expand=True)
        root = self.root_node
        iterator = root.walk()
        cache = []
        index = -1
        def show(i):
            nonlocal index
            if i < 0: return
            if i == len(cache):
                rows = list(islice(iterator, PAGE))
                if not rows:
                    nxt.configure(state="disabled")
                    return
                cache.append(rows)
            index = i
            prev.configure(state="normal" if i else "disabled")
            nxt.configure(state="normal" if (i+1)*PAGE < root.files+root.folders+1 else "disabled")
            label.configure(text=f"Page {i+1}  •  {len(cache[i])} entries")
            body.configure(state="normal")
            body.delete("1.0", "end")
            body.insert("1.0", self._report_page(kind, cache[i]))
            body.configure(state="disabled")
        prev = ttk.Button(bar, text="◀", command=lambda: show(index-1))
        nxt = ttk.Button(bar, text="▶", command=lambda: show(index+1))
        prev.pack(side="left")
        nxt.pack(side="left")
        label.pack(side="left")
        show(0)

    def _forget_snapshot(self):
        self.snapshot = None
        self.status_var.set("Snapshot cleared from memory.")

    def _save_snapshot(self):
        if not self._need_scan(): return
        if not self.complete:
            self.status_var.set("Incomplete scan • previous snapshot kept.")
            return
        root = self.root_node
        self.snapshot = (root.path, datetime.now(), {n.path:n.size for n in root.walk() if not n.is_dir})
        self.status_var.set(f"RAM snapshot • {len(self.snapshot[2]):,} files • F5 to rescan")

    def _compare_snapshot(self):
        if not self._need_scan(): return
        if not self.snapshot:
            self.status_var.set("Create a RAM snapshot first.")
            return
        path, when, old = self.snapshot
        if not self.complete or os.path.normcase(path) != os.path.normcase(self.root_node.path):
            self.status_var.set("Comparison requires a complete scan of the same location.")
            return
        missing = old.copy()
        added = changed = 0
        delta = 0
        top = []
        def record(p, d, tag):
            entry = (abs(d), p, d, tag)
            if len(top) < 80: heapq.heappush(top, entry)
            else: heapq.heappushpop(top, entry)
        for n in self.root_node.walk():
            if n.is_dir: continue
            before = missing.pop(n.path, None)
            if before == n.size: continue
            d = n.size - (before or 0)
            delta += d
            if before is None: added += 1
            else: changed += 1
            record(n.path, d, "added" if before is None else "changed")
        for p, size in missing.items():
            delta -= size
            record(p, -size, "removed")
        lines = [f"RAM snapshot  {when:%Y-%m-%d %H:%M:%S}  •  {path}",
                 f"Added {added}  •  Size changed {changed}  •  Removed {len(missing)}",
                 f"Net change {delta:+,} B", "", "Top 80 changes"]
        lines.extend(f"{tag:12} {d:+,} B  {p}" for _,p,d,tag in sorted(top, reverse=True))
        self._pending_tabs.discard(4)
        self.analysis.delete("1.0", "end")
        self.analysis.insert("1.0", "\n".join(lines))
        self.tabs.select(4)
        self.status_var.set(lines[1])

if __name__ == "__main__":
    try:
        App(sys.argv[1] if len(sys.argv) > 1 else "").mainloop()
    except tk.TclError as e:
        print(f"Cannot start Tkinter: {e}", file=sys.stderr)
        sys.exit(1)
