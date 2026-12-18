// 3 份内置样例资料（链路 C 演示用；用户上传的资料存 IndexedDB，与这里合并展示）
export const SAMPLE_MATERIALS = [
  {
    id: 'mat_sample_1',
    subjectId: 'subj_calculus1',
    title: '第2章 极限与连续 复习课件.pptx',
    format: 'pptx',
    pageCount: 24,
    charCount: 3820,
    uploadedAt: '2026-12-10T12:30:00.000Z',
    focusItems: [
      {
        id: 'foc_1', keyword: '极限', hitCount: 18, score: 64,
        matchedTopicId: 'top_2', matchedTopicName: '极限与连续',
        sourcePages: [3, 5, 7, 11, 12],
        snippet: '……两个重要极限是本章考核的核心，注意 sin x/x 与 (1+1/x)^x 的标准形式……'
      },
      {
        id: 'foc_2', keyword: '等价无穷小', hitCount: 9, score: 42,
        matchedTopicId: 'top_2', matchedTopicName: '极限与连续',
        sourcePages: [8, 9],
        snippet: '……常用等价无穷小：x→0 时 sin x ~ x，tan x ~ x，1−cos x ~ x²/2……'
      },
      {
        id: 'foc_3', keyword: '连续', hitCount: 6, score: 28,
        matchedTopicId: 'top_2', matchedTopicName: '极限与连续',
        sourcePages: [15, 16],
        snippet: '……函数在一点连续的三要素：有定义、极限存在、三者相等……'
      }
    ]
  },
  {
    id: 'mat_sample_2',
    subjectId: 'subj_calculus1',
    title: '第4-5章 导数应用与不定积分 期末串讲.pdf',
    format: 'pdf',
    pageCount: 18,
    charCount: 5210,
    uploadedAt: '2026-12-09T09:10:00.000Z',
    focusItems: [
      {
        id: 'foc_1', keyword: '不定积分', hitCount: 14, score: 72,
        matchedTopicId: 'top_5', matchedTopicName: '不定积分',
        sourcePages: [9, 10, 11, 13, 15],
        snippet: '……不定积分是期末分值最高的板块，凑微分法与分部积分必须熟练……'
      },
      {
        id: 'foc_2', keyword: '洛必达', hitCount: 7, score: 36,
        matchedTopicId: 'top_4', matchedTopicName: '中值定理与导数应用',
        sourcePages: [2, 3],
        snippet: '……0/0 与 ∞/∞ 型极限可用洛必达法则，注意每次求导后检查是否仍为未定式……'
      },
      {
        id: 'foc_3', keyword: '换元', hitCount: 6, score: 31,
        matchedTopicId: 'top_5', matchedTopicName: '不定积分',
        sourcePages: [12, 14],
        snippet: '……第一类换元法（凑微分）关键是看出 u=g(x) 的结构……'
      }
    ]
  },
  {
    id: 'mat_sample_3',
    subjectId: 'subj_calculus1',
    title: '期中真题讲评（2021-2022）.docx',
    format: 'docx',
    pageCount: 1,
    charCount: 2960,
    uploadedAt: '2026-12-08T15:20:00.000Z',
    focusItems: [
      {
        id: 'foc_1', keyword: '导数', hitCount: 10, score: 50,
        matchedTopicId: 'top_3', matchedTopicName: '导数与微分',
        sourcePages: [1],
        snippet: '……期中考试导数与微分占比最大，切线方程与可导性判断是高频题型……'
      },
      {
        id: 'foc_2', keyword: '中值定理', hitCount: 5, score: 25,
        matchedTopicId: 'top_4', matchedTopicName: '中值定理与导数应用',
        sourcePages: [1],
        snippet: '……罗尔定理、拉格朗日中值定理常出现在证明题中……'
      }
    ]
  }
];
