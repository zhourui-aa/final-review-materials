// assessMastery：作答证据 + 静态权重模型 → 掌握度报告
//   - 五维雷达（一级知识点，按 order 固定顺序）
//   - 每个知识点的掌握度 score / level / confidence
//   - 复习优先级 priority = weight × (100 − score)
//   - 通过率区间（得分区间 + 把握度）
// 确定性：相同输入 → 相同输出（不引入随机数）
import { ENGINE_VERSION, DIFFICULTY_WEIGHT, LEVEL_THRESHOLDS, CONFIDENCE_THRESHOLDS } from './constants.js';
import { buildRootMapper } from './tree.js';
import { gradeQuestion } from './grade.js';
import { computePassEstimate } from './passEstimate.js';

export function masteryLevel(score) {
  if (score === null || score === undefined) return 'untested';
  if (score >= LEVEL_THRESHOLDS.strong) return 'strong';
  if (score >= LEVEL_THRESHOLDS.medium) return 'medium';
  return 'weak';
}

export function masteryConfidence(total) {
  if (!total || total < CONFIDENCE_THRESHOLDS.medium) return 'low';
  if (total < CONFIDENCE_THRESHOLDS.high) return 'medium';
  return 'high';
}

/**
 * @param {object} model  buildModel() 的返回值
 * @param {Array} answers 作答证据（按时间顺序传入更佳）：
 *   [{ questionId?, topicId?, difficulty?, isCorrect?, userAnswer?, createdAt? }]
 *   - 给了 isCorrect(boolean) 则直接用；否则用 userAnswer + model.questions 去判分
 *   - topicId 缺省时从 questionId 对应的题目取；都缺则忽略
 * @param {object} [options]
 * @param {number} [options.targetScore=60]   及格线 / 目标分
 * @param {number|null} [options.halfLifeDays=null] 可选：记忆衰减半衰期（天）
 * @param {Date|string} [options.now]         与 halfLifeDays 配套的「当前时间」
 * @param {'latest'|'all'} [options.dedupe='latest'] 同一题多次作答：只取最近一次 / 全部计入
 */
export function assessMastery(model, answers = [], options = {}) {
  const {
    targetScore = 60,
    halfLifeDays = null,
    now = new Date(),
    dedupe = 'latest'
  } = options || {};

  const topics = model?.topics || [];
  const rootTopics = model?.rootTopics || [];
  const rootOf = buildRootMapper(topics);
  const qById = new Map((model?.questions || []).map((q) => [q.id, q]));
  const nowMs = new Date(now).getTime();

  // ---------- 1. 归一化作答证据 ----------
  const evidence = [];
  const posByQuestion = new Map();

  for (const raw of answers || []) {
    if (!raw || typeof raw !== 'object') continue;
    const q = raw.questionId ? qById.get(raw.questionId) : null;
    const topicId = raw.topicId || q?.topicId || null;
    const root = rootOf(topicId);
    if (!root) continue;

    let isCorrect;
    if (typeof raw.isCorrect === 'boolean') isCorrect = raw.isCorrect;
    else if (q) isCorrect = gradeQuestion(q, raw.userAnswer);
    else continue;

    const difficulty = Number(raw.difficulty ?? q?.difficulty ?? 1) || 1;
    const dWeight = DIFFICULTY_WEIGHT[difficulty] ?? DIFFICULTY_WEIGHT[1];

    let recency = 1;
    if (halfLifeDays && raw.createdAt) {
      const t = new Date(raw.createdAt).getTime();
      if (!Number.isNaN(t) && !Number.isNaN(nowMs)) {
        const ageDays = Math.max(0, (nowMs - t) / 86400000);
        recency = Math.pow(0.5, ageDays / halfLifeDays);
      }
    }

    const item = {
      questionId: raw.questionId ?? null,
      topicId,
      rootTopicId: root,
      isCorrect,
      difficulty,
      weight: dWeight * recency
    };

    if (raw.questionId && dedupe === 'latest') {
      if (posByQuestion.has(raw.questionId)) evidence[posByQuestion.get(raw.questionId)] = item;
      else {
        posByQuestion.set(raw.questionId, evidence.length);
        evidence.push(item);
      }
    } else {
      evidence.push(item);
    }
  }

  // ---------- 2. 按一级知识点聚合（难度加权） ----------
  const agg = new Map(
    rootTopics.map((r) => [r.topicId, { total: 0, correct: 0, weightSum: 0, correctWeightSum: 0 }])
  );
  for (const e of evidence) {
    const a = agg.get(e.rootTopicId);
    if (!a) continue;
    a.total += 1;
    if (e.isCorrect) a.correct += 1;
    a.weightSum += e.weight;
    if (e.isCorrect) a.correctWeightSum += e.weight;
  }

  const topicMastery = rootTopics.map((r) => {
    const a = agg.get(r.topicId);
    const score = a.total > 0 && a.weightSum > 0
      ? Math.round((a.correctWeightSum / a.weightSum) * 100)
      : null;
    return {
      topicId: r.topicId,
      topicName: r.topicName,
      weight: r.weight,
      total: a.total,
      correct: a.correct,
      score,
      level: masteryLevel(score),
      confidence: masteryConfidence(a.total)
    };
  });

  const totalCount = evidence.length;
  const correctCount = evidence.filter((e) => e.isCorrect).length;
  const overall = {
    total: totalCount,
    correct: correctCount,
    score: totalCount ? Math.round((correctCount / totalCount) * 100) : null
  };

  // ---------- 3. 雷达图数据（五维 = 一级知识点，顺序固定） ----------
  const radar = {
    labels: topicMastery.map((m) => m.topicName),
    values: topicMastery.map((m) => (m.score === null ? null : m.score / 100)),
    levels: topicMastery.map((m) => m.level)
  };

  // ---------- 4. 复习优先级 ----------
  const priority = topicMastery
    .filter((m) => m.score !== null)
    .map((m) => ({
      topicId: m.topicId,
      topicName: m.topicName,
      weight: Number(m.weight),
      score: m.score,
      level: m.level,
      priority: +(Number(m.weight) * (100 - m.score)).toFixed(2)
    }))
    .sort((a, b) => b.priority - a.priority || a.topicId.localeCompare(b.topicId));

  // ---------- 5. 通过率区间 ----------
  const passEstimate = computePassEstimate({ topicMastery, rootTopics, targetScore });

  return {
    engineVersion: ENGINE_VERSION,
    overall,
    topicMastery,
    radar,
    priority,
    weakTopics: topicMastery.filter((m) => m.level === 'weak').map((m) => m.topicName),
    strongTopics: topicMastery.filter((m) => m.level === 'strong').map((m) => m.topicName),
    passEstimate,
    evidence: { total: totalCount, correct: correctCount }
  };
}
