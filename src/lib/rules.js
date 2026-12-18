// 前端数据层用到的纯函数：
//   - 判分 / 根映射 / 通过率估算 → 复用独立掌握度引擎 engine/（唯一实现）
//   - 单卷画像聚合 / 计划生成 / 重点分析 → 仍留在本文件（页面侧展示逻辑）
import { buildRootMapper } from '../../engine/index.js';

export { normalizeText, gradeQuestion, buildRootMapper, computePassEstimate } from '../../engine/index.js';

/** 单张诊断卷的按一级知识点聚合（契约 topicMastery 结构：不加难度权重，按题数比例） */
export function buildTopicMastery({ rootTopics = [], details = [], rootOf }) {
  const toRoot = rootOf || buildRootMapper(rootTopics);
  const stats = new Map(rootTopics.map((t) => [t.id, { total: 0, correct: 0 }]));

  for (const d of details) {
    const root = toRoot(d.topicId);
    if (!root || !stats.has(root)) continue;
    const s = stats.get(root);
    s.total += 1;
    if (d.isCorrect) s.correct += 1;
  }

  return rootTopics.map((t) => {
    const s = stats.get(t.id);
    const score = s.total ? Math.round((s.correct / s.total) * 100) : null;
    const level = score === null ? 'untested' : score >= 80 ? 'strong' : score >= 60 ? 'medium' : 'weak';
    return { topicId: t.id, topicName: t.name, total: s.total, correct: s.correct, score, level };
  });
}

// ---------------- 计划生成规则引擎 ----------------

export const PLAN_TEMPLATES = {
  tpl_balanced: {
    id: 'tpl_balanced',
    name: '均衡推进',
    quotas: { weak: 3, medium: 2, strong: 1 },
    labels: ['重点突破', '专项练习', '错题巩固', '保持题感']
  },
  tpl_weak_first: {
    id: 'tpl_weak_first',
    name: '弱项突击',
    quotas: { weak: 4, medium: 2, strong: 1 },
    labels: ['弱项攻坚', '专项练习', '错题巩固', '阶段回顾']
  },
  tpl_sprint: {
    id: 'tpl_sprint',
    name: '考前冲刺',
    quotas: { weak: 2, medium: 2, strong: 1 },
    labels: ['冲刺突破', '限时训练', '真题演练', '查漏补缺']
  }
};

export function computeWeeksCount(examDate, now = new Date()) {
  const exam = new Date(`${examDate}T00:00:00`);
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const days = Math.max(1, Math.ceil((exam.getTime() - start.getTime()) / 86400000));
  return Math.max(1, Math.min(12, Math.ceil(days / 7)));
}

