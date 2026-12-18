// 生成 engine/sample-input.json：用 fixture 数据 + 模拟学生作答，供 CLI 演示
// 用法：node scripts/build-engine-sample.js
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as fx from '../server/src/fixture.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outPath = path.resolve(__dirname, '..', 'engine', 'sample-input.json');

const topics = fx.topics.map((t) => ({
  id: t.id,
  parentId: t.parentId ?? null,
  name: t.name,
  order: t.order,
  keywords: t.keywords
}));

const questions = fx.questions.map((q) => ({
  id: q.id,
  topicId: q.topicId,
  type: q.type,
  difficulty: q.difficulty,
  year: q.year,
  stem: q.stem,
  options: q.options,
  answer: q.answer
}));

const examPapers = fx.examPapers.map((p) => ({
  id: p.id,
  title: p.title,
  year: p.year,
  items: p.items.map((it) => ({ questionId: it.questionId, topicId: it.topicId }))
}));

const byId = new Map(topics.map((t) => [t.id, t]));
function rootOf(id) {
  let cur = byId.get(id);
  while (cur && cur.parentId) cur = byId.get(cur.parentId);
  return cur ? cur.id : null;
}

// 模拟学生：每个一级知识点的正确率（确定性，无随机）
const ACCURACY = { top_1: 1.0, top_2: 0.6, top_3: 0.9, top_4: 0.25, top_5: 0.4 };

const byRoot = {};
for (const q of questions) {
  const r = rootOf(q.topicId);
  (byRoot[r] = byRoot[r] || []).push(q);
}

function wrongAnswerFor(q) {
  if (q.type === 'multi_choice') return [q.options[0].key];
  if (q.type === 'single_choice' || q.type === 'judge') {
    return q.options.map((o) => o.key).find((k) => k !== q.answer);
  }
  return String(q.answer) === '0' ? '1' : '0';
}

const answers = [];
for (const [root, qs] of Object.entries(byRoot)) {
  const keep = Math.round(qs.length * ACCURACY[root]);
  qs.forEach((q, i) => {
    const correct = i < keep;
    answers.push({
      questionId: q.id,
      userAnswer: correct ? q.answer : wrongAnswerFor(q),
      createdAt: `2026-12-${String(8 + (i % 10)).padStart(2, '0')}T10:00:00.000Z`
    });
  });
}

const sample = {
  description: '掌握度引擎示例输入：微积分一 知识库 + 题库 + 2 套考试卷 + 模拟学生 30 题作答',
  targetScore: 85,
  topics,
  questions,
  examPapers,
  answers
};

fs.writeFileSync(outPath, JSON.stringify(sample, null, 2), 'utf8');
console.log(`已写出 ${outPath}（topics ${topics.length} / questions ${questions.length} / answers ${answers.length}）`);
