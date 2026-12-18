// 掌握度引擎统一出口（纯函数，无 DOM / DB / 框架依赖，浏览器与 Node 通用）
// 三输入 → 模型 → 掌握度：
//   buildModel({ topics, questions, examPapers })  → 静态权重模型
//   assessMastery(model, answers, options)          → 掌握度报告
export {
  ENGINE_VERSION,
  WEIGHTS_METHOD_VERSION,
  EXAM_WEIGHT,
  BANK_WEIGHT,
  WEIGHT_FLOOR,
  MIN_SAMPLE_N,
  DIFFICULTY_WEIGHT,
  LEVEL_THRESHOLDS,
  CONFIDENCE_THRESHOLDS
} from './constants.js';

export { normalizeText, gradeQuestion } from './grade.js';
export { buildRootMapper, getRootTopics } from './tree.js';
export { computeWeights } from './weights.js';
export { buildModel } from './model.js';
export { assessMastery, masteryLevel, masteryConfidence } from './mastery.js';
export { computePassEstimate } from './passEstimate.js';
