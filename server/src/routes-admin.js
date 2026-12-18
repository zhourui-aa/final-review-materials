// 管理端 API（本机/内网使用）：导入、权重分析、Agent 任务、快照与导入记录
import { Router } from 'express';
import { db } from './db.js';
import { importTopics, importQuestions, importExamPapers } from './importer.js';
import { createSnapshot, listSnapshots, getLatestSnapshot } from './analysis/snapshot.js';
import { runClassify, listLlmJobs } from './agent.js';

export const adminRouter = Router();

function requireSubjectId(req, res) {
  const subjectId = req.body?.subjectId || req.query?.subjectId;
  if (!subjectId) {
    res.status(400).json({ error: { message: '缺少 subjectId' } });
    return null;
  }
  return subjectId;
}

adminRouter.post('/import/topics', (req, res) => {
  const subjectId = requireSubjectId(req, res);
  if (!subjectId) return;
  const { topics, filename, dryRun } = req.body;
  res.json(importTopics({ subjectId, topics, filename, dryRun: !!dryRun }));
});

adminRouter.post('/import/questions', (req, res) => {
  const subjectId = requireSubjectId(req, res);
  if (!subjectId) return;
  const { questions, filename, dryRun } = req.body;
  res.json(importQuestions({ subjectId, questions, filename, dryRun: !!dryRun }));
});

adminRouter.post('/import/exam-papers', (req, res) => {
  const subjectId = requireSubjectId(req, res);
  if (!subjectId) return;
  const { papers, filename, dryRun } = req.body;
  res.json(importExamPapers({ subjectId, papers, filename, dryRun: !!dryRun }));
});

adminRouter.post('/analyze', (req, res) => {
  const subjectId = requireSubjectId(req, res);
  if (!subjectId) return;
  const snap = createSnapshot(subjectId);
  res.json({
    snapshotId: snap.id,
    datasetVersion: snap.datasetVersion,
    methodVersion: snap.methodVersion,
    createdAt: snap.createdAt,
    weights: snap.payload.weights,
    totals: snap.payload.totals
  });
});

adminRouter.get('/snapshots', (req, res) => {
  const subjectId = requireSubjectId(req, res);
  if (!subjectId) return;
  res.json(listSnapshots(subjectId));
});

adminRouter.get('/snapshots/latest', (req, res) => {
  const subjectId = requireSubjectId(req, res);
  if (!subjectId) return;
  res.json(getLatestSnapshot(subjectId));
});

adminRouter.get('/imports', (req, res) => {
  const rows = db
    .prepare('SELECT id, kind, subjectId, filename, status, report, createdAt FROM import_jobs ORDER BY id DESC LIMIT 50')
    .all();
  res.json(rows.map((r) => ({ ...r, report: r.report ? JSON.parse(r.report) : null })));
});

adminRouter.post('/llm-jobs/classify', async (req, res, next) => {
  try {
    const { questionIds, useLlm } = req.body || {};
    const out = await runClassify({ questionIds, useLlm: useLlm !== false });
    res.json(out);
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/llm-jobs', (req, res) => {
  res.json(listLlmJobs(50));
});
