const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');

const PORT = process.env.PORT || 8080;
const HOST = '0.0.0.0';
const ROOT_DIR = __dirname;
const DATA_DIR = path.join(ROOT_DIR, 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const CUSTOM_EXAMS_FILE = path.join(DATA_DIR, 'exams-custom.json');

const ADMIN_IDS = ['ADMIN', 'ADMIN-M1', 'TEACHER'];
const SUBJECT_KEYS = ['math', 'sci', 'thai', 'eng', 'soc'];

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon'
};

// ==================== PERSISTENT USER DB ====================
function ensureDb() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DB_FILE)) {
    fs.writeFileSync(DB_FILE, JSON.stringify({ adminIds: ADMIN_IDS, users: {} }, null, 2), 'utf8');
  }
}

let dbCache = null;

function loadDb() {
  ensureDb();
  if (!dbCache) {
    try {
      dbCache = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
      if (!dbCache.users) dbCache.users = {};
    } catch (e) {
      dbCache = { adminIds: ADMIN_IDS, users: {} };
    }
  }
  return dbCache;
}

function saveDb() {
  ensureDb();
  const tmpFile = DB_FILE + '.tmp';
  fs.writeFileSync(tmpFile, JSON.stringify(dbCache, null, 2), 'utf8');
  fs.renameSync(tmpFile, DB_FILE);
}

// ==================== 5,000+ EXAM & TEACHING DATA BANK ====================
let examListCache = null;

function loadAllExams() {
  if (examListCache) return examListCache;
  let all = [];
  for (const sub of SUBJECT_KEYS) {
    const f = path.join(DATA_DIR, `exams-${sub}.json`);
    if (fs.existsSync(f)) {
      const parsed = JSON.parse(fs.readFileSync(f, 'utf8'));
      if (Array.isArray(parsed.questions)) all = all.concat(parsed.questions);
    }
  }
  if (fs.existsSync(CUSTOM_EXAMS_FILE)) {
    try {
      const custom = JSON.parse(fs.readFileSync(CUSTOM_EXAMS_FILE, 'utf8'));
      if (Array.isArray(custom.questions)) {
        const map = new Map(all.map(q => [q.id, q]));
        custom.questions.forEach(cq => map.set(cq.id, cq));
        all = Array.from(map.values());
      }
    } catch (e) {
      // ignore
    }
  }
  examListCache = all;
  return examListCache;
}

function saveCustomQuestion(newItem) {
  let customList = [];
  if (fs.existsSync(CUSTOM_EXAMS_FILE)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(CUSTOM_EXAMS_FILE, 'utf8'));
      if (Array.isArray(parsed.questions)) customList = parsed.questions;
    } catch (e) {
      customList = [];
    }
  }
  const idx = customList.findIndex(q => q.id === newItem.id);
  if (idx >= 0) customList[idx] = newItem;
  else customList.push(newItem);

  fs.writeFileSync(
    CUSTOM_EXAMS_FILE,
    JSON.stringify({ updatedAt: new Date().toISOString(), questions: customList }, null, 2),
    'utf8'
  );
  examListCache = null;
  return loadAllExams();
}

function normalizeExamItem(raw, existingCount = 0) {
  const subject = SUBJECT_KEYS.includes(raw.subject) ? raw.subject : 'math';
  const id = (raw.id && String(raw.id).trim()) || `${subject}-custom-${existingCount + 1}`;
  const td = raw.teachingData || {};
  return {
    id,
    subject,
    examYear: raw.examYear || 'แนวข้อสอบเก่าเพิ่มเติม',
    examCategory: raw.examCategory || 'Gifted / โรงเรียนดัง',
    schoolTag: raw.schoolTag || 'แนวโรงเรียนดัง',
    topic: raw.topic || 'แนวข้อสอบประยุกต์',
    difficulty: Math.min(5, Math.max(1, Number(raw.difficulty) || 4)),
    stem: String(raw.stem || '').trim(),
    box: String(raw.box || '').trim(),
    choices: Array.isArray(raw.choices) ? raw.choices.slice(0, 4).map(String) : ['', '', '', ''],
    answer: Math.min(3, Math.max(0, Number(raw.answer) || 0)),
    teachingData: {
      hint: td.hint || raw.hint || 'พิจารณาเงื่อนไขโจทย์ทีละขั้น',
      trap: td.trap || raw.trap || 'ระวังหน่วยวัดและสิ่งที่โจทย์ถามตอนท้าย',
      concept: td.concept || raw.concept || 'หลักการสำคัญตามสาระวิชา',
      steps: Array.isArray(td.steps) && td.steps.length > 0
        ? td.steps
        : [{ title: 'ขั้นตอนที่ 1: วิเคราะห์และคำนวณ', detail: 'แก้ปัญหาตามหลักการข้างต้น' }],
      shortcut: td.shortcut || raw.shortcut || 'ตัดตัวเลือกที่ขัดแย้งออกก่อนเสมอ',
      whyWrong: td.whyWrong || raw.whyWrong || 'ตัวเลือกอื่นคำนวณผิดขั้นหรือไม่ตรงเงื่อนไข'
    }
  };
}

