// 通过率估算：预估得分区间 + 把握度（不报单一精确百分比）
// 方差按每个维度二项比例的近似误差传播。

function erf(x) {
  const sign = x < 0 ? -1 : 1;
  const ax = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * ax);
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-ax * ax);
  return sign * y;
}

function normalCdf(z) {
  return 0.5 * (1 + erf(z / Math.SQRT2));
}

/**
 * @param {object} input
 * @param {Array} input.topicMastery [{topicId, score, total}]
 * @param {Array} input.rootTopics   [{topicId|id, weight}]
 * @param {number} input.targetScore 及格线 / 目标分
 */
export function computePassEstimate({ topicMastery = [], rootTopics = [], targetScore = 60 } = {}) {
  const weights = new Map(
    (rootTopics || []).map((t) => [t.topicId ?? t.id, Number(t.weight) > 0 ? Number(t.weight) : 0])
  );
  const tested = (topicMastery || []).filter((m) => m.score !== null && m.score !== undefined);
  if (!tested.length) return null;

  let wSum = 0;
  let sSum = 0;
  let varSum = 0;
  let minN = Infinity;
  let totalN = 0;

  for (const m of tested) {
    const w = weights.get(m.topicId) || 0;
    const n = Math.max(1, m.total || 0);
    const p = Math.max(0, Math.min(1, m.score / 100));
    wSum += w;
    sSum += w * m.score;
    varSum += w * w * ((p * (1 - p)) / n) * 10000;
    minN = Math.min(minN, m.total || 0);
    totalN += m.total || 0;
  }

  const predicted = wSum > 0 ? sSum / wSum : tested.reduce((a, m) => a + m.score, 0) / tested.length;
  const se = wSum > 0 ? Math.sqrt(varSum) / wSum : 10;

  const low = Math.max(0, Math.round(predicted - 1.96 * se));
  const high = Math.min(100, Math.round(predicted + 1.96 * se));
  const confidence = minN < 3 ? 'low' : totalN < 15 ? 'medium' : 'high';
  const z = se > 0 ? (targetScore - predicted) / se : null;
  const targetChance = z === null ? (predicted >= targetScore ? 100 : 0) : Math.round((1 - normalCdf(z)) * 100);

  return {
    predictedScore: Math.round(predicted),
    low,
    high,
    confidence,
    targetScore,
    targetChance,
    sampleSize: totalN
  };
}
