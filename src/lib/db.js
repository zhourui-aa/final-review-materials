// Dexie（IndexedDB）表结构：10 张表（内容缓存 4 张 + 用户数据 6 张）
import Dexie from 'dexie';

export const db = new Dexie('final_review_db');

db.version(1).stores({
  subjects: 'id, isPrimary, status',
  topics: 'id, subjectId, parentId, order',
  questions: 'id, subjectId, topicId, type, year, difficulty',
  practiceRecords: 'id, questionId, subjectId, topicId, sessionId, createdAt',
  wrongBook: 'questionId, subjectId, topicId, status',
  diagnosticPapers: 'id, subjectId',
  diagnosticAttempts: 'id, paperId, subjectId, createdAt',
  studyPlans: 'id, subjectId, attemptId, createdAt',
  materials: 'id, subjectId, uploadedAt',
  llmCache: 'cacheKey, createdAt'
});

/** 用户数据表（演示包导出/重置用） */
export const USER_TABLES = [
  'practiceRecords',
  'wrongBook',
  'diagnosticAttempts',
  'studyPlans',
  'materials',
  'llmCache'
];

export function uid(prefix) {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}
