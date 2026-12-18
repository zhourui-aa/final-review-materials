// 知识点权重算法（锁定参数）：
//   weight = 0.6 × 试卷题量占比 + 0.4 × 题库题量占比
//   地板值 0.05，归一化到 1；题目挂二级知识点时向上归组到一级根节点
// 纯函数，无 IO。
import {
  EXAM_WEIGHT, BANK_WEIGHT, WEIGHT_FLOOR, MIN_SAMPLE_N, WEIGHTS_METHOD_VERSION
} from './constants.js';
import { buildRootMapper, getRootTopics } from './tree.js';

/**
 * @param {object} input
 * @param {Array} input.topics     全部知识点（含一级/二级）
 * @param {Array} input.questions  题库（只需 id / topicId）
 * @param {Array} input.examItems  试卷题目（只需 topicId；同题在不同卷中出现算多次）
 */
export function computeWeights({ topics = [], questions = [], examItems = [] } = {}) {
  const roots = getRootTopics(topics);
  const rootOf = buildRootMapper(topics);

  const bankCounts = new Map(roots.map((r) => [r.id, 0]));
  const examCounts = new Map(roots.map((r) => [r.id, 0]));

  let bankTotal = 0;
  for (const q of questions || []) {
    const root = rootOf(q?.topicId);
    if (root && bankCounts.has(root)) {
      bankCounts.set(root, bankCounts.get(root) + 1);
      bankTotal += 1;
    }
  }

  let examTotal = 0;
  for (const item of examItems || []) {
    const root = rootOf(item?.topicId);
    if (root && examCounts.has(root)) {
      examCounts.set(root, examCounts.get(root) + 1);
      examTotal += 1;
    }
  }

  const raw = roots.map((r) => {
    const bankCount = bankCounts.get(r.id);
    const examCount = examCounts.get(r.id);
    const bankDist = bankTotal ? bankCount / bankTotal : 0;
    const examDist = examTotal ? examCount / examTotal : 0;
    return {
      root: r,
      bankCount,
      examCount,
      bankDist,
      examDist,
      w: EXAM_WEIGHT * examDist + BANK_WEIGHT * bankDist
    };
  });

  for (const item of raw) {
    if (item.w < WEIGHT_FLOOR) item.w = WEIGHT_FLOOR;
  }
  const sum = raw.reduce((acc, x) => acc + x.w, 0) || 1;

  const weights = raw.map((x) => ({
    topicId: x.root.id,
    topicName: x.root.name,
    weight: +(x.w / sum).toFixed(3),
    examCount: x.examCount,
    bankCount: x.bankCount,
    n: x.examCount,
    confidence: x.examCount < MIN_SAMPLE_N ? 'low' : 'ok',
    examDist: +x.examDist.toFixed(3),
    bankDist: +x.bankDist.toFixed(3)
  }));

  // 修正三位小数舍入误差，保证权重之和为 1
  const roundedSum = weights.reduce((acc, x) => acc + x.weight, 0);
  const diff = +(1 - roundedSum).toFixed(3);
  if (diff !== 0 && weights.length) {
    let maxIdx = 0;
    for (let i = 1; i < weights.length; i++) {
      if (weights[i].weight > weights[maxIdx].weight) maxIdx = i;
    }
    weights[maxIdx].weight = +(weights[maxIdx].weight + diff).toFixed(3);
  }

  return {
    methodVersion: WEIGHTS_METHOD_VERSION,
    weights,
    totals: { bankQuestions: bankTotal, examQuestions: examTotal, bankQuestionCount: (questions || []).length, examPaperCount: null }
  };
}

export { buildRootMapper, getRootTopics };
