// 后端权重计算：直接复用独立掌握度引擎 engine/ 的同一份实现（唯一来源）
export {
  computeWeights as computeWeightPayload,
  buildRootMapper
} from '../../../engine/weights.js';

export {
  WEIGHTS_METHOD_VERSION as METHOD_VERSION,
  EXAM_WEIGHT,
  BANK_WEIGHT,
  WEIGHT_FLOOR as FLOOR,
  MIN_SAMPLE_N as MIN_CONFIDENCE_N
} from '../../../engine/constants.js';
