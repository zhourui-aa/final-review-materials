import test from 'node:test';
import assert from 'node:assert/strict';
import {
  gradeQuestion, buildRootMapper, buildTopicMastery, buildPlanWeeks,
  computeWeeksCount, analyzeFocus, computePassEstimate
} from '../src/lib/rules.js';
import { computeWeightPayload } from '../server/src/analysis/weights.js';

// ---------- 判分 ----------

test('gradeQuestion: 5 种题型判分', () => {
  assert.equal(gradeQuestion({ type: 'single_choice', answer: 'B' }, 'B'), true);
  assert.equal(gradeQuestion({ type: 'single_choice', answer: 'B' }, 'A'), false);

  assert.equal(gradeQuestion({ type: 'multi_choice', answer: ['A', 'C'] }, ['C', 'A']), true);
  assert.equal(gradeQuestion({ type: 'multi_choice', answer: ['A', 'C'] }, ['A']), false);
  assert.equal(gradeQuestion({ type: 'multi_choice', answer: ['A', 'C'] }, 'C,A'), true);

  assert.equal(gradeQuestion({ type: 'judge', answer: 'T' }, 'T'), true);
  assert.equal(gradeQuestion({ type: 'judge', answer: 'T' }, 'F'), false);
  assert.equal(gradeQuestion({ type: 'judge', answer: 'F' }, false), true);

  assert.equal(gradeQuestion({ type: 'fill_blank', answer: 'cos x' }, '  Cos  X '), true);
  assert.equal(gradeQuestion({ type: 'fill_blank', answer: 'cos x' }, 'sin x'), false);

  assert.equal(gradeQuestion({ type: 'short_answer', answer: '9' }, '9'), true);
  assert.equal(gradeQuestion({ type: 'short_answer', answer: '9' }, '答案是 9'), true);
  assert.equal(gradeQuestion({ type: 'short_answer', answer: '9' }, ''), false);
});

// ---------- 画像聚合 ----------

const topics = [
  { id: 'top_1', name: '函数', parentId: null, order: 1, weight: 0.08 },
  { id: 'top_2', name: '极限', parentId: null, order: 2, weight: 0.215 },
  { id: 'sec_1', name: '2.1 数列极限', parentId: 'top_2', order: 100, weight: 0 }
];

test('buildRootMapper: 二级知识点归到一级根节点', () => {
  const rootOf = buildRootMapper(topics);
  assert.equal(rootOf('sec_1'), 'top_2');
  assert.equal(rootOf('top_1'), 'top_1');
  assert.equal(rootOf('nope'), null);
});

test('buildTopicMastery: 聚合、阈值、未测', () => {
  const rootTopics = topics.filter((t) => !t.parentId);
  const rootOf = buildRootMapper(topics);
  const details = [
    { questionId: 'q1', topicId: 'sec_1', isCorrect: true },
    { questionId: 'q2', topicId: 'sec_1', isCorrect: true },
    { questionId: 'q3', topicId: 'top_2', isCorrect: true },
    { questionId: 'q4', topicId: 'top_2', isCorrect: true },
    { questionId: 'q5', topicId: 'top_2', isCorrect: true }, // top_2: 5/5 = 100 -> strong
    { questionId: 'q6', topicId: 'top_1', isCorrect: true },
    { questionId: 'q7', topicId: 'top_1', isCorrect: false },
    { questionId: 'q8', topicId: 'top_1', isCorrect: true },
    { questionId: 'q9', topicId: 'top_1', isCorrect: false },
    { questionId: 'q10', topicId: 'top_1', isCorrect: false } // top_1: 2/5 = 40 -> weak
  ];
  const tm = buildTopicMastery({ rootTopics, details, rootOf });
  assert.equal(tm.length, 2);
  const t2 = tm.find((m) => m.topicId === 'top_2');
  assert.equal(t2.total, 5);
  assert.equal(t2.correct, 5);
  assert.equal(t2.score, 100);
  assert.equal(t2.level, 'strong');

  const t1 = tm.find((m) => m.topicId === 'top_1');
  assert.equal(t1.score, 40);
  assert.equal(t1.level, 'weak');
});

