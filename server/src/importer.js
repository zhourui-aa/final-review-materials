// 导入校验 + 入库（dryRun 只校验）→ 自增 datasetVersion → 自动重算权重快照
import { db, nowIso, bumpDatasetVersion, topicFromRow, questionFromRow } from './db.js';
import { createSnapshot } from './analysis/snapshot.js';

export const QUESTION_TYPES = ['single_choice', 'multi_choice', 'judge', 'fill_blank', 'short_answer'];

function recordImport(kind, subjectId, filename, status, report) {
  db.prepare(
    'INSERT INTO import_jobs (kind, subjectId, filename, status, report, createdAt) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(kind, subjectId ?? null, filename ?? null, status, JSON.stringify(report), nowIso());
}

function existingIds(table) {
  return new Set(db.prepare(`SELECT id FROM ${table}`).all().map((r) => r.id));
}

function existingTopicIds() {
  return new Set(db.prepare('SELECT id FROM topics').all().map((r) => r.id));
}

// ---------------- topics ----------------
export function validateTopics(subjectId, topics) {
  const errors = [];
  if (!Array.isArray(topics)) {
    return [{ index: -1, message: 'topics 必须是数组' }];
  }
  const known = existingTopicIds();
  topics.forEach((t) => { if (t && t.id) known.add(t.id); });
  const seen = new Set();
  topics.forEach((t, i) => {
    if (!t || typeof t !== 'object') { errors.push({ index: i, message: '条目必须是对象' }); return; }
    if (!t.id || typeof t.id !== 'string') errors.push({ index: i, message: '缺少 id' });
    if (!t.name || typeof t.name !== 'string') errors.push({ index: i, message: '缺少 name' });
    if (seen.has(t.id)) errors.push({ index: i, message: `id 重复: ${t.id}` });
    seen.add(t.id);
    if (t.parentId && !known.has(t.parentId)) {
      errors.push({ index: i, message: `parentId 不存在: ${t.parentId}` });
    }
    if (t.parentId === t.id) errors.push({ index: i, message: 'parentId 不能指向自己' });
  });
  return errors;
}

export function importTopics({ subjectId, topics = [], filename = null, dryRun = false }) {
  const errors = validateTopics(subjectId, topics);
  if (errors.length || dryRun) {
    const report = { ok: errors.length === 0, dryRun, kind: 'topics', total: topics.length, errors };
    if (!dryRun) recordImport('topics', subjectId, filename, 'rejected', report);
    return report;
  }

  db.exec('BEGIN');
  try {
    const stmt = db.prepare(
      `INSERT OR REPLACE INTO topics (id, subjectId, parentId, name, weight, "order", keywords)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    );
    for (const t of topics) {
      stmt.run(
        t.id, t.subjectId || subjectId, t.parentId ?? null, t.name, Number(t.weight) || 0,
        Number(t.order) || 0, JSON.stringify(t.keywords ?? [])
      );
    }
    const datasetVersion = bumpDatasetVersion(subjectId);
    db.exec('COMMIT');
    const report = { ok: true, dryRun: false, kind: 'topics', total: topics.length, imported: topics.length, datasetVersion };
    recordImport('topics', subjectId, filename, 'ok', report);
    const snap = createSnapshot(subjectId);
    return { ...report, snapshotId: snap.id };
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

// ---------------- questions ----------------
export function validateQuestions(subjectId, questions) {
  const errors = [];
  if (!Array.isArray(questions)) return [{ index: -1, message: 'questions 必须是数组' }];
  const topicIds = existingTopicIds();
  const seen = new Set();
  questions.forEach((q, i) => {
    if (!q || typeof q !== 'object') { errors.push({ index: i, message: '条目必须是对象' }); return; }
    if (!q.id || typeof q.id !== 'string') errors.push({ index: i, message: '缺少 id' });
    if (seen.has(q.id)) errors.push({ index: i, message: `id 重复: ${q.id}` });
    seen.add(q.id);
    if (!q.topicId) errors.push({ index: i, message: '缺少 topicId' });
    else if (!topicIds.has(q.topicId)) errors.push({ index: i, message: `topicId 不存在: ${q.topicId}` });
    if (!QUESTION_TYPES.includes(q.type)) errors.push({ index: i, message: `不支持的题型: ${q.type}` });
    if (!q.stem || typeof q.stem !== 'string') errors.push({ index: i, message: '缺少题干 stem' });

    const ans = q.answer;
    const optKeys = Array.isArray(q.options) ? q.options.map((o) => o && o.key) : [];
    if (q.type === 'multi_choice') {
      if (!Array.isArray(ans) || ans.length === 0) errors.push({ index: i, message: '多选题 answer 必须是非空数组' });
      else if (optKeys.length && ans.some((k) => !optKeys.includes(k))) errors.push({ index: i, message: 'answer 包含不存在的选项' });
    } else if (q.type === 'judge') {
      if (ans !== 'T' && ans !== 'F') errors.push({ index: i, message: '判断题 answer 必须是 "T" 或 "F"' });
    } else if (q.type === 'single_choice') {
      if (typeof ans !== 'string' || !ans) errors.push({ index: i, message: '单选题 answer 必须是选项 key 字符串' });
      else if (optKeys.length && !optKeys.includes(ans)) errors.push({ index: i, message: 'answer 不在 options 中' });
      if (!Array.isArray(q.options) || q.options.length < 2) errors.push({ index: i, message: '单选题需要至少 2 个选项' });
    } else if (q.type === 'fill_blank' || q.type === 'short_answer') {
      if (typeof ans !== 'string' || !ans.trim()) errors.push({ index: i, message: '填空题/简答题 answer 必须是非空字符串' });
    }
  });
  return errors;
}

export function importQuestions({ subjectId, questions = [], filename = null, dryRun = false }) {
  const errors = validateQuestions(subjectId, questions);
  if (errors.length || dryRun) {
    const report = { ok: errors.length === 0, dryRun, kind: 'questions', total: questions.length, errors };
    if (!dryRun) recordImport('questions', subjectId, filename, 'rejected', report);
    return report;
  }

  db.exec('BEGIN');
  try {
    const stmt = db.prepare(
      `INSERT OR REPLACE INTO questions (id, subjectId, topicId, type, difficulty, year, stem, options, answer, explanation, sourceRef)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    for (const q of questions) {
      stmt.run(
        q.id, q.subjectId || subjectId, q.topicId, q.type, Number(q.difficulty) || 1, q.year ?? null,
        q.stem, JSON.stringify(q.options ?? []), JSON.stringify(q.answer), q.explanation ?? '', q.sourceRef ?? null
      );
    }
    db.prepare('UPDATE subjects SET questionCount = (SELECT COUNT(*) FROM questions WHERE subjectId = ?) WHERE id = ?')
      .run(subjectId, subjectId);
    const datasetVersion = bumpDatasetVersion(subjectId);
    db.exec('COMMIT');
    const report = { ok: true, dryRun: false, kind: 'questions', total: questions.length, imported: questions.length, datasetVersion };
    recordImport('questions', subjectId, filename, 'ok', report);
    const snap = createSnapshot(subjectId);
    return { ...report, snapshotId: snap.id };
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

// ---------------- exam papers ----------------
export function validateExamPapers(subjectId, papers) {
  const errors = [];
  if (!Array.isArray(papers)) return [{ index: -1, message: 'papers 必须是数组' }];
  const topicIds = existingTopicIds();
  const questionRows = db.prepare('SELECT id, topicId FROM questions WHERE subjectId = ?').all(subjectId);
  const qTopic = new Map(questionRows.map((q) => [q.id, q.topicId]));
  papers.forEach((p, i) => {
    if (!p || typeof p !== 'object') { errors.push({ index: i, message: '条目必须是对象' }); return; }
    if (!p.id) errors.push({ index: i, message: '缺少 id' });
    if (!Array.isArray(p.items) || p.items.length === 0) errors.push({ index: i, message: 'items 必须是非空数组' });
    else {
      p.items.forEach((it, j) => {
        const tid = it.topicId || qTopic.get(it.questionId);
        if (!tid) errors.push({ index: i, message: `第 ${j + 1} 项缺 topicId 且无法从 questionId 推断` });
        else if (!topicIds.has(tid)) errors.push({ index: i, message: `第 ${j + 1} 项 topicId 不存在: ${tid}` });
        if (it.questionId && !qTopic.has(it.questionId)) {
          errors.push({ index: i, message: `第 ${j + 1} 项 questionId 不存在: ${it.questionId}` });
        }
      });
    }
  });
  return errors;
}

export function importExamPapers({ subjectId, papers = [], filename = null, dryRun = false }) {
  const errors = validateExamPapers(subjectId, papers);
  if (errors.length || dryRun) {
    const report = { ok: errors.length === 0, dryRun, kind: 'exam-papers', total: papers.length, errors };
    if (!dryRun) recordImport('exam-papers', subjectId, filename, 'rejected', report);
    return report;
  }

  const qTopic = new Map(
    db.prepare('SELECT id, topicId FROM questions WHERE subjectId = ?').all(subjectId).map((q) => [q.id, q.topicId])
  );

  db.exec('BEGIN');
  try {
    const insPaper = db.prepare(
      'INSERT OR REPLACE INTO exam_papers (id, subjectId, title, year, sourceRef) VALUES (?, ?, ?, ?, ?)'
    );
    const delItems = db.prepare('DELETE FROM exam_paper_questions WHERE paperId = ?');
    const insItem = db.prepare('INSERT INTO exam_paper_questions (paperId, questionId, topicId, seq) VALUES (?, ?, ?, ?)');
    let itemCount = 0;
    for (const p of papers) {
      insPaper.run(p.id, p.subjectId || subjectId, p.title ?? '', p.year ?? null, p.sourceRef ?? null);
      delItems.run(p.id);
      p.items.forEach((it, j) => {
        const tid = it.topicId || qTopic.get(it.questionId);
        insItem.run(p.id, it.questionId ?? null, tid, j);
        itemCount += 1;
      });
    }
    const datasetVersion = bumpDatasetVersion(subjectId);
    db.exec('COMMIT');
    const report = { ok: true, dryRun: false, kind: 'exam-papers', total: papers.length, papersImported: papers.length, itemsImported: itemCount, datasetVersion };
    recordImport('exam-papers', subjectId, filename, 'ok', report);
    const snap = createSnapshot(subjectId);
    return { ...report, snapshotId: snap.id };
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}
