import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildModel, assessMastery, computeWeights, gradeQuestion, masteryLevel
} from '../engine/index.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const simpleTopics = [
  { id: 'A', parentId: null, name: 'A 知识点', order: 1 },
  { id: 'B', parentId: null, name: 'B 知识点', order: 2 },
  { id: 'a1', parentId: 'A', name: 'A.1 小节', order: 10 }
];

function makeModel(examPapers = []) {
  const questions = [
    { id: 'q1', topicId: 'A', difficulty: 1, type: 'judge', answer: 'T' },
    { id: 'q2', topicId: 'A', difficulty: 2, type: 'single_choice', answer: 'A', options: [{ key: 'A' }, { key: 'B' }] },
    { id: 'q3', topicId: 'a1', difficulty: 3, type: 'fill_blank', answer: '5' },
    { id: 'q4', topicId: 'B', difficulty: 1, type: 'multi_choice', answer: ['A', 'C'], options: [{ key: 'A' }, { key: 'B' }, { key: 'C' }] }
  ];
  return buildModel({ topics: simpleTopics, questions, examPapers });
}

// ---------- buildModel：三输入 → 权重模型 ----------

test('buildModel: 权重 = 0.6×试卷 + 0.4×题库，向上归组，和为 1', () => {
  const model = makeModel([
    { id: 'e1', items: [{ topicId: 'A' }, { topicId: 'a1' }, { topicId: 'B' }] }
  ]);

  assert.equal(model.engineVersion, 'mastery-engine-v1');
  assert.equal(model.rootTopics.length, 2);
  assert.deepEqual(model.rootTopics.map((r) => r.topicId), ['A', 'B']);
  assert.equal(model.rootTopics[0].topicName, 'A 知识点');

  const byId = Object.fromEntries(model.weights.map((w) => [w.topicId, w]));
  // 题库: A=3(q1,q2,q3) B=1 → 0.75 / 0.25；试卷: A=2(含二级 a1) B=1 → 2/3 / 1/3
  // A = .6*2/3 + .4*.75 = .7；B = .6*1/3 + .4*.25 = .3
  assert.equal(byId.A.weight, 0.7);
  assert.equal(byId.B.weight, 0.3);
  assert.equal(byId.A.examCount, 2);
  assert.equal(byId.A.bankCount, 3);
  assert.equal(byId.B.confidence, 'low'); // 试卷样本 1 < 3

  const sum = model.weights.reduce((a, w) => a + w.weight, 0);
  assert.equal(Math.round(sum * 1000) / 1000, 1);

  // 兼容扁平 examItems
  const model2 = buildModel({
    topics: simpleTopics,
    questions: [{ id: 'q1', topicId: 'A' }],
    examItems: [{ topicId: 'A' }, { topicId: 'A' }]
  });
  assert.equal(model2.rootTopics.length, 2);
  assert.equal(model2.weights.find((w) => w.topicId === 'A').examCount, 2);
});

test('computeWeights: 只有题库时退化为题库占比 + 地板值', () => {
  const { weights } = computeWeights({
    topics: [
      { id: 'A', parentId: null, name: 'A', order: 1 },
      { id: 'B', parentId: null, name: 'B', order: 2 }
    ],
    questions: [{ topicId: 'A' }, { topicId: 'A' }],
    examItems: []
  });
  const byId = Object.fromEntries(weights.map((w) => [w.topicId, w]));
  // raw: A = .4*1 = .4, B = 0 → 地板 .05 → 归一化
  assert.equal(byId.B.weight, 0.111); // 0.05 / 0.45 = 0.1111
  assert.equal(byId.A.weight, 0.889);
});

// ---------- assessMastery：作答证据 → 掌握度 ----------

