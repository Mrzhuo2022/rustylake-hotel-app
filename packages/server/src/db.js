/**
 * db.js —— better-sqlite3 连接 + 初始化
 */

import Database from 'better-sqlite3';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mkdirSync } from 'node:fs';

const __dirname = dirname(fileURLToPath(import.meta.url));

let _db = null;

/** 读取并返回配置 */
export function getConfig() {
  const configured = process.env.DB_PATH || './data/rustylake.sqlite';
  // 相对路径：相对于 server 包根（而非 cwd），保证无论从哪个目录启动都指向同一文件
  const abs = resolve(__dirname, '..', configured);
  return { dbPath: abs };
}

/** 获取单例 db 连接（懒加载 + 自动建表） */
export function getDb() {
  if (_db) return _db;

  const { dbPath } = getConfig();
  // 确保数据目录存在
  mkdirSync(dirname(dbPath), { recursive: true });

  _db = new Database(dbPath);
  _db.pragma('journal_mode = WAL');
  _db.pragma('foreign_keys = ON');

  // 自动建表（IF NOT EXISTS，幂等）
  const schema = readFileSync(join(__dirname, 'schema.sql'), 'utf8');
  _db.exec(schema);

  return _db;
}

/** 关闭连接（测试用） */
export function closeDb() {
  if (_db) {
    _db.close();
    _db = null;
  }
}
