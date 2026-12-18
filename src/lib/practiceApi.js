// 链路 A：判分 + 错题本
import { db, uid } from './db.js';
import { gradeQuestion } from './rules.js';
import { getQuestionById } from './content.js';

export async function submitAnswer({ questionId, userAnswer, mode = 'practice', sessionId } = {}) {
  const question = await getQuestionById(questionId);
  if (!question) throw new Error('题目不存在');

  const isCorrect = gradeQuestion(question, userAnswer);
  const now = new Date().toISOString();
  const sid = sessionId || `sess_${Date.now()}`;

  const record = {
    id: uid('rec'),
    questionId,
    subjectId: question.subjectId,
    topicId: question.topicId,
    sessionId: sid,
    mode,
    userAnswer,
    isCorrect,
    createdAt: now
  };
  await db.practiceRecords.put(record);

  const existing = await db.wrongBook.get(questionId);
  let entry = existing || null;
  let addedToWrongBook = false;

  if (!isCorrect) {
    const base = existing || {
      questionId,
      subjectId: question.subjectId,
      topicId: question.topicId,
      wrongCount: 0,
      consecutiveCorrect: 0,
      status: 'active',
      lastUserAnswer: '',
      updatedAt: ''
    };
    entry = {
      ...base,
      wrongCount: (base.wrongCount || 0) + 1,
      consecutiveCorrect: 0,
      status: 'active',
      lastUserAnswer: userAnswer,
      updatedAt: now
    };
    await db.wrongBook.put(entry);
    addedToWrongBook = true;
  } else if (existing && mode === 'wrong_retry') {
    // 只有错题重练（wrong_retry）的答对才算连对，避免刷原题洗掉错题
    const consecutive = (existing.consecutiveCorrect || 0) + 1;
    entry = {
      ...existing,
      consecutiveCorrect: consecutive,
      status: consecutive >= 2 ? 'mastered' : existing.status,
      lastUserAnswer: userAnswer,
      updatedAt: now
    };
    await db.wrongBook.put(entry);
  }

  return {
    questionId,
    isCorrect,
    correctAnswer: question.answer,
    explanation: question.explanation,
    addedToWrongBook,
    wrongBookEntry: entry
  };
}

export async function listWrongQuestions(filters = {}) {
  const { subjectId, topicId, onlyActive = true } = filters || {};
  let entries = await db.wrongBook.toArray();
  if (onlyActive !== false) entries = entries.filter((e) => e.status === 'active');
  if (subjectId) entries = entries.filter((e) => e.subjectId === subjectId);
  if (topicId) entries = entries.filter((e) => e.topicId === topicId);
  entries.sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));

  const out = [];
  for (const e of entries) {
    const question = await db.questions.get(e.questionId);
    if (question) out.push({ ...e, question });
  }
  return out;
}

export async function getWrongBookStats(subjectId) {
  let entries = await db.wrongBook.toArray();
  if (subjectId) entries = entries.filter((e) => e.subjectId === subjectId);
  const activeCount = entries.filter((e) => e.status === 'active').length;
  const masteredCount = entries.filter((e) => e.status === 'mastered').length;
  return { total: entries.length, activeCount, masteredCount };
}
