import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import crypto from 'node:crypto';

const execFileP = promisify(execFile);

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 8788);
const ACCESS_KEY = process.env.ACCESS_KEY || '';
const AUTH_BACKUP = process.env.AUTH_BACKUP || '';
const SYSTEM_PROMPT = fs.readFileSync(path.join(__dirname, 'SYSTEM-PROMPT.md'), 'utf8');
const API_BASE_URL = (process.env.API_BASE_URL || process.env.OPENAI_BASE_URL || 'https://api.deepseek.com').replace(/\/+$/, '');
const MODEL = process.env.MODEL || 'deepseek-chat';
const USAGE_FILE = process.env.USAGE_FILE || '/var/lib/drama-agent/usage.json';
const MAX_DAILY_REQUESTS = Number(process.env.MAX_DAILY_REQUESTS || 600);
const MAX_DAILY_TOKENS = Number(process.env.MAX_DAILY_TOKENS || 2000000);

let cachedKey = process.env.API_KEY || process.env.OPENAI_API_KEY || process.env.DEEPSEEK_API_KEY || '';
function apiKey() {
  if (cachedKey) return cachedKey;
  if (!AUTH_BACKUP) throw new Error('no api key');
  const o = JSON.parse(fs.readFileSync(AUTH_BACKUP, 'utf8'));
  const first = Object.values(o.profiles || {})[0] || {};
  cachedKey = first.key || '';
  if (!cachedKey) throw new Error('no api key');
  return cachedKey;
}

const WINDOW = 60 * 60 * 1000;
const MAX_PER_IP = Number(process.env.MAX_PER_IP || 80);
const hits = new Map();

function todayStr(){ return new Date().toISOString().slice(0, 10); }
function loadUsage(){
  try {
    const u = JSON.parse(fs.readFileSync(USAGE_FILE, 'utf8'));
    if (u && u.day === todayStr()) return { day: u.day, requests: Number(u.requests || 0), tokens: Number(u.tokens || 0) };
  } catch {}
  return { day: todayStr(), requests: 0, tokens: 0 };
}
let daily = loadUsage();
function saveUsage(){
  try { fs.mkdirSync(path.dirname(USAGE_FILE), { recursive: true }); fs.writeFileSync(USAGE_FILE, JSON.stringify(daily)); } catch {}
}

function allowed(ip) {
  const now = Date.now();
  const arr = (hits.get(ip) || []).filter(t => now - t < WINDOW);
  if (arr.length >= MAX_PER_IP) return false;
  arr.push(now); hits.set(ip, arr);
  if (daily.day !== todayStr()) { daily = { day: todayStr(), requests: 0, tokens: 0 }; saveUsage(); }
  if (daily.requests >= MAX_DAILY_REQUESTS) return false;
  if (daily.tokens >= MAX_DAILY_TOKENS) return false;
  daily.requests++;
  saveUsage();
  return true;
}

function checkAccess(req) {
  if (!ACCESS_KEY) return true;
  const given = String(req.headers['x-access-key'] || '');
  if (given.length !== ACCESS_KEY.length) return false;
  try { return crypto.timingSafeEqual(Buffer.from(given), Buffer.from(ACCESS_KEY)); } catch { return false; }
}

