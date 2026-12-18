// 模型调用与规则兜底：用户自填 Key 浏览器直连 OpenAI-compatible 接口
// 失败/未填 Key/断网/超限/格式错误 → 自动退回规则结果（source: 'rule_fallback'）
import { db } from './db.js';
import { store } from '../core/store.js';

function normalizeBaseUrl(u) {
  return String(u || '').trim().replace(/\/+$/, '') || 'https://api.openai.com/v1';
}

function hashKey(obj) {
  const s = JSON.stringify(obj);
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
  return `llm_${h.toString(36)}_${s.length}`;
}

function parseJsonLoose(text) {
  const m = String(text || '').match(/\{[\s\S]*\}|\[[\s\S]*\]/);
  if (!m) throw new Error('返回内容不是 JSON');
  return JSON.parse(m[0]);
}

export async function testLlmConnection({ baseUrl, apiKey, model } = {}) {
  if (!apiKey) return { ok: false, message: '请先填写 API Key' };
  try {
    const res = await fetch(`${normalizeBaseUrl(baseUrl)}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: model || 'gpt-4o-mini',
        messages: [{ role: 'user', content: 'ping' }],
        max_tokens: 8
      })
    });
    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      return { ok: false, message: `连接失败：HTTP ${res.status} ${txt.slice(0, 120)}` };
    }
    return { ok: true, message: '连接成功' };
  } catch (err) {
    return { ok: false, message: `连接失败：${err?.message || '网络错误'}` };
  }
}

async function callLLM(cfg, messages) {
  const res = await fetch(`${normalizeBaseUrl(cfg.baseUrl)}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${cfg.apiKey}` },
    body: JSON.stringify({ model: cfg.model || 'gpt-4o-mini', messages, temperature: 0.2 })
  });
  if (!res.ok) throw new Error(`模型服务返回 HTTP ${res.status}`);
  const data = await res.json();
  const content = data?.choices?.[0]?.message?.content;
  if (!content) throw new Error('模型返回为空');
  return content;
}

async function runEnhance({ kind, cacheFields, prompt, validate, fallback, llmConfig, llmUsage }) {
  const cfg = llmConfig || {};
  const fb = (reason) => ({ source: 'rule_fallback', ...fallback(), fallbackReason: reason });

  if (!cfg.enabled) return fb('未开启模型增强');
  if (!cfg.apiKey) return fb('未填写 API Key');
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return fb('当前处于离线状态');

  const usage = llmUsage || store.getState().llmUsage;
  const dailyLimit = Number(cfg.dailyLimit) || 20;
  if (usage && usage.count >= dailyLimit) return fb('今日模型调用次数已达上限');

  const cacheKey = hashKey({ kind, ...cacheFields });
  const cached = await db.llmCache.get(cacheKey).catch(() => null);
  if (cached?.result) return { source: 'llm', ...cached.result, cached: true };

  const maxChars = Number(cfg.maxChars) || 6000;
  if (prompt.length > maxChars) return fb('发送内容超过单次字符上限');

  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const content = await callLLM(cfg, [
        { role: 'system', content: '你是学习助手。只返回严格 JSON，不要输出多余文字。' },
        { role: 'user', content: prompt }
      ]);
      const obj = parseJsonLoose(content);
      const result = validate(obj);
      if (!result) throw new Error('返回格式不符合要求');
      await db.llmCache.put({ cacheKey, createdAt: new Date().toISOString(), result });
      try { store.bumpLlmUsage(); } catch { /* ignore */ }
      return { source: 'llm', ...result };
    } catch (err) {
      if (attempt === 2) return fb(`模型返回异常：${err?.message || err}`);
    }
  }
  return fb('模型调用失败');
}

// ---------------- 三项增强（各有规则兜底文案） ----------------

function ruleDiagnostic(attempt) {
  const weak = (attempt.topicMastery || []).filter((m) => m.level === 'weak').map((m) => m.topicName);
  const strong = (attempt.topicMastery || []).filter((m) => m.level === 'strong').map((m) => m.topicName);
  const summary =
    `本次诊断得分 ${attempt.score} 分（答对 ${attempt.correctCount}/${attempt.totalCount} 题）。` +
    (weak.length ? `薄弱知识点：${weak.join('、')}，建议优先复习。` : '各知识点掌握较均衡。');
  const suggestions = [
    ...weak.slice(0, 3).map((name) => `优先复习「${name}」：重做错题并完成对应知识点练习`),
    strong.length ? `保持「${strong.join('、')}」的练习手感` : '先把五维知识框架完整过一遍',
    '按每周学习计划打卡推进'
  ];
  return { summary, suggestions };
}

function rulePlanAdvice(plan) {
  const weeks = plan?.weeks || [];
  const weeklyTips = weeks.slice(0, 4).map(
    (w) => `第 ${w.weekNumber} 周（${w.focusTopicName}）：完成 ${w.tasks.length} 个任务，优先处理「重点」类任务`
  );
  if (!weeklyTips.length) weeklyTips.push('按周计划推进，每天保持固定学习时长');
  return { weeklyTips };
}

function ruleMaterialSummary(material) {
  const items = material?.focusItems || [];
  const highlights = items.slice(0, 3).map(
    (f) => `${f.keyword}（重点度 ${f.score}，出现 ${f.hitCount} 次，来源第 ${f.sourcePages?.join('、') || '-'} 页）`
  );
  if (!highlights.length) highlights.push('未识别到明确重点，建议检查资料文本是否可读');
  return { highlights };
}

export async function enhanceDiagnosticReport({ attempt, llmConfig, llmUsage } = {}) {
  if (!attempt) throw new Error('缺少诊断结果');
  const fallback = () => ruleDiagnostic(attempt);
  const prompt = [
    '请根据下面的诊断结果，给出简短学习总结与 3 条复习建议。',
    '只返回 JSON：{"summary": "不超过 120 字的总结", "suggestions": ["建议1", "建议2", "建议3"]}',
    `诊断结果：${JSON.stringify({ score: attempt.score, correctCount: attempt.correctCount, totalCount: attempt.totalCount, topicMastery: attempt.topicMastery })}`
  ].join('\n');

  return runEnhance({
    kind: 'diag',
    cacheFields: { attemptId: attempt.id, score: attempt.score, topicMastery: attempt.topicMastery },
    prompt,
    validate: (o) => (o && typeof o.summary === 'string' && Array.isArray(o.suggestions)
      ? { summary: o.summary, suggestions: o.suggestions.map(String) }
      : null),
    fallback,
    llmConfig,
    llmUsage
  });
}

export async function enhancePlanAdvice({ plan, llmConfig, llmUsage } = {}) {
  if (!plan) throw new Error('缺少学习计划');
  const fallback = () => rulePlanAdvice(plan);
  const prompt = [
    '请根据下面的周学习计划，为每周给出一句可执行的学习建议。',
    '只返回 JSON：{"weeklyTips": ["第 1 周建议", "..."]}',
    `学习计划：${JSON.stringify({ targetScore: plan.targetScore, examDate: plan.examDate, weeklyHours: plan.weeklyHours, weeks: (plan.weeks || []).map((w) => ({ weekNumber: w.weekNumber, focusTopicName: w.focusTopicName, tasks: (w.tasks || []).map((t) => t.title) })) })}`
  ].join('\n');

  return runEnhance({
    kind: 'plan',
    cacheFields: { planId: plan.id, weeks: (plan.weeks || []).map((w) => w.tasks?.length) },
    prompt,
    validate: (o) => (o && Array.isArray(o.weeklyTips) ? { weeklyTips: o.weeklyTips.map(String) } : null),
    fallback,
    llmConfig,
    llmUsage
  });
}

export async function enhanceMaterialSummary({ material, llmConfig, llmUsage } = {}) {
  if (!material) throw new Error('缺少资料分析结果');
  const fallback = () => ruleMaterialSummary(material);
  const prompt = [
    '请根据下面的资料重点清单，归纳出 3 条最重要的复习提示。',
    '只返回 JSON：{"highlights": ["提示1", "提示2", "提示3"]}',
    `资料：${JSON.stringify({ title: material.title, focusItems: material.focusItems })}`
  ].join('\n');

  return runEnhance({
    kind: 'material',
    cacheFields: { materialId: material.id, focusItems: material.focusItems },
    prompt,
    validate: (o) => (o && Array.isArray(o.highlights) ? { highlights: o.highlights.map(String) } : null),
    fallback,
    llmConfig,
    llmUsage
  });
}