test('buildTopicMastery: 阈值边界 80/60 与 untested', () => {
  const rootTopics = [
    { id: 'a', name: 'A', parentId: null, order: 1 },
    { id: 'b', name: 'B', parentId: null, order: 2 },
    { id: 'c', name: 'C', parentId: null, order: 3 }
  ];
  const rootOf = buildRootMapper(rootTopics);
  const details = [
    // B: 4/5 = 80 -> strong
    ...[1, 2, 3, 4].map((i) => ({ topicId: 'b', isCorrect: true })),
    { topicId: 'b', isCorrect: false },
    // A: 3/5 = 60 -> medium
    ...[1, 2, 3].map(() => ({ topicId: 'a', isCorrect: true })),
    ...[1, 2].map(() => ({ topicId: 'a', isCorrect: false }))
  ];
  const tm = buildTopicMastery({ rootTopics, details, rootOf });
  assert.equal(tm.find((m) => m.topicId === 'b').level, 'strong');
  assert.equal(tm.find((m) => m.topicId === 'a').level, 'medium');
  const c = tm.find((m) => m.topicId === 'c');
  assert.equal(c.score, null);
  assert.equal(c.level, 'untested');
  assert.equal(c.total, 0);
});

// ---------- 计划生成 ----------

function futureDate(days) {
  const d = new Date(Date.now() + days * 86400000);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

test('computeWeeksCount: 按考试日期算周数，1~12 封顶', () => {
  const now = new Date('2026-12-18T10:00:00');
  assert.equal(computeWeeksCount('2026-12-19', now), 1);
  assert.equal(computeWeeksCount('2027-01-15', now), 4);
  assert.equal(computeWeeksCount('2027-06-01', now), 12);
});

test('buildPlanWeeks: 弱项优先、结构完整、确定性', () => {
  const rootTopics = [
    { id: 'top_1', name: '函数与预备知识', weight: 0.08, order: 1 },
    { id: 'top_2', name: '极限与连续', weight: 0.215, order: 2 },
    { id: 'top_3', name: '导数与微分', weight: 0.213, order: 3 },
    { id: 'top_4', name: '中值定理与导数应用', weight: 0.127, order: 4 },
    { id: 'top_5', name: '不定积分', weight: 0.365, order: 5 }
  ];
  const topicMastery = [
    { topicId: 'top_1', topicName: '函数与预备知识', total: 4, correct: 4, score: 100, level: 'strong' },
    { topicId: 'top_2', topicName: '极限与连续', total: 4, correct: 2, score: 50, level: 'weak' },
    { topicId: 'top_3', topicName: '导数与微分', total: 4, correct: 4, score: 100, level: 'strong' },
    { topicId: 'top_4', topicName: '中值定理与导数应用', total: 4, correct: 0, score: 0, level: 'weak' },
    { topicId: 'top_5', topicName: '不定积分', total: 4, correct: 1, score: 25, level: 'weak' }
  ];
  const input = {
    rootTopics,
    topicMastery,
    examDate: futureDate(28),
    weeklyHours: 6,
    templateId: 'tpl_balanced',
    now: new Date()
  };
  const { weeks } = buildPlanWeeks(input);
  assert.equal(weeks.length, 4);

  // 每周任务结构完整
  for (const w of weeks) {
    assert.ok(w.weekNumber >= 1);
    assert.ok(w.focusTopicName);
    assert.ok(w.tasks.length >= 2);
    for (const t of w.tasks) {
      assert.ok(t.id && t.title && t.topicId !== undefined);
      assert.equal(t.completed, false);
    }
  }

  // 弱项（priority 最高的是 top_5 不定积分）应最先出现
  const firstWeekTopicIds = weeks[0].tasks.map((t) => t.topicId);
  assert.ok(firstWeekTopicIds.includes('top_5'));
  assert.equal(weeks[0].focusTopicName, '不定积分');

  // 确定性：相同输入两次结果完全一致
  const again = buildPlanWeeks(input);
  assert.deepEqual(again.weeks, weeks);
});

// ---------- 重点分析 ----------

test('analyzeFocus: 命中关键词、来源页、分数范围、确定性', () => {
  const rootTopics = [
    { id: 'top_2', name: '极限与连续', keywords: ['极限', '连续', '等价无穷小'] },
    { id: 'top_5', name: '不定积分', keywords: ['积分', '原函数', '换元'] }
  ];
  const pageTexts = [
    '第二章 极限与连续。极限的定义，极限的性质，连续的定义。',
    '本节讲等价无穷小与极限的计算。',
    '这里没有相关内容。'
  ];
  const items = analyzeFocus({ pageTexts, title: '极限复习课件', topics: rootTopics });
  assert.ok(items.length >= 1);
  const top = items[0];
  assert.equal(top.matchedTopicId, 'top_2');
  assert.ok(top.hitCount > 0);
  assert.ok(top.score >= 1 && top.score <= 100);
  assert.deepEqual(top.sourcePages, [1, 2]);
  assert.ok(top.snippet.length > 0);
  assert.equal(top.keyword, '极限');

  // 确定性：两次结果完全一致
  const again = analyzeFocus({ pageTexts, title: '极限复习课件', topics: rootTopics });
  assert.deepEqual(again, items);

  // 空文本 → 无重点
  assert.deepEqual(analyzeFocus({ pageTexts: ['   '], title: '', topics: rootTopics }), []);
});

// ---------- 通过率估算 ----------

test('computePassEstimate: 区间、把握度、概率范围', () => {
  const rootTopics = [
    { id: 'top_1', weight: 0.08 },
    { id: 'top_2', weight: 0.215 },
    { id: 'top_5', weight: 0.365 }
  ];
  const topicMastery = [
    { topicId: 'top_1', total: 4, correct: 4, score: 100 },
    { topicId: 'top_2', total: 4, correct: 2, score: 50 },
    { topicId: 'top_5', total: 4, correct: 1, score: 25 }
  ];
  const est = computePassEstimate({ topicMastery, rootTopics, targetScore: 60 });
  assert.ok(est);
  assert.ok(est.low <= est.predictedScore && est.predictedScore <= est.high);
  assert.ok(est.low >= 0 && est.high <= 100);
  assert.ok(['low', 'medium', 'high'].includes(est.confidence));
  assert.ok(est.targetChance >= 0 && est.targetChance <= 100);
  assert.equal(est.sampleSize, 12);

  assert.equal(computePassEstimate({ topicMastery: [], rootTopics }), null);
});

// ---------- 后端权重算法（锁定参数） ----------

test('computeWeightPayload: 0.6 试卷 + 0.4 题库、地板 0.05、归一化到 1、向上归组', () => {
  const tk = [
    { id: 'A', name: 'A', parentId: null, order: 1 },
    { id: 'B', name: 'B', parentId: null, order: 2 },
    { id: 'C', name: 'C', parentId: null, order: 3 },
    { id: 'b1', name: 'b1', parentId: 'B', order: 10 }
  ];
  const questions = [
    { topicId: 'A' }, { topicId: 'b1' }, { topicId: 'b1' }, { topicId: 'C' }
  ];
  const examItems = [
    { topicId: 'A' }, { topicId: 'A' }, { topicId: 'b1' }, { topicId: 'b1' }, { topicId: 'b1' }
  ];
  const p = computeWeightPayload({ topics: tk, questions, examItems });
  const byId = Object.fromEntries(p.weights.map((w) => [w.topicId, w]));

  // 试卷: A 2/5=0.4, B 3/5=0.6, C 0; 题库: A 1/4, B 2/4, C 1/4
  // raw: A = .6*.4 + .4*.25 = .34; B = .6*.6 + .4*.5 = .56; C = 0 + .4*.25 = .1 → sum=1
  assert.equal(byId.A.weight, 0.34);
  assert.equal(byId.B.weight, 0.56);
  assert.equal(byId.C.weight, 0.1);
  assert.equal(byId.B.examCount, 3); // 二级 b1 归入 B
  assert.equal(byId.B.bankCount, 2);
  assert.equal(byId.C.confidence, 'low'); // n=0 < 3
  assert.equal(byId.B.confidence, 'ok');
  const sum = p.weights.reduce((a, w) => a + w.weight, 0);
  assert.equal(Math.round(sum * 1000) / 1000, 1);
});

test('computeWeightPayload: 地板值 0.05 生效', () => {
  const tk = [
    { id: 'A', name: 'A', parentId: null, order: 1 },
    { id: 'B', name: 'B', parentId: null, order: 2 }
  ];
  const p = computeWeightPayload({
    topics: tk,
    questions: [{ topicId: 'A' }, { topicId: 'A' }],
    examItems: [{ topicId: 'A' }]
  });
  const byId = Object.fromEntries(p.weights.map((w) => [w.topicId, w]));
  // raw: A=1, B=0 -> B 抬到 0.05 -> normalize: A=1/1.05≈0.952, B=0.05/1.05≈0.048
  assert.equal(byId.B.weight, 0.048);
  assert.equal(byId.A.weight, 0.952);
});
