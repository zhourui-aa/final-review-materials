// 掌握度引擎常量（锁定参数 2026-12-17 定稿）
export const ENGINE_VERSION = 'mastery-engine-v1';
export const WEIGHTS_METHOD_VERSION = 'weights-v1';

// 知识点权重：0.6 试卷占比 + 0.4 题库占比，地板 0.05，归一化到 1
export const EXAM_WEIGHT = 0.6;
export const BANK_WEIGHT = 0.4;
export const WEIGHT_FLOOR = 0.05;
export const MIN_SAMPLE_N = 3;

// 难度权重（1 基础 / 2 中等 / 3 提高）
export const DIFFICULTY_WEIGHT = { 1: 1, 2: 2, 3: 3 };

// 掌握度等级阈值：>=80 strong / 60~80 medium / <60 weak
export const LEVEL_THRESHOLDS = { strong: 80, medium: 60 };

// 样本量置信度阈值（按去重后的作答题目数 n）
export const CONFIDENCE_THRESHOLDS = { medium: 3, high: 6 };