export function buildPlanWeeks({
  rootTopics = [],
  topicMastery = [],
  examDate,
  weeklyHours = 6,
  templateId = 'tpl_balanced',
  now = new Date()
}) {
  const tpl = PLAN_TEMPLATES[templateId] || PLAN_TEMPLATES.tpl_balanced;
  const weeksCount = computeWeeksCount(examDate, now);
  const masteryMap = new Map((topicMastery || []).map((m) => [m.topicId, m]));

  const ordered = rootTopics
    .map((t) => {
      const m = masteryMap.get(t.id);
      const score = m && m.score !== null && m.score !== undefined ? m.score : 50;
      const level = m && m.level && m.level !== 'untested'
        ? m.level
        : score >= 80 ? 'strong' : score >= 60 ? 'medium' : 'weak';
      const weight = Number(t.weight) > 0 ? Number(t.weight) : 1 / Math.max(1, rootTopics.length);
      return {
        topicId: t.id,
        topicName: t.name,
        score,
        level,
        weight,
        priority: +(weight * (100 - score)).toFixed(4)
      };
    })
    .sort((a, b) => b.priority - a.priority || String(a.topicId).localeCompare(String(b.topicId)));

  const tasksPerWeek = Math.max(2, Math.min(6, Math.round(weeklyHours / 2) || 2));
  const capacity = weeksCount * tasksPerWeek;

  const pool = [];
  for (const it of ordered) {
    const quota = tpl.quotas[it.level] ?? 1;
    for (let k = 0; k < quota; k++) {
      pool.push({ topicId: it.topicId, topicName: it.topicName, label: tpl.labels[k % tpl.labels.length] });
    }
  }
  if (pool.length === 0) {
    pool.push({ topicId: null, topicName: '综合复习', label: tpl.labels[0] });
  }

  const filled = [];
  for (let i = 0; i < capacity; i++) {
    const base = pool[i % pool.length];
    const round = Math.floor(i / pool.length);
    const label = round === 0 ? base.label : round % 2 === 1 ? '巩固回顾' : '错题重做';
    filled.push({ ...base, label });
  }

  const weeks = [];
  for (let w = 0; w < weeksCount; w++) {
    const tasks = filled.slice(w * tasksPerWeek, (w + 1) * tasksPerWeek).map((t, i) => ({
      id: `w${w + 1}_t${i + 1}`,
      title: `${t.label}：${t.topicName}`,
      topicId: t.topicId,
      completed: false
    }));

    const count = new Map();
    for (const t of tasks) count.set(t.topicId, (count.get(t.topicId) || 0) + 1);
    let focusId = tasks[0]?.topicId ?? ordered[0]?.topicId ?? null;
    let best = 0;
    for (const [tid, c] of count) {
      if (c > best) {
        best = c;
        focusId = tid;
      }
    }
    const focusTopic = ordered.find((x) => x.topicId === focusId);
    weeks.push({
      weekNumber: w + 1,
      focusTopicName: focusTopic ? focusTopic.topicName : '综合复习',
      tasks
    });
  }

  return { weeks, meta: { weeksCount, tasksPerWeek, templateId: tpl.id } };
}

// ---------------- 重点分析规则引擎（确定性可复现） ----------------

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

export function analyzeFocus({ pageTexts = [], title = '', topics = [] }) {
  const pages = pageTexts.length ? pageTexts : [''];
  const fullText = pages.join('\n');
  const pageCount = Math.max(1, pages.length);
  const items = [];

  for (const topic of topics) {
    const keywords = (topic.keywords || []).filter(Boolean);
    if (!keywords.length) continue;

    const pageHits = [];
    const kwCounts = new Map();
    let hitCount = 0;

    pages.forEach((txt, idx) => {
      let pageHit = 0;
      for (const kw of keywords) {
        const n = countOccurrences(txt, kw);
        if (n > 0) {
          pageHit += n;
          kwCounts.set(kw, (kwCounts.get(kw) || 0) + n);
        }
      }
      if (pageHit > 0) {
        pageHits.push(idx + 1);
        hitCount += pageHit;
      }
    });

    let titleHits = 0;
    for (const kw of keywords) titleHits += countOccurrences(title || '', kw);

    const weighted = hitCount + titleHits * 5;
    if (weighted === 0) continue;

    const density = weighted / pageCount;
    const score = Math.max(1, Math.min(100, Math.round(density * 20)));

    let topKw = null;
    let maxK = 0;
    for (const [kw, n] of kwCounts) {
      if (n > maxK) {
        maxK = n;
        topKw = kw;
      }
    }
    if (!topKw && titleHits > 0) {
      topKw = keywords.find((kw) => countOccurrences(title, kw) > 0) || topic.name;
    }

    let snippet = '';
    if (topKw) {
      const pos = fullText.indexOf(topKw);
      if (pos >= 0) {
        snippet = fullText
          .slice(Math.max(0, pos - 18), Math.min(fullText.length, pos + topKw.length + 26))
          .replace(/\s+/g, ' ')
          .trim();
      }
    }

    items.push({
      id: '',
      keyword: topKw || topic.name,
      hitCount,
      score,
      matchedTopicId: topic.id,
      matchedTopicName: topic.name,
      sourcePages: pageHits.slice(0, 8),
      snippet
    });
  }

  items.sort((a, b) => b.score - a.score || b.hitCount - a.hitCount);
  items.forEach((it, i) => { it.id = `foc_${i + 1}`; });
  return items;
}
