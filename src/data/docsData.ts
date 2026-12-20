export interface PlatformInstall {
  id: 'windows' | 'macos' | 'linux';
  label: string;
  requirements: string;
  steps: Array<{
    title: string;
    detail: string;
    command: string;
  }>;
  note: string;
}

export const PLATFORM_INSTALLS: PlatformInstall[] = [
  {
    id: 'windows',
    label: 'Windows 10 / 11',
    requirements: 'Python 3.9+ (Tkinter bundled with python.org installer) · Native Explorer & Recycle Bin support',
    steps: [
      {
        title: '1. Verify Python 3 and Tkinter',
        detail: 'Confirm Python is in your PATH and standard-library Tkinter loads cleanly.',
        command: 'python --version && python -m tkinter -c "print(\'Tkinter ready\')"',
      },
      {
        title: '2. Clone the repository',
        detail: 'Zero pip packages are needed — RamPamPam runs from a single self-contained script.',
        command: 'git clone https://github.com/your-org/RamPamPam.git && cd RamPamPam',
      },
      {
        title: '3. Launch directly on any drive, folder, or archive',
        detail: 'Pass a starting path as an optional CLI argument, or leave it blank to pick visually.',
        command: 'python RAM_226ca14a.py "C:\\Workstation"',
      },
    ],
    note: 'Virtual environment safe: _fix_tcl_env() automatically locates TCL_LIBRARY and TK_LIBRARY from sys.base_prefix when launched inside a venv.',
  },
  {
    id: 'macos',
    label: 'macOS',
    requirements: 'Python 3.9+ with Tcl/Tk (official python.org installer or Homebrew python-tk)',
    steps: [
      {
        title: '1. Ensure Tk bindings are installed',
        detail: 'Homebrew Python splits Tk into a lightweight companion formula.',
        command: 'brew install python-tk',
      },
      {
        title: '2. Clone the repository',
        detail: 'No virtual environment or external dependencies required.',
        command: 'git clone https://github.com/your-org/RamPamPam.git && cd RamPamPam',
      },
      {
        title: '3. Start scanning your home folder or an archive',
        detail: 'Read-only audit hooks activate before Tkinter imports.',
        command: 'python3 RAM_226ca14a.py "$HOME"',
      },
    ],
    note: 'All scanning, squarified treemaps, BLAKE2b duplicate checks, search, RAM snapshots, and in-memory exports work identically on macOS.',
  },
  {
    id: 'linux',
    label: 'Linux',
    requirements: 'Python 3.9+ and your distribution python3-tk package',
    steps: [
      {
        title: '1. Install system Tkinter package',
        detail: 'Debian/Ubuntu uses python3-tk; Fedora uses python3-tkinter; Arch uses tk.',
        command: 'sudo apt update && sudo apt install -y python3-tk',
      },
      {
        title: '2. Clone the repository',
        detail: 'Single-file Python script — leaves zero cache or bytecode files on disk.',
        command: 'git clone https://github.com/your-org/RamPamPam.git && cd RamPamPam',
      },
      {
        title: '3. Launch against a directory or compressed archive',
        detail: 'Supports .zip, .tar, .tar.gz, .tgz, .tar.bz2, and .tar.xz without extracting.',
        command: 'python3 RAM_226ca14a.py "/home/$USER"',
      },
    ],
    note: 'POSIX stat blocks (st_blocks * 512) are read directly for accurate allocated disk size alongside logical file sizes.',
  },
];

export interface AnimatedTutorial {
  id: string;
  number: string;
  title: string;
  summary: string;
  gifSrc: string;
  githubPath: string;
  alt: string;
  highlights: Array<{ label: string; detail: string }>;
}

