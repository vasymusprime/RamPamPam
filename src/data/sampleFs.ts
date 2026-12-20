import { aggregateTree, FsNode } from '../utils/analyzer';

const GB = 1024 ** 3;
const MB = 1024 ** 2;

let idCounter = 1;
function nextId(prefix: string): string {
  idCounter += 1;
  return `${prefix}_${idCounter}`;
}

function makeFile(
  name: string,
  parentPath: string,
  parentId: string,
  size: number,
  mtime: number,
  contentHash?: string,
  sep = '\\'
): FsNode {
  const dot = name.lastIndexOf('.');
  const ext = dot > 0 ? name.slice(dot).toLowerCase() : '';
  const path = `${parentPath}${sep}${name}`;
  const allocated = size === 0 ? 0 : Math.ceil(size / 4096) * 4096;
  return {
    id: nextId('f'),
    name,
    path,
    isDir: false,
    size,
    allocated,
    files: 0,
    folders: 0,
    ext,
    mtime,
    contentHash,
    parentId,
  };
}

function makeDir(
  name: string,
  path: string,
  parentId: string | null,
  mtime: number,
  buildChildren: (dirId: string, dirPath: string) => FsNode[]
): FsNode {
  const id = nextId('d');
  const children = buildChildren(id, path);
  return {
    id,
    name,
    path,
    isDir: true,
    size: 0,
    allocated: 0,
    files: 0,
    folders: 0,
    ext: '',
    mtime,
    parentId,
    children,
  };
}

export interface DrivePreset {
  id: string;
  label: string;
  path: string;
  isArchive: boolean;
  build: (mutated?: boolean) => FsNode;
}

const DEC_2026 = 1797768000; // 2026-12-20
const OLD_2024 = 1720000000; // > 1 year old

export function buildWorkstationTree(mutated = false): FsNode {
  idCounter = 100;
  const rootPath = 'C:\\Workstation';
  const root = makeDir('C:\\Workstation', rootPath, null, DEC_2026, (rootId) => [
    makeDir('AI_Models', `${rootPath}\\AI_Models`, rootId, DEC_2026 - 3600, (dirId, p) => {
      const files = [
        makeFile('llama-3.1-70b-q4.gguf', p, dirId, Math.round(42.6 * GB), DEC_2026 - 86400 * 12, 'b2b_llama70b'),
        makeFile('flux-dev-fp16.safetensors', p, dirId, Math.round(23.8 * GB), DEC_2026 - 86400 * 18, 'b2b_fluxdev'),
        makeFile('qwen2.5-coder-32b.gguf', p, dirId, Math.round(19.9 * GB), DEC_2026 - 86400 * 5, 'b2b_qwen32b'),
        makeFile('whisper-large-v3.bin', p, dirId, Math.round(12.4 * GB), OLD_2024, 'b2b_whisper'),
        makeFile('llama-3.1-8b-q8.gguf', p, dirId, Math.round(8.54 * GB), DEC_2026 - 86400 * 30, 'b2b_dup_llama8b'),
        makeFile('embeddings-bge-m3.onnx', p, dirId, Math.round(6.2 * GB), DEC_2026 - 86400 * 44, 'b2b_bgem3'),
        makeFile('checkpoints_v4.pt', p, dirId, Math.round(5.0 * GB), OLD_2024, 'b2b_ckpt4'),
      ];
      if (mutated) {
        files.push(
          makeFile('qwen2.5-coder-7b-q8.gguf', p, dirId, Math.round(3.42 * GB), DEC_2026, 'b2b_qwen7b_new')
        );
      }
      return files;
    }),
    makeDir('Media_Projects', `${rootPath}\\Media_Projects`, rootId, DEC_2026 - 7200, (dirId, p) => [
      makeFile('raw_footage_4k.mov', p, dirId, Math.round(11.4 * GB), DEC_2026 - 86400 * 8, 'b2b_dup_footage'),
      makeFile('studio_master_cut.mp4', p, dirId, Math.round(26.8 * GB), DEC_2026 - 86400 * 3, 'b2b_master'),
      makeFile('broll_drone_reel.mkv', p, dirId, Math.round(18.2 * GB), OLD_2024, 'b2b_drone'),
      makeFile('podcast_stems_24bit.wav', p, dirId, Math.round(9.6 * GB), DEC_2026 - 86400 * 21, 'b2b_wav'),
      makeFile('product_renders_pack.png', p, dirId, Math.round(4.4 * GB), DEC_2026 - 86400 * 14, 'b2b_png'),
      makeFile('soundtrack_library.flac', p, dirId, Math.round(3.8 * GB), OLD_2024, 'b2b_flac'),
    ]),
    makeDir('Backups', `${rootPath}\\Backups`, rootId, DEC_2026 - 12000, (dirId, p) => [
      makeFile('server_snapshot_q4.tar.gz', p, dirId, Math.round(19.8 * GB), DEC_2026 - 86400 * 10, 'b2b_srvq4'),
      makeFile('llama-3.1-8b-q8.gguf', p, dirId, Math.round(8.54 * GB), DEC_2026 - 86400 * 29, 'b2b_dup_llama8b'),
      makeFile('raw_footage_4k.mov', p, dirId, Math.round(11.4 * GB), DEC_2026 - 86400 * 7, 'b2b_dup_footage'),
      makeFile('dataset_v2.tar.gz', p, dirId, Math.round(6.84 * GB), OLD_2024, 'b2b_dup_dataset'),
      makeFile('recovery_disk.iso', p, dirId, Math.round(4.6 * GB), OLD_2024, 'b2b_iso'),
    ]),
    makeDir('Codebases', `${rootPath}\\Codebases`, rootId, DEC_2026 - 1800, (dirId, p) => {
      const children: FsNode[] = [
        makeDir('RamPamPam', `${p}\\RamPamPam`, dirId, DEC_2026, (subId, sp) => [
          makeFile('RAM_226ca14a.py', sp, subId, 28_640, DEC_2026, 'b2b_rampampam_py'),
          makeFile('README.md', sp, subId, 14_280, DEC_2026, 'b2b_readme'),
          makeFile('rampampam-hero-demo.gif', sp, subId, 242_380, DEC_2026, 'b2b_gif1'),
        ]),
        makeFile('monorepo_build_cache.zip', p, dirId, Math.round(9.4 * GB), DEC_2026 - 86400 * 2, 'b2b_mono'),
        makeFile('docker_wsl_ext4.vhdx', p, dirId, mutated ? Math.round(13.9 * GB) : Math.round(12.3 * GB), DEC_2026, 'b2b_vhdx'),
        makeFile('llama-3.1-8b-q8.gguf', p, dirId, Math.round(8.54 * GB), DEC_2026 - 86400 * 28, 'b2b_dup_llama8b'),
        makeFile('sdk_toolchain_installer.exe', p, dirId, Math.round(2.4 * GB), OLD_2024, 'b2b_sdk'),
      ];
      return children;
    }),
    makeDir('Datasets', `${rootPath}\\Datasets`, rootId, DEC_2026 - 86400 * 40, (dirId, p) => [
      makeFile('dataset_v2.tar.gz', p, dirId, Math.round(6.84 * GB), OLD_2024, 'b2b_dup_dataset'),
      makeFile('telemetry_2026.sqlite', p, dirId, Math.round(4.2 * GB), DEC_2026 - 86400 * 4, 'b2b_sqlite'),
      makeFile('architecture_specs.pdf', p, dirId, Math.round(1.9 * GB), DEC_2026 - 86400 * 60, 'b2b_pdf'),
      makeFile('training_corpus.json', p, dirId, Math.round(1.16 * GB), DEC_2026 - 86400 * 15, 'b2b_json'),
    ]),
    makeDir('Cache_Logs', `${rootPath}\\Cache_Logs`, rootId, DEC_2026 - 900, (dirId, p) => {
      const files: FsNode[] = [
        makeFile('pipeline_trace.log', p, dirId, Math.round(3.8 * GB), DEC_2026 - 3600, 'b2b_log'),
        makeFile('shader_compiled.cache', p, dirId, Math.round(2.1 * GB), DEC_2026 - 86400 * 11, 'b2b_shader'),
        makeFile('empty_marker.tmp', p, dirId, 0, DEC_2026 - 86400 * 2, 'b2b_empty'),
      ];
      if (!mutated) {
        files.push(makeFile('old_installer.msi', p, dirId, Math.round(720 * MB), OLD_2024, 'b2b_msi'));
      }
      return files;
    }),
    makeDir('Empty_Staging', `${rootPath}\\Empty_Staging`, rootId, OLD_2024, () => []),
  ]);

  return aggregateTree(root);
}

