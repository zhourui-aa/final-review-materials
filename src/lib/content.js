// 内容层：从后端 API（或离线兜底 seed.json）同步内容 → IndexedDB → 提供基础查询
import { db } from './db.js';

async function getJson(url) {
  const res = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!res.ok) {
    let message = `请求失败 (${res.status})`;
    try {
      const j = await res.json();
      if (j?.error?.message) message = j.error.message;
    } catch { /* ignore */ }
    throw new Error(message);
  }
  return res.json();
}

function normalizeSubject(s) {
  return { ...s, isPrimary: s.isPrimary ? 1 : 0 };
}

function publicSubject(s) {
  return { ...s, isPrimary: !!s.isPrimary };
}

export async function applyDataset(ds) {
  if (!ds || !ds.subject) throw new Error('数据集格式不正确');
  const weightMap = new Map((ds.weightSnapshot?.weights || []).map((w) => [w.topicId, w.weight]));
  const topics = (ds.topics || []).map((t) => ({
    ...t,
    weight: weightMap.has(t.id) ? weightMap.get(t.id) : t.weight
  }));
  const questions = ds.questions || [];
  const papers = ds.diagnosticPapers || [];

  await db.transaction('rw', db.subjects, db.topics, db.questions, db.diagnosticPapers, async () => {
    await db.subjects.put(normalizeSubject(ds.subject));
    if (topics.length) await db.topics.bulkPut(topics);
    if (questions.length) await db.questions.bulkPut(questions);
    if (papers.length) await db.diagnosticPapers.bulkPut(papers);
  });
}

async function finish(source) {
  const subjectCount = await db.subjects.count();
  const questionCount = await db.questions.count();
  return { ready: true, subjectCount, questionCount, source };
}

/**
 * 应用启动时调用：
 * 1) 优先从后端 API 拉取内容；
 * 2) API 不可达 → 用 IndexedDB 里已缓存的上次内容；
 * 3) 本地也没有 → 退回打包内置的 seed.json（离线兜底）
 */
export async function initDataLayer() {
  try {
    const subjects = await getJson('/api/subjects');
    if (Array.isArray(subjects) && subjects.length) {
      await db.subjects.bulkPut(subjects.map(normalizeSubject));
      for (const s of subjects) {
        if (s.status !== 'active') continue;
        try {
          const ds = await getJson(`/api/subjects/${encodeURIComponent(s.id)}/dataset`);
          await applyDataset(ds);
        } catch { /* 单学科失败继续 */ }
      }
      return finish('api');
    }
  } catch { /* 走离线兜底 */ }

  const existing = await db.subjects.count().catch(() => 0);
  if (existing > 0) return finish('cache');

  try {
    const ds = await getJson('./seed.json');
    const list = Array.isArray(ds.datasets) ? ds.datasets : [ds];
    for (const d of list) await applyDataset(d);
    return finish('seed');
  } catch {
    throw new Error('无法连接内容服务，且本地没有缓存内容。请确认后端已启动，或至少在线打开过一次。');
  }
}

// ---------------- 基础查询（契约函数） ----------------

export async function listSubjects() {
  const rows = await db.subjects.toArray();
  rows.sort((a, b) => (b.isPrimary ? 1 : 0) - (a.isPrimary ? 1 : 0) || String(a.id).localeCompare(String(b.id)));
  return rows.map(publicSubject);
}

export async function getTopicTree(subjectId) {
  const rows = await db.topics.where('subjectId').equals(subjectId).toArray();
  rows.sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0) || String(a.id).localeCompare(String(b.id)));
  return rows;
}

export async function listQuestions(filters = {}) {
  const { subjectId, topicId, type, year, difficulty, limit } = filters || {};
  let coll;

  if (topicId) {
    const children = await db.topics.where('parentId').equals(topicId).toArray();
    const ids = [topicId, ...children.map((c) => c.id)];
    coll = db.questions.where('topicId').anyOf(ids);
  } else if (subjectId) {
    coll = db.questions.where('subjectId').equals(subjectId);
  } else {
    coll = db.questions.toCollection();
  }

  let arr = await coll.toArray();
  if (type) arr = arr.filter((q) => q.type === type);
  if (year) arr = arr.filter((q) => String(q.year) === String(year));
  if (difficulty) arr = arr.filter((q) => Number(q.difficulty) === Number(difficulty));
  arr.sort((a, b) => String(a.id).localeCompare(String(b.id)));
  const n = Number(limit);
  if (Number.isFinite(n) && n > 0) arr = arr.slice(0, n);
  return arr;
}

export async function getQuestionById(questionId) {
  return db.questions.get(questionId);
}

/** 一级知识点权重（来自内容同步时合并进 topic.weight 的快照） */
export async function getWeightSnapshot(subjectId) {
  const topics = await getTopicTree(subjectId);
  const roots = topics.filter((t) => !t.parentId);
  return {
    subjectId,
    weights: roots.map((t) => ({ topicId: t.id, topicName: t.name, weight: t.weight }))
  };
}
