// 演示包：导出（绝不含 API Key）/ 结构校验后导入覆盖 / 一键重置
import { db, USER_TABLES } from './db.js';
import { initDataLayer } from './content.js';

export async function exportDemoPackage() {
  const data = {};
  for (const name of USER_TABLES) {
    data[name] = await db.table(name).toArray();
  }
  // 只含用户本地数据与模型缓存，绝不包含 llmConfig / apiKey
  return { version: 1, exportedAt: new Date().toISOString(), data };
}

export async function importDemoPackage(pkgJson) {
  let pkg = pkgJson;
  if (typeof pkg === 'string') {
    try {
      pkg = JSON.parse(pkg);
    } catch {
      throw new Error('演示包不是合法的 JSON 文件');
    }
  }
  if (!pkg || pkg.version !== 1 || typeof pkg.data !== 'object' || pkg.data === null) {
    throw new Error('演示包结构不正确：缺少 version 或 data');
  }
  for (const name of USER_TABLES) {
    if (pkg.data[name] !== undefined && !Array.isArray(pkg.data[name])) {
      throw new Error(`演示包结构不正确：${name} 应为数组`);
    }
  }

  await db.transaction('rw', ...USER_TABLES.map((n) => db.table(n)), async () => {
    for (const name of USER_TABLES) {
      await db.table(name).clear();
      const rows = pkg.data[name] || [];
      if (rows.length) await db.table(name).bulkPut(rows);
    }
  });

  return {
    importedAt: new Date().toISOString(),
    questionCount: await db.questions.count(),
    wrongCount: await db.wrongBook.count()
  };
}

export async function resetToSeed() {
  await db.transaction('rw', ...USER_TABLES.map((n) => db.table(n)), async () => {
    for (const name of USER_TABLES) await db.table(name).clear();
  });
  try {
    await initDataLayer();
  } catch { /* 保留已缓存内容 */ }
  return { reset: true };
}
