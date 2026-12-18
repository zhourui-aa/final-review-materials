// 种子数据（微积分一）：知识点树 + 30 题 + 2 套诊断卷 + 2 套示例考试卷
// 说明：题目为演示用示例题，正式内容由 G1 按 DATA_CONTRACT 模板导入替换。

export const PRIMARY_SUBJECT_ID = 'subj_calculus1';

export const subjects = [
  {
    id: PRIMARY_SUBJECT_ID,
    name: '高等数学（微积分一）',
    shortName: '微积分一',
    description: '首期主学科：极限、导数、中值定理与不定积分',
    isPrimary: true,
    status: 'active',
    questionCount: 30
  },
  {
    id: 'subj_second',
    name: '线性代数（筹备中）',
    shortName: '线性代数',
    description: '第二学科占位卡片，暂未开放内容',
    isPrimary: false,
    status: 'coming_soon',
    questionCount: 0
  }
];

// —— 五个一级知识点（五维雷达图坐标轴）——
const PRIMARY_TOPICS = [
  {
    id: 'top_1', subjectId: PRIMARY_SUBJECT_ID, parentId: null, name: '函数与预备知识',
    weight: 0.05, order: 1,
    keywords: ['定义域', '反函数', '复合函数', '初等函数', '奇偶', '周期', '有界', '值域', '分段函数']
  },
  {
    id: 'top_2', subjectId: PRIMARY_SUBJECT_ID, parentId: null, name: '极限与连续',
    weight: 0.2, order: 2,
    keywords: ['极限', '无穷小', '无穷大', '连续', '间断', '数列', '收敛', '等价无穷小', '渐近线']
  },
  {
    id: 'top_3', subjectId: PRIMARY_SUBJECT_ID, parentId: null, name: '导数与微分',
    weight: 0.2, order: 3,
    keywords: ['导数', '微分', '切线', '法线', '求导', '可导', '高阶导', '隐函数', '参数方程', '变化率']
  },
  {
    id: 'top_4', subjectId: PRIMARY_SUBJECT_ID, parentId: null, name: '中值定理与导数应用',
    weight: 0.2, order: 4,
    keywords: ['中值定理', '罗尔', '拉格朗日', '柯西', '洛必达', '泰勒', '单调', '极值', '最值', '凹凸', '拐点', '作图', '驻点', '证明']
  },
  {
    id: 'top_5', subjectId: PRIMARY_SUBJECT_ID, parentId: null, name: '不定积分',
    weight: 0.35, order: 5,
    keywords: ['积分', '原函数', '换元', '分部', '不定积分']
  }
];

// —— 21 个二级知识点（章节小节），parentId 指向所属一级知识点 ——
const SECTION_DEFS = [
  ['sec_1', 'top_2', '2.1 数列极限'],
  ['sec_2', 'top_2', '2.2 函数极限'],
  ['sec_3', 'top_2', '2.3 函数极限的性质及运算法则'],
  ['sec_4', 'top_2', '2.4 无穷大量和无穷小量'],
  ['sec_5', 'top_2', '2.5 函数的连续性'],
  ['sec_6', 'top_2', '2.6 闭区间上连续函数的性质'],
  ['sec_7', 'top_3', '3.1 导数概念'],
  ['sec_8', 'top_3', '3.2 导数运算与导数公式'],
  ['sec_9', 'top_3', '3.3 复合函数求导法则'],
  ['sec_10', 'top_3', '3.4 微分及其计算'],
  ['sec_11', 'top_3', '3.5 高阶导数'],
  ['sec_12', 'top_3', '3.6 导数与微分在经济学中的简单应用'],
  ['sec_13', 'top_4', '4.1 微分中值定理'],
  ['sec_14', 'top_4', '4.2 泰勒公式'],
  ['sec_15', 'top_4', '4.3 洛必达法则'],
  ['sec_16', 'top_4', '4.4 函数的单调性与凹凸性'],
  ['sec_17', 'top_4', '4.5 函数的极值与最大(小)值'],
  ['sec_18', 'top_4', '4.6 函数作图'],
  ['sec_19', 'top_5', '5.1 原函数与不定积分的概念 §5.2 基本积分公式'],
  ['sec_20', 'top_5', '5.3 凑微分法和分部积分法'],
  ['sec_21', 'top_5', '5.4 换元积分法']
];

