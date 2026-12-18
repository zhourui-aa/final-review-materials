// 数据层集成测试：用 fake-indexeddb 跑真实 Dexie 流程
import 'fake-indexeddb/auto';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const seed = JSON.parse(fs.readFileSync(new URL('../public/seed.json', import.meta.url), 'utf8'));
const ds = seed.datasets[0];
const SID = ds.subject.id;

const content = await import('../src/lib/content.js');
const practice = await import('../src/lib/practiceApi.js');
const diagnostic = await import('../src/lib/diagnosticApi.js');
const material = await import('../src/lib/materialApi.js');
const demo = await import('../src/lib/demoPackageApi.js');

await content.applyDataset(ds);

test('内容层：applyDataset 后基础查询可用', async () => {
  const subjects = await content.listSubjects();
  assert.ok(subjects.some((s) => s.id === SID));

  const topics = await content.getTopicTree(SID);
  assert.equal(topics.length, 26);
  assert.equal(topics.filter((t) => !t.parentId).length, 5);

  // 传一级知识点应包含其二级子节点的题
  const qs = await content.listQuestions({ subjectId: SID, topicId: 'top_2' });
  assert.equal(qs.length, 6);
  assert.ok(qs.every((q) => q.topicId.startsWith('sec_') || q.topicId === 'top_2'));

  const one = await content.getQuestionById('q_001');
  assert.equal(one.answer, 'A');

  const weights = await content.getWeightSnapshot(SID);
  assert.equal(weights.weights.length, 5);
});

test('链路 A：判分 + 错题本流转（连对 2 次 mastered）', async () => {
  // 答错 → 入错题本
  const r1 = await practice.submitAnswer({ questionId: 'q_001', userAnswer: 'B', mode: 'practice' });
  assert.equal(r1.isCorrect, false);
  assert.equal(r1.addedToWrongBook, true);
  assert.equal(r1.wrongBookEntry.wrongCount, 1);

  // 普通练习答对 → 不算连对
  const r2 = await practice.submitAnswer({ questionId: 'q_001', userAnswer: 'A', mode: 'practice' });
  assert.equal(r2.isCorrect, true);
  let stats = await practice.getWrongBookStats(SID);
  assert.equal(stats.activeCount, 1);
  const activeList = await practice.listWrongQuestions({ subjectId: SID });
  assert.equal(activeList.length, 1);
  assert.equal(activeList[0].consecutiveCorrect, 0);
  assert.ok(activeList[0].question && activeList[0].question.id === 'q_001');

  // 错题重练答对 1 次 → 仍 active
  const r3 = await practice.submitAnswer({ questionId: 'q_001', userAnswer: 'A', mode: 'wrong_retry' });
  assert.equal(r3.wrongBookEntry.consecutiveCorrect, 1);
  assert.equal(r3.wrongBookEntry.status, 'active');

  // 错题重练答对第 2 次 → mastered
  const r4 = await practice.submitAnswer({ questionId: 'q_001', userAnswer: 'A', mode: 'wrong_retry' });
  assert.equal(r4.wrongBookEntry.consecutiveCorrect, 2);
  assert.equal(r4.wrongBookEntry.status, 'mastered');

  stats = await practice.getWrongBookStats(SID);
  assert.equal(stats.total, 1);
  assert.equal(stats.activeCount, 0);
  assert.equal(stats.masteredCount, 1);

  const activeAfter = await practice.listWrongQuestions({ subjectId: SID });
  assert.equal(activeAfter.length, 0);
  const allAfter = await practice.listWrongQuestions({ subjectId: SID, onlyActive: false });
  assert.equal(allAfter.length, 1);

  // 重练答错 → 连对清零、wrongCount +1
  const r5 = await practice.submitAnswer({ questionId: 'q_001', userAnswer: 'B', mode: 'wrong_retry' });
  assert.equal(r5.wrongBookEntry.consecutiveCorrect, 0);
  assert.equal(r5.wrongBookEntry.wrongCount, 2);
  assert.equal(r5.wrongBookEntry.status, 'active');
});

