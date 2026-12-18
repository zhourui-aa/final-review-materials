// 只读内容 API（与 src/lib/index.js 同构）
import { Router } from 'express';
import {
  db, subjectFromRow, topicFromRow, questionFromRow, paperFromRow,
  parseJson
} from './db.js';
import { getLatestSnapshot, getSnapshotById } from './analysis/snapshot.js';
import { getDatasetVersion } from './db.js';

export const publicRouter = Router();

publicRouter.get('/health', (req, res) => {
  res.json({ ok: true, time: new Date().toISOString() });
});

publicRouter.get('/subjects', (req, res) => {
  const rows = db.prepare('SELECT * FROM subjects ORDER BY isPrimary DESC, id').all();
  res.json(rows.map(subjectFromRow));
});

publicRouter.get('/subjects/:subjectId/topics', (req, res) => {
  const subject = db.prepare('SELECT * FROM subjects WHERE id = ?').get(req.params.subjectId);
  if (!subject) return res.status(404).json({ error: { message: '学科不存在' } });
  const rows = db
    .prepare('SELECT * FROM topics WHERE subjectId = ? ORDER BY "order", id')
    .all(req.params.subjectId);
  res.json(rows.map(topicFromRow));
});

publicRouter.get('/questions', (req, res) => {
  const { subjectId, topicId, type, year, difficulty, limit } = req.query;
  const where = [];
  const params = [];

  if (subjectId) { where.push('subjectId = ?'); params.push(subjectId); }
  if (type) { where.push('type = ?'); params.push(type); }
  if (year) { where.push('year = ?'); params.push(year); }
  if (difficulty) { where.push('difficulty = ?'); params.push(Number(difficulty)); }
  if (topicId) {
    // 若传入一级知识点，包含其下二级知识点
    const children = db.prepare('SELECT id FROM topics WHERE parentId = ?').all(topicId).map((r) => r.id);
    const ids = [topicId, ...children];
    where.push(`topicId IN (${ids.map(() => '?').join(',')})`);
    params.push(...ids);
  }

  let sql = `SELECT * FROM questions ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY id`;
  const n = Number(limit);
  if (Number.isFinite(n) && n > 0) { sql += ' LIMIT ?'; params.push(n); }

  const rows = db.prepare(sql).all(...params);
  res.json(rows.map(questionFromRow));
});

publicRouter.get('/diagnostic-papers', (req, res) => {
  const { subjectId } = req.query;
  const rows = subjectId
    ? db.prepare('SELECT * FROM diagnostic_papers WHERE subjectId = ? ORDER BY id').all(subjectId)
    : db.prepare('SELECT * FROM diagnostic_papers ORDER BY id').all();
  res.json(rows.map(paperFromRow));
});

publicRouter.get('/diagnostic-papers/:paperId', (req, res) => {
  const row = db.prepare('SELECT * FROM diagnostic_papers WHERE id = ?').get(req.params.paperId);
  if (!row) return res.status(404).json({ error: { message: '诊断卷不存在' } });
  const paper = paperFromRow(row);
  const getQ = db.prepare('SELECT * FROM questions WHERE id = ?');
  const questions = paper.questionIds
    .map((qid) => getQ.get(qid))
    .filter(Boolean)
    .map(questionFromRow);
  res.json({ ...paper, questions });
});

publicRouter.get('/subjects/:subjectId/weights', (req, res) => {
  const { subjectId } = req.params;
  const snap = req.query.snapshot && req.query.snapshot !== 'latest'
    ? getSnapshotById(subjectId, String(req.query.snapshot))
    : getLatestSnapshot(subjectId);
  if (!snap) return res.status(404).json({ error: { message: '暂无权重快照' } });
  res.json({
    id: snap.id,
    subjectId: snap.subjectId,
    datasetVersion: snap.datasetVersion,
    methodVersion: snap.methodVersion,
    createdAt: snap.createdAt,
    weights: snap.payload?.weights ?? [],
    totals: snap.payload?.totals ?? null
  });
});

publicRouter.get('/subjects/:subjectId/dataset', (req, res) => {
  const { subjectId } = req.params;
  const subject = db.prepare('SELECT * FROM subjects WHERE id = ?').get(subjectId);
  if (!subject) return res.status(404).json({ error: { message: '学科不存在' } });

  const topics = db
    .prepare('SELECT * FROM topics WHERE subjectId = ? ORDER BY "order", id')
    .all(subjectId)
    .map(topicFromRow);
  const questions = db
    .prepare('SELECT * FROM questions WHERE subjectId = ? ORDER BY id')
    .all(subjectId)
    .map(questionFromRow);
  const diagnosticPapers = db
    .prepare('SELECT * FROM diagnostic_papers WHERE subjectId = ? ORDER BY id')
    .all(subjectId)
    .map(paperFromRow);

  // 考试卷 + 其题目分布（掌握度引擎三输入之一：examPapers）
  const examItemStmt = db.prepare(
    'SELECT questionId, topicId, seq FROM exam_paper_questions WHERE paperId = ? ORDER BY seq, id'
  );
  const examPapers = db
    .prepare('SELECT * FROM exam_papers WHERE subjectId = ? ORDER BY id')
    .all(subjectId)
    .map((p) => ({
      id: p.id,
      subjectId: p.subjectId,
      title: p.title,
      year: p.year,
      sourceRef: p.sourceRef,
      items: examItemStmt.all(p.id).map((it) => ({ questionId: it.questionId, topicId: it.topicId }))
    }));

  const snap = getLatestSnapshot(subjectId);

  res.json({
    subject: subjectFromRow(subject),
    topics,
    questions,
    diagnosticPapers,
    examPapers,
    weightSnapshot: snap
      ? {
          id: snap.id,
          datasetVersion: snap.datasetVersion,
          methodVersion: snap.methodVersion,
          createdAt: snap.createdAt,
          weights: snap.payload?.weights ?? [],
          totals: snap.payload?.totals ?? null
        }
      : null,
    datasetVersion: getDatasetVersion(subjectId),
    generatedAt: new Date().toISOString()
  });
});
