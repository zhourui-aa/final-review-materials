// 种子灌入：库为空时灌入 fixture（幂等）
import { db, createSchema, nowIso } from './db.js';
import * as fx from './fixture.js';
import { createSnapshot } from './analysis/snapshot.js';

export function ensureSeed() {
  createSchema();
  const count = db.prepare('SELECT COUNT(*) AS c FROM subjects').get().c;
  if (count > 0) return false;

  db.exec('BEGIN');
  try {
    const insSubject = db.prepare(
      `INSERT OR REPLACE INTO subjects (id, name, shortName, description, isPrimary, status, questionCount)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    );
    for (const s of fx.subjects) {
      insSubject.run(s.id, s.name, s.shortName ?? null, s.description ?? null, s.isPrimary ? 1 : 0, s.status ?? 'active', s.questionCount ?? 0);
    }

    const insTopic = db.prepare(
      `INSERT OR REPLACE INTO topics (id, subjectId, parentId, name, weight, "order", keywords)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    );
    for (const t of fx.topics) {
      insTopic.run(t.id, t.subjectId, t.parentId ?? null, t.name, t.weight ?? 0, t.order ?? 0, JSON.stringify(t.keywords ?? []));
    }

    const insQuestion = db.prepare(
      `INSERT OR REPLACE INTO questions (id, subjectId, topicId, type, difficulty, year, stem, options, answer, explanation, sourceRef)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    for (const q of fx.questions) {
      insQuestion.run(
        q.id, q.subjectId, q.topicId ?? null, q.type, q.difficulty ?? 1, q.year ?? null, q.stem ?? '',
        JSON.stringify(q.options ?? []), JSON.stringify(q.answer ?? null), q.explanation ?? '', q.sourceRef ?? null
      );
    }

    const insPaper = db.prepare(
      `INSERT OR REPLACE INTO diagnostic_papers (id, subjectId, title, durationMinutes, questionIds)
       VALUES (?, ?, ?, ?, ?)`
    );
    for (const p of fx.diagnosticPapers) {
      insPaper.run(p.id, p.subjectId, p.title ?? '', p.durationMinutes ?? 20, JSON.stringify(p.questionIds ?? []));
    }

    const insExam = db.prepare(
      `INSERT OR REPLACE INTO exam_papers (id, subjectId, title, year, sourceRef) VALUES (?, ?, ?, ?, ?)`
    );
    const insExamItem = db.prepare(
      `INSERT INTO exam_paper_questions (paperId, questionId, topicId, seq) VALUES (?, ?, ?, ?)`
    );
    for (const ep of fx.examPapers) {
      insExam.run(ep.id, ep.subjectId, ep.title ?? '', ep.year ?? null, ep.sourceRef ?? null);
      db.prepare('DELETE FROM exam_paper_questions WHERE paperId = ?').run(ep.id);
      (ep.items ?? []).forEach((it, i) => {
        insExamItem.run(ep.id, it.questionId ?? null, it.topicId ?? null, i);
      });
    }

    db.prepare(
      `INSERT OR REPLACE INTO dataset_versions (subjectId, version, updatedAt) VALUES (?, ?, ?)`
    ).run(fx.PRIMARY_SUBJECT_ID, 1, nowIso());

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  // 灌完立刻产生第一份权重快照
  createSnapshot(fx.PRIMARY_SUBJECT_ID);
  return true;
}