test('链路 B：诊断交卷 → 画像 → 计划 → 打卡', async () => {
  const paper = await diagnostic.getDiagnosticPaper('diag_paper_1');
  assert.equal(paper.questions.length, 20);

  // 全部答对
  const answers = {};
  for (const q of paper.questions) answers[q.id] = q.answer;

  const attempt = await diagnostic.submitDiagnosticPaper({ paperId: 'diag_paper_1', answers, durationSec: 600 });
  assert.equal(attempt.score, 100);
  assert.equal(attempt.correctCount, 20);
  assert.equal(attempt.totalCount, 20);
  assert.equal(attempt.topicMastery.length, 5);
  assert.ok(attempt.topicMastery.every((m) => m.score === 100 && m.level === 'strong' && m.total === 4));
  assert.equal(attempt.details.length, 20);

  const latest = await diagnostic.getDiagnosticAttempt('latest');
  assert.equal(latest.id, attempt.id);

  // 构造未来考试日期（+21 天）
  const d = new Date(Date.now() + 21 * 86400000);
  const pad = (n) => String(n).padStart(2, '0');
  const examDate = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

  const plan = await diagnostic.generateStudyPlan({
    attemptId: attempt.id,
    subjectId: SID,
    targetScore: 85,
    examDate,
    weeklyHours: 6,
    templateId: 'tpl_balanced'
  });
  assert.ok(plan.weeks.length >= 1);
  assert.ok(plan.weeks[0].tasks.length >= 2);
  assert.ok(plan.weeks[0].tasks[0].id && plan.weeks[0].tasks[0].title);

  const active = await diagnostic.getActiveStudyPlan(SID);
  assert.equal(active.id, plan.id);

  // 打卡
  const wt = plan.weeks[0];
  const task = wt.tasks[0];
  const updated = await diagnostic.togglePlanTask({
    planId: plan.id,
    weekNumber: wt.weekNumber,
    taskId: task.id,
    completed: true
  });
  const updatedTask = updated.weeks[0].tasks.find((t) => t.id === task.id);
  assert.equal(updatedTask.completed, true);

  // 校验：过去日期应报错
  await assert.rejects(
    diagnostic.generateStudyPlan({ subjectId: SID, targetScore: 80, examDate: '2020-01-01', weeklyHours: 4 }),
    /考试日期必须晚于今天/
  );
  // 校验：每周时长必须 > 0
  await assert.rejects(
    diagnostic.generateStudyPlan({ subjectId: SID, targetScore: 80, examDate, weeklyHours: 0 }),
    /每周可投入时长必须大于 0/
  );
});

test('链路 C：粘贴文本分析 → 重点清单', async () => {
  const text = '第二章 极限与连续。极限的定义与性质，连续的定义，等价无穷小。不定积分与原函数的基本概念，换元积分法。';
  const m = await material.parseAndAnalyzeMaterial({ rawText: text, title: '复习讲义', subjectId: SID });
  assert.ok(m.id.startsWith('mat_'));
  assert.equal(m.format, 'txt');
  assert.ok(m.focusItems.length >= 1);
  assert.ok(m.focusItems.every((f) => f.score >= 1 && f.score <= 100 && f.matchedTopicId));
  assert.ok(m.focusItems.some((f) => f.matchedTopicId === 'top_5'));

  const list = await material.listMaterials(SID);
  assert.ok(list.length >= 4); // 3 份内置 + 1 份上传
  const again = await material.getMaterialFocus(m.id);
  assert.equal(again.id, m.id);

  // 空文本应报友好错误
  await assert.rejects(
    material.parseAndAnalyzeMaterial({ rawText: '   ', subjectId: SID }),
    /请选择一个文件/
  );
});

test('演示包：导出不含 API Key、导入恢复、重置', async () => {
  const pkg = await demo.exportDemoPackage();
  assert.equal(pkg.version, 1);
  assert.ok(pkg.data.wrongBook.length >= 1);
  assert.ok(!JSON.stringify(pkg).includes('apiKey'));
  assert.equal(pkg.data.llmConfig, undefined);

  const beforeResetWrong = pkg.data.wrongBook.length;

  const reset = await demo.resetToSeed();
  assert.equal(reset.reset, true);
  assert.equal((await practice.getWrongBookStats(SID)).total, 0);

  const imported = await demo.importDemoPackage(JSON.stringify(pkg));
  assert.equal(imported.wrongCount, beforeResetWrong);
  assert.equal((await practice.getWrongBookStats(SID)).total, beforeResetWrong);

  // 非法结构
  await assert.rejects(demo.importDemoPackage('{"foo":1}'), /演示包结构不正确/);
});
