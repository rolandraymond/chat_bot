import sqlite3 from 'sqlite3';
import fs from 'fs';
import path from 'path';

const sqlitePath = process.env.SQLITE_PATH || './chat.db';
const schemaPath = path.resolve('./db/schema.sql');

let db;

function nowIso() {
  return new Date().toISOString();
}

function safeRandomId(prefix) {
  return `${prefix}_${Math.random().toString(16).slice(2)}${Date.now().toString(16)}`;
}

export async function initDb() {
  db = new sqlite3.Database(sqlitePath);

  const schema = fs.readFileSync(schemaPath, 'utf8');
  await exec(schema);
}

function exec(sql) {
  return new Promise((resolve, reject) => {
    db.exec(sql, (err) => (err ? reject(err) : resolve()));
  });
}

function run(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function (err) {
      if (err) return reject(err);
      resolve({ changes: this.changes, lastID: this.lastID });
    });
  });
}

function all(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => (err ? reject(err) : resolve(rows)));
  });
}

function get(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => (err ? reject(err) : resolve(row)));
  });
}

export const repo = {
  nowIso,
  safeRandomId,

  async createChat({ title, provider, model }) {
    const id = safeRandomId('chat');
    await run('INSERT INTO chats (id, title, provider, model, created_at) VALUES (?, ?, ?, ?, ?)', [
      id,
      title,
      provider,
      model,
      nowIso(),
    ]);
    return id;
  },
async updateChatProvider(chatId, provider, model) {
  return new Promise((resolve, reject) => {
    db.run(
      `
      UPDATE chats
      SET provider = ?, model = ?
      WHERE id = ?
      `,
      [provider, model, chatId],
      function (err) {
        if (err) return reject(err);
        resolve(this.changes);
      },
    );
  });
},

  async listChats(limit = 50) {
    return all(
      'SELECT id, title, provider, model, created_at FROM chats ORDER BY created_at DESC LIMIT ?',
      [limit],
    );
  },

  async getChat(chatId) {
    return get('SELECT * FROM chats WHERE id = ?', [chatId]);
  },

  async renameChat(chatId, title) {
    await run('UPDATE chats SET title = ? WHERE id = ?', [title, chatId]);
  },

  async deleteChat(chatId) {
    await run('DELETE FROM chats WHERE id = ?', [chatId]);
  },

  async addMessage({ chatId, role, content, imageDataUrl = null }) {
    const id = safeRandomId('msg');
    await run(
      'INSERT INTO messages (id, chat_id, role, content, image_data_url, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      [id, chatId, role, content, imageDataUrl, nowIso()],
    );
    return id;
  },

  async getMessages(chatId) {
    return all(
      'SELECT id, role, content, image_data_url, created_at FROM messages WHERE chat_id = ? ORDER BY created_at ASC',
      [chatId],
    );
  },

  async getLastUserMessage(chatId) {
    return get(
      "SELECT * FROM messages WHERE chat_id = ? AND role = 'user' ORDER BY created_at DESC LIMIT 1",
      [chatId],
    );
  },

  async deleteLastTurn(chatId) {
    const rows = await all(
      'SELECT id, role FROM messages WHERE chat_id = ? ORDER BY created_at DESC LIMIT 2',
      [chatId],
    );

    if (rows.length === 0) return { deleted: 0 };

    const ids = rows.map((r) => r.id);
    const placeholders = ids.map(() => '?').join(',');

    const result = await run(`DELETE FROM messages WHERE id IN (${placeholders})`, ids);

    return { deleted: result.changes };
  },
};
