// buildModel：把「知识库 + 题库 + 考试题目」变成静态权重模型
// 输出为可 JSON 序列化的对象，后续 assessMastery 只需要这个 model + 作答证据
import {
  ENGINE_VERSION, EXAM_WEIGHT, BANK_WEIGHT, WEIGHT_FLOOR,
  DIFFICULTY_WEIGHT, LEVEL_THRESHOLDS, CONFIDENCE_THRESHOLDS
} from './constants.js';
import { computeWeights } from './weights.js';
import { getRootTopics } from './tree.js';

function normalizeExamItems({ questions = [], examPapers = [], examItems = [] }) {
  const qTopic = new Map((questions || []).map((q) => [q.id, q.topicId]));
  const out = [];
  if (Array.isArray(examItems) && examItems.length) {
    for (const it of examItems) {
      out.push({
        paperId: null,
        questionId: it.questionId ?? null,
        topicId: it.topicId || qTopic.get(it.questionId) || null
      });
    }
  } else {
    for (const p of examPapers || []) {
      for (const it of p.items || []) {
        out.push({
          paperId: p.id ?? null,
          questionId: it.questionId ?? null,
          topicId: it.topicId || qTopic.get(it.questionId) || null
        });
      }
    }
  }
  return out;
}

/**
 * @param {object} input
 * @param {Array} input.topics     知识库：知识点树 [{id, parentId, name, order, keywords}]
 * @param {Array} input.questions  题库：[{id, topicId, difficulty, type, answer, ...}]
 * @param {Array} [input.examPapers] 考试题目：[{id, title, year, items:[{topicId, questionId?}]}]
 * @param {Array} [input.examItems]  也可以直接传扁平的试卷题目 [{topicId}]
 */
export function buildModel({ topics = [], questions = [], examPapers = [], examItems = [] } = {}) {
  const items = normalizeExamItems({ questions, examPapers, examItems });
  const payload = computeWeights({ topics, questions, examItems: items });
  const weightMap = new Map(payload.weights.map((w) => [w.topicId, w.weight]));

  const rootTopics = getRootTopics(topics).map((t) => ({
    topicId: t.id,
    topicName: t.name,
    order: Number(t.order) || 0,
    weight: weightMap.has(t.id) ? weightMap.get(t.id) : Number(t.weight) || 0
  }));

  const questionIndex = (questions || []).map((q) => ({
    id: q.id,
    topicId: q.topicId ?? null,
    difficulty: Number(q.difficulty) || 1,
    type: q.type ?? null,
    answer: q.answer ?? null
  }));

  const paperCount = new Set(items.map((i) => i.paperId).filter(Boolean)).size;

  return {
    engineVersion: ENGINE_VERSION,
    rootTopics,
    weights: payload.weights,
    topics: (topics || []).map((t) => ({
      id: t.id,
      parentId: t.parentId ?? null,
      name: t.name,
      order: Number(t.order) || 0,
      keywords: t.keywords || []
    })),
    questions: questionIndex,
    totals: { ...payload.totals, examPaperCount: paperCount || payload.totals.examPaperCount },
    method: {
      engineVersion: ENGINE_VERSION,
      examWeight: EXAM_WEIGHT,
      bankWeight: BANK_WEIGHT,
      weightFloor: WEIGHT_FLOOR,
      difficultyWeight: DIFFICULTY_WEIGHT,
      levelThresholds: LEVEL_THRESHOLDS,
      confidenceThresholds: CONFIDENCE_THRESHOLDS
    }
  };
}