export const topics = [
  ...PRIMARY_TOPICS,
  ...SECTION_DEFS.map(([id, parentId, name], i) => ({
    id, subjectId: PRIMARY_SUBJECT_ID, parentId, name, weight: 0, order: 100 + i, keywords: []
  }))
];

// —— 30 道示例题 ——
const T = 'single_choice', M = 'multi_choice', J = 'judge', F = 'fill_blank', S = 'short_answer';
const judgeOptions = [
  { key: 'T', text: '正确' },
  { key: 'F', text: '错误' }
];

export const questions = [
  // ---------- top_1 函数与预备知识 ----------
  {
    id: 'q_001', subjectId: PRIMARY_SUBJECT_ID, topicId: 'top_1', type: T, difficulty: 1, year: '2025',
    stem: '函数 f(x)=√(x−1) 的定义域是（　）。',
    options: [
      { key: 'A', text: '[1, +∞)' },
      { key: 'B', text: '(1, +∞)' },
      { key: 'C', text: '(−∞, 1]' },
      { key: 'D', text: '[0, +∞)' }
    ],
    answer: 'A',
    explanation: '偶次根式要求被开方数非负：x−1≥0，即 x≥1，所以定义域为 [1,+∞)。',
    sourceRef: '第一章 函数基础'
  },
  {
    id: 'q_002', subjectId: PRIMARY_SUBJECT_ID, topicId: 'top_1', type: J, difficulty: 1, year: '2025',
    stem: '函数 f(x)=x² 在其定义域内是偶函数。',
    options: judgeOptions, answer: 'T',
    explanation: 'f(−x)=(−x)²=x²=f(x)，满足偶函数定义。',
    sourceRef: '第一章 函数奇偶性'
  },
  {
    id: 'q_003', subjectId: PRIMARY_SUBJECT_ID, topicId: 'top_1', type: F, difficulty: 1, year: '2025',
    stem: '设 f(x)=2x+1，则 f(3)=____。',
    options: [], answer: '7',
    explanation: 'f(3)=2×3+1=7。',
    sourceRef: '第一章 函数求值'
  },
  {
    id: 'q_004', subjectId: PRIMARY_SUBJECT_ID, topicId: 'top_1', type: T, difficulty: 2, year: '2024',
    stem: '下列函数中为奇函数的是（　）。',
    options: [
      { key: 'A', text: 'y=x²' },
      { key: 'B', text: 'y=cos x' },
      { key: 'C', text: 'y=x³' },
      { key: 'D', text: 'y=|x|' }
    ],
    answer: 'C',
    explanation: 'x³ 满足 f(−x)=−f(x)，是奇函数；其余三个都是偶函数。',
    sourceRef: '第一章 函数奇偶性'
  },
  {
    id: 'q_005', subjectId: PRIMARY_SUBJECT_ID, topicId: 'top_1', type: M, difficulty: 2, year: '2024',
    stem: '下列属于基本初等函数的有（　）。',
    options: [
      { key: 'A', text: '幂函数' },
      { key: 'B', text: '指数函数' },
      { key: 'C', text: '对数函数' },
      { key: 'D', text: '三角函数' }
    ],
    answer: ['A', 'B', 'C', 'D'],
    explanation: '基本初等函数包括幂函数、指数函数、对数函数、三角函数和反三角函数。',
    sourceRef: '第一章 初等函数'
  },
  {
    id: 'q_006', subjectId: PRIMARY_SUBJECT_ID, topicId: 'top_1', type: S, difficulty: 1, year: '2025',
    stem: '设 f(x)=x²，求 f(−3) 的值（直接填数字）。',
    options: [], answer: '9',
    explanation: 'f(−3)=(−3)²=9。',
    sourceRef: '第一章 函数求值'
  },

  // ---------- top_2 极限与连续 ----------
  {
    id: 'q_007', subjectId: PRIMARY_SUBJECT_ID, topicId: 'sec_2', type: T, difficulty: 1, year: '2025',
    stem: '极限 lim(x→0) (sin x)/x =（　）。',
    options: [
      { key: 'A', text: '0' },
      { key: 'B', text: '1' },
      { key: 'C', text: '∞' },
      { key: 'D', text: '不存在' }
    ],
    answer: 'B',
    explanation: '这是第一个重要极限，值为 1。',
    sourceRef: '第二章 函数极限'
  },
  {
    id: 'q_008', subjectId: PRIMARY_SUBJECT_ID, topicId: 'sec_4', type: J, difficulty: 2, year: '2024',
    stem: '无穷小量与有界函数的乘积仍是无穷小量。',
    options: judgeOptions, answer: 'T',
    explanation: '这是无穷小量的基本性质：有界函数乘以无穷小量仍为无穷小量。',
    sourceRef: '第二章 无穷小量'
  },
  {
    id: 'q_009', subjectId: PRIMARY_SUBJECT_ID, topicId: 'sec_1', type: F, difficulty: 2, year: '2024',
    stem: '极限 lim(x→∞)(1+1/x)^x = ____。',
    options: [], answer: 'e',
    explanation: '第二个重要极限，结果为自然常数 e。',
    sourceRef: '第二章 数列极限'
  },
  {
    id: 'q_010', subjectId: PRIMARY_SUBJECT_ID, topicId: 'sec_4', type: T, difficulty: 2, year: '2024',
    stem: '当 x→0 时，下列无穷小中与 x 等价的是（　）。',
    options: [
      { key: 'A', text: '1−cos x' },
      { key: 'B', text: '2x' },
      { key: 'C', text: 'tan x' },
      { key: 'D', text: '√x' }
    ],
    answer: 'C',
    explanation: 'lim(x→0) (tan x)/x = 1，所以 tan x 与 x 等价；1−cos x 是 x 的高阶无穷小，2x 与 x 同阶但不等价。',
    sourceRef: '第二章 等价无穷小'
  },
  {
    id: 'q_011', subjectId: PRIMARY_SUBJECT_ID, topicId: 'sec_4', type: M, difficulty: 2, year: '2024',
    stem: '当 x→0 时，下列各量是无穷小量的有（　）。',
    options: [
      { key: 'A', text: 'x' },
      { key: 'B', text: 'x²' },
      { key: 'C', text: 'sin x' },
      { key: 'D', text: '1/x' }
    ],
    answer: ['A', 'B', 'C'],
    explanation: 'x、x²、sin x 的极限都是 0；1/x 当 x→0 时趋于无穷大，不是无穷小量。',
    sourceRef: '第二章 无穷小量'
  },
  {
    id: 'q_012', subjectId: PRIMARY_SUBJECT_ID, topicId: 'sec_5', type: F, difficulty: 1, year: '2025',
    stem: 'lim(x→2)(x²+1) = ____。',
    options: [], answer: '5',
    explanation: '多项式函数在 x=2 处连续，直接代入：4+1=5。',
    sourceRef: '第二章 函数连续性'
  },

  // ---------- top_3 导数与微分 ----------
  {
    id: 'q_013', subjectId: PRIMARY_SUBJECT_ID, topicId: 'sec_8', type: T, difficulty: 1, year: '2025',
    stem: '(x³)′ =（　）。',
    options: [
      { key: 'A', text: '3x²' },
      { key: 'B', text: 'x²' },
      { key: 'C', text: '3x³' },
      { key: 'D', text: '3x' }
    ],
    answer: 'A',
    explanation: '幂函数求导公式：(x^n)′ = n·x^(n−1)，得 3x²。',
    sourceRef: '第三章 导数公式'
  },
  {
    id: 'q_014', subjectId: PRIMARY_SUBJECT_ID, topicId: 'sec_7', type: J, difficulty: 1, year: '2025',
    stem: '函数在某点可导，则它在该点一定连续。',
    options: judgeOptions, answer: 'T',
    explanation: '可导必连续，反之不成立（如 y=|x| 在 x=0 处连续但不可导）。',
    sourceRef: '第三章 导数概念'
  },
  {
    id: 'q_015', subjectId: PRIMARY_SUBJECT_ID, topicId: 'sec_8', type: F, difficulty: 1, year: '2025',
    stem: '设 y = sin x，则 y′ = ____。',
    options: [], answer: 'cos x',
    explanation: '(sin x)′ = cos x。',
    sourceRef: '第三章 导数公式'
  },
  {
    id: 'q_016', subjectId: PRIMARY_SUBJECT_ID, topicId: 'sec_7', type: T, difficulty: 1, year: '2025',
    stem: '曲线 y=x² 在点 x=1 处的切线斜率是（　）。',
    options: [
      { key: 'A', text: '1' },
      { key: 'B', text: '2' },
      { key: 'C', text: '0' },
      { key: 'D', text: '3' }
    ],
    answer: 'B',
    explanation: 'y′=2x，在 x=1 处切线斜率为 2。',
    sourceRef: '第三章 切线斜率'
  },
  {
    id: 'q_017', subjectId: PRIMARY_SUBJECT_ID, topicId: 'sec_8', type: M, difficulty: 2, year: '2024',
    stem: '下列求导结果正确的有（　）。',
    options: [
      { key: 'A', text: '(e^x)′ = e^x' },
      { key: 'B', text: '(ln x)′ = 1/x' },
      { key: 'C', text: '(cos x)′ = −sin x' },
      { key: 'D', text: '(x²)′ = 2x' }
    ],
    answer: ['A', 'B', 'C', 'D'],
    explanation: '四条都是基本求导公式。',
    sourceRef: '第三章 导数公式'
  },
  {
    id: 'q_018', subjectId: PRIMARY_SUBJECT_ID, topicId: 'sec_8', type: F, difficulty: 1, year: '2025',
    stem: '(e^x)′ 在 x=0 处的值为 ____。',
    options: [], answer: '1',
    explanation: '(e^x)′=e^x，代入 x=0 得 1。',
    sourceRef: '第三章 导数公式'
  },

  // ---------- top_4 中值定理与导数应用 ----------
  {
    id: 'q_019', subjectId: PRIMARY_SUBJECT_ID, topicId: 'sec_13', type: T, difficulty: 2, year: '2024',
    stem: '下列不属于罗尔定理条件的是（　）。',
    options: [
      { key: 'A', text: '在闭区间 [a,b] 上连续' },
      { key: 'B', text: '在开区间 (a,b) 内可导' },
      { key: 'C', text: 'f(a)=f(b)' },
      { key: 'D', text: 'f(a)=0' }
    ],
    answer: 'D',
    explanation: '罗尔定理要求闭区间连续、开区间可导、端点函数值相等，不要求 f(a)=0。',
    sourceRef: '第四章 微分中值定理'
  },
  {
    id: 'q_020', subjectId: PRIMARY_SUBJECT_ID, topicId: 'sec_16', type: J, difficulty: 2, year: '2024',
    stem: '若函数在某区间内导数恒大于 0，则该函数在该区间内单调递增。',
    options: judgeOptions, answer: 'T',
    explanation: '导数大于 0 是函数单调递增的充分条件。',
    sourceRef: '第四章 单调性'
  },
  {
    id: 'q_021', subjectId: PRIMARY_SUBJECT_ID, topicId: 'sec_15', type: F, difficulty: 2, year: '2024',
    stem: '用洛必达法则求 lim(x→0)(sin x)/x，结果为 ____。',
    options: [], answer: '1',
    explanation: '0/0 型，分子分母分别求导得 cos x/1，极限为 1。',
    sourceRef: '第四章 洛必达法则'
  },
  {
    id: 'q_022', subjectId: PRIMARY_SUBJECT_ID, topicId: 'sec_17', type: T, difficulty: 2, year: '2024',
    stem: '函数 f(x)=x²−2x 的极小值点是（　）。',
    options: [
      { key: 'A', text: 'x=0' },
      { key: 'B', text: 'x=1' },
      { key: 'C', text: 'x=2' },
      { key: 'D', text: 'x=−1' }
    ],
    answer: 'B',
    explanation: 'f′(x)=2x−2=0 得驻点 x=1，f″(x)=2>0，所以 x=1 是极小值点。',
    sourceRef: '第四章 极值'
  },
  {
    id: 'q_023', subjectId: PRIMARY_SUBJECT_ID, topicId: 'sec_7', type: F, difficulty: 1, year: '2025',
    stem: '函数 f(x)=x³ 在 x=0 处的导数为 ____。',
    options: [], answer: '0',
    explanation: 'f′(x)=3x²，代入 x=0 得 0。',
    sourceRef: '第三章 导数概念'
  },
  {
    id: 'q_024', subjectId: PRIMARY_SUBJECT_ID, topicId: 'sec_16', type: T, difficulty: 2, year: '2024',
    stem: '曲线 y=x³ 的拐点是（　）。',
    options: [
      { key: 'A', text: '(0, 0)' },
      { key: 'B', text: '(1, 1)' },
      { key: 'C', text: '(0, 1)' },
      { key: 'D', text: '不存在' }
    ],
    answer: 'A',
    explanation: 'y″=6x，在 x=0 两侧变号，拐点为 (0,0)。',
    sourceRef: '第四章 凹凸性与拐点'
  },

  // ---------- top_5 不定积分 ----------
  {
    id: 'q_025', subjectId: PRIMARY_SUBJECT_ID, topicId: 'sec_19', type: T, difficulty: 1, year: '2025',
    stem: '不定积分 ∫ x dx =（　）。',
    options: [
      { key: 'A', text: 'x²+C' },
      { key: 'B', text: 'x²/2+C' },
      { key: 'C', text: '2x+C' },
      { key: 'D', text: 'x+C' }
    ],
    answer: 'B',
    explanation: '(x²/2)′ = x，所以 ∫x dx = x²/2 + C。',
    sourceRef: '第五章 基本积分公式'
  },
  {
    id: 'q_026', subjectId: PRIMARY_SUBJECT_ID, topicId: 'sec_19', type: F, difficulty: 1, year: '2025',
    stem: '∫ cos x dx = ____ + C。',
    options: [], answer: 'sin x',
    explanation: '(sin x)′ = cos x，所以 ∫cos x dx = sin x + C。',
    sourceRef: '第五章 基本积分公式'
  },
  {
    id: 'q_027', subjectId: PRIMARY_SUBJECT_ID, topicId: 'sec_19', type: J, difficulty: 2, year: '2024',
    stem: '函数 f(x) 的任意两个原函数之差为常数。',
    options: judgeOptions, answer: 'T',
    explanation: '两个原函数导数相同，导数相同的两个函数相差常数。',
    sourceRef: '第五章 原函数'
  },
  {
    id: 'q_028', subjectId: PRIMARY_SUBJECT_ID, topicId: 'sec_19', type: T, difficulty: 1, year: '2025',
    stem: '∫ (1/x) dx =（　）。',
    options: [
      { key: 'A', text: 'ln|x|+C' },
      { key: 'B', text: '1/x+C' },
      { key: 'C', text: '−1/x²+C' },
      { key: 'D', text: 'x·ln x+C' }
    ],
    answer: 'A',
    explanation: '(ln|x|)′ = 1/x。',
    sourceRef: '第五章 基本积分公式'
  },
  {
    id: 'q_029', subjectId: PRIMARY_SUBJECT_ID, topicId: 'sec_19', type: M, difficulty: 2, year: '2024',
    stem: '下列积分公式正确的有（　）。',
    options: [
      { key: 'A', text: '∫ e^x dx = e^x + C' },
      { key: 'B', text: '∫ sin x dx = −cos x + C' },
      { key: 'C', text: '∫ x² dx = x³/3 + C' },
      { key: 'D', text: '∫ 1 dx = x + C' }
    ],
    answer: ['A', 'B', 'C', 'D'],
    explanation: '都是基本积分公式。',
    sourceRef: '第五章 基本积分公式'
  },
  {
    id: 'q_030', subjectId: PRIMARY_SUBJECT_ID, topicId: 'sec_19', type: F, difficulty: 2, year: '2024',
    stem: '∫ 2x dx = ____ + C。',
    options: [], answer: 'x²',
    explanation: '(x²)′ = 2x。',
    sourceRef: '第五章 基本积分公式'
  }
];

