// 链路 B：诊断测评、能力画像、学习计划与打卡
import { db, uid } from './db.js';
import { gradeQuestion, buildTopicMastery, buildRootMapper, buildPlanWeeks } from './rules.js';
import { getTopicTree } from './content.js';

// ---------------- 诊断卷 ----------------

export async function listDiagnosticPapers(subjectId) {
  let rows = await db.diagnosticPapers.toArray();
  if (subjectId) rows = rows.filter((p) => p.subjectId === subjectId);
  rows.sort((a, b) => String(a.id).localeCompare(String(b.id)));
  return rows;
}

export async function getDiagnosticPaper(paperId) {
  const paper = await db.diagnosticPapers.get(paperId);
  if (!paper) throw new Error('诊断卷不存在');
  const questions = [];
  for (const qid of paper.questionIds || []) {
    const q = await db.questions.get(qid);
    if (q) questions.push(q);
  }
  return { ...paper, questions };
}

export async function submitDiagnosticPaper({ paperId, answers = {}, durationSec } = {}) {
  const paper = await getDiagnosticPaper(paperId);
  const questions = paper.questions;
  if (!questions.length) throw new Error('诊断卷没有题目');

  const details = questions.map((q) => {
    const userAnswer = answers[q.id] ?? '';
    const isCorrect = gradeQuestion(q, userAnswer);
    return {
      questionId: q.id,
      topicId: q.topicId,
      userAnswer,
      correctAnswer: q.answer,
      isCorrect
    };
  });

  const totalCount = questions.length;
  const correctCount = details.filter((d) => d.isCorrect).length;
  const score = Math.round((correctCount / totalCount) * 100);

  const topics = await getTopicTree(paper.subjectId);
  const rootTopics = topics.filter((t) => !t.parentId).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  const rootOf = buildRootMapper(topics);
  const topicMastery = buildTopicMastery({ rootTopics, details, rootOf });

  const attempt = {
    id: uid('attempt'),
    paperId,
    subjectId: paper.subjectId,
    score,
    correctCount,
    totalCount,
    durationSec: durationSec ?? null,
    topicMastery,
    details,
    createdAt: new Date().toISOString()
  };
  await db.diagnosticAttempts.put(attempt);
  return attempt;
}

export async function getDiagnosticAttempt(attemptId) {
  if (!attemptId || attemptId === 'latest') {
    const all = await db.diagnosticAttempts.toArray();
    if (!all.length) return null;
    all.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    return all[0];
  }
  return (await db.diagnosticAttempts.get(attemptId)) || null;
}

// ---------------- 学习计划 ----------------

export async function generateStudyPlan(input = {}) {
  const { attemptId, subjectId, targetScore, examDate, weeklyHours, currentLevel, templateId } = input;
  if (!subjectId) throw new Error('缺少学科 subjectId');
  if (!examDate) throw new Error('请填写考试日期');
  if (Number.isNaN(new Date(examDate).getTime())) throw new Error('考试日期格式不正确');
  if (!(Number(weeklyHours) > 0)) throw new Error('每周可投入时长必须大于 0');
  const target = Number(targetScore);
  if (Number.isNaN(target) || target < 0 || target > 100) throw new Error('目标分数需在 0~100 之间');

  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const todayStr = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const examMidnight = new Date(`${examDate}T00:00:00`);
  if (Number.isNaN(examMidnight.getTime()) || examDate <= todayStr) {
    throw new Error('考试日期必须晚于今天');
  }

  // 取诊断画像（指定 attempt 或最近一次）
  let attempt = null;
  if (attemptId) {
    attempt = await db.diagnosticAttempts.get(attemptId);
  } else {
    const all = (await db.diagnosticAttempts.where('subjectId').equals(subjectId).toArray());
    all.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    attempt = all[0] || null;
  }

  const topics = await getTopicTree(subjectId);
  const rootTopics = topics.filter((t) => !t.parentId).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  const topicMastery = attempt?.topicMastery || rootTopics.map((t) => ({
    topicId: t.id,
    topicName: t.name,
    total: 0,
    correct: 0,
    score: null,
    level: 'untested'
  }));

  const { weeks } = buildPlanWeeks({
    rootTopics,
    topicMastery,
    examDate,
    weeklyHours: Number(weeklyHours),
    templateId: templateId || 'tpl_balanced',
    now
  });

  const derivedLevel = attempt
    ? (attempt.score >= 80 ? 'strong' : attempt.score >= 60 ? 'medium' : 'weak')
    : 'medium';

  const iso = new Date().toISOString();
  const plan = {
    id: uid('plan'),
    subjectId,
    attemptId: attempt?.id || null,
    targetScore: target,
    examDate,
    weeklyHours: Number(weeklyHours),
    currentLevel: currentLevel || derivedLevel,
    templateId: templateId || 'tpl_balanced',
    weeks,
    createdAt: iso,
    updatedAt: iso
  };
  await db.studyPlans.put(plan);
  return plan;
}

export async function getActiveStudyPlan(subjectId) {
  let all = await db.studyPlans.toArray();
  if (subjectId) all = all.filter((p) => p.subjectId === subjectId);
  if (!all.length) return null;
  all.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  return all[0];
}

export async function togglePlanTask({ planId, weekNumber, taskId, completed } = {}) {
  const plan = await db.studyPlans.get(planId);
  if (!plan) throw new Error('学习计划不存在');
  const week = (plan.weeks || []).find((w) => Number(w.weekNumber) === Number(weekNumber));
  if (!week) throw new Error('周次不存在');
  const task = (week.tasks || []).find((t) => t.id === taskId);
  if (!task) throw new Error('任务不存在');

  task.completed = completed === undefined ? !task.completed : !!completed;
  plan.updatedAt = new Date().toISOString();
  await db.studyPlans.put(plan);
  return plan;
}