test('assessMastery: 5 种题型判分 + 难度加权 + 未测维度', () => {
  const model = makeModel();
  const answers = [
    { questionId: 'q1', userAnswer: 'F' },   // 错（难度 1，权重 1）
    { questionId: 'q2', userAnswer: 'A' },   // 对（难度 2，权重 2）
    { questionId: 'q3', userAnswer: '5' }    // 对（难度 3，权重 3）
  ];
  const report = assessMastery(model, answers);

  const mA = report.topicMastery.find((m) => m.topicId === 'A');
  // 加权： (2 + 3) / (1 + 2 + 3) = 83.3% → 83
  assert.equal(mA.score, 83);
  assert.equal(mA.level, 'strong');
  assert.equal(mA.total, 3);
  assert.equal(mA.correct, 2);
  assert.equal(mA.confidence, 'medium'); // 3 题

  const mB = report.topicMastery.find((m) => m.topicId === 'B');
  assert.equal(mB.score, null);
  assert.equal(mB.level, 'untested');
  assert.equal(mB.total, 0);

  // overall 是正确率口径（与契约的百分制总分一致）
  assert.deepEqual(report.overall, { total: 3, correct: 2, score: 67 });

  // 雷达图：五维顺序 = 一级知识点顺序；未测为 null
  assert.deepEqual(report.radar.labels, ['A 知识点', 'B 知识点']);
  assert.deepEqual(report.radar.values, [0.83, null]);
  assert.deepEqual(report.radar.levels, ['strong', 'untested']);

  // 多选顺序无关
  const modelMulti = makeModel();
  const r2 = assessMastery(modelMulti, [{ questionId: 'q4', userAnswer: 'C,A' }]);
  const mB2 = r2.topicMastery.find((m) => m.topicId === 'B');
  assert.equal(mB2.score, 100);
  assert.equal(mB2.level, 'strong');
});

test('assessMastery: 等级阈值 80/60 与置信度 low/medium/high', () => {
  assert.equal(masteryLevel(80), 'strong');
  assert.equal(masteryLevel(79), 'medium');
  assert.equal(masteryLevel(60), 'medium');
  assert.equal(masteryLevel(59), 'weak');
  assert.equal(masteryLevel(null), 'untested');

  const model = buildModel({
    topics: [{ id: 'A', parentId: null, name: 'A', order: 1 }],
    questions: [],
    examPapers: []
  });

  // 4 对 1 错（全部难度 1）→ 80 strong，n=5 medium 置信
  let r = assessMastery(model, [
    ...[1, 2, 3, 4].map(() => ({ topicId: 'A', isCorrect: true })),
    { topicId: 'A', isCorrect: false }
  ]);
  assert.equal(r.topicMastery[0].score, 80);
  assert.equal(r.topicMastery[0].level, 'strong');
  assert.equal(r.topicMastery[0].confidence, 'medium');

  // 3 对 2 错 → 60 medium
  r = assessMastery(model, [
    ...[1, 2, 3].map(() => ({ topicId: 'A', isCorrect: true })),
    ...[1, 2].map(() => ({ topicId: 'A', isCorrect: false }))
  ]);
  assert.equal(r.topicMastery[0].score, 60);
  assert.equal(r.topicMastery[0].level, 'medium');

  // n=2 → low；n=6 → high
  r = assessMastery(model, [
    { topicId: 'A', isCorrect: true }, { topicId: 'A', isCorrect: true }
  ]);
  assert.equal(r.topicMastery[0].confidence, 'low');
  r = assessMastery(model, Array.from({ length: 6 }, () => ({ topicId: 'A', isCorrect: true })));
  assert.equal(r.topicMastery[0].confidence, 'high');
});

test('assessMastery: 同题多次作答默认只取最近一次（防刷题洗分）', () => {
  const model = makeModel();
  const answers = [
    { questionId: 'q1', userAnswer: 'F' },  // 先答错
    { questionId: 'q1', userAnswer: 'T' }   // 后答对 → 覆盖
  ];
  let r = assessMastery(model, answers);
  let mA = r.topicMastery.find((m) => m.topicId === 'A');
  assert.equal(mA.total, 1);
  assert.equal(mA.score, 100);

  r = assessMastery(model, answers, { dedupe: 'all' });
  mA = r.topicMastery.find((m) => m.topicId === 'A');
  assert.equal(mA.total, 2);
  assert.equal(mA.score, 50); // 难度相同，(1 对 1 错)
});

