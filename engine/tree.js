// 知识点树工具：一级/二级节点、向上归组映射

export function getRootTopics(topics = []) {
  return (topics || [])
    .filter((t) => !t.parentId)
    .sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0) || String(a.id).localeCompare(String(b.id)));
}

/** 构建「任意 topicId → 一级根节点 id」的映射函数 */
export function buildRootMapper(topics = []) {
  const byId = new Map((topics || []).map((t) => [t.id, t]));
  const memo = new Map();
  return function rootOf(topicId) {
    if (!topicId) return null;
    if (memo.has(topicId)) return memo.get(topicId);
    let cur = byId.get(topicId);
    let guard = 0;
    while (cur && cur.parentId && byId.has(cur.parentId) && guard++ < 100) {
      cur = byId.get(cur.parentId);
    }
    const rootId = cur ? cur.id : null;
    memo.set(topicId, rootId);
    return rootId;
  };
}
