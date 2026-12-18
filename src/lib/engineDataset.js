// 掌握度引擎三输入的加载：
//   1) 若存在「本地导入的文档数据」（localStorage）→ 用它
//   2) 否则后端 API（/api/subjects/:id/dataset）
//   3) 否则退回 public/seed.json
// 返回 { dataset, model, source }（同一会话内缓存；导入/恢复后清缓存）
import { buildModel } from '../../engine/index.js';

const IMPORTED_KEY = 'mastery_imported_dataset';

let cache = null;

async function getJson(url) {
  const res = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`请求失败 (${res.status})`);
  return res.json();
}

function normalize(ds) {
  return {
    subject: ds.subject || null,
    topics: ds.topics || [],
    questions: ds.questions || [],
    examPapers: ds.examPapers || [],
    focusItems: ds.focusItems || [],
    importedAt: ds.importedAt || null,
    sourceFiles: ds.sourceFiles || null
  };
}

// ---------------- 本地导入数据（文档导入页写，其他页读） ----------------

export function getImportedDataset() {
  try {
    const raw = localStorage.getItem(IMPORTED_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveImportedDataset(ds) {
  localStorage.setItem(IMPORTED_KEY, JSON.stringify(ds));
  cache = null;
}

export function clearImportedDataset() {
  try {
    localStorage.removeItem(IMPORTED_KEY);
  } catch { /* ignore */ }
  cache = null;
}

// ---------------- 数据加载 ----------------

async function loadFromRemote() {
  try {
    const subjects = await getJson('/api/subjects');
    const active = (subjects || []).find((s) => s.status === 'active') || (subjects || [])[0];
    if (active) {
      const ds = await getJson(`/api/subjects/${encodeURIComponent(active.id)}/dataset`);
      return { dataset: normalize(ds), source: 'api' };
    }
  } catch { /* 走后端失败兜底 */ }

  const seed = await getJson('./seed.json');
  const ds = Array.isArray(seed.datasets) ? seed.datasets[0] : seed;
  return { dataset: normalize(ds), source: 'seed' };
}

export async function getEngineContext() {
  if (cache) return cache;

  let dataset;
  let source;

  const imported = getImportedDataset();
  if (imported && Array.isArray(imported.topics) && imported.topics.length) {
    dataset = normalize(imported);
    source = 'imported';
  } else {
    const res = await loadFromRemote();
    dataset = res.dataset;
    source = res.source;
  }

  const model = buildModel({
    topics: dataset.topics,
    questions: dataset.questions,
    examPapers: dataset.examPapers
  });

  cache = { dataset, model, source };
  return cache;
}

export function sourceLabel(source) {
  if (source === 'imported') return '本地导入文档';
  if (source === 'api') return '后端 dataset';
  return '内置 seed';
}

export function clearEngineContext() {
  cache = null;
}