test('assessMastery: 可选记忆衰减（halfLifeDays）', () => {
  const model = buildModel({
    topics: [{ id: 'A', parentId: null, name: 'A', order: 1 }],
    questions: [
      { id: 'q1', topicId: 'A', difficulty: 1, type: 'judge', answer: 'T' },
      { id: 'q2', topicId: 'A', difficulty: 1, type: 'judge', answer: 'T' }
    ],
    examPapers: []
  });
  const answers = [
    { questionId: 'q1', userAnswer: 'F', createdAt: '2026-11-18T00:00:00.000Z' }, // 30 天前答错
    { questionId: 'q2', userAnswer: 'T', createdAt: '2026-12-18T00:00:00.000Z' }  // 今天答对
  ];
  const now = '2026-12-18T00:00:00.000Z';

  // 不启用衰减：1 对 1 错 = 50
  let r = assessMastery(model, answers, { now });
  assert.equal(r.topicMastery[0].score, 50);

  // halfLife=15 天：30 天前的错误权重衰减为 0.25 → 1/(1+0.25)=80
  r = assessMastery(model, answers, { now, halfLifeDays: 15 });
  assert.equal(r.topicMastery[0].score, 80);
  assert.equal(r.topicMastery[0].level, 'strong');
});

test('assessMastery: 优先级与通过率区间', () => {
  const model = makeModel([
    { id: 'e1', items: [{ topicId: 'A' }, { topicId: 'A' }, { topicId: 'B' }] }
  ]);
  const answers = [
    { questionId: 'q2', userAnswer: 'A' },  // A 对
    { questionId: 'q4', userAnswer: 'A' }   // B 错（多选只选一个）
  ];
  const r = assessMastery(model, answers, { targetScore: 85 });

  const wA = model.rootTopics.find((t) => t.topicId === 'A').weight;
  const wB = model.rootTopics.find((t) => t.topicId === 'B').weight;

  // priority = weight × (100 − score)
  assert.equal(r.priority.length, 2);
  assert.equal(r.priority[0].topicId, 'B'); // B 0 分且权重 > 0 → 最高优先级
  assert.equal(r.priority[0].priority, +(wB * 100).toFixed(2));
  assert.equal(r.priority[1].priority, +(wA * 0).toFixed(2));

  assert.ok(r.passEstimate);
  assert.ok(r.passEstimate.low <= r.passEstimate.predictedScore);
  assert.ok(r.passEstimate.predictedScore <= r.passEstimate.high);
  assert.equal(r.passEstimate.targetScore, 85);
  assert.equal(r.passEstimate.sampleSize, 2);
  assert.equal(r.passEstimate.confidence, 'low'); // 每维度样本 < 3
  assert.ok(r.passEstimate.targetChance >= 0 && r.passEstimate.targetChance <= 100);

  assert.deepEqual(r.weakTopics, ['B 知识点']);
  assert.deepEqual(r.strongTopics, ['A 知识点']);
});

test('assessMastery: 确定性（同输入两次输出完全一致）', () => {
  const model = makeModel();
  const answers = [
    { questionId: 'q1', userAnswer: 'T' },
    { questionId: 'q2', userAnswer: 'B' },
    { questionId: 'q3', userAnswer: '5' }
  ];
  const a = assessMastery(model, answers);
  const b = assessMastery(model, answers);
  assert.deepEqual(a, b);
});

// ---------- CLI ----------

test('engine/cli.js: 读 sample-input.json 输出 JSON 报告', () => {
  const out = execFileSync(process.execPath, ['engine/cli.js', 'engine/sample-input.json', '--target', '85'], {
    cwd: ROOT,
    encoding: 'utf8'
  });
  const parsed = JSON.parse(out);
  assert.equal(parsed.model.engineVersion, 'mastery-engine-v1');
  assert.equal(parsed.model.weights.length, 5);
  assert.equal(parsed.mastery.topicMastery.length, 5);
  assert.equal(parsed.mastery.radar.labels.length, 5);
  assert.equal(parsed.mastery.passEstimate.targetScore, 85);
  const sum = parsed.model.weights.reduce((a, w) => a + w.weight, 0);
  assert.equal(Math.round(sum * 1000) / 1000, 1);
});

test('gradeQuestion: 引擎自带判分与 rules 口径一致', () => {
  assert.equal(gradeQuestion({ type: 'single_choice', answer: 'B' }, 'B'), true);
  assert.equal(gradeQuestion({ type: 'judge', answer: 'F' }, false), true);
  assert.equal(gradeQuestion({ type: 'fill_blank', answer: 'cos x' }, ' Cos X '), true);
});