export const ANIMATED_TUTORIALS: AnimatedTutorial[] = [
  {
    id: 'scan-treemap',
    number: '01',
    title: 'Multi-Threaded Scan, Squarified Treemap & Folder Drill-Down',
    summary:
      'Pick any drive, folder, or archive and index tens of thousands of entries across 1–64 worker threads. Every tile in the balanced-area squarified treemap stays synchronized with the 200-row paginated treeview.',
    gifSrc: '/docs/media/rampampam-hero-demo.gif',
    githubPath: 'docs/media/rampampam-hero-demo.gif',
    alt: 'Animated RamPamPam tutorial showing multi-threaded scanning, squarified treemap rendering, synchronized tile selection, and double-click folder zoom',
    highlights: [
      { label: 'Live Scan Preview', detail: 'Displays incoming files and throughput (files/s) while scanning without blocking the UI.' },
      { label: '900-Tile Render Budget', detail: 'Caps recursive treemap geometry for crisp resizing even on multi-million-file drives.' },
      { label: 'Synchronized Selection', detail: 'Clicking a tile or tree row paints a high-contrast #ffdf55 outline and updates breadcrumbs.' },
    ],
  },
  {
    id: 'visual-install',
    number: '02',
    title: 'Zero-Dependency Launch & Startup Read-Only Verification',
    summary:
      'Run directly from Python 3 with no package installation. Before GUI libraries load, RamPamPam disables .pyc bytecode writes, registers a Python audit hook blocking 23 mutating operations, and repairs venv Tcl/Tk paths.',
    gifSrc: '/docs/media/install-walkthrough.gif',
    githubPath: 'docs/media/install-walkthrough.gif',
    alt: 'Animated RamPamPam visual installation tutorial showing git clone, python3 launch, read-only audit hook activation, and desktop GUI opening',
    highlights: [
      { label: 'sys.dont_write_bytecode = True', detail: 'Prevents __pycache__ directories from ever being created.' },
      { label: 'sys.addaudithook(read_only)', detail: 'Raises PermissionError on open() write flags, os.remove, subprocess.Popen, and winreg writes.' },
      { label: 'Automatic Venv Tcl Fix', detail: 'Resolves TCL_LIBRARY and TK_LIBRARY from sys.base_prefix so Tkinter never crashes in venvs.' },
    ],
  },
  {
    id: 'blake2b-duplicates',
    number: '03',
    title: 'Two-Stage BLAKE2b Duplicate Detection',
    summary:
      'Locate byte-identical copies without reading every file on disk. RamPamPam filters by exact size first, compares fast 64 KB head+tail partial BLAKE2b digests, and confirms matches with full streaming 32-byte BLAKE2b hashes.',
    gifSrc: '/docs/media/treemap-duplicates-tutorial.gif',
    githubPath: 'docs/media/treemap-duplicates-tutorial.gif',
    alt: 'Animated RamPamPam tutorial showing the three-stage BLAKE2b duplicate detection pipeline and reclaimable storage breakdown',
    highlights: [
      { label: 'Stage 1: Exact Size Filter', detail: 'Immediately skips files whose byte length appears only once.' },
      { label: 'Stage 2: 128 KB Partial Hash', detail: 'Hashes only the first 64 KB and final 64 KB with blake2b(digest_size=16).' },
      { label: 'Stage 3: Full 32-Byte Verification', detail: 'Streams 1 MB chunks with blake2b(digest_size=32) and ranks groups by reclaimable GB.' },
    ],
  },
  {
    id: 'ram-snapshot-diff',
    number: '04',
    title: 'RAM Snapshots, F5 Diff Comparisons & In-Memory Reports',
    summary:
      'Capture a full {path: size} baseline directly in memory, run builds or system cleanup, press F5 to rescan, and click Compare to surface the top 80 added, resized, or removed files — plus preview CSV, JSON, or HTML without disk writes.',
    gifSrc: '/docs/media/ram-snapshot-diff.gif',
    githubPath: 'docs/media/ram-snapshot-diff.gif',
    alt: 'Animated RamPamPam tutorial showing RAM snapshot capture, F5 rescan, Analysis Diff comparison, and read-only CSV preview',
    highlights: [
      { label: 'Zero Temp Files', detail: 'Snapshots live exclusively in Python RAM and clear instantly when requested or closed.' },
      { label: 'Top 80 Byte Deltas', detail: 'Ranks added, changed, and removed entries by absolute byte impact with exact net change.' },
      { label: 'Paginated Report Viewer', detail: 'Inspect CSV, JSON, or HTML tables 200 entries at a time in a read-only modal.' },
    ],
  },
];

export const BLOCKED_AUDIT_EVENTS = [
  'open (w/a/x/+ or O_WRONLY/O_RDWR/O_CREAT/O_TRUNC/O_APPEND)',
  'os.remove',
  'os.rename',
  'os.rmdir',
  'os.mkdir',
  'os.chmod',
  'os.chown',
  'os.truncate',
  'os.link',
  'os.symlink',
  'os.utime',
  'os.system',
  'os.startfile',
  'os.setxattr',
  'os.removexattr',
  'os.exec',
  'os.spawn',
  'os.posix_spawn',
  'subprocess.Popen',
  'tempfile.mkstemp',
  'tempfile.mkdtemp',
  'winreg.CreateKey / DeleteKey / DeleteValue / SetValue',
];

export const KEYBOARD_SHORTCUTS = [
  { key: 'Enter', scope: 'Path input', action: 'Start scanning the entered drive, folder, or archive' },
  { key: 'F5', scope: 'Global window', action: 'Rescan the active target path' },
  { key: 'Backspace', scope: 'Tree / Treemap', action: 'Zoom up one parent directory level' },
  { key: 'Click', scope: 'Treemap or Tree', action: 'Synchronize #ffdf55 highlight across tree, treemap, and tabs' },
  { key: 'Double-Click', scope: 'Folder / File', action: 'Zoom into folder with breadcrumbs, or inspect file properties' },
  { key: 'Right-Click', scope: 'Any node', action: 'Open context menu (Open, Explorer, Copy Path, Properties, Zoom, Recycle Bin)' },
];