function normalizeId(raw) {
  return String(raw || '').trim().toUpperCase().replace(/\s+/g, '-');
}

function isAdminId(userId) {
  return ADMIN_IDS.includes(normalizeId(userId));
}

function createOrGetUser(rawId, displayName = '') {
  const db = loadDb();
  const userId = normalizeId(rawId);
  const now = new Date().toISOString();

  if (!db.users[userId]) {
    db.users[userId] = {
      userId,
      name: (displayName || '').trim() || userId,
      createdAt: now,
      lastSeenAt: now,
      xp: 0,
      streak: 1,
      totalStudySeconds: 0,
      solvedIds: [],
      mistakeIds: [],
      attemptsCount: 0,
      correctCount: 0,
      wrongCount: 0,
      guidedCount: 0,
      subjectStats: {
        math: { attempts: 0, correct: 0, wrong: 0, guided: 0 },
        sci: { attempts: 0, correct: 0, wrong: 0, guided: 0 },
        thai: { attempts: 0, correct: 0, wrong: 0, guided: 0 },
        eng: { attempts: 0, correct: 0, wrong: 0, guided: 0 },
        soc: { attempts: 0, correct: 0, wrong: 0, guided: 0 }
      },
      currentActivity: 'เพิ่งเข้าสู่ระบบ (หน้าแรก)',
      recentLogs: []
    };
    saveDb();
  } else {
    if (displayName && displayName.trim() && db.users[userId].name === userId) {
      db.users[userId].name = displayName.trim();
    }
    db.users[userId].lastSeenAt = now;
    saveDb();
  }
  return db.users[userId];
}

function generateNextUserId() {
  const db = loadDb();
  let num = Object.keys(db.users).length + 1;
  while (db.users[`M1-${String(num).padStart(3, '0')}`]) num++;
  return `M1-${String(num).padStart(3, '0')}`;
}

function getLanIPs() {
  const nets = os.networkInterfaces();
  const ips = [];
  for (const name of Object.keys(nets)) {
    for (const net of nets[name]) {
      if (net.family === 'IPv4' && !net.internal && !net.address.startsWith('169.254.')) {
        ips.push({ name, address: net.address });
      }
    }
  }
  return ips;
}

function sendJson(res, status, payload) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(JSON.stringify(payload));
}

function parseBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => {
      body += chunk.toString('utf8');
      if (body.length > 15e6) reject(new Error('Payload too large'));
    });
    req.on('end', () => {
      if (!body) return resolve({});
      try {
        resolve(JSON.parse(body));
      } catch (e) {
        reject(e);
      }
    });
    req.on('error', reject);
  });
}

