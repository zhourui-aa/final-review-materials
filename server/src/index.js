// 后端启动入口：API + 静态托管前端构建产物（dist/）
import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { ensureSeed } from './seed.js';
import { publicRouter } from './routes-public.js';
import { adminRouter } from './routes-admin.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function createApp() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  app.use('/api/admin', adminRouter);
  app.use('/api', publicRouter);

  // API 404（在静态托管之前拦截）
  app.use('/api', (req, res) => {
    res.status(404).json({ error: { message: '接口不存在' } });
  });

  // 生产模式：托管前端构建产物
  const distDir = path.resolve(__dirname, '..', '..', 'dist');
  if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
  }

  // 统一错误处理
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    const status = err.status || 500;
    if (status >= 500) console.error('[server error]', err);
    res.status(status).json({ error: { message: err.message || '服务器内部错误' } });
  });

  return app;
}

export function start(port = Number(process.env.PORT) || 8787) {
  ensureSeed();
  const app = createApp();
  return app.listen(port, () => {
    console.log(`[server] 期末复习产品后端已启动: http://localhost:${port}`);
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  start();
}
