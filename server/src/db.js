// SQLite 数据层（Node 24 内置 node:sqlite，无原生编译依赖）
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = process.env.REVIEW_DATA_DIR || path.join(__dirname, '..', 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });
const DB_PATH = process.env.REVIEW_DB_PATH || path.join(DATA_DIR, 'review.db');

export const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = WAL;');

export function createSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS subjects (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      shortName TEXT,
      description TEXT,
      isPrimary INTEGER DEFAULT 0,
      status TEXT DEFAULT 'active',
      questionCount INTEGER DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS topics (
      id TEXT PRIMARY KEY,
      subjectId TEXT NOT NULL,
      parentId TEXT,
      name TEXT NOT NULL,
      weight REAL DEFAULT 0,
      "order" INTEGER DEFAULT 0,
      keywords TEXT DEFAULT '[]'
    );

    CREATE TABLE IF NOT EXISTS questions (
      id TEXT PRIMARY KEY,
      subjectId TEXT NOT NULL,
      topicId TEXT,
      type TEXT NOT NULL,
      difficulty INTEGER DEFAULT 1,
      year TEXT,
      stem TEXT,
      options TEXT DEFAULT '[]',
      answer TEXT,
      explanation TEXT,
      sourceRef TEXT
    );

    CREATE TABLE IF NOT EXISTS diagnostic_papers (
      id TEXT PRIMARY KEY,
      subjectId TEXT NOT NULL,
      title TEXT,
      durationMinutes INTEGER,
      questionIds TEXT DEFAULT '[]'
    );

    CREATE TABLE IF NOT EXISTS exam_papers (
      id TEXT PRIMARY KEY,
      subjectId TEXT NOT NULL,
      title TEXT,
      year TEXT,
      sourceRef TEXT
    );

    CREATE TABLE IF NOT EXISTS exam_paper_questions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      paperId TEXT NOT NULL,
      questionId TEXT,
      topicId TEXT,
      seq INTEGER
    );

    CREATE TABLE IF NOT EXISTS analysis_snapshots (
      id TEXT PRIMARY KEY,
      subjectId TEXT NOT NULL,
      datasetVersion INTEGER DEFAULT 0,
      methodVersion TEXT,
      payload TEXT,
      createdAt TEXT
    );

    CREATE TABLE IF NOT EXISTS dataset_versions (
      subjectId TEXT PRIMARY KEY,
      version INTEGER DEFAULT 0,
      updatedAt TEXT
    );

    CREATE TABLE IF NOT EXISTS import_jobs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      kind TEXT,
      subjectId TEXT,
      filename TEXT,
      status TEXT,
      report TEXT,
      createdAt TEXT
    );

    CREATE TABLE IF NOT EXISTS llm_jobs (
      id TEXT PRIMARY KEY,
      kind TEXT,
      inputHash TEXT,
      model TEXT,
      promptVersion TEXT,
      status TEXT,
      input TEXT,
      output TEXT,
      cost REAL DEFAULT 0,
      createdAt TEXT
    );

    CREATE INDEX IF NOT EXISTS idx_topics_subject ON topics(subjectId);
    CREATE INDEX IF NOT EXISTS idx_questions_subject ON questions(subjectId);
    CREATE INDEX IF NOT EXISTS idx_questions_topic ON questions(topicId);
    CREATE INDEX IF NOT EXISTS idx_exam_items_paper ON exam_paper_questions(paperId);
    CREATE INDEX IF NOT EXISTS idx_snapshots_subject ON analysis_snapshots(subjectId, createdAt);
  `);
}

export function nowIso() {
  return new Date().toISOString();
}

export function parseJson(text, fallback) {
  if (text === null || text === undefined) return fallback;
  try {
    return JSON.parse(text);
  } catch {
    return fallback;
  }
}

export function subjectFromRow(row) {
  if (!row) return null;
  return { ...row, isPrimary: !!row.isPrimary };
}

export function topicFromRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    subjectId: row.subjectId,
    parentId: row.parentId ?? null,
    name: row.name,
    weight: Number(row.weight) || 0,
    order: Number(row.order) || 0,
    keywords: parseJson(row.keywords, [])
  };
}

export function questionFromRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    subjectId: row.subjectId,
    topicId: row.topicId,
    type: row.type,
    difficulty: Number(row.difficulty) || 1,
    year: row.year,
    stem: row.stem,
    options: parseJson(row.options, []),
    answer: parseJson(row.answer, null),
    explanation: row.explanation,
    sourceRef: row.sourceRef
  };
}

export function paperFromRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    subjectId: row.subjectId,
    title: row.title,
    durationMinutes: row.durationMinutes,
    questionIds: parseJson(row.questionIds, [])
  };
}

export function getDatasetVersion(subjectId) {
  const row = db.prepare('SELECT version FROM dataset_versions WHERE subjectId = ?').get(subjectId);
  return row ? row.version : 0;
}

export function bumpDatasetVersion(subjectId) {
  const next = getDatasetVersion(subjectId) + 1;
  db.prepare(
    `INSERT INTO dataset_versions (subjectId, version, updatedAt) VALUES (?, ?, ?)
     ON CONFLICT(subjectId) DO UPDATE SET version = excluded.version, updatedAt = excluded.updatedAt`
  ).run(subjectId, next, nowIso());
  return next;
}
