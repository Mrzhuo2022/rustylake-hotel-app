/**
 * 生产启动器：跨平台设置 NODE_ENV=production 后启动 server
 *
 * 用法：node packages/server/start.mjs
 * 或：  npm start
 *
 * 这样避免 Windows cmd 不认 `NODE_ENV=production node ...` 内联语法的问题，
 * 也不需要装 cross-env 依赖。
 */

process.env.NODE_ENV = 'production';
await import('./src/index.js');