export function buildArchiveTree(): FsNode {
  idCounter = 500;
  const archivePath = 'D:\\Archives\\models_backup.tar.gz';
  const root = makeDir('models_backup.tar.gz', archivePath, null, DEC_2026 - 86400 * 6, (rootId) => [
    makeDir('weights', `${archivePath}!/weights`, rootId, DEC_2026 - 86400 * 6, (dirId, p) => [
      makeFile('mistral-7b-q6.gguf', p, dirId, Math.round(5.9 * GB), DEC_2026 - 86400 * 6, undefined, '/'),
      makeFile('tokenizer.json', p, dirId, Math.round(18 * MB), DEC_2026 - 86400 * 6, undefined, '/'),
      makeFile('adapter_lora.safetensors', p, dirId, Math.round(1.4 * GB), DEC_2026 - 86400 * 6, undefined, '/'),
    ]),
    makeDir('evals', `${archivePath}!/evals`, rootId, DEC_2026 - 86400 * 6, (dirId, p) => [
      makeFile('benchmark_results.csv', p, dirId, Math.round(420 * MB), DEC_2026 - 86400 * 6, undefined, '/'),
      makeFile('eval_videos.mp4', p, dirId, Math.round(2.8 * GB), DEC_2026 - 86400 * 6, undefined, '/'),
      makeFile('notes.md', p, dirId, Math.round(4 * MB), DEC_2026 - 86400 * 6, undefined, '/'),
    ]),
  ]);
  return aggregateTree(root);
}

export const DRIVE_PRESETS: DrivePreset[] = [
  {
    id: 'workstation',
    label: 'C:\\Workstation  (297.16 GB · NVMe SSD)',
    path: 'C:\\Workstation',
    isArchive: false,
    build: buildWorkstationTree,
  },
  {
    id: 'archive',
    label: 'D:\\Archives\\models_backup.tar.gz  (Read-only archive)',
    path: 'D:\\Archives\\models_backup.tar.gz',
    isArchive: true,
    build: () => buildArchiveTree(),
  },
];