// ==================== HTTP SERVER ====================
const server = http.createServer(async (req, res) => {
  try {
    const reqUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const pathname = reqUrl.pathname;

    if (pathname === '/api/lan' && req.method === 'GET') {
      return sendJson(res, 200, { port: PORT, ips: getLanIPs() });
    }

    if (pathname === '/api/exams/custom' && req.method === 'GET') {
      if (fs.existsSync(CUSTOM_EXAMS_FILE)) {
        const parsed = JSON.parse(fs.readFileSync(CUSTOM_EXAMS_FILE, 'utf8'));
        return sendJson(res, 200, { questions: parsed.questions || [] });
      }
      return sendJson(res, 200, { questions: [] });
    }

    if (pathname === '/api/exams' && req.method === 'GET') {
      const all = loadAllExams();
      const sub = reqUrl.searchParams.get('subject');
      const year = reqUrl.searchParams.get('year');
      const keyword = (reqUrl.searchParams.get('q') || '').trim().toLowerCase();
      const limit = Number(reqUrl.searchParams.get('limit')) || 0;

      let list = all;
      if (sub && sub !== 'all') list = list.filter(item => item.subject === sub);
      if (year && year !== 'all') list = list.filter(item => (item.examYear || '').includes(year));
      if (keyword) {
        list = list.filter(item =>
          item.id.toLowerCase().includes(keyword) ||
          item.topic.toLowerCase().includes(keyword) ||
          item.stem.toLowerCase().includes(keyword)
        );
      }
      const totalMatched = list.length;
      if (limit > 0) list = list.slice(0, limit);

      return sendJson(res, 200, {
        totalInBank: all.length,
        matchedCount: totalMatched,
        questions: list
      });
    }

    if (pathname.startsWith('/api/exams/teaching/') && req.method === 'GET') {
      const qId = decodeURIComponent(pathname.replace('/api/exams/teaching/', ''));
      const found = loadAllExams().find(q => q.id === qId);
      if (!found) return sendJson(res, 404, { error: 'ไม่พบรหัสข้อสอบนี้' });
      return sendJson(res, 200, {
        id: found.id,
        subject: found.subject,
        topic: found.topic,
        teachingData: found.teachingData
      });
    }

    if (pathname === '/api/admin/exams' && req.method === 'POST') {
      const body = await parseBody(req);
      if (!isAdminId(body.adminId)) return sendJson(res, 403, { error: 'เฉพาะ ADMIN เท่านั้น' });
      const all = loadAllExams();
      const item = normalizeExamItem(body.question || {}, all.length);
      if (!item.stem || item.choices.some(c => !c.trim())) {
        return sendJson(res, 400, { error: 'กรุณากรอกโจทย์และตัวเลือกทั้ง 4 ข้อให้ครบ' });
      }
      const updatedAll = saveCustomQuestion(item);
      return sendJson(res, 200, { ok: true, item, totalQuestions: updatedAll.length });
    }

    if (pathname === '/api/admin/exams/import' && req.method === 'POST') {
      const body = await parseBody(req);
      if (!isAdminId(body.adminId)) return sendJson(res, 403, { error: 'เฉพาะ ADMIN เท่านั้น' });
      const incoming = Array.isArray(body.questions) ? body.questions : [];
      if (incoming.length === 0) return sendJson(res, 400, { error: 'ไม่พบรายการ questions' });
      let added = 0;
      incoming.forEach(raw => {
        const item = normalizeExamItem(raw, loadAllExams().length + added);
        if (item.stem) {
          saveCustomQuestion(item);
          added++;
        }
      });
      return sendJson(res, 200, { ok: true, added, updated: 0, totalQuestions: loadAllExams().length });
    }

    if (pathname === '/api/auth/suggest-id' && req.method === 'GET') {
      const db = loadDb();
      const publicUsers = Object.values(db.users).map(u => ({
        userId: u.userId,
        name: u.name,
        xp: u.xp,
        solvedCount: u.solvedIds.length,
        lastSeenAt: u.lastSeenAt
      }));
      return sendJson(res, 200, { suggestedId: generateNextUserId(), existingUsers: publicUsers });
    }

    if (pathname === '/api/auth/login' && req.method === 'POST') {
      const body = await parseBody(req);
      const rawId = normalizeId(body.userId);
      if (!rawId || rawId.length < 2) return sendJson(res, 400, { error: 'กรุณาระบุ ID อย่างน้อย 2 ตัวอักษร' });
      if (isAdminId(rawId)) return sendJson(res, 200, { role: 'admin', adminId: rawId });
      const user = createOrGetUser(rawId, body.name || '');
      return sendJson(res, 200, { role: 'student', user });
    }

    if (pathname === '/api/user/sync' && req.method === 'POST') {
      const body = await parseBody(req);
      const userId = normalizeId(body.userId);
      if (!userId || isAdminId(userId)) return sendJson(res, 400, { error: 'Invalid student ID' });

      const user = createOrGetUser(userId, body.name || '');
      const now = new Date().toISOString();
      user.lastSeenAt = now;

      if (typeof body.xp === 'number') user.xp = body.xp;
      if (typeof body.streak === 'number') user.streak = body.streak;
      if (Array.isArray(body.solvedIds)) user.solvedIds = body.solvedIds;
      if (Array.isArray(body.mistakeIds)) user.mistakeIds = body.mistakeIds;
      if (typeof body.activity === 'string' && body.activity.trim()) user.currentActivity = body.activity.trim();
      if (typeof body.deltaStudySeconds === 'number' && body.deltaStudySeconds > 0) {
        user.totalStudySeconds = (user.totalStudySeconds || 0) + Math.min(body.deltaStudySeconds, 120);
      }

      if (body.event && body.event.questionId) {
        const ev = body.event;
        const sub = ev.subject || 'math';
        if (!user.subjectStats[sub]) user.subjectStats[sub] = { attempts: 0, correct: 0, wrong: 0, guided: 0 };
        user.attemptsCount = (user.attemptsCount || 0) + 1;
        user.subjectStats[sub].attempts += 1;
        if (ev.status === 'correct') {
          user.correctCount = (user.correctCount || 0) + 1;
          user.subjectStats[sub].correct += 1;
        } else if (ev.status === 'wrong') {
          user.wrongCount = (user.wrongCount || 0) + 1;
          user.subjectStats[sub].wrong += 1;
        } else if (ev.status === 'guided') {
          user.guidedCount = (user.guidedCount || 0) + 1;
          user.subjectStats[sub].guided += 1;
        }

        user.recentLogs.unshift({
          at: now,
          questionId: ev.questionId,
          subject: sub,
          topic: ev.topic || '',
          status: ev.status,
          choiceText: ev.choiceText || ''
        });
        if (user.recentLogs.length > 60) user.recentLogs = user.recentLogs.slice(0, 60);
      }

      saveDb();
      return sendJson(res, 200, { ok: true, user });
    }

    if (pathname === '/api/admin/overview' && req.method === 'GET') {
      const adminId = normalizeId(reqUrl.searchParams.get('adminId'));
      if (!isAdminId(adminId)) return sendJson(res, 403, { error: 'เฉพาะ ID ADMIN เท่านั้น' });

      const db = loadDb();
      const totalQ = loadAllExams().length;
      const nowMs = Date.now();
      const usersList = Object.values(db.users)
        .map(u => {
          const lastMs = new Date(u.lastSeenAt || u.createdAt).getTime();
          const isOnline = nowMs - lastMs <= 45000;
          return { ...u, isOnline, secondsAgo: Math.max(0, Math.round((nowMs - lastMs) / 1000)) };
        })
        .sort((a, b) => (a.isOnline !== b.isOnline ? (a.isOnline ? -1 : 1) : new Date(b.lastSeenAt) - new Date(a.lastSeenAt)));

      const liveFeed = [];
      usersList.forEach(u => {
        (u.recentLogs || []).slice(0, 12).forEach(log => liveFeed.push({ userId: u.userId, userName: u.name, ...log }));
      });
      liveFeed.sort((a, b) => new Date(b.at) - new Date(a.at));

      return sendJson(res, 200, {
        serverTime: new Date().toISOString(),
        lanIps: getLanIPs(),
        port: PORT,
        totalQuestionsInBank: totalQ,
        totalStudents: usersList.length,
        onlineCount: usersList.filter(u => u.isOnline).length,
        users: usersList,
        liveFeed: liveFeed.slice(0, 30)
      });
    }

    if (pathname === '/api/admin/create-user' && req.method === 'POST') {
      const body = await parseBody(req);
      if (!isAdminId(body.adminId)) return sendJson(res, 403, { error: 'Forbidden' });
      const newId = normalizeId(body.userId || generateNextUserId());
      if (isAdminId(newId)) return sendJson(res, 400, { error: 'ไม่สามารถใช้รหัสซ้ำกับ ADMIN ได้' });
      const user = createOrGetUser(newId, body.name || '');
      return sendJson(res, 200, { ok: true, user });
    }

    if (pathname === '/api/admin/delete-user' && req.method === 'POST') {
      const body = await parseBody(req);
      if (!isAdminId(body.adminId)) return sendJson(res, 403, { error: 'Forbidden' });
      const targetId = normalizeId(body.userId);
      const db = loadDb();
      if (db.users[targetId]) {
        delete db.users[targetId];
        saveDb();
      }
      return sendJson(res, 200, { ok: true });
    }

    // Static Files (including ./data/exams-*.json)
    let safePath = decodeURIComponent(pathname);
    if (safePath === '/') safePath = '/index.html';

    const filePath = path.normalize(path.join(ROOT_DIR, safePath));
    if (!filePath.startsWith(ROOT_DIR) || filePath === DB_FILE) {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('403 Forbidden');
      return;
    }

    fs.readFile(filePath, (err, content) => {
      if (err) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('404 Not Found');
        return;
      }
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, {
        'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
        'Cache-Control': 'no-cache'
      });
      res.end(content);
    });
  } catch (e) {
    sendJson(res, 500, { error: 'Internal Server Error', detail: e.message });
  }
});

ensureDb();
const totalLoaded = loadAllExams().length;
server.listen(PORT, HOST, () => {
  const ips = getLanIPs();
  console.log('==============================================================');
  console.log(`🚀 NEXTGEN M.1 — Server พร้อมคลังข้อสอบ ${totalLoaded.toLocaleString()} ข้อ!`);
  console.log('==============================================================');
  console.log(`💻 เปิดจากเครื่องนี้:      http://localhost:${PORT}`);
  ips.forEach(ip => {
    console.log(`📱 เปิดผ่านวงแลน (${ip.name}): http://${ip.address}:${PORT}`);
  });
  console.log('🔑 รหัสเข้าโหมดมอนิเตอร์:  ADMIN  (หรือ ADMIN-M1)');
  console.log('==============================================================');
});
