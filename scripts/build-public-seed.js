// 生成 public/seed.json（前端离线兜底种子，结构与后端 /api/subjects/:id/dataset 一致）
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as fx from '../server/src/fixture.js';
import { computeWeightPayload } from '../server/src/analysis/weights.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.resolve(__dirname, '..', 'public');
fs.mkdirSync(outDir, { recursive: true });

const primarySubject = fx.subjects.find((s) => s.id === fx.PRIMARY_SUBJECT_ID);
const examItems = fx.examPapers.flatMap((p) => p.items);
const payload = computeWeightPayload({ topics: fx.topics, questions: fx.questions, examItems });
payload.totals.examPaperCount = fx.examPapers.length;

const weightMap = new Map(payload.weights.map((w) => [w.topicId, w.weight]));
const topics = fx.topics.map((t) => ({ ...t, weight: weightMap.has(t.id) ? weightMap.get(t.id) : t.weight }));

const examPapers = fx.examPapers.map((p) => ({
  id: p.id,
  subjectId: p.subjectId,
  title: p.title,
  year: p.year,
  sourceRef: p.sourceRef,
  items: p.items.map((it) => ({ questionId: it.questionId, topicId: it.topicId }))
}));

const dataset = {
  subject: primarySubject,
  topics,
  questions: fx.questions,
  diagnosticPapers: fx.diagnosticPapers,
  examPapers,
  weightSnapshot: {
    id: 'snap_seed',
    datasetVersion: 1,
    methodVersion: payload.methodVersion,
    createdAt: new Date().toISOString(),
    weights: payload.weights,
    totals: payload.totals
  },
  datasetVersion: 1,
  generatedAt: new Date().toISOString()
};

fs.writeFileSync(path.join(outDir, 'seed.json'), JSON.stringify({ datasets: [dataset] }, null, 2));
console.log('public/seed.json written:', topics.length, 'topics,', fx.questions.length, 'questions');
