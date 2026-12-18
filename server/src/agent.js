// Agent 导入助手（只做导入阶段脏活）：
//   - 题目归类到知识点：有 LLM 配置走 OpenAI-compatible，无 Key / 失败走规则兜底
//   - 结果存入 llm_jobs 供追溯；未审核不写回 questions
import crypto from 'node:crypto';
import { db, nowIso, questionFromRow, topicFromRow, parseJson } from './db.js';

export const CLASSIFY_PROMPT_VERSION = 'classify-v1';

export function countOccurrences(text, kw) {
  if (!text || !kw) return 0;
  let n = 0;
  let idx = 0;
  while ((idx = text.indexOf(kw, idx)) !== -1) {
    n += 1;
    idx += kw.length;
  }
  return n;
}

/** 规则兜底归类：关键词命中计分（≥2 字关键词权重 ×2） */
export function ruleClassify(question, rootTopics) {
  const text = [
    question.stem || '',
    ...(question.options || []).map((o) => (o && o.text) || ''),
    question.explanation || ''
  ].join(' ');
  const scored = rootTopics
    .map((t) => {
      let score = 0;
      for (const kw of t.keywords || []) {
        score += countOccurrences(text, kw) * (kw.length >= 2 ? 2 : 1);
      }
      return { topicId: t.id, topicName: t.name, score };
    })
    .sort((a, b) => b.score - a.score);
  const [best, second] = scored;
  if (!best || best.score === 0) {
    return { topicId: null, topicName: null, score: 0, confidence: 0, method: 'rule' };
  }
  const margin = second && second.score > 0 ? (best.score - second.score) / best.score : 1;
  return {
    topicId: best.topicId,
    topicName: best.topicName,
    score: best.score,
    confidence: +Math.max(0, Math.min(1, margin)).toFixed(2),
    method: 'rule'
  };
}

function llmConfigFromEnv() {
  const apiKey = process.env.OPENAI_API_KEY;
  const baseUrl = (process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '');
  const model = process.env.OPENAI_MODEL || 'gpt-4o-mini';
  return apiKey ? { apiKey, baseUrl, model } : null;
}

async function llmClassify(question, rootTopics, cfg) {
  const topicList = rootTopics.map((t) => `${t.id} ${t.name}`).join('\n');
  const prompt = [
    '你是课程题库分类助手。根据题目内容把它归类到下面的一级知识点之一：',
    topicList,
    '',
    '题目：',
    question.stem,
    ...(question.options || []).map((o) => `${o.key}. ${o.text}`),
    '',
    '只返回 JSON：{"topicId": "top_x", "confidence": 0~1}'
  ].join('\n');

  const res = await fetch(`${cfg.baseUrl}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${cfg.apiKey}` },
    body: JSON.stringify({
      model: cfg.model,
      messages: [
        { role: 'system', content: '你只输出严格 JSON。' },
        { role: 'user', content: prompt }
      ],
      temperature: 0
    })
  });
  if (!res.ok) throw new Error(`LLM 请求失败: HTTP ${res.status}`);
  const data = await res.json();
  const content = data?.choices?.[0]?.message?.content || '';
  const match = content.match(/\{[\s\S]*\}/);
  if (!match) throw new Error('LLM 返回不是 JSON');
  const parsed = JSON.parse(match[0]);
  const hit = rootTopics.find((t) => t.id === parsed.topicId);
  if (!hit) throw new Error(`LLM 返回的 topicId 非法: ${parsed.topicId}`);
  return {
    topicId: hit.id,
    topicName: hit.name,
    score: null,
    confidence: typeof parsed.confidence === 'number' ? +Math.max(0, Math.min(1, parsed.confidence)).toFixed(2) : 0.5,
    method: 'llm'
  };
}

/**
 * 对给定题目跑归类任务，并记录 llm_jobs。
 * 返回 { jobId, method, results: [{questionId, topicId, topicName, confidence, method}] }
 */
export async function runClassify({ questionIds = [], useLlm = true } = {}) {
  if (!Array.isArray(questionIds) || questionIds.length === 0) {
    throw Object.assign(new Error('questionIds 必须是非空数组'), { status: 400 });
  }

  const ph = questionIds.map(() => '?').join(',');
  const rows = db.prepare(`SELECT * FROM questions WHERE id IN (${ph})`).all(...questionIds);
  const questions = rows.map(questionFromRow);
  if (questions.length === 0) {
    throw Object.assign(new Error('没有找到对应的题目'), { status: 404 });
  }

  const subjectId = questions[0].subjectId;
  const rootTopics = db
    .prepare('SELECT * FROM topics WHERE subjectId = ? AND (parentId IS NULL OR parentId = \'\')')
    .all(subjectId)
    .map(topicFromRow)
    .sort((a, b) => a.order - b.order);

  const cfg = useLlm ? llmConfigFromEnv() : null;
  const model = cfg ? cfg.model : 'rule';
  const results = [];
  let usedLlm = false;

  for (const q of questions) {
    let picked;
    if (cfg) {
      try {
        picked = await llmClassify(q, rootTopics, cfg);
        usedLlm = true;
      } catch (err) {
        const fallback = ruleClassify(q, rootTopics);
        picked = { ...fallback, method: 'rule_fallback', error: err.message };
      }
    } else {
      picked = ruleClassify(q, rootTopics);
    }
    results.push({
      questionId: q.id,
      stem: q.stem,
      currentTopicId: q.topicId,
      topicId: picked.topicId,
      topicName: picked.topicName,
      confidence: picked.confidence,
      method: picked.method,
      ...(picked.error ? { error: picked.error } : {})
    });
  }

  const jobId = `llm_${Date.now()}`;
  const inputHash = crypto
    .createHash('sha256')
    .update(JSON.stringify({ v: CLASSIFY_PROMPT_VERSION, questionIds }))
    .digest('hex')
    .slice(0, 16);
  const status = cfg ? (usedLlm ? 'done' : 'fallback') : 'rule';

  db.prepare(
    `INSERT INTO llm_jobs (id, kind, inputHash, model, promptVersion, status, input, output, cost, createdAt)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    jobId, 'classify', inputHash, model, CLASSIFY_PROMPT_VERSION, status,
    JSON.stringify({ questionIds }), JSON.stringify(results), 0, nowIso()
  );

  return { jobId, method: status, model, results };
}

export function listLlmJobs(limit = 50) {
  return db
    .prepare('SELECT id, kind, inputHash, model, promptVersion, status, createdAt FROM llm_jobs ORDER BY createdAt DESC LIMIT ?')
    .all(limit)
    .map((r) => ({ ...r, output: undefined }));
}
