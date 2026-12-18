// src/lib 统一出口：所有页面只能调用这里导出的异步函数，禁止直接读写 IndexedDB
// 契约函数（D2 冻结，只增不改）

// 1. 基础与学科
export {
  initDataLayer,
  listSubjects,
  getTopicTree,
  listQuestions,
  getQuestionById,
  getWeightSnapshot
} from './content.js';

// 2. 链路 A：练习与错题本
export { submitAnswer, listWrongQuestions, getWrongBookStats } from './practiceApi.js';

// 3. 链路 B：诊断、画像与计划
export {
  listDiagnosticPapers,
  getDiagnosticPaper,
  submitDiagnosticPaper,
  getDiagnosticAttempt,
  generateStudyPlan,
  getActiveStudyPlan,
  togglePlanTask
} from './diagnosticApi.js';

// 4. 链路 C：资料解析与考察重点
export { parseAndAnalyzeMaterial, listMaterials, getMaterialFocus } from './materialApi.js';

// 5. 大模型可选增强与规则兜底
export {
  testLlmConnection,
  enhanceDiagnosticReport,
  enhancePlanAdvice,
  enhanceMaterialSummary
} from './llmApi.js';

// 6. 演示包导入导出与重置
export { exportDemoPackage, importDemoPackage, resetToSeed } from './demoPackageApi.js';

// 纯算法工具（页面用于展示，例如通过率区间；也可单测）
export {
  gradeQuestion,
  normalizeText,
  buildRootMapper,
  buildTopicMastery,
  buildPlanWeeks,
  computeWeeksCount,
  analyzeFocus,
  computePassEstimate,
  PLAN_TEMPLATES
} from './rules.js';