// —— 2 套诊断卷（每套 20 题，五维各 4 题）——
export const diagnosticPapers = [
  {
    id: 'diag_paper_1',
    subjectId: PRIMARY_SUBJECT_ID,
    title: '微积分一 · 学科诊断测评卷 A（20 题）',
    durationMinutes: 25,
    questionIds: [
      'q_001', 'q_002', 'q_003', 'q_004',
      'q_007', 'q_008', 'q_009', 'q_010',
      'q_013', 'q_014', 'q_015', 'q_016',
      'q_019', 'q_020', 'q_021', 'q_022',
      'q_025', 'q_026', 'q_027', 'q_028'
    ]
  },
  {
    id: 'diag_paper_2',
    subjectId: PRIMARY_SUBJECT_ID,
    title: '微积分一 · 学科诊断测评卷 B（20 题）',
    durationMinutes: 25,
    questionIds: [
      'q_003', 'q_004', 'q_005', 'q_006',
      'q_009', 'q_010', 'q_011', 'q_012',
      'q_015', 'q_016', 'q_017', 'q_018',
      'q_021', 'q_022', 'q_023', 'q_024',
      'q_025', 'q_026', 'q_029', 'q_030'
    ]
  }
];

// —— 2 套示例考试卷（权重计算来源；题量分布参考真实数据）——
export const examPapers = [
  {
    id: 'exam_2024',
    subjectId: PRIMARY_SUBJECT_ID,
    title: '2024-2025 学年《微积分一》期末考试卷（示例）',
    year: '2024',
    sourceRef: '示例数据',
    items: [
      // top_5 10 题
      { questionId: 'q_025', topicId: 'sec_19' },
      { questionId: 'q_026', topicId: 'sec_19' },
      { questionId: 'q_027', topicId: 'sec_19' },
      { questionId: 'q_028', topicId: 'sec_19' },
      { questionId: 'q_029', topicId: 'sec_19' },
      { questionId: 'q_030', topicId: 'sec_19' },
      { questionId: 'q_025', topicId: 'sec_19' },
      { questionId: 'q_026', topicId: 'sec_19' },
      { questionId: 'q_027', topicId: 'sec_19' },
      { questionId: 'q_028', topicId: 'sec_19' },
      // top_3 4 题
      { questionId: 'q_013', topicId: 'sec_8' },
      { questionId: 'q_015', topicId: 'sec_8' },
      { questionId: 'q_016', topicId: 'sec_7' },
      { questionId: 'q_017', topicId: 'sec_8' },
      // top_2 4 题
      { questionId: 'q_007', topicId: 'sec_2' },
      { questionId: 'q_009', topicId: 'sec_1' },
      { questionId: 'q_010', topicId: 'sec_4' },
      { questionId: 'q_011', topicId: 'sec_4' },
      // top_4 2 题
      { questionId: 'q_019', topicId: 'sec_13' },
      { questionId: 'q_021', topicId: 'sec_15' }
    ]
  },
  {
    id: 'exam_2023',
    subjectId: PRIMARY_SUBJECT_ID,
    title: '2023-2024 学年《微积分一》期末复习卷（示例）',
    year: '2023',
    sourceRef: '示例数据',
    items: [
      // top_5 9 题
      { questionId: 'q_025', topicId: 'sec_19' },
      { questionId: 'q_026', topicId: 'sec_19' },
      { questionId: 'q_027', topicId: 'sec_19' },
      { questionId: 'q_028', topicId: 'sec_19' },
      { questionId: 'q_029', topicId: 'sec_19' },
      { questionId: 'q_030', topicId: 'sec_19' },
      { questionId: 'q_025', topicId: 'sec_19' },
      { questionId: 'q_026', topicId: 'sec_19' },
      { questionId: 'q_027', topicId: 'sec_19' },
      // top_3 4 题
      { questionId: 'q_013', topicId: 'sec_8' },
      { questionId: 'q_014', topicId: 'sec_7' },
      { questionId: 'q_015', topicId: 'sec_8' },
      { questionId: 'q_017', topicId: 'sec_8' },
      // top_2 5 题
      { questionId: 'q_007', topicId: 'sec_2' },
      { questionId: 'q_008', topicId: 'sec_4' },
      { questionId: 'q_009', topicId: 'sec_1' },
      { questionId: 'q_010', topicId: 'sec_4' },
      { questionId: 'q_012', topicId: 'sec_5' },
      // top_4 2 题
      { questionId: 'q_022', topicId: 'sec_17' },
      { questionId: 'q_024', topicId: 'sec_16' }
    ]
  }
];