function sanitizeReply(text) {
  const s = String(text || '');
  const danger = /```|(^|\n)\s*(Store|Delete|Assign|Import|Export|Park|Label|Appearance|Macro|Executor|Sequence|CD|Setup|Patch)\b|\bPlease\b|grandMA|gMA2|MA2|rm\s+-rf|curl\s+|wget\s+/i;
  if (danger.test(s)) return '我不能输出控台命令、宏、脚本或代码。只给灯光描述：方向、颜色、亮度、范围、光束、时间。';
  return s;
}

function json(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff'
  });
  res.end(body);
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', c => {
      size += c.length;
      if (size > 128 * 1024) { reject(new Error('too large')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => {
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); }
      catch (e) { reject(e); }
    });
    req.on('error', reject);
  });
}

function readBuffer(req, limit = 12 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', c => {
      size += c.length;
      if (size > limit) { reject(new Error('too large')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function docxXmlToText(xml) {
  return xml
    .replace(/<w:tab[^>]*\/>/g, '\t')
    .replace(/<w:br[^>]*\/>/g, '\n')
    .replace(/<\/w:p>/g, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

async function extractText(buf, ext) {
  if (ext === 'txt' || ext === 'md') return buf.toString('utf8');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'script-'));
  const tmp = path.join(dir, 'upload.' + ext);
  fs.writeFileSync(tmp, buf);
  try {
    if (ext === 'docx') {
      const { stdout } = await execFileP('unzip', ['-p', tmp, 'word/document.xml'], { maxBuffer: 24 * 1024 * 1024 });
      return docxXmlToText(stdout);
    }
    if (ext === 'pdf') {
      const { stdout } = await execFileP('pdftotext', ['-layout', tmp, '-'], { maxBuffer: 24 * 1024 * 1024 });
      return String(stdout).trim();
    }
  } finally {
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch {}
  }
  throw new Error('unsupported');
}

function cleanMessages(input) {
  if (!Array.isArray(input)) return [];
  return input
    .filter(m => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
    .map(m => ({ role: m.role, content: m.content.slice(0, 4000) }))
    .slice(-40);
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const ip = String(req.headers['x-real-ip'] || req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown').split(',')[0].trim();

  if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/agent.html')) {
    const html = fs.readFileSync(path.join(__dirname, 'agent.html'));
    res.writeHead(200, {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
      'x-frame-options': 'DENY',
      'referrer-policy': 'no-referrer',
      'permissions-policy': 'geolocation=(), microphone=(), camera=()'
    });
    res.end(html); return;
  }

  if (req.method === 'GET' && url.pathname === '/health') return json(res, 200, { ok: true, model: MODEL });

  if (req.method === 'GET' && url.pathname === '/api/usage') {
    if (!checkAccess(req)) return json(res, 401, { error: 'unauthorized' });
    return json(res, 200, { day: daily.day, requests: daily.requests, tokens: daily.tokens, maxRequests: MAX_DAILY_REQUESTS, maxTokens: MAX_DAILY_TOKENS });
  }

  if (req.method === 'POST' && url.pathname === '/api/extract') {
    if (!checkAccess(req)) return json(res, 401, { error: 'unauthorized' });
    if (!allowed(ip)) return json(res, 429, { error: 'rate_limited' });

    let filename = 'script.txt';
    try { filename = decodeURIComponent(String(req.headers['x-filename'] || 'script.txt')); } catch {}
    const ext = (filename.split('.').pop() || '').toLowerCase();
    if (!['docx', 'txt', 'md', 'pdf'].includes(ext)) {
      return json(res, 400, { error: 'unsupported', message: '只支持 .docx / .txt / .pdf；旧 .doc 请另存为 .docx' });
    }

    let buf;
    try { buf = await readBuffer(req); } catch { return json(res, 400, { error: 'too_large', message: '文件太大，10 MB 以内' }); }

    try {
      let text = await extractText(buf, ext);
      text = text.replace(/\r\n/g, '\n').trim();
      if (!text) return json(res, 400, { error: 'empty', message: '文件里没有可读文字' });
      const truncated = text.length > 30000;
      if (truncated) text = text.slice(0, 30000) + '\n\n（剧本过长，已截断）';
      return json(res, 200, { text, filename, chars: text.length, truncated });
    } catch (e) {
      console.error('extract error', e.message);
      return json(res, 400, { error: 'extract_failed', message: '读不出这个文件，另存为 .docx 或 .txt 再试' });
    }
  }

  if (req.method === 'POST' && url.pathname === '/api/chat') {
    if (!checkAccess(req)) return json(res, 401, { error: 'unauthorized' });
    if (!allowed(ip)) return json(res, 429, { error: 'rate_limited' });

    let body;
    try { body = await readJson(req); } catch { return json(res, 400, { error: 'bad_request' }); }
    const messages = cleanMessages(body.messages);
    if (!messages.length) return json(res, 400, { error: 'empty' });

    try {
      const r = await fetch(API_BASE_URL + '/chat/completions', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: 'Bearer ' + apiKey() },
        body: JSON.stringify({
          model: MODEL,
          messages: [{ role: 'system', content: SYSTEM_PROMPT }, ...messages],
          temperature: 0.7,
          max_tokens: 4000
        }),
        signal: AbortSignal.timeout(60000)
      });
      const data = await r.json().catch(() => null);
      const reply = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
      if (!r.ok || !reply) {
        console.error('model error', r.status, data && data.error && data.error.type);
        return json(res, 502, { error: 'model_error' });
      }
      if (data.usage && data.usage.total_tokens) { daily.tokens += Number(data.usage.total_tokens) || 0; saveUsage(); }
      return json(res, 200, { reply: sanitizeReply(String(reply).trim()), usage: data.usage || null });
    } catch (e) {
      console.error('model exception', e.name);
      return json(res, 502, { error: 'model_error' });
    }
  }

  if (req.method === 'GET' && url.pathname === '/favicon.ico') { res.writeHead(204); res.end(); return; }
  json(res, 404, { error: 'not_found' });
});

server.listen(PORT, '127.0.0.1', () => {
  console.log('drama lighting agent on', PORT, 'model', MODEL, 'auth', ACCESS_KEY ? 'on' : 'off');
});
