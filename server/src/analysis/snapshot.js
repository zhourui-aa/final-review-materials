// 权重快照：读数据库 → 计算 → 写入不可变快照 → 回写 topics.weight（冗余便于下发）
import { db, nowIso, parseJson, topicFromRow, getDatasetVersion } from '../db.js';
import { computeWeightPayload, METHOD_VERSION } from './weights.js';

export function createSnapshot(subjectId) {
  const topics = db
    .prepare('SELECT * FROM topics WHERE subjectId = ?')
    .all(subjectId)
    .map(topicFromRow);
  const questions = db
    .prepare('SELECT id, topicId FROM questions WHERE subjectId = ?')
    .all(subjectId);
  const examItems = db
    .prepare(
      `SELECT epq.topicId AS topicId, epq.questionId AS questionId
       FROM exam_paper_questions epq
       JOIN exam_papers ep ON ep.id = epq.paperId
       WHERE ep.subjectId = ?`
    )
    .all(subjectId);
  const examPaperCount = db
    .prepare('SELECT COUNT(*) AS c FROM exam_papers WHERE subjectId = ?')
    .get(subjectId).c;

  const payload = computeWeightPayload({ topics, questions, examItems });
  payload.totals.examPaperCount = examPaperCount;

  const createdAt = nowIso();
  const id = `snap_${Date.now()}`;
  const datasetVersion = getDatasetVersion(subjectId);

  db.exec('BEGIN');
  try {
    db.prepare(
      `INSERT INTO analysis_snapshots (id, subjectId, datasetVersion, methodVersion, payload, createdAt)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(id, subjectId, datasetVersion, METHOD_VERSION, JSON.stringify(payload), createdAt);

    const upd = db.prepare('UPDATE topics SET weight = ? WHERE id = ?');
    for (const w of payload.weights) upd.run(w.weight, w.topicId);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return { id, subjectId, datasetVersion, methodVersion: METHOD_VERSION, createdAt, payload };
}

export function snapshotFromRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    subjectId: row.subjectId,
    datasetVersion: row.datasetVersion,
    methodVersion: row.methodVersion,
    createdAt: row.createdAt,
    payload: parseJson(row.payload, null)
  };
}

export function getLatestSnapshot(subjectId) {
  const row = db
    .prepare('SELECT * FROM analysis_snapshots WHERE subjectId = ? ORDER BY createdAt DESC, id DESC LIMIT 1')
    .get(subjectId);
  return snapshotFromRow(row);
}

export function getSnapshotById(subjectId, snapshotId) {
  const row = db
    .prepare('SELECT * FROM analysis_snapshots WHERE subjectId = ? AND id = ?')
    .get(subjectId, snapshotId);
  return snapshotFromRow(row);
}

export function listSnapshots(subjectId) {
  const rows = db
    .prepare('SELECT id, subjectId, datasetVersion, methodVersion, createdAt FROM analysis_snapshots WHERE subjectId = ? ORDER BY createdAt DESC, id DESC')
    .all(subjectId);
  return rows.map((r) => ({ ...r }));
}
