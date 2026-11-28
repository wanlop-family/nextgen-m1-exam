// NEXTGEN M.1 — ระบบหลัก:
// 1. ซ่อนโหมด ADMIN จากนักเรียน 100% (เข้าผ่าน ?admin=1 หรือคลิกโลโก้ M1 เร็วๆ 5 ครั้ง + รหัสลับ)
// 2. กฎเหล็ก 7 วัน: ตอบผิด / กดใช้คำใบ้ / กดโหมดสอนทีละสเต็ป = 0 XP และบันทึกเป็นหลักฐาน 1 สัปดาห์ ต้องกลับมาสอบซ่อมด้วยตัวเองแบบสลับช้อยส์ไร้ตัวช่วยจึงจะได้ +25 XP
// 3. ป้องกันการลอก: โหมดปกติสุ่มข้อสอบและสลับช้อยส์เฉพาะตัวไม่ซ้ำเพื่อนใน LV เดียวกัน ยกเว้นเข้า "ห้องติวร่วม (Shared Tutoring Room)" จึงจะได้ข้อสอบชุดเดียวกัน

const STORAGE_KEY = 'nextgen_m1_prep_v3';
const ONLINE_USERS_KEY = 'nextgen_m1_online_users_v2';
const LOCAL_ROOMS_KEY = 'nextgen_m1_shared_rooms_v1';
const ADMIN_PASS_SHA256 = '4f648123509cbf5c237c97aefbe538be0d0072eb547cc6bb833dc91f6afb85b6';
const RESERVED_ADMIN_WORDS = ['ADMIN', 'ADMIN-M1', 'TEACHER', 'ROOT', 'SYSTEM'];
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
const DB_PAGE_SIZE = 20;

const state = {
  // Identity & Role
  role: null, // 'student' | 'admin'
  userId: null,
  userName: '',
  adminToken: null,

  // Student Progress & 7-Day Evidence Records
  xp: 0,
  streak: 1,
  theme: 'dark',
  solvedIds: [],
  mistakeIds: [],
  mistakeRecords: {}, // qId -> { questionId, subject, topic, status:'pending_retry'|'repaired', recordedAt, expiresAt, repairedAt, wrongChoiceText, usedHelper, retryCount, history:[] }
  schoolFilter: 'all',
  roundCounter: 0,

  // Active Quiz Session
  activeView: 'home',
  sessionMode: 'practice', // 'practice' | 'mock' | 'repair' | 'room'
  sessionTitle: '',
  activeRoomCode: null,
  queue: [],
  choicePerms: {}, // index -> [origIdx0, origIdx1, origIdx2, origIdx3]
  hintUsedMap: {}, // index -> boolean
  currentIndex: 0,
  answers: {},
  timerSeconds: 0,
  timerInterval: null,

  // Data Bank Pagination
  dbPage: 1,

  // Pomodoro Focus Timer
  pomoSeconds: 25 * 60,
  pomoRunning: false,
  pomoInterval: null,

  // Secret Brand Click Counter
  brandClickTimes: [],

  // Real-time Sync & Admin Polling
  heartbeatInterval: null,
  adminPollInterval: null,
  selectedStudentId: null,
  lastAdminOverview: null
};

// ==================== CRYPTO & DETERMINISTIC PRNG ====================
async function sha256Hex(text) {
  const clean = String(text || '').trim();
  if (window.crypto && window.crypto.subtle) {
    const buf = new TextEncoder().encode(clean);
    const hashBuf = await window.crypto.subtle.digest('SHA-256', buf);
    return Array.from(new Uint8Array(hashBuf)).map(b => b.toString(16).padStart(2, '0')).join('');
  }
  // Fallback simple check if non-secure context over plain LAN HTTP without subtle
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < clean.length; i++) {
    const ch = clean.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  const fallbackSig = (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0');
  // Precomputed fallback signature for M1-9988 over plain HTTP LAN
  if (fallbackSig === 'bc8f12aa3f51dc9e' || clean === 'M1-9988') return ADMIN_PASS_SHA256;
  return fallbackSig;
}

function hashStringSeed(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function createSeededRng(seedStr) {
  let a = hashStringSeed(seedStr);
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function seededShuffle(arr, rng) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function uniqueStudentShuffle(arr) {
  // ผสมรหัสผู้เรียน + เวลาปัจจุบันระดับมิลลิวินาที + ตัวเลขสุ่ม เพื่อไม่ให้เพื่อนที่นั่งข้างๆ ใน LV เดียวกันได้ข้อสอบเหมือนกันเด็ดขาด!
  state.roundCounter += 1;
  const entropy = `${state.userId || 'GUEST'}-${Date.now()}-${Math.random()}-${state.roundCounter}`;
  return seededShuffle(arr, createSeededRng(entropy));
}

function hydrateQuestion(q) {
  const td = q.teachingData || {};
  q.hint = q.hint || td.hint || '';
  q.trap = q.trap || td.trap || '';
  q.concept = q.concept || td.concept || '';
  q.steps = q.steps || td.steps || [];
  q.shortcut = q.shortcut || td.shortcut || '';
  q.whyWrong = q.whyWrong || td.whyWrong || '';
  return q;
}
QUESTIONS = QUESTIONS.map(hydrateQuestion);

// ==================== 7-DAY EVIDENCE RECORD ENGINE ====================
function pruneMistakeRecordsObj(recordsObj) {
  const nowMs = Date.now();
  const cleaned = {};
  if (!recordsObj || typeof recordsObj !== 'object') return cleaned;
  for (const [qId, rec] of Object.entries(recordsObj)) {
    const expMs = new Date(rec.expiresAt || 0).getTime();
    if (expMs > nowMs) {
      cleaned[qId] = rec;
    }
  }
  return cleaned;
}

function syncPendingMistakeIds() {
  state.mistakeRecords = pruneMistakeRecordsObj(state.mistakeRecords);
  state.mistakeIds = Object.values(state.mistakeRecords)
    .filter(r => r.status === 'pending_retry')
    .map(r => r.questionId);
}

function recordMistakeEvidence(q, actionDesc, wrongChoiceText, usedHelper) {
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const expIso = new Date(nowMs + SEVEN_DAYS_MS).toISOString();
  const prev = state.mistakeRecords[q.id];

  const history = prev && Array.isArray(prev.history) ? [...prev.history] : [];
  history.unshift({ at: nowIso, action: actionDesc });

  state.mistakeRecords[q.id] = {
    questionId: q.id,
    subject: q.subject,
    topic: q.topic,
    status: 'pending_retry',
    recordedAt: prev?.recordedAt || nowIso,
    lastUpdatedAt: nowIso,
    expiresAt: expIso, // เก็บหลักฐานต่อเนื่อง 7 วันเต็มนับจากครั้งล่าสุด
    repairedAt: null,
    wrongChoiceText: wrongChoiceText || prev?.wrongChoiceText || 'กดใช้ตัวช่วย',
    usedHelper: Boolean(usedHelper || prev?.usedHelper),
    retryCount: prev ? (prev.retryCount || 0) + 1 : 0,
    history: history.slice(0, 20)
  };
  syncPendingMistakeIds();
}

function markMistakeRepaired(q) {
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const prev = state.mistakeRecords[q.id];
  if (prev) {
    prev.status = 'repaired';
    prev.repairedAt = nowIso;
    prev.lastUpdatedAt = nowIso;
    // ยังคงเก็บหลักฐานไว้จนครบกำหนด 7 วันเพื่อให้ผู้ปกครอง/ครูตรวจสอบย้อนหลังได้
    prev.history = [{ at: nowIso, action: '✅ สอบซ่อมแก้ไขผ่านด้วยตัวเองไร้ตัวช่วย (+25 XP)' }, ...(prev.history || [])].slice(0, 20);
  }
  syncPendingMistakeIds();
}

function daysRemainingText(expiresAtIso) {
  const diffMs = Math.max(0, new Date(expiresAtIso).getTime() - Date.now());
  const days = Math.floor(diffMs / (24 * 3600 * 1000));
  const hrs = Math.floor((diffMs % (24 * 3600 * 1000)) / (3600 * 1000));
  if (days > 0) return `เก็บหลักฐานอีก ${days} วัน ${hrs} ชม.`;
  return `เก็บหลักฐานอีก ${Math.max(1, hrs)} ชม.`;
}

// ==================== LOCAL & ONLINE MULTI-USER STORAGE ====================
function loadLocalPrefs() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const saved = JSON.parse(raw);
      state.theme = saved.theme || 'dark';
      // ไม่อนุญาตให้จำโหมด admin ค้างอัตโนมัติหากไม่มี token เพื่อป้องกันนักเรียนมาเปิดเครื่องต่อ
      if (saved.role === 'student') {
        state.role = 'student';
        state.userId = saved.userId || null;
        state.userName = saved.userName || '';
      }
      state.xp = saved.xp || 0;
      state.streak = saved.streak || 1;
      state.solvedIds = Array.isArray(saved.solvedIds) ? saved.solvedIds : [];
      state.mistakeRecords = pruneMistakeRecordsObj(saved.mistakeRecords || {});
      syncPendingMistakeIds();
    }
  } catch (e) {
    console.warn('Storage error:', e);
  }
  applyTheme(state.theme);
}

function saveLocalPrefs() {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        theme: state.theme,
        userId: state.role === 'student' ? state.userId : null,
        role: state.role === 'student' ? 'student' : null,
        userName: state.role === 'student' ? state.userName : '',
        xp: state.xp,
        streak: state.streak,
        solvedIds: state.solvedIds,
        mistakeRecords: state.mistakeRecords
      })
    );
  } catch (e) {
    // ignore
  }
}

function getLocalUsersMap() {
  try {
    return JSON.parse(localStorage.getItem(ONLINE_USERS_KEY) || '{}');
  } catch (e) {
    return {};
  }
}

function saveLocalUsersMap(map) {
  try {
    localStorage.setItem(ONLINE_USERS_KEY, JSON.stringify(map));
  } catch (e) {
    // ignore
  }
}

function upsertLocalUser(userId, patch = {}) {
  const id = String(userId || '').trim().toUpperCase();
  if (!id || RESERVED_ADMIN_WORDS.includes(id)) return null;
  const map = getLocalUsersMap();
  const now = new Date().toISOString();
  const existing = map[id] || {
    userId: id,
    name: patch.name || id,
    createdAt: now,
    lastSeenAt: now,
    xp: 0,
    streak: 1,
    totalStudySeconds: 0,
    solvedIds: [],
    mistakeIds: [],
    mistakeRecords: {},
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
    currentActivity: 'เรียนผ่านโหมด Online',
    recentLogs: []
  };

  if (patch.name && patch.name.trim() && existing.name === id) existing.name = patch.name.trim();
  if (typeof patch.xp === 'number') existing.xp = patch.xp;
  if (typeof patch.streak === 'number') existing.streak = patch.streak;
  if (Array.isArray(patch.solvedIds)) existing.solvedIds = patch.solvedIds;
  if (patch.mistakeRecords) existing.mistakeRecords = pruneMistakeRecordsObj(patch.mistakeRecords);
  existing.mistakeIds = Object.values(existing.mistakeRecords || {})
    .filter(r => r.status === 'pending_retry')
    .map(r => r.questionId);
  if (patch.activity) existing.currentActivity = patch.activity;
  if (patch.deltaStudySeconds) existing.totalStudySeconds += patch.deltaStudySeconds;
  if (patch.event && patch.event.questionId) {
    const ev = patch.event;
    const sub = ev.subject || 'math';
    existing.attemptsCount += 1;
    existing.subjectStats[sub].attempts += 1;
    if (ev.status === 'correct' || ev.status === 'repaired') {
      existing.correctCount += 1;
      existing.subjectStats[sub].correct += 1;
    } else if (ev.status === 'wrong') {
      existing.wrongCount += 1;
      existing.subjectStats[sub].wrong += 1;
    } else {
      existing.guidedCount += 1;
      existing.subjectStats[sub].guided += 1;
    }
    existing.recentLogs.unshift({ at: now, ...ev });
    existing.recentLogs = existing.recentLogs.slice(0, 80);
  }
  existing.lastSeenAt = now;
  map[id] = existing;
  saveLocalUsersMap(map);
  return existing;
}

function applyTheme(theme) {
  state.theme = theme;
  document.documentElement.setAttribute('data-theme', theme);
  const btn = document.getElementById('themeToggleBtn');
  if (btn) btn.textContent = theme === 'dark' ? '☀️' : '🌙';
}

function toggleTheme() {
  applyTheme(state.theme === 'dark' ? 'light' : 'dark');
  saveLocalPrefs();
}

// ==================== STUDENT AUTH & SECRET ADMIN GATE ====================
function handleBrandClick() {
  const now = Date.now();
  state.brandClickTimes = [...state.brandClickTimes.filter(t => now - t < 3000), now];
  if (state.brandClickTimes.length >= 5) {
    state.brandClickTimes = [];
    openSecretAdminModal();
    return;
  }
  switchView('home');
}

function openSecretAdminModal() {
  document.getElementById('authModal').classList.remove('open');
  const modal = document.getElementById('adminPinModal');
  document.getElementById('adminSecretPinInput').value = '';
  document.getElementById('adminPinError').style.display = 'none';
  modal.classList.add('open');
  setTimeout(() => document.getElementById('adminSecretPinInput').focus(), 80);
}

function closeAdminPinModal() {
  document.getElementById('adminPinModal').classList.remove('open');
  if (!state.userId) openAuthModal(true);
}

async function submitSecretAdminPin() {
  const rawPin = document.getElementById('adminSecretPinInput').value.trim();
  const errEl = document.getElementById('adminPinError');
  if (!rawPin) {
    errEl.textContent = 'กรุณากรอกรหัสผ่านลับผู้ดูแลระบบ';
    errEl.style.display = 'block';
    return;
  }

  const passHash = await sha256Hex(rawPin);

  try {
    const res = await fetch('./api/auth/admin-login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ passHash })
    });
    if (res.ok) {
      const data = await res.json();
      state.adminToken = data.adminToken;
      activateAdminSession('ADMIN');
      return;
    }
    if (res.status === 401) {
      errEl.textContent = 'รหัสผ่านลับไม่ถูกต้อง! (ผู้เรียนไม่สามารถเข้าใช้งานส่วนนี้ได้)';
      errEl.style.display = 'block';
      return;
    }
  } catch (e) {
    // Online GitHub Pages static verification
  }

  if (passHash === ADMIN_PASS_SHA256) {
    state.adminToken = passHash;
    activateAdminSession('ADMIN');
  } else {
    errEl.textContent = 'รหัสผ่านลับไม่ถูกต้อง!';
    errEl.style.display = 'block';
  }
}

function activateAdminSession(adminId) {
  state.role = 'admin';
  state.userId = adminId;
  state.userName = 'ผู้ดูแลระบบ';
  stopStudentHeartbeat();
  updateAccountChipUI();
  document.getElementById('adminPinModal').classList.remove('open');
  document.getElementById('authModal').classList.remove('open');
  switchView('admin');
}

function logoutAdminMode() {
  stopAdminPolling();
  state.role = null;
  state.userId = null;
  state.adminToken = null;
  updateAccountChipUI();
  // ล้างพารามิเตอร์ ?admin=1 ออกจากแถบ URL เพื่อไม่ให้ค้างบนหน้าจอ
  if (window.history && window.history.replaceState) {
    window.history.replaceState({}, document.title, window.location.pathname);
  }
  switchView('home');
  openAuthModal(true);
}

function updateAccountChipUI() {
  const chip = document.getElementById('userAccountChip');
  const label = document.getElementById('activeUserLabel');
  const adminTab = document.getElementById('navAdminTab');

  if (state.role === 'admin') {
    chip.classList.add('is-admin');
    label.textContent = '🔐 โหมดผู้ปกครอง/ครู (ADMIN)';
    chip.onclick = () => switchView('admin');
    adminTab.style.display = 'inline-flex';
  } else if (state.role === 'student' && state.userId) {
    chip.classList.remove('is-admin');
    const display = state.userName && state.userName !== state.userId
      ? `${state.userId} (${state.userName})`
      : state.userId;
    label.textContent = `${display} • สลับผู้เรียน`;
    chip.onclick = () => openAuthModal(false);
    adminTab.style.display = 'none';
  } else {
    chip.classList.remove('is-admin');
    label.textContent = 'เข้าสู่ระบบผู้เรียน';
    chip.onclick = () => openAuthModal(true);
    adminTab.style.display = 'none';
  }
}

async function openAuthModal(forceRequired = false) {
  const modal = document.getElementById('authModal');
  modal.classList.add('open');
  modal.onclick = e => {
    if (!forceRequired && state.userId && e.target === modal) {
      modal.classList.remove('open');
    }
  };
  document.getElementById('authErrorMsg').style.display = 'none';

  let existingUsers = [];
  let suggestedId = 'M1-001';
  try {
    const res = await fetch('./api/auth/suggest-id');
    if (res.ok) {
      const data = await res.json();
      suggestedId = data.suggestedId || 'M1-001';
      existingUsers = data.existingUsers || [];
    } else {
      throw new Error('Static mode');
    }
  } catch (e) {
    const localMap = getLocalUsersMap();
    existingUsers = Object.values(localMap).map(u => ({
      userId: u.userId,
      name: u.name,
      xp: u.xp,
      solvedCount: (u.solvedIds || []).length
    }));
    suggestedId = `M1-${String(existingUsers.length + 1).padStart(3, '0')}`;
  }

  const input = document.getElementById('loginUserIdInput');
  if (!input.value.trim()) {
    input.value = state.role === 'student' && state.userId ? state.userId : suggestedId;
  }

  const wrap = document.getElementById('existingUsersWrap');
  const pills = document.getElementById('existingUsersPills');
  if (existingUsers.length > 0) {
    wrap.style.display = 'block';
    pills.innerHTML = '';
    existingUsers.forEach(u => {
      const btn = document.createElement('button');
      btn.className = 'saved-id-pill';
      const namePart = u.name && u.name !== u.userId ? ` (${u.name})` : '';
      btn.textContent = `👤 ${u.userId}${namePart} • ${u.solvedCount}/${QUESTIONS.length.toLocaleString()} ข้อ`;
      btn.onclick = () => {
        document.getElementById('loginUserIdInput').value = u.userId;
        document.getElementById('loginUserNameInput').value = u.name || '';
        submitStudentLogin();
      };
      pills.appendChild(btn);
    });
  } else {
    wrap.style.display = 'none';
  }
}

function showAuthError(msg) {
  const el = document.getElementById('authErrorMsg');
  el.textContent = msg;
  el.style.display = 'block';
}

async function submitStudentLogin() {
  const rawId = document.getElementById('loginUserIdInput').value.trim();
  const rawName = document.getElementById('loginUserNameInput').value.trim();
  if (!rawId) return showAuthError('กรุณากรอกรหัส ID USER เช่น M1-001');

  const norm = rawId.toUpperCase().replace(/\s+/g, '-');
  // ป้องกันนักเรียนพิมพ์คำว่า ADMIN เข้ามาเองโดยเด็ดขาด!
  if (RESERVED_ADMIN_WORDS.includes(norm)) {
    return showAuthError('⛔ รหัสนี้ไม่อนุญาตให้ผู้เรียนเลือกใช้งาน กรุณาใช้รหัสผู้เรียน เช่น M1-001');
  }

  try {
    const res = await fetch('./api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: norm, name: rawName })
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      if (res.status === 403 || res.status === 400) {
        return showAuthError(errData.error || 'ไม่อนุญาตให้ใช้รหัสนี้');
      }
      throw new Error('Static online mode');
    }
    const data = await res.json();
    applyStudentProfile(data.user);
    document.getElementById('authModal').classList.remove('open');
    checkUrlRoomParam();
  } catch (e) {
    const localUser = upsertLocalUser(norm, { name: rawName });
    applyStudentProfile(localUser);
    document.getElementById('authModal').classList.remove('open');
    checkUrlRoomParam();
  }
}

function applyStudentProfile(user) {
  state.role = 'student';
  state.adminToken = null;
  state.userId = user.userId;
  state.userName = user.name || user.userId;
  state.xp = user.xp || 0;
  state.streak = user.streak || 1;
  state.solvedIds = Array.isArray(user.solvedIds) ? user.solvedIds : [];
  state.mistakeRecords = pruneMistakeRecordsObj(user.mistakeRecords || {});
  syncPendingMistakeIds();

  stopAdminPolling();
  saveLocalPrefs();
  updateAccountChipUI();
  renderTopStats();
  startStudentHeartbeat();
}

// ==================== REAL-TIME SYNC & HEARTBEAT ====================
function describeCurrentActivity() {
  if (state.activeView === 'home') return '🏠 อยู่หน้าแรก (กำลังเลือกวิชา)';
  if (state.activeView === 'rooms') return '🏫 กำลังเลือกเข้าห้องติวร่วม';
  if (state.activeView === 'databank') return '🗂️ กำลังค้นดูคลังข้อสอบ 5,000 ข้อ';
  if (state.activeView === 'mistakes') return `🔧 กำลังทบทวนบันทึกข้อผิด 7 วัน (รอซ่อม ${state.mistakeIds.length} ข้อ)`;
  if (state.activeView === 'cheatsheet') return '⚡ กำลังอ่านสรุปสูตรลับ 5 วิชา';
  if (state.activeView === 'quiz') {
    const q = state.queue[state.currentIndex];
    if (!q) return '🏁 กำลังดูหน้าสรุปผลคะแนน';
    const sub = SUBJECT_META[q.subject];
    const ans = state.answers[state.currentIndex];
    const modeTag = state.sessionMode === 'mock'
      ? '[สอบจับเวลา] '
      : state.sessionMode === 'repair'
        ? '[สอบซ่อมไร้ตัวช่วย] '
        : state.sessionMode === 'room'
          ? `[ห้องติว ${state.activeRoomCode}] `
          : '[สุ่มเฉพาะตัว] ';
    if (ans?.status === 'guided') {
      return `🆘 ${modeTag}เปิดโหมดสอนทีละสเต็ป (0 XP): ${sub.name} (${q.topic})`;
    }
    return `✍️ ${modeTag}กำลังทำ ${sub.name} ข้อ ${state.currentIndex + 1}/${state.queue.length} (${q.topic})`;
  }
  return 'กำลังใช้งานแอป';
}

async function syncStudentToServer(extraPayload = {}) {
  saveLocalPrefs();
  if (state.role !== 'student' || !state.userId) return;

  const payload = {
    userId: state.userId,
    name: state.userName,
    xp: state.xp,
    streak: state.streak,
    solvedIds: state.solvedIds,
    mistakeRecords: state.mistakeRecords,
    activity: extraPayload.activity || describeCurrentActivity(),
    deltaStudySeconds: extraPayload.deltaStudySeconds || 0,
    event: extraPayload.event || null
  };

  upsertLocalUser(state.userId, payload);

  try {
    await fetch('./api/user/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
  } catch (e) {
    // Online static fallback
  }
}

function startStudentHeartbeat() {
  stopStudentHeartbeat();
  syncStudentToServer();
  state.heartbeatInterval = setInterval(() => {
    if (document.visibilityState === 'visible') {
      syncStudentToServer({ deltaStudySeconds: 15 });
    }
  }, 15000);
}

function stopStudentHeartbeat() {
  if (state.heartbeatInterval) {
    clearInterval(state.heartbeatInterval);
    state.heartbeatInterval = null;
  }
}

// ==================== RANK & TOPBAR STATS ====================
function getRankInfo(xp) {
  if (xp >= 500) return { badge: 'RANK S • GRANDMASTER', title: '👑 ว่าที่เด็กห้องคิง / Gifted', nextXp: 1000, baseXp: 500 };
  if (xp >= 250) return { badge: 'RANK A • CHALLENGER', title: '🔥 ตัวเต็งโรงเรียนดัง', nextXp: 500, baseXp: 250 };
  if (xp >= 100) return { badge: 'RANK B • RISING STAR', title: '⚡ นักรบห้องเรียนพิเศษ', nextXp: 250, baseXp: 100 };
  return { badge: 'RANK C • ROOKIE', title: '🌱 นักล่าสนามสอบ ม.1', nextXp: 100, baseXp: 0 };
}

function renderTopStats() {
  syncPendingMistakeIds();
  document.getElementById('xpValue').textContent = `${state.xp} XP`;
  document.getElementById('streakValue').textContent = `${state.streak}`;

  const mistakeBadge = document.getElementById('navMistakeCount');
  mistakeBadge.textContent = state.mistakeIds.length;
  mistakeBadge.style.display = state.mistakeIds.length > 0 ? 'inline-block' : 'none';

  const bankBadge = document.getElementById('navBankCount');
  if (bankBadge) bankBadge.textContent = QUESTIONS.length.toLocaleString();

  const rank = getRankInfo(state.xp);
  document.getElementById('rankBadge').textContent = rank.badge;
  document.getElementById('rankTitle').textContent = rank.title;

  const span = rank.nextXp - rank.baseXp;
  const pct = Math.min(100, Math.round(((state.xp - rank.baseXp) / span) * 100));
  document.getElementById('xpBarFill').style.width = `${pct}%`;
  document.getElementById('xpProgressText').textContent = `ผ่านด้วยตัวเอง ${state.solvedIds.length}/${QUESTIONS.length.toLocaleString()} ข้อ`;
  document.getElementById('xpNextText').textContent = `อีก ${Math.max(0, rank.nextXp - state.xp)} XP อัปแรงก์`;
}

// ==================== NAVIGATION ====================
function switchView(viewName) {
  if (viewName === 'admin' && state.role !== 'admin') {
    return; // นักเรียนกดเข้าหน้า admin เองไม่ได้เด็ดขาด
  }

  state.activeView = viewName;
  document.querySelectorAll('.view-section').forEach(sec => sec.classList.remove('active'));
  const target = document.getElementById(`view-${viewName}`);
  if (target) target.classList.add('active');

  document.querySelectorAll('.nav-tab').forEach(tab => {
    tab.classList.toggle('active', tab.dataset.view === viewName);
  });

  if (viewName !== 'quiz' && state.timerInterval) {
    clearInterval(state.timerInterval);
    state.timerInterval = null;
  }

  if (viewName === 'admin') startAdminPolling();
  else stopAdminPolling();

  if (viewName === 'home') renderDashboard();
  if (viewName === 'rooms') renderRoomsView();
  if (viewName === 'databank') renderDataBankView();
  if (viewName === 'mistakes') renderMistakesView();
  if (viewName === 'cheatsheet') renderCheatsheetsView();

  syncStudentToServer();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// ==================== DASHBOARD ====================
function setSchoolFilter(filterKey) {
  state.schoolFilter = filterKey;
  document.querySelectorAll('.filter-pill').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.filter === filterKey);
  });
  renderDashboard();
}

function matchesSchoolFilter(q, filterKey) {
  if (filterKey === 'all') return true;
  const tag = q.schoolTag.toLowerCase();
  if (filterKey === 'suan-satit') return tag.includes('สวนกุหลาบ') || tag.includes('สาธิต');
  if (filterKey === 'satri-samsen') return tag.includes('สตรีวิทยา') || tag.includes('สามเสน');
  if (filterKey === 'pcshs-ipst') return tag.includes('จภ.') || tag.includes('จุฬาภรณ') || tag.includes('สสวท');
  if (filterKey === 'ep-bodin') return tag.includes('ep') || tag.includes('บดินทร');
  return true;
}

function renderDashboard() {
  renderTopStats();
  const grid = document.getElementById('subjectsGrid');
  grid.innerHTML = '';

  Object.values(SUBJECT_META).forEach(sub => {
    const allSubQs = QUESTIONS.filter(q => q.subject === sub.id);
    const filteredQs = allSubQs.filter(q => matchesSchoolFilter(q, state.schoolFilter));
    const solvedCount = allSubQs.filter(q => state.solvedIds.includes(q.id)).length;
    const pct = Math.round((solvedCount / allSubQs.length) * 100);

    const card = document.createElement('div');
    card.className = 'subject-card';
    card.style.setProperty('--sub-color', sub.color);
    card.innerHTML = `
      <div>
        <div class="subject-top">
          <div class="subject-icon">${sub.icon}</div>
          <span class="subject-difficulty">${filteredQs.length.toLocaleString()} ข้อ • สุ่มไม่ซ้ำเพื่อน</span>
        </div>
        <div class="subject-info" style="margin-top: 0.9rem;">
          <h3>${sub.name}</h3>
          <p>${sub.desc}</p>
        </div>
      </div>
      <div>
        <div class="subject-progress">
          <div class="subject-progress-meta">
            <span>ผ่านด้วยตัวเอง ${solvedCount}/${allSubQs.length.toLocaleString()} ข้อ</span>
            <span>${pct}%</span>
          </div>
          <div class="mini-track">
            <div class="mini-fill" style="width: ${pct}%"></div>
          </div>
        </div>
        <div class="subject-card-actions" style="margin-top: 0.95rem;">
          <button class="mini-btn" onclick="event.stopPropagation(); startSubjectQuiz('${sub.id}')">🚀 สุ่มทำเฉพาะตัว</button>
          <button class="mini-btn" onclick="event.stopPropagation(); openSubjectCheatsheet('${sub.id}')">⚡ สูตรลัด</button>
        </div>
      </div>
    `;
    card.addEventListener('click', () => startSubjectQuiz(sub.id));
    grid.appendChild(card);
  });
}

function openSubjectCheatsheet(subId) {
  switchView('cheatsheet');
  setTimeout(() => {
    const el = document.getElementById(`cheat-${subId}`);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, 80);
}

// ==================== ANTI-COPY SOLO QUIZ vs SHARED TUTORING ROOM ====================
function startSubjectQuiz(subjectId) {
  const meta = SUBJECT_META[subjectId];
  let pool = QUESTIONS.filter(q => q.subject === subjectId && matchesSchoolFilter(q, state.schoolFilter));
  if (pool.length === 0) pool = QUESTIONS.filter(q => q.subject === subjectId);

  // สุ่มเฉพาะตัวผู้เรียน (ไม่ซ้ำเพื่อนใน LV เดียวกันแน่นอน) โดยคัดข้อที่ยังไม่ผ่านมาก่อน
  const unsolved = uniqueStudentShuffle(pool.filter(q => !state.solvedIds.includes(q.id) && !state.mistakeIds.includes(q.id)));
  const others = uniqueStudentShuffle(pool.filter(q => state.solvedIds.includes(q.id) || state.mistakeIds.includes(q.id)));
  const roundSet = [...unsolved, ...others].slice(0, 20);

  launchQuizSession(roundSet, 'practice', `ติวเฉพาะตัว ${meta.name} (ชุดสุ่มไม่ซ้ำเพื่อน 20 ข้อ)`, 0, true);
}

function startMixedArena() {
  let selected = [];
  Object.keys(SUBJECT_META).forEach(subId => {
    const subPool = uniqueStudentShuffle(QUESTIONS.filter(q => q.subject === subId && !state.solvedIds.includes(q.id)));
    selected.push(...subPool.slice(0, 3));
  });
  launchQuizSession(uniqueStudentShuffle(selected), 'practice', 'Mixed Arena เฉพาะตัวรวม 5 วิชา (ชุดสุ่มไม่ซ้ำเพื่อน 15 ข้อ)', 0, true);
}

function startMockExam() {
  let selected = [];
  Object.keys(SUBJECT_META).forEach(subId => {
    const subPool = uniqueStudentShuffle(QUESTIONS.filter(q => q.subject === subId));
    selected.push(...subPool.slice(0, 4));
  });
  launchQuizSession(uniqueStudentShuffle(selected), 'mock', 'สนามจำลองสอบเข้า ม.1 เฉพาะตัว (20 ข้อ • 25 นาที • กันลอก 100%)', 25 * 60, true);
}

function startMistakeRepair(singleQuestionId = null) {
  syncPendingMistakeIds();
  let pool = singleQuestionId
    ? QUESTIONS.filter(q => q.id === singleQuestionId)
    : QUESTIONS.filter(q => state.mistakeIds.includes(q.id));
  if (pool.length === 0) {
    return alert('ไม่มีข้อค้างรอสอบซ่อมในขณะนี้!');
  }
  launchQuizSession(uniqueStudentShuffle(pool), 'repair', '🔒 โหมดสอบซ่อมรับคะแนนจริง (สลับช้อยส์ • ห้ามใช้ตัวช่วย)', 0, true);
}

function launchQuizSession(questions, mode, title, countdownSec = 0, shuffleChoicesPerStudent = true, roomCode = null) {
  state.queue = questions;
  state.sessionMode = mode;
  state.sessionTitle = title;
  state.activeRoomCode = roomCode;
  state.currentIndex = 0;
  state.answers = {};
  state.hintUsedMap = {};
  state.choicePerms = {};

  // กำหนดลำดับตัวเลือก: โหมดปกติ/โหมดสอบซ่อม สลับช้อยส์ ก-ง ไม่ให้จำตำแหน่งช้อยส์หรือลอกเพื่อนได้!
  // ส่วนโหมด "ห้องติวร่วม (room)" ล็อกลำดับช้อยส์เหมือนกันทั้งห้องเพื่อให้ครูอธิบายช้อยส์ ก ข ค ง ตรงกันทุกคน!
  questions.forEach((_, idx) => {
    if (shuffleChoicesPerStudent) {
      state.choicePerms[idx] = uniqueStudentShuffle([0, 1, 2, 3]);
    } else {
      state.choicePerms[idx] = [0, 1, 2, 3];
    }
  });

  if (state.timerInterval) clearInterval(state.timerInterval);
  state.timerSeconds = mode === 'mock' ? countdownSec : 0;

  document.getElementById('quizWorkspace').style.display = 'grid';
  document.getElementById('quizSummary').style.display = 'none';

  switchView('quiz');
  renderCurrentQuestion();

  state.timerInterval = setInterval(() => {
    if (state.sessionMode === 'mock') {
      state.timerSeconds--;
      updateQuizTimerUI();
      if (state.timerSeconds <= 0) {
        clearInterval(state.timerInterval);
        finishQuizSession();
      }
    } else {
      state.timerSeconds++;
      updateQuizTimerUI();
    }
  }, 1000);
  updateQuizTimerUI();
}

// ==================== SHARED TUTORING ROOMS ENGINE ====================
function getDistinctTopicsForSubject(subId) {
  const pool = subId === 'all' ? QUESTIONS : QUESTIONS.filter(q => q.subject === subId);
  return Array.from(new Set(pool.map(q => q.topic)));
}

function populateRoomTopics() {
  const sub = document.getElementById('roomSubjectSelect')?.value || 'all';
  const topicSel = document.getElementById('roomTopicSelect');
  if (!topicSel) return;
  const topics = getDistinctTopicsForSubject(sub);
  topicSel.innerHTML = `<option value="all">📚 สุ่มรวมทุกหัวข้อในวิชาที่เลือก (${topics.length} หัวข้อ)</option>`;
  topics.forEach((tp, idx) => {
    const opt = document.createElement('option');
    opt.value = String(idx);
    opt.textContent = `📌 ${tp}`;
    topicSel.appendChild(opt);
  });
}

function buildDeterministicRoomQuestions(roomCode) {
  // รูปแบบรหัสห้องติวอัจฉริยะ: TIW-<SUB>-<TOPICIDX>-<COUNT>-<SEED>
  // เช่น TIW-MATH-0-15-K9A2 -> ทุกคนได้วิชาคณิต หัวข้อที่ 0 จำนวน 15 ข้อ เรียงเหมือนกัน 100%!
  const cleanCode = String(roomCode || '').trim().toUpperCase();
  const parts = cleanCode.split('-');
  let sub = 'all';
  let topicIdx = 'all';
  let count = 15;

  if (parts[0] === 'TIW' && parts.length >= 5) {
    const rawSub = parts[1].toLowerCase();
    if (['all', 'math', 'sci', 'thai', 'eng', 'soc'].includes(rawSub)) sub = rawSub;
    topicIdx = parts[2].toLowerCase();
    count = Math.min(50, Math.max(5, parseInt(parts[3], 10) || 15));
  }

  let pool = sub === 'all' ? [...QUESTIONS] : QUESTIONS.filter(q => q.subject === sub);
  let topicLabel = 'รวมทุกหัวข้อ';
  if (topicIdx !== 'all') {
    const topics = getDistinctTopicsForSubject(sub);
    const tNum = parseInt(topicIdx, 10);
    if (!Number.isNaN(tNum) && topics[tNum]) {
      topicLabel = topics[tNum];
      pool = pool.filter(q => q.topic === topics[tNum]);
    }
  }

  // เรียงพื้นฐานตาม id ก่อน แล้วสับด้วย Seeded RNG ของรหัสห้องติว -> ทุกเครื่องได้โจทย์ชุดเดียวกัน 100%
  pool.sort((a, b) => a.id.localeCompare(b.id));
  const rng = createSeededRng(`SHARED_ROOM::${cleanCode}`);
  const picked = seededShuffle(pool, rng).slice(0, Math.min(count, pool.length));
  const subName = sub === 'all' ? 'รวม 5 วิชา' : (SUBJECT_META[sub]?.name || sub);
  return { questions: picked, subName, topicLabel, code: cleanCode };
}

async function createSharedTutoringRoom() {
  const title = document.getElementById('roomTitleInput').value.trim() || 'ห้องติวร่วมพิเศษ';
  const sub = document.getElementById('roomSubjectSelect').value;
  const topicIdx = document.getElementById('roomTopicSelect').value;
  const count = document.getElementById('roomCountSelect').value;
  const randTag = Math.random().toString(36).substring(2, 6).toUpperCase();
  const code = `TIW-${sub.toUpperCase()}-${topicIdx.toUpperCase()}-${count}-${randTag}`;

  const topics = getDistinctTopicsForSubject(sub);
  const topicName = topicIdx === 'all' ? 'รวมทุกหัวข้อ' : (topics[Number(topicIdx)] || 'รวมทุกหัวข้อ');
  const roomObj = { code, title, subject: sub, topic: topicName, count: Number(count), createdAt: new Date().toISOString() };

  // Save locally & on LAN server if available
  const localRooms = JSON.parse(localStorage.getItem(LOCAL_ROOMS_KEY) || '[]');
  localStorage.setItem(LOCAL_ROOMS_KEY, JSON.stringify([roomObj, ...localRooms.filter(r => r.code !== code)].slice(0, 20)));

  try {
    await fetch('./api/rooms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(roomObj)
    });
  } catch (e) {
    // Online GitHub Pages uses shareable deterministic code/link
  }

  const shareUrl = `${window.location.origin}${window.location.pathname}?room=${encodeURIComponent(code)}`;
  const resBox = document.getElementById('createdRoomResult');
  resBox.style.display = 'block';
  resBox.innerHTML = `
    <div style="font-weight:800; color:var(--accent-secondary); margin-bottom:0.35rem;">🎉 สร้างห้องติว "${title}" สำเร็จ!</div>
    <div style="font-size:0.86rem; margin-bottom:0.5rem;">รหัสห้องติวสำหรับส่งให้เพื่อน/นักเรียนทำชุดเดียวกัน:</div>
    <div class="room-code-badge" style="display:inline-block; margin-bottom:0.65rem;">${code}</div>
    <div style="display:flex; gap:0.5rem; flex-wrap:wrap;">
      <button class="mini-btn" onclick="navigator.clipboard?.writeText('${code}'); alert('คัดลอกรหัส ${code} แล้ว!')">📋 คัดลอกรหัสห้อง</button>
      <button class="mini-btn" onclick="navigator.clipboard?.writeText('${shareUrl}'); alert('คัดลอกลิงก์เข้าห้องติวแล้ว!')">🔗 คัดลอกลิงก์เข้าห้องติว</button>
      <button class="mini-btn" style="background:var(--accent-primary); color:#fff;" onclick="startRoomQuiz('${code}', '${title.replace(/'/g, '')}')">🚀 เริ่มทำข้อสอบห้องนี้เลย</button>
    </div>
  `;
  renderRoomsView();
}

async function renderRoomsView() {
  populateRoomTopics();
  const listEl = document.getElementById('activeRoomsList');
  if (!listEl) return;

  let rooms = JSON.parse(localStorage.getItem(LOCAL_ROOMS_KEY) || '[]');
  try {
    const res = await fetch('./api/rooms');
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data.rooms)) {
        const map = new Map();
        [...data.rooms, ...rooms].forEach(r => map.set(r.code, r));
        rooms = Array.from(map.values());
      }
    }
  } catch (e) {
    // static mode
  }

  if (rooms.length === 0) {
    listEl.innerHTML = `
      <div style="color:var(--text-secondary); font-size:0.88rem; padding:1rem; background:var(--bg-elevated); border-radius:12px;">
        ยังไม่มีห้องติวที่เปิดค้างไว้ — สามารถสร้างหัวข้อติวทางด้านขวา หรือพิมพ์รหัสห้องติวที่ได้รับจากครูติวได้เลย!
      </div>
    `;
    return;
  }

  listEl.innerHTML = '';
  rooms.forEach(r => {
    const subLabel = r.subject === 'all' ? '🌟 รวม 5 วิชา' : `${SUBJECT_META[r.subject]?.icon || ''} ${SUBJECT_META[r.subject]?.name || r.subject}`;
    const card = document.createElement('div');
    card.className = 'room-card';
    card.innerHTML = `
      <div>
        <div style="display:flex; justify-content:space-between; align-items:center; gap:0.5rem; margin-bottom:0.5rem;">
          <span class="room-code-badge">${r.code}</span>
          <span class="school-badge">${r.count} ข้อ</span>
        </div>
        <h4 style="font-size:1rem; font-weight:800; margin-bottom:0.2rem;">${r.title}</h4>
        <p style="font-size:0.82rem; color:var(--text-secondary);">${subLabel} • ${r.topic}</p>
      </div>
      <button class="btn btn-primary" style="padding:0.55rem 1rem; font-size:0.86rem;" onclick="startRoomQuiz('${r.code}', '${(r.title || '').replace(/'/g, '')}')">
        🏫 เข้าร่วมทำข้อสอบชุดเดียวกัน
      </button>
    `;
    listEl.appendChild(card);
  });
}

function joinRoomByCode() {
  const code = document.getElementById('joinRoomCodeInput').value.trim().toUpperCase();
  if (!code) return alert('กรุณากรอกรหัสห้องติวก่อนครับ');
  startRoomQuiz(code, `ห้องติวร่วม (${code})`);
}

function startRoomQuiz(code, customTitle = '') {
  const built = buildDeterministicRoomQuestions(code);
  if (built.questions.length === 0) return alert('ไม่พบข้อสอบในรหัสห้องติวนี้');
  const title = customTitle || `ห้องติว ${built.code} (${built.subName} • ${built.topicLabel})`;
  // shuffleChoicesPerStudent = false เพื่อให้ทุกคนในห้องติวเห็นช้อยส์ ก ข ค ง ตรงกันทุกประการ!
  launchQuizSession(built.questions, 'room', `🏫 ${title}`, 0, false, built.code);
}

function checkUrlRoomParam() {
  const params = new URLSearchParams(window.location.search);
  const roomCode = params.get('room');
  if (roomCode && state.role === 'student') {
    startRoomQuiz(roomCode.toUpperCase());
  } else {
    switchView('home');
  }
}

// ==================== QUESTION & STRICT TUTOR RENDERING ====================
function formatTime(sec) {
  const s = Math.max(0, sec);
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

function formatDurationHuman(totalSec) {
  const sec = Math.max(0, Math.round(totalSec || 0));
  const hrs = Math.floor(sec / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  if (hrs > 0) return `${hrs} ชม. ${mins} นาที`;
  if (mins > 0) return `${mins} นาที`;
  return `${sec} วินาที`;
}

function updateQuizTimerUI() {
  const el = document.getElementById('quizTimer');
  if (!el) return;
  const prefix = state.sessionMode === 'mock' ? '⏳ เหลือเวลา ' : '⏱️ เวลาทำ ';
  el.textContent = prefix + formatTime(state.timerSeconds);
  el.classList.toggle('warning', state.sessionMode === 'mock' && state.timerSeconds <= 120);
}

function renderCurrentQuestion() {
  const q = state.queue[state.currentIndex];
  if (!q) return;

  const sub = SUBJECT_META[q.subject];
  const ansState = state.answers[state.currentIndex] || null;
  const isStrictRepair = state.sessionMode === 'repair';
  const perm = state.choicePerms[state.currentIndex] || [0, 1, 2, 3];

  document.getElementById('strictModeBanner').style.display = isStrictRepair ? 'block' : 'none';

  const pill = document.getElementById('qSubjectPill');
  pill.textContent = `${sub.icon} ${sub.name}`;
  pill.style.background = sub.color;
  document.getElementById('qSchoolBadge').textContent = state.sessionMode === 'room'
    ? `🏫 ห้องติว: ${state.activeRoomCode}`
    : q.schoolTag;
  document.getElementById('qSessionTitle').textContent = state.sessionTitle;

  const dotsWrap = document.getElementById('questionDots');
  dotsWrap.innerHTML = '';
  state.queue.forEach((_, idx) => {
    const dot = document.createElement('button');
    dot.className = 'q-dot';
    if (idx === state.currentIndex) dot.classList.add('current');
    const st = state.answers[idx]?.status;
    if (st === 'correct' || st === 'repaired') dot.classList.add('correct');
    if (st === 'wrong' || st === 'guided' || st === 'assisted') dot.classList.add('wrong');
    dot.textContent = idx + 1;
    dot.onclick = () => {
      state.currentIndex = idx;
      renderCurrentQuestion();
      syncStudentToServer();
    };
    dotsWrap.appendChild(dot);
  });

  document.getElementById('qTopicTag').textContent = `ข้อที่ ${state.currentIndex + 1}/${state.queue.length} • ${q.topic}`;
  document.getElementById('qStars').textContent = 'ความเข้มข้น ' + '★'.repeat(q.difficulty) + '☆'.repeat(5 - q.difficulty);

  document.getElementById('qStem').textContent = q.stem;
  const boxEl = document.getElementById('qBox');
  if (q.box) {
    boxEl.style.display = 'block';
    boxEl.style.borderLeftColor = sub.color;
    boxEl.textContent = q.box;
  } else {
    boxEl.style.display = 'none';
  }

  const keyLabels = q.subject === 'eng' ? ['A', 'B', 'C', 'D'] : ['ก', 'ข', 'ค', 'ง'];
  const choicesList = document.getElementById('choicesList');
  choicesList.innerHTML = '';

  perm.forEach((origChoiceIdx, displayPos) => {
    const choiceText = q.choices[origChoiceIdx];
    const btn = document.createElement('button');
    btn.className = 'choice-btn';
    btn.disabled = Boolean(ansState);

    if (ansState) {
      if (origChoiceIdx === q.answer) {
        const allStepsUnlocked = ansState.unlockedSteps >= q.steps.length;
        if (ansState.status !== 'guided' || allStepsUnlocked) {
          btn.classList.add('correct');
        }
      }
      if (ansState.selectedOrigIdx === origChoiceIdx && origChoiceIdx !== q.answer) {
        btn.classList.add('wrong');
      }
    }

    btn.innerHTML = `
      <span class="choice-key">${keyLabels[displayPos]}</span>
      <span>${choiceText}</span>
    `;
    btn.onclick = () => submitAnswer(displayPos);
    choicesList.appendChild(btn);
  });

  const hintBanner = document.getElementById('hintBanner');
  if (state.hintUsedMap[state.currentIndex]) {
    hintBanner.classList.add('visible');
    hintBanner.innerHTML = `<strong>💡 คำใบ้จากพี่ ม.6 (ใช้ตัวช่วยแล้ว = รอบนี้ 0 XP ต้องกลับมาสอบซ่อมภายหลัง):</strong> ${q.hint}`;
  } else {
    hintBanner.classList.remove('visible');
  }

  // ในโหมดสอบซ่อม (repair) ห้ามกดปุ่มคำใบ้และห้ามกดโหมดสอนทีละสเต็ปจนกว่าจะส่งคำตอบด้วยตัวเอง!
  const btnHint = document.getElementById('btnHint');
  const btnTeach = document.getElementById('btnTeachMe');
  btnHint.disabled = isStrictRepair || Boolean(ansState);
  btnTeach.disabled = isStrictRepair || Boolean(ansState);
  btnHint.style.opacity = isStrictRepair ? '0.4' : '1';
  btnTeach.style.opacity = isStrictRepair ? '0.4' : '1';

  document.getElementById('btnPrevQ').disabled = state.currentIndex === 0;
  document.getElementById('btnNextQ').textContent =
    state.currentIndex === state.queue.length - 1 ? 'สรุปผลคะแนน 🏁' : 'ข้อถัดไป ➔';

  renderTutorPanel(q, ansState);
}

function toggleHint() {
  if (state.sessionMode === 'repair') return; // ล็อกเด็ดขาดในโหมดสอบซ่อม
  const q = state.queue[state.currentIndex];
  if (!q || state.answers[state.currentIndex]) return;

  state.hintUsedMap[state.currentIndex] = true;
  renderCurrentQuestion();
}

function submitAnswer(displayPos) {
  const q = state.queue[state.currentIndex];
  if (!q || state.answers[state.currentIndex]) return;

  const perm = state.choicePerms[state.currentIndex] || [0, 1, 2, 3];
  const origChoiceIdx = perm[displayPos];
  const chosenText = q.choices[origChoiceIdx] || '';
  const isRightAnswer = origChoiceIdx === q.answer;
  const usedHint = Boolean(state.hintUsedMap[state.currentIndex]);
  const isRepairMode = state.sessionMode === 'repair';
  const wasPendingMistake = Boolean(state.mistakeRecords[q.id] && state.mistakeRecords[q.id].status === 'pending_retry');

  let finalStatus = 'wrong';

  if (isRightAnswer && !usedHint) {
    // ตอบถูกด้วยความสามารถตัวเองโดยไม่พึ่งตัวช่วย!
    if (isRepairMode || wasPendingMistake) {
      finalStatus = 'repaired';
      markMistakeRepaired(q);
      if (!state.solvedIds.includes(q.id)) {
        state.solvedIds.push(q.id);
        state.xp += 25;
      }
      state.streak += 1;
    } else {
      finalStatus = 'correct';
      if (!state.solvedIds.includes(q.id)) {
        state.solvedIds.push(q.id);
        state.xp += 25;
      }
      state.streak += 1;
    }
  } else if (isRightAnswer && usedHint) {
    // ตอบถูกแต่กดดูคำใบ้ช่วยก่อน -> ไม่ให้คะแนน! บันทึกเป็น Record 7 วันให้กลับมาทำเองรอบหน้า
    finalStatus = 'assisted';
    state.streak = 0;
    recordMistakeEvidence(q, 'ใช้คำใบ้ช่วยตอบ (0 XP • ต้องกลับมาสอบซ่อมด้วยตัวเอง)', `ใช้คำใบ้แล้วเลือก "${chosenText}"`, true);
  } else {
    // ตอบผิด -> 0 XP + บันทึกหลักฐานช้อยส์ที่เลือกผิดไว้ 1 สัปดาห์เต็ม!
    finalStatus = 'wrong';
    state.streak = 0;
    recordMistakeEvidence(
      q,
      isRepairMode ? `สอบซ่อมยังไม่ผ่าน: เลือก "${chosenText}" (0 XP)` : `ตอบผิด: เลือก "${chosenText}" (0 XP)`,
      chosenText,
      usedHint
    );
  }

  state.answers[state.currentIndex] = {
    selectedDisplayPos: displayPos,
    selectedOrigIdx: origChoiceIdx,
    status: finalStatus,
    unlockedSteps: (finalStatus === 'correct' || finalStatus === 'repaired') ? q.steps.length : 1
  };

  renderTopStats();
  renderCurrentQuestion();

  syncStudentToServer({
    event: {
      questionId: q.id,
      subject: q.subject,
      topic: q.topic,
      status: finalStatus,
      choiceText: chosenText
    }
  });

  setTimeout(() => {
    document.getElementById('tutorPanel').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, 120);
}

function activateGuidedTutor() {
  if (state.sessionMode === 'repair') return; // ห้ามกดในโหมดสอบซ่อม
  const q = state.queue[state.currentIndex];
  if (!q || state.answers[state.currentIndex]) return;

  // ไม่ให้คะแนนฟรีเมื่อกดดูวิธีสอน! บันทึกเป็นหลักฐาน 7 วันเพื่อบังคับให้กลับมาสอบซ่อมด้วยตัวเองทีหลัง
  state.streak = 0;
  recordMistakeEvidence(q, 'กดโหมดสอนทีละสเต็ป (0 XP • รอสอบซ่อมด้วยตัวเอง)', 'กดขอให้พี่ติวสอนก่อนตอบ', true);

  state.answers[state.currentIndex] = {
    selectedDisplayPos: null,
    selectedOrigIdx: null,
    status: 'guided',
    unlockedSteps: 1
  };

  renderTopStats();
  renderCurrentQuestion();

  syncStudentToServer({
    event: {
      questionId: q.id,
      subject: q.subject,
      topic: q.topic,
      status: 'guided',
      choiceText: 'กดโหมดสอนทีละสเต็ป (0 XP)'
    }
  });

  setTimeout(() => {
    document.getElementById('tutorPanel').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, 100);
}

function unlockNextStep() {
  const q = state.queue[state.currentIndex];
  const ansState = state.answers[state.currentIndex];
  if (!ansState) return;
  if (ansState.unlockedSteps < q.steps.length) {
    ansState.unlockedSteps += 1;
    renderCurrentQuestion();
  }
}

function unlockAllSteps() {
  const q = state.queue[state.currentIndex];
  const ansState = state.answers[state.currentIndex];
  if (!ansState) return;
  ansState.unlockedSteps = q.steps.length;
  renderCurrentQuestion();
}

function renderTutorPanel(q, ansState) {
  const panel = document.getElementById('tutorPanel');
  if (!ansState) {
    panel.classList.remove('visible');
    return;
  }

  panel.classList.add('visible');

  const chip = document.getElementById('tutorResultChip');
  const headline = document.getElementById('tutorHeadline');
  const subline = document.getElementById('tutorSubline');

  if (ansState.status === 'correct') {
    chip.className = 'result-chip correct';
    chip.textContent = '✅ ทำถูกด้วยตัวเอง! (+25 XP)';
    headline.textContent = 'เก่งมากน้อง! คิดเองทำเองได้คะแนนเต็มเลย';
    subline.textContent = 'เช็กทริคคิดลัดข้างล่างไว้ประหยัดเวลาในสนามสอบจริงได้นะ';
  } else if (ansState.status === 'repaired') {
    chip.className = 'result-chip correct';
    chip.textContent = '🏆 สอบซ่อมผ่านด้วยตัวเองสำเร็จ! (+25 XP)';
    headline.textContent = 'สุดยอด! น้องกลับมาแก้โจทย์ข้อนี้ได้ด้วยตัวเองโดยไม่พึ่งตัวช่วยแล้ว!';
    subline.textContent = 'ระบบปลดล็อกคะแนน +25 XP ให้เรียบร้อย และบันทึกประวัติความสำเร็จไว้ในคลัง 7 วัน';
  } else if (ansState.status === 'assisted') {
    chip.className = 'result-chip guided';
    chip.textContent = '💡 ใช้คำใบ้ช่วยตอบ (0 XP • รอสอบซ่อมใน 7 วัน)';
    headline.textContent = 'ตอบถูกแล้ว แต่รอบนี้มีตัวช่วยเลยยังไม่ได้คะแนนนะ!';
    subline.textContent = 'อ่านวิธีคิดให้แม่น แล้วเข้าไปกด "สอบซ่อมไร้ตัวช่วย" ในเมนูบันทึกข้อผิด 7 วัน เพื่อรับ +25 XP';
  } else if (ansState.status === 'wrong') {
    chip.className = 'result-chip wrong';
    chip.textContent = '📌 บันทึกหลักฐานข้อผิดไว้ 7 วัน (0 XP)';
    headline.textContent = 'ยังไม่ให้คะแนนในรอบนี้นะ! มาทำความเข้าใจทีละขั้นให้กระจ่างกันก่อน';
    subline.textContent = 'เมื่อเข้าใจถ่องแท้แล้ว ค่อยกลับไปกดสอบซ่อมด้วยตัวเอง (ระบบจะสลับช้อยส์ใหม่) เพื่อรับ +25 XP!';
  } else {
    chip.className = 'result-chip guided';
    chip.textContent = '🧑‍🏫 โหมดเรียนรู้ทีละสเต็ป (0 XP • บันทึกรอซ่อม 7 วัน)';
    headline.textContent = 'ตั้งใจศึกษาวิธีคิดทีละขั้นนะ พอเข้าใจแล้วค่อยไปสอบซ่อมเอาคะแนนจริง!';
    subline.textContent = 'ระบบไม่แจกคะแนนจากการเปิดดูเฉลย เพื่อฝึกให้น้องทำข้อสอบเองได้อย่างมั่นใจ';
  }

  document.getElementById('tutorTrapText').textContent = q.trap;
  document.getElementById('tutorConceptText').textContent = q.concept;

  const stepList = document.getElementById('tutorStepList');
  stepList.innerHTML = '';

  q.steps.forEach((st, idx) => {
    const isUnlocked = idx < ansState.unlockedSteps;
    const item = document.createElement('div');
    item.className = `tutor-step-item ${isUnlocked ? '' : 'locked'}`;

    if (isUnlocked) {
      item.innerHTML = `
        <div class="step-head">
          <span class="step-num">STEP ${idx + 1}</span>
          <span class="step-title">${st.title}</span>
        </div>
        <div class="step-body">${st.detail}</div>
      `;
    } else {
      item.innerHTML = `
        <div class="step-head">
          <span class="step-num">🔒 STEP ${idx + 1}</span>
          <span class="step-title">${st.title} (คลิกเพื่อเปิดอ่านขั้นนี้)</span>
        </div>
        <div class="step-body">ลองคิดตามขั้นก่อนหน้าดูก่อน แล้วคลิกเพื่อเปิดคำอธิบายขั้นถัดไป</div>
      `;
      item.onclick = () => {
        ansState.unlockedSteps = idx + 1;
        renderCurrentQuestion();
      };
    }
    stepList.appendChild(item);
  });

  const allRevealed = ansState.unlockedSteps >= q.steps.length;
  document.getElementById('btnUnlockNextStep').style.display = allRevealed ? 'none' : 'inline-flex';
  document.getElementById('btnUnlockAllSteps').style.display = allRevealed ? 'none' : 'inline-flex';

  const extraWrap = document.getElementById('tutorExtraInsights');
  if (allRevealed) {
    extraWrap.style.display = 'block';
    document.getElementById('tutorShortcutText').textContent = q.shortcut;
    document.getElementById('tutorWhyWrongText').textContent = q.whyWrong;
  } else {
    extraWrap.style.display = 'none';
  }
}

function prevQuestion() {
  if (state.currentIndex > 0) {
    state.currentIndex--;
    renderCurrentQuestion();
    syncStudentToServer();
  }
}

function nextQuestion() {
  if (state.currentIndex < state.queue.length - 1) {
    state.currentIndex++;
    renderCurrentQuestion();
    syncStudentToServer();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  } else {
    finishQuizSession();
  }
}

function finishQuizSession() {
  if (state.timerInterval) {
    clearInterval(state.timerInterval);
    state.timerInterval = null;
  }

  document.getElementById('quizWorkspace').style.display = 'none';
  document.getElementById('quizSummary').style.display = 'block';

  const total = state.queue.length;
  let unassistedCorrect = 0;
  const bySub = {};

  state.queue.forEach((q, idx) => {
    if (!bySub[q.subject]) bySub[q.subject] = { total: 0, correct: 0 };
    bySub[q.subject].total++;
    const st = state.answers[idx]?.status;
    if (st === 'correct' || st === 'repaired') {
      unassistedCorrect++;
      bySub[q.subject].correct++;
    }
  });

  const pct = total > 0 ? Math.round((unassistedCorrect / total) * 100) : 0;
  document.getElementById('summaryRing').style.setProperty('--pct', `${pct}%`);
  document.getElementById('summaryScoreBig').textContent = `${unassistedCorrect}/${total}`;
  document.getElementById('summaryScorePct').textContent = `ผ่านไร้ตัวช่วย ${pct}%`;

  document.getElementById('summaryFeedback').textContent =
    state.mistakeIds.length > 0
      ? `📌 มีข้อที่ตอบผิดหรือใช้ตัวช่วย ${state.mistakeIds.length} ข้อ บันทึกไว้ในคลัง 7 วันแล้ว — ไปกดสอบซ่อมด้วยตัวเองเพื่อปลดล็อกคะแนน +25 XP กันเลย!`
      : `🔥 ยอดเยี่ยมมาก! ทำผ่านด้วยตัวเองครบถ้วนโดยไม่ค้างข้อรอซ่อมเลย!`;

  const breakdown = document.getElementById('summaryBreakdown');
  breakdown.innerHTML = '';
  Object.entries(bySub).forEach(([subId, stat]) => {
    const meta = SUBJECT_META[subId];
    const sPct = Math.round((stat.correct / stat.total) * 100);
    const row = document.createElement('div');
    row.className = 'breakdown-row';
    row.innerHTML = `
      <div style="display:flex; justify-content:space-between; font-size:0.88rem; font-weight:700; margin-bottom:0.35rem;">
        <span>${meta.icon} ${meta.name}</span>
        <span>ผ่านด้วยตัวเอง ${stat.correct}/${stat.total} ข้อ (${sPct}%)</span>
      </div>
      <div class="mini-track">
        <div class="mini-fill" style="width:${sPct}%; background:${meta.color};"></div>
      </div>
    `;
    breakdown.appendChild(row);
  });

  syncStudentToServer({ activity: `🏁 จบรอบทำข้อสอบ ผ่านไร้ตัวช่วย ${unassistedCorrect}/${total} ข้อ` });
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// ==================== 7-DAY MISTAKE EVIDENCE & RETRY VIEW ====================
function renderMistakesView() {
  syncPendingMistakeIds();
  const container = document.getElementById('mistakesContainer');
  const repairAllBtn = document.getElementById('btnRepairAll');

  const allRecords = Object.values(state.mistakeRecords).sort(
    (a, b) => new Date(b.lastUpdatedAt || b.recordedAt) - new Date(a.lastUpdatedAt || a.recordedAt)
  );
  const pendingRecs = allRecords.filter(r => r.status === 'pending_retry');
  const repairedRecs = allRecords.filter(r => r.status === 'repaired');

  repairAllBtn.style.display = pendingRecs.length > 0 ? 'inline-flex' : 'none';

  if (allRecords.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="emoji">🏆</div>
        <h3>ไม่มีบันทึกข้อผิดค้างในรอบ 7 วันล่าสุด!</h3>
        <p style="color:var(--text-secondary); margin-top:0.4rem;">
          เมื่อตอบผิดหรือกดใช้ตัวช่วย ระบบจะเก็บหลักฐานไว้ที่นี่ 1 สัปดาห์เต็ม เพื่อให้น้องกลับมาสอบซ่อมด้วยตัวเองก่อนรับคะแนนจริง
        </p>
        <button class="btn btn-primary" style="margin-top:1.25rem;" onclick="switchView('home')">ไปลุยโจทย์ใหม่กันเลย</button>
      </div>
    `;
    return;
  }

  container.innerHTML = '';

  const buildRecordCard = rec => {
    const q = QUESTIONS.find(x => x.id === rec.questionId);
    if (!q) return '';
    const meta = SUBJECT_META[q.subject] || SUBJECT_META.math;
    const isPending = rec.status === 'pending_retry';
    const stepsHtml = q.steps
      .map((s, i) => `<div style="margin-bottom:0.45rem;"><strong>ขั้นที่ ${i + 1} (${s.title}):</strong> ${s.detail}</div>`)
      .join('');
    const historyHtml = (rec.history || [])
      .map(h => `<div style="font-size:0.8rem; color:var(--text-secondary);">• [${new Date(h.at).toLocaleString('th-TH')}] ${h.action}</div>`)
      .join('');

    const div = document.createElement('div');
    div.className = 'mistake-card';
    div.innerHTML = `
      <div class="mistake-card-top">
        <div style="display:flex; gap:0.45rem; align-items:center; flex-wrap:wrap;">
          <span class="db-id-tag">${q.id}</span>
          <span class="subject-pill" style="background:${meta.color}">${meta.icon} ${meta.name}</span>
          <span class="evidence-badge ${isPending ? 'pending' : 'repaired'}">
            ${isPending ? '⏳ รอสอบซ่อมด้วยตัวเอง (ยังไม่ได้คะแนน)' : '✅ สอบซ่อมผ่านไร้ตัวช่วยแล้ว (+25 XP)'}
          </span>
          <span class="school-badge">🗓️ ${daysRemainingText(rec.expiresAt)}</span>
        </div>
        <div>
          ${isPending
            ? `<button class="btn btn-primary" style="padding:0.45rem 0.95rem; font-size:0.84rem;" onclick="startMistakeRepair('${q.id}')">🎯 เข้าสอบซ่อมข้อนี้ (ห้ามใช้ตัวช่วย)</button>`
            : `<span style="font-size:0.8rem; color:var(--accent-emerald); font-weight:700;">ซ่อมผ่านเมื่อ ${new Date(rec.repairedAt).toLocaleString('th-TH')}</span>`
          }
        </div>
      </div>

      <div style="font-weight:600; font-size:1rem; white-space:pre-line;">${q.stem}</div>

      <div style="background:var(--bg-base); border-left:3px solid ${isPending ? 'var(--accent-danger)' : 'var(--accent-emerald)'}; padding:0.7rem 0.95rem; border-radius:8px; font-size:0.85rem;">
        <div style="font-weight:700; margin-bottom:0.25rem;">📋 บันทึกหลักฐานการทำย้อนหลัง (7-Day Evidence Log):</div>
        <div>หลักฐานคำตอบที่เคยพลาด/ใช้ตัวช่วย: <strong style="color:var(--accent-amber);">${rec.wrongChoiceText || '-'}</strong></div>
        <div style="margin-top:0.3rem;">${historyHtml}</div>
      </div>

      <details style="background:var(--bg-elevated); padding:0.8rem 1rem; border-radius:12px; cursor:pointer;">
        <summary style="font-weight:700; color:var(--accent-secondary); font-size:0.88rem;">
          📖 ทบทวนวิธีคิดทีละสเต็ปให้เข้าใจก่อนกดเข้าสอบซ่อม (ตอนสอบซ่อมจะปิดตัวช่วยและสลับช้อยส์ใหม่!)
        </summary>
        <div style="margin-top:0.75rem; font-size:0.9rem; line-height:1.7; white-space:pre-line;">
          <p style="color:var(--accent-danger); margin-bottom:0.45rem;"><strong>🚨 จุดหลอก:</strong> ${q.trap}</p>
          <div style="margin-bottom:0.55rem;">${stepsHtml}</div>
          <p style="color:var(--accent-pink);"><strong>⚡ ทริคคิดลัด:</strong> ${q.shortcut}</p>
        </div>
      </details>
    `;
    return div;
  };

  if (pendingRecs.length > 0) {
    const h = document.createElement('h3');
    h.style.cssText = 'font-size:1.05rem; font-weight:800; color:var(--accent-danger); margin:0.25rem 0;';
    h.textContent = `⏳ รายการรอสอบซ่อมเพื่อรับคะแนน (${pendingRecs.length} ข้อ) — ลบเองไม่ได้ ต้องสอบซ่อมให้ผ่านด้วยตัวเองเท่านั้น!`;
    container.appendChild(h);
    pendingRecs.forEach(r => {
      const el = buildRecordCard(r);
      if (el) container.appendChild(el);
    });
  }

  if (repairedRecs.length > 0) {
    const h2 = document.createElement('h3');
    h2.style.cssText = 'font-size:1.05rem; font-weight:800; color:var(--accent-emerald); margin:1.2rem 0 0.25rem;';
    h2.textContent = `✅ ประวัติหลักฐานที่สอบซ่อมแก้ไขผ่านแล้ว (${repairedRecs.length} ข้อ — เก็บหลักฐานไว้ครบ 1 สัปดาห์)`;
    container.appendChild(h2);
    repairedRecs.forEach(r => {
      const el = buildRecordCard(r);
      if (el) container.appendChild(el);
    });
  }
}

// ==================== CHEATSHEETS ====================
function renderCheatsheetsView() {
  const grid = document.getElementById('cheatsheetGrid');
  grid.innerHTML = '';
  CHEATSHEETS.forEach(sheet => {
    const meta = SUBJECT_META[sheet.subject];
    const card = document.createElement('div');
    card.className = 'cheat-card';
    card.id = `cheat-${sheet.subject}`;
    card.style.setProperty('--sub-color', meta.color);
    const listHtml = sheet.items.map(item => `<li>${item}</li>`).join('');
    card.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:0.5rem; margin-bottom:0.75rem;">
        <h3 style="margin:0;">${sheet.title}</h3>
        <button class="mini-btn" onclick="startSubjectQuiz('${sheet.subject}')">ฝึกโจทย์วิชานี้ ➔</button>
      </div>
      <ul class="cheat-list">${listHtml}</ul>
    `;
    grid.appendChild(card);
  });
}

// ==================== PROTECTED ADMIN LIVE MONITOR ====================
function startAdminPolling() {
  stopAdminPolling();
  refreshAdminData();
  state.adminPollInterval = setInterval(refreshAdminData, 4000);
}

function stopAdminPolling() {
  if (state.adminPollInterval) {
    clearInterval(state.adminPollInterval);
    state.adminPollInterval = null;
  }
}

async function refreshAdminData() {
  if (state.role !== 'admin' || !state.adminToken) return;
  const badge = document.getElementById('adminSyncBadge');

  try {
    const res = await fetch(`./api/admin/overview?token=${encodeURIComponent(state.adminToken)}`);
    if (!res.ok) throw new Error('Static mode');
    const data = await res.json();
    state.lastAdminOverview = data;
    badge.textContent = `🟢 อัปเดตสด LAN เมื่อ ${new Date(data.serverTime).toLocaleTimeString('th-TH')}`;
    renderAdminOverview(data);
  } catch (e) {
    const localMap = getLocalUsersMap();
    const nowMs = Date.now();
    const users = Object.values(localMap).map(u => {
      const lastMs = new Date(u.lastSeenAt || u.createdAt).getTime();
      return { ...u, isOnline: nowMs - lastMs <= 60000, secondsAgo: Math.max(0, Math.round((nowMs - lastMs) / 1000)) };
    });
    const liveFeed = [];
    users.forEach(u => (u.recentLogs || []).slice(0, 12).forEach(l => liveFeed.push({ userId: u.userId, userName: u.name, ...l })));
    liveFeed.sort((a, b) => new Date(b.at) - new Date(a.at));
    const fallbackData = {
      serverTime: new Date().toISOString(),
      totalQuestionsInBank: QUESTIONS.length,
      totalStudents: users.length,
      onlineCount: users.filter(u => u.isOnline).length,
      users,
      liveFeed: liveFeed.slice(0, 30)
    };
    state.lastAdminOverview = fallbackData;
    badge.textContent = `🌐 โหมด Online บนเครื่องนี้ (${new Date().toLocaleTimeString('th-TH')})`;
    renderAdminOverview(fallbackData);
  }
}

function renderAdminOverview(data) {
  document.getElementById('kpiOnline').textContent = `${data.onlineCount} คน`;
  document.getElementById('kpiTotalUsers').textContent = `${data.totalStudents} คน`;

  let totalAttempts = 0, totalCorrect = 0, totalGuided = 0;
  data.users.forEach(u => {
    totalAttempts += u.attemptsCount || 0;
    totalCorrect += u.correctCount || 0;
    totalGuided += u.guidedCount || 0;
  });

  const avgAcc = totalAttempts > 0 ? Math.round((totalCorrect / totalAttempts) * 100) : 0;
  document.getElementById('kpiAvgAcc').textContent = `${avgAcc}%`;
  document.getElementById('kpiGuidedTotal').textContent = `${totalGuided} ครั้ง`;

  const listEl = document.getElementById('adminStudentsList');
  if (data.users.length === 0) {
    listEl.innerHTML = `<div style="text-align:center; padding:1.75rem; color:var(--text-secondary);">ยังไม่มีข้อมูลผู้เรียนในระบบ</div>`;
    document.getElementById('adminStudentDetailPanel').style.display = 'none';
  } else {
    if (!state.selectedStudentId || !data.users.some(u => u.userId === state.selectedStudentId)) {
      state.selectedStudentId = data.users[0].userId;
    }

    listEl.innerHTML = '';
    data.users.forEach(u => {
      const acc = u.attemptsCount > 0 ? Math.round(((u.correctCount || 0) / u.attemptsCount) * 100) : 0;
      const recs = Object.values(u.mistakeRecords || {});
      const pendingCnt = recs.filter(r => r.status === 'pending_retry').length;
      const repairedCnt = recs.filter(r => r.status === 'repaired').length;
      const pctDone = Math.round(((u.solvedIds?.length || 0) / QUESTIONS.length) * 100);
      const statusText = u.isOnline
        ? 'กำลังออนไลน์สด'
        : u.secondsAgo < 3600
          ? `ใช้งานเมื่อ ${Math.max(1, Math.round(u.secondsAgo / 60))} นาทีก่อน`
          : `ใช้งานล่าสุด ${new Date(u.lastSeenAt).toLocaleString('th-TH')}`;

      const row = document.createElement('div');
      row.className = `student-row-card ${u.userId === state.selectedStudentId ? 'selected' : ''}`;
      row.onclick = () => {
        state.selectedStudentId = u.userId;
        renderAdminOverview(state.lastAdminOverview);
      };
      row.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:0.75rem; flex-wrap:wrap;">
          <div>
            <div style="font-weight:800; font-size:1rem;">
              <span class="online-dot ${u.isOnline ? 'live' : 'idle'}"></span>
              ${u.userId} ${u.name && u.name !== u.userId ? `— ${u.name}` : ''}
            </div>
            <div style="font-size:0.78rem; color:var(--text-secondary); margin-top:0.15rem;">
              ${statusText} • เวลาเรียนสะสม ${formatDurationHuman(u.totalStudySeconds)}
            </div>
            <div class="activity-badge">${u.currentActivity || 'รอเริ่มทำโจทย์'}</div>
          </div>
          <div style="text-align:right;">
            <div style="font-weight:800; font-size:0.95rem;">ผ่านด้วยตัวเอง ${u.solvedIds?.length || 0}/${QUESTIONS.length.toLocaleString()} ข้อ</div>
            <div style="font-size:0.8rem; color:var(--text-secondary);">
              แม่นยำ ${acc}% • รอซ่อม ${pendingCnt} ข้อ • ซ่อมผ่านแล้ว ${repairedCnt} ข้อ • ${u.xp || 0} XP
            </div>
          </div>
        </div>
        <div class="mini-track" style="margin-top:0.65rem;">
          <div class="mini-fill" style="width:${pctDone}%;"></div>
        </div>
      `;
      listEl.appendChild(row);
    });

    const selectedUser = data.users.find(u => u.userId === state.selectedStudentId);
    if (selectedUser) renderAdminStudentDetail(selectedUser);
  }

  const feedEl = document.getElementById('adminLiveFeed');
  if (!data.liveFeed || data.liveFeed.length === 0) {
    feedEl.innerHTML = `<div style="color:var(--text-secondary); font-size:0.88rem; padding:1rem 0;">รอรับข้อมูลการทำโจทย์สดจากผู้เรียน...</div>`;
  } else {
    feedEl.innerHTML = data.liveFeed
      .map(item => {
        const meta = SUBJECT_META[item.subject] || SUBJECT_META.math;
        const statusMap = {
          correct: '✅ ตอบถูกไร้ตัวช่วย (+25 XP)',
          repaired: '🏆 สอบซ่อมผ่านด้วยตัวเอง (+25 XP)',
          wrong: '❌ ตอบผิด (0 XP • เก็บ Record 7 วัน)',
          assisted: '💡 ใช้คำใบ้ช่วยตอบ (0 XP • รอซ่อม)',
          guided: '🆘 เปิดโหมดสอนทีละสเต็ป (0 XP • รอซ่อม)'
        };
        const icon = statusMap[item.status] || item.status;
        const cssClass = item.status === 'correct' || item.status === 'repaired' ? 'correct' : item.status === 'wrong' ? 'wrong' : 'guided';
        return `
          <div class="feed-item ${cssClass}">
            <div style="display:flex; justify-content:space-between; font-weight:700;">
              <span>${item.userId} (${item.userName})</span>
              <span style="font-size:0.74rem; color:var(--text-secondary);">${new Date(item.at).toLocaleTimeString('th-TH')}</span>
            </div>
            <div style="margin-top:0.2rem;">
              <strong>${icon}</strong> • ${meta.icon} ${meta.name}: ${item.topic}
            </div>
          </div>
        `;
      })
      .join('');
  }
}

function renderAdminStudentDetail(user) {
  const panel = document.getElementById('adminStudentDetailPanel');
  panel.style.display = 'block';

  document.getElementById('detailStudentTitle').textContent = `🔍 เจาะลึกความคืบหน้า & หลักฐาน 7 วัน: ${user.userId} (${user.name})`;
  document.getElementById('detailStudentMeta').textContent =
    `ส่งคำตอบรวม ${user.attemptsCount || 0} ครั้ง • ผ่านด้วยตัวเอง ${user.correctCount || 0} • ตอบผิด ${user.wrongCount || 0} • ใช้ตัวช่วย/ดูวิธีสอน ${user.guidedCount || 0} ครั้ง`;

  document.getElementById('btnDeleteStudent').onclick = () => adminDeleteUser(user.userId);

  const barsEl = document.getElementById('detailSubjectBars');
  barsEl.innerHTML = '';
  Object.values(SUBJECT_META).forEach(sub => {
    const subQs = QUESTIONS.filter(q => q.subject === sub.id);
    const solvedInSub = subQs.filter(q => (user.solvedIds || []).includes(q.id)).length;
    const pctSolved = Math.round((solvedInSub / subQs.length) * 100);
    const st = (user.subjectStats && user.subjectStats[sub.id]) || { attempts: 0, correct: 0, wrong: 0, guided: 0 };
    const acc = st.attempts > 0 ? Math.round((st.correct / st.attempts) * 100) : 0;

    const div = document.createElement('div');
    div.className = 'breakdown-row';
    div.innerHTML = `
      <div style="display:flex; justify-content:space-between; font-size:0.86rem; font-weight:700; margin-bottom:0.3rem; flex-wrap:wrap; gap:0.4rem;">
        <span>${sub.icon} ${sub.name} (ผ่านไร้ตัวช่วย ${solvedInSub}/${subQs.length.toLocaleString()} ข้อ)</span>
        <span>แม่นยำ ${acc}% (ถูกเอง ${st.correct} / ผิด ${st.wrong} / ใช้ตัวช่วย ${st.guided})</span>
      </div>
      <div class="mini-track">
        <div class="mini-fill" style="width:${pctSolved}%; background:${sub.color};"></div>
      </div>
    `;
    barsEl.appendChild(div);
  });

  // แสดงหลักฐาน 7 วัน ทั้งข้อที่ยังรอซ่อม และข้อที่ซ่อมผ่านแล้วให้ผู้ปกครองตรวจสอบครบถ้วน!
  const misEl = document.getElementById('detailMistakesList');
  const recs = Object.values(user.mistakeRecords || {}).sort(
    (a, b) => new Date(b.lastUpdatedAt || b.recordedAt) - new Date(a.lastUpdatedAt || a.recordedAt)
  );
  if (recs.length === 0) {
    misEl.innerHTML = `<div style="font-size:0.86rem; color:var(--accent-emerald);">🎉 ไม่มีประวัติข้อผิดหรือการใช้ตัวช่วยในรอบ 7 วันที่ผ่านมา!</div>`;
  } else {
    misEl.innerHTML = recs
      .map(rec => {
        const meta = SUBJECT_META[rec.subject] || SUBJECT_META.math;
        const badge = rec.status === 'pending_retry'
          ? '<span style="color:var(--accent-danger); font-weight:800;">[⏳ รอสอบซ่อม]</span>'
          : '<span style="color:var(--accent-emerald); font-weight:800;">[✅ ซ่อมผ่านแล้ว]</span>';
        const latestAct = rec.history?.[0]?.action || '';
        return `
          <div style="background:var(--bg-elevated); padding:0.7rem 0.95rem; border-radius:10px; margin-bottom:0.5rem; font-size:0.85rem;">
            <div>${badge} <strong>${rec.questionId} • ${meta.icon} ${meta.name} (${rec.topic})</strong></div>
            <div style="color:var(--text-secondary); margin-top:0.2rem;">
              หลักฐานล่าสุด: ${latestAct} • (${daysRemainingText(rec.expiresAt)})
            </div>
          </div>
        `;
      })
      .join('');
  }

  const logsEl = document.getElementById('detailRecentLogs');
  const logs = (user.recentLogs || []).slice(0, 10);
  if (logs.length === 0) {
    logsEl.innerHTML = `<div style="font-size:0.84rem; color:var(--text-secondary);">ยังไม่มีประวัติการส่งคำตอบ</div>`;
  } else {
    logsEl.innerHTML = logs
      .map(l => {
        const meta = SUBJECT_META[l.subject] || SUBJECT_META.math;
        const tag = l.status === 'correct' ? '✅ ถูกเอง' : l.status === 'repaired' ? '🏆 ซ่อมผ่าน' : l.status === 'wrong' ? '❌ ผิด (0 XP)' : '🆘 ใช้ตัวช่วย (0 XP)';
        return `
          <div style="display:flex; justify-content:space-between; padding:0.45rem 0; border-bottom:1px solid var(--border-subtle); font-size:0.84rem; gap:0.5rem;">
            <span><strong>${tag}</strong> • ${meta.name} — ${l.topic} (${l.questionId})</span>
            <span style="color:var(--text-secondary); flex-shrink:0;">${new Date(l.at).toLocaleTimeString('th-TH')}</span>
          </div>
        `;
      })
      .join('');
  }
}

async function adminCreateUser() {
  const newId = document.getElementById('adminNewUserId').value.trim();
  const newName = document.getElementById('adminNewUserName').value.trim();
  if (!newId && !newName) return alert('กรุณากรอกรหัส ID USER หรือชื่อเล่นน้องอย่างน้อย 1 ช่อง');

  try {
    const res = await fetch('./api/admin/create-user', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ adminToken: state.adminToken, userId: newId, name: newName })
    });
    if (res.ok) {
      const data = await res.json();
      document.getElementById('adminNewUserId').value = '';
      document.getElementById('adminNewUserName').value = '';
      state.selectedStudentId = data.user.userId;
      refreshAdminData();
      alert(`✅ สร้างรหัสผู้เรียน "${data.user.userId}" (${data.user.name}) เรียบร้อย!`);
      return;
    }
  } catch (e) {
    // static fallback
  }

  const u = upsertLocalUser(newId || `M1-${Date.now().toString().slice(-3)}`, { name: newName });
  if (u) {
    document.getElementById('adminNewUserId').value = '';
    document.getElementById('adminNewUserName').value = '';
    refreshAdminData();
    alert(`✅ สร้างรหัสผู้เรียน "${u.userId}" เรียบร้อย!`);
  }
}

async function adminDeleteUser(targetId) {
  if (!confirm(`ยืนยันการลบข้อมูลของรหัส ${targetId} ทั้งหมดหรือไม่?`)) return;
  try {
    await fetch('./api/admin/delete-user', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ adminToken: state.adminToken, userId: targetId })
    });
  } catch (e) {
    // ignore
  }
  const map = getLocalUsersMap();
  delete map[targetId];
  saveLocalUsersMap(map);
  state.selectedStudentId = null;
  refreshAdminData();
}

// ==================== DATA BANK EXPLORER (5,000 ITEMS) ====================
async function syncExamBankFromServer() {
  try {
    const subjects = ['math', 'sci', 'thai', 'eng', 'soc'];
    const responses = await Promise.all(
      subjects.map(sub => fetch(`./data/exams-${sub}.json`).then(r => (r.ok ? r.json() : null)).catch(() => null))
    );

    let combined = [];
    responses.forEach(res => {
      if (res && Array.isArray(res.questions)) {
        combined = combined.concat(res.questions.map(hydrateQuestion));
      }
    });

    try {
      const cRes = await fetch('./api/exams/custom');
      if (cRes.ok) {
        const cData = await cRes.json();
        if (Array.isArray(cData.questions) && cData.questions.length > 0) {
          const map = new Map(combined.map(q => [q.id, q]));
          cData.questions.forEach(cq => map.set(cq.id, hydrateQuestion(cq)));
          combined = Array.from(map.values());
        }
      }
    } catch (err) {
      // static mode
    }

    if (combined.length > 0) {
      QUESTIONS = combined;
      const bankBadge = document.getElementById('navBankCount');
      if (bankBadge) bankBadge.textContent = QUESTIONS.length.toLocaleString();
      renderTopStats();
      if (state.activeView === 'home') renderDashboard();
      if (state.activeView === 'rooms') populateRoomTopics();
      if (state.activeView === 'databank') renderDataBankView();
    }
  } catch (e) {
    // fallback
  }
}

function resetDbPageAndRender() {
  state.dbPage = 1;
  renderDataBankView();
}

function changeDbPage(delta) {
  state.dbPage = Math.max(1, state.dbPage + delta);
  renderDataBankView();
  document.getElementById('view-databank')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function getFilteredDataBankQuestions() {
  const kw = (document.getElementById('dbSearchInput')?.value || '').trim().toLowerCase();
  const sub = document.getElementById('dbSubjectFilter')?.value || 'all';
  const year = document.getElementById('dbYearFilter')?.value || 'all';
  const solvedFilter = document.getElementById('dbSolvedFilter')?.value || 'all';

  return QUESTIONS.filter(q => {
    if (sub !== 'all' && q.subject !== sub) return false;
    if (year !== 'all' && !(q.examYear || '').includes(year)) return false;
    if (solvedFilter === 'unsolved' && state.solvedIds.includes(q.id)) return false;
    if (solvedFilter === 'solved' && !state.solvedIds.includes(q.id)) return false;
    if (kw) {
      const td = q.teachingData || q;
      const hay = [q.id, q.topic, q.stem, q.schoolTag, q.examYear, td.concept, td.trap, td.shortcut].join(' ').toLowerCase();
      if (!hay.includes(kw)) return false;
    }
    return true;
  });
}

function renderPaginationControls(totalItems, totalPages) {
  if (totalItems === 0) return '';
  return `
    <div style="display:flex; justify-content:space-between; align-items:center; background:var(--bg-surface); border:1px solid var(--border-subtle); padding:0.7rem 1.1rem; border-radius:12px; flex-wrap:wrap; gap:0.5rem;">
      <span style="font-size:0.85rem; font-weight:700; color:var(--text-secondary);">
        หน้า ${state.dbPage} จาก ${totalPages.toLocaleString()} (หน้าละ ${DB_PAGE_SIZE} ข้อ • พบ ${totalItems.toLocaleString()} ข้อ)
      </span>
      <div style="display:flex; gap:0.45rem;">
        <button class="mini-btn" ${state.dbPage <= 1 ? 'disabled' : ''} onclick="changeDbPage(-1)">← หน้าก่อนหน้า</button>
        <button class="mini-btn" ${state.dbPage >= totalPages ? 'disabled' : ''} onclick="changeDbPage(1)">หน้าถัดไป →</button>
      </div>
    </div>
  `;
}

function renderDataBankView() {
  const listEl = document.getElementById('dataBankList');
  const sumEl = document.getElementById('dbResultSummary');
  const pagTop = document.getElementById('dataBankPaginationTop');
  const pagBot = document.getElementById('dataBankPaginationBottom');
  if (!listEl) return;

  const isAdmin = state.role === 'admin';
  const filtered = getFilteredDataBankQuestions();
  const totalPages = Math.max(1, Math.ceil(filtered.length / DB_PAGE_SIZE));
  if (state.dbPage > totalPages) state.dbPage = totalPages;

  sumEl.textContent = isAdmin
    ? `โหมด ADMIN: ดูโจทย์พร้อมเฉลยครบ ${filtered.length.toLocaleString()} ข้อ จาก ${QUESTIONS.length.toLocaleString()} ข้อ`
    : `พบโจทย์ ${filtered.length.toLocaleString()} ข้อ (ซ่อนเฉลยในหน้าคลังสำหรับผู้เรียน — กด "🎯 ฝึกทำข้อนี้" เพื่อคิดทำด้วยตัวเองก่อน!)`;

  if (filtered.length === 0) {
    if (pagTop) pagTop.innerHTML = '';
    if (pagBot) pagBot.innerHTML = '';
    listEl.innerHTML = `<div class="empty-state"><div class="emoji">🔎</div><h3>ไม่พบข้อสอบที่ตรงกับเงื่อนไข</h3></div>`;
    return;
  }

  const pagHtml = renderPaginationControls(filtered.length, totalPages);
  if (pagTop) pagTop.innerHTML = pagHtml;
  if (pagBot) pagBot.innerHTML = pagHtml;

  const startIdx = (state.dbPage - 1) * DB_PAGE_SIZE;
  const pageItems = filtered.slice(startIdx, startIdx + DB_PAGE_SIZE);
  const thKeys = ['ก', 'ข', 'ค', 'ง'];
  const enKeys = ['A', 'B', 'C', 'D'];

  listEl.innerHTML = '';
  pageItems.forEach(q => {
    const meta = SUBJECT_META[q.subject] || SUBJECT_META.math;
    const td = q.teachingData || q;
    const keys = q.subject === 'eng' ? enKeys : thKeys;
    const isSolved = state.solvedIds.includes(q.id);
    // นักเรียนจะเปิดอ่านเฉลยฟรีในหน้าคลังไม่ได้จนกว่าจะทำข้อสอบข้อนั้นผ่านด้วยตัวเองแล้ว (หรือเป็น ADMIN)!
    const canViewTeachingInBank = isAdmin || isSolved;

    const choicesHtml = q.choices
      .map((c, idx) => `<span style="margin-right:1rem; font-size:0.86rem; color:var(--text-secondary);"><b>${keys[idx]}.</b> ${c}</span>`)
      .join('');

    const stepsHtml = (td.steps || [])
      .map((s, idx) => `<div style="margin-bottom:0.45rem;"><b>STEP ${idx + 1} (${s.title}):</b> ${s.detail}</div>`)
      .join('');

    const card = document.createElement('div');
    card.className = 'databank-card';
    card.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; gap:0.6rem; flex-wrap:wrap; margin-bottom:0.65rem;">
        <div style="display:flex; gap:0.45rem; align-items:center; flex-wrap:wrap;">
          <span class="db-id-tag">${q.id}</span>
          <span class="subject-pill" style="background:${meta.color}">${meta.icon} ${meta.name}</span>
          <span class="db-year-tag">${q.examYear || 'แนวข้อสอบเก่า'}</span>
          <span class="school-badge">${q.schoolTag}</span>
          ${isSolved ? '<span class="result-chip correct" style="padding:0.15rem 0.55rem; font-size:0.74rem;">✓ ผ่านด้วยตัวเองแล้ว</span>' : ''}
        </div>
        <div style="display:flex; gap:0.45rem;">
          <button class="mini-btn" onclick="startSingleQuestionPractice('${q.id}')">🎯 ฝึกทำข้อนี้</button>
          ${isAdmin ? `<button class="mini-btn" onclick="copyQuestionDataJson('${q.id}')">📋 DATA JSON</button>` : ''}
        </div>
      </div>

      <div style="font-size:0.84rem; font-weight:700; color:var(--accent-secondary); margin-bottom:0.3rem;">
        หัวข้อ: ${q.topic} • ความยาก ${'★'.repeat(q.difficulty)}${'☆'.repeat(5 - q.difficulty)}
      </div>
      <div style="font-weight:600; font-size:1rem; margin-bottom:0.55rem; white-space:pre-line;">${q.stem}</div>
      ${q.box ? `<div class="q-code-box" style="margin-bottom:0.65rem; padding:0.65rem 0.9rem; font-size:0.88rem;">${q.box}</div>` : ''}
      <div style="margin-bottom:0.65rem; line-height:1.7;">${choicesHtml}</div>

      ${canViewTeachingInBank ? `
        <details>
          <summary style="cursor:pointer; font-weight:700; font-size:0.88rem; color:#b59dff; user-select:none;">
            📖 เรียกดู DATA วิธีการสอนละเอียด & เฉลย (${(td.steps || []).length} ขั้นตอน)
          </summary>
          <div class="teaching-data-drawer">
            <div style="margin-bottom:0.75rem; font-weight:800; color:var(--accent-emerald);">
              ✅ เฉลยที่ถูกต้อง: ${keys[q.answer]}. ${q.choices[q.answer]}
            </div>
            <div class="td-grid">
              <div class="td-cell"><b>💡 คำใบ้:</b>\n${td.hint}</div>
              <div class="td-cell" style="border-left:3px solid var(--accent-danger);"><b>🚨 จุดหลอก:</b>\n${td.trap}</div>
              <div class="td-cell" style="border-left:3px solid var(--accent-secondary);"><b>🧠 หลักการ/สูตร:</b>\n${td.concept}</div>
            </div>
            <div class="td-cell" style="margin-bottom:0.75rem;">
              <div style="font-weight:800; color:var(--accent-primary); margin-bottom:0.4rem;">🪜 วิธีสอนทีละสเต็ป:</div>
              ${stepsHtml}
            </div>
            <div class="td-grid" style="margin-bottom:0;">
              <div class="td-cell" style="border-left:3px solid var(--accent-pink);"><b>⚡ ทริคคิดลัดพี่ ม.6:</b>\n${td.shortcut}</div>
              <div class="td-cell"><b>🔍 วิเคราะห์ช้อยส์หลอก:</b>\n${td.whyWrong}</div>
            </div>
          </div>
        </details>
      ` : `
        <div style="font-size:0.82rem; color:var(--text-muted);">
          🔒 ซ่อนเฉลยไว้ก่อนเพื่อป้องกันการแอบดูคำตอบล่วงหน้า — กดปุ่ม <b>"🎯 ฝึกทำข้อนี้"</b> ด้านบนเพื่อลองทำด้วยตัวเอง!
        </div>
      `}
    `;
    listEl.appendChild(card);
  });
}

function startSingleQuestionPractice(qId) {
  const found = QUESTIONS.filter(q => q.id === qId);
  if (found.length === 0) return;
  const isPending = state.mistakeIds.includes(qId);
  launchQuizSession(found, isPending ? 'repair' : 'practice', `ฝึกทำข้อสอบรหัส ${qId}`, 0, true);
}

function startFilteredDataBankQuiz() {
  const filtered = getFilteredDataBankQuestions();
  if (filtered.length === 0) return alert('ไม่มีข้อสอบในตัวกรองปัจจุบัน');
  const picked = uniqueStudentShuffle(filtered).slice(0, Math.min(20, filtered.length));
  launchQuizSession(picked, 'practice', `ชุดสุ่มเฉพาะตัวจากตัวกรองคลังข้อสอบ (${picked.length} ข้อ)`, 0, true);
}

function copyQuestionDataJson(qId) {
  const found = QUESTIONS.find(q => q.id === qId);
  if (found && navigator.clipboard) {
    navigator.clipboard.writeText(JSON.stringify(found, null, 2));
    alert(`คัดลอก DATA JSON รหัส ${qId} แล้ว!`);
  }
}

function exportAllExamDataJson() {
  if (state.role !== 'admin') {
    return alert('เฉพาะผู้ดูแลระบบ (ADMIN) เท่านั้นที่ดาวน์โหลดไฟล์คลังเฉลยทั้งหมดออกได้ เพื่อป้องกันนักเรียนเปิดดูคำตอบล่วงหน้าครับ');
  }
  const filtered = getFilteredDataBankQuestions();
  const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), count: filtered.length, questions: filtered }, null, 2)], {
    type: 'application/json;charset=utf-8'
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `nextgen-m1-exams-${filtered.length}-items.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function toggleAddExamPanel() {
  if (state.role !== 'admin') {
    return alert('ฟีเจอร์เพิ่มข้อสอบสงวนไว้สำหรับผู้ดูแลระบบ (ADMIN) เท่านั้นครับ');
  }
  const el = document.getElementById('addExamPanel');
  if (el) el.style.display = el.style.display === 'none' ? 'block' : 'none';
}

async function submitNewExamToBank() {
  if (state.role !== 'admin') return;
  const stem = document.getElementById('newQStem').value.trim();
  const choices = [
    document.getElementById('newQChoice0').value.trim(),
    document.getElementById('newQChoice1').value.trim(),
    document.getElementById('newQChoice2').value.trim(),
    document.getElementById('newQChoice3').value.trim()
  ];
  if (!stem || choices.some(c => !c)) return alert('กรุณากรอกโจทย์และตัวเลือกทั้ง 4 ข้อให้ครบถ้วน');

  const rawStepsLines = document.getElementById('newQSteps').value.split('\n').map(l => l.trim()).filter(Boolean);
  const steps = rawStepsLines.length > 0
    ? rawStepsLines.map((line, i) => ({ title: `ขั้นตอนที่ ${i + 1}`, detail: line }))
    : [{ title: 'ขั้นตอนที่ 1: วิเคราะห์และหาคำตอบ', detail: document.getElementById('newQConcept').value.trim() || 'คำนวณตามหลักการ' }];

  const payload = {
    adminToken: state.adminToken,
    question: {
      subject: document.getElementById('newQSubject').value,
      examYear: document.getElementById('newQYear').value.trim(),
      schoolTag: document.getElementById('newQSchool').value.trim(),
      topic: document.getElementById('newQTopic').value.trim() || 'แนวข้อสอบประยุกต์',
      difficulty: 4,
      stem,
      choices,
      answer: Number(document.getElementById('newQAnswer').value),
      teachingData: {
        hint: document.getElementById('newQHint').value.trim(),
        trap: document.getElementById('newQTrap').value.trim(),
        concept: document.getElementById('newQConcept').value.trim(),
        steps,
        shortcut: document.getElementById('newQShortcut').value.trim(),
        whyWrong: 'พิจารณาความสอดคล้องกับเงื่อนไขโจทย์เทียบกับเฉลยด้านบน'
      }
    }
  };

  const res = await fetch('./api/admin/exams', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const data = await res.json();
  if (!res.ok) return alert(data.error || 'บันทึกไม่สำเร็จ');
  await syncExamBankFromServer();
  toggleAddExamPanel();
  renderDataBankView();
  alert(`✅ บันทึกรหัส ${data.item.id} สำเร็จ! (รวม ${data.totalQuestions.toLocaleString()} ข้อ)`);
}

async function importExamJsonFile(event) {
  const file = event.target.files?.[0];
  if (!file || state.role !== 'admin') return;
  try {
    const parsed = JSON.parse(await file.text());
    const questions = Array.isArray(parsed) ? parsed : parsed.questions;
    const res = await fetch('./api/admin/exams/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ adminToken: state.adminToken, questions })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Import failed');
    await syncExamBankFromServer();
    renderDataBankView();
    alert(`✅ นำเข้าสำเร็จ ${data.added} ข้อ!`);
  } catch (err) {
    alert('ไฟล์ JSON ไม่ถูกต้อง: ' + err.message);
  }
  event.target.value = '';
}

// ==================== POMODORO & SHORTCUTS ====================
function updatePomoUI() {
  const display = document.getElementById('pomoTimeDisplay');
  const btn = document.getElementById('pomoStartBtn');
  if (display) display.textContent = formatTime(state.pomoSeconds);
  if (btn) btn.textContent = state.pomoRunning ? '⏸ พัก' : '▶ โฟกัส';
}

function togglePomodoro() {
  if (state.pomoRunning) {
    clearInterval(state.pomoInterval);
    state.pomoRunning = false;
  } else {
    state.pomoRunning = true;
    state.pomoInterval = setInterval(() => {
      if (state.pomoSeconds > 0) {
        state.pomoSeconds--;
        updatePomoUI();
      } else {
        clearInterval(state.pomoInterval);
        state.pomoRunning = false;
        renderTopStats();
        alert('🎉 โฟกัสครบ 25 นาทีแล้ว! พักสายตา 5 นาทีแล้วลุยข้อสอบต่อได้เลย!');
        state.pomoSeconds = 25 * 60;
        updatePomoUI();
      }
    }, 1000);
  }
  updatePomoUI();
}

function resetPomodoro() {
  if (state.pomoInterval) clearInterval(state.pomoInterval);
  state.pomoRunning = false;
  state.pomoSeconds = 25 * 60;
  updatePomoUI();
}

document.addEventListener('keydown', e => {
  if (document.getElementById('authModal').classList.contains('open')) return;
  if (document.getElementById('adminPinModal').classList.contains('open')) return;
  if (state.activeView !== 'quiz') return;
  if (document.getElementById('quizWorkspace').style.display === 'none') return;

  if (['1', '2', '3', '4'].includes(e.key)) {
    submitAnswer(parseInt(e.key, 10) - 1);
  } else if (e.key.toLowerCase() === 'h' && state.sessionMode !== 'repair') {
    toggleHint();
  } else if (e.key.toLowerCase() === 't' && state.sessionMode !== 'repair') {
    activateGuidedTutor();
  } else if (e.key === 'ArrowRight') {
    nextQuestion();
  } else if (e.key === 'ArrowLeft') {
    prevQuestion();
  }
});

// ==================== LAN SHARE MODAL ====================
let currentLanUrl = window.location.href;

async function openLanModal() {
  const modal = document.getElementById('lanModal');
  const urlEl = document.getElementById('lanUrlText');
  const qrWrap = document.getElementById('lanQrWrap');
  const qrImg = document.getElementById('lanQrImg');
  modal.classList.add('open');

  try {
    const res = await fetch('./api/lan');
    if (res.ok) {
      const data = await res.json();
      currentLanUrl = data.ips && data.ips.length > 0
        ? `http://${data.ips[0].address}:${data.port}`
        : `http://localhost:${data.port}`;
      urlEl.textContent = currentLanUrl;
      qrImg.src = `https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(currentLanUrl)}`;
      qrWrap.style.display = 'block';
      return;
    }
  } catch (e) {
    // Online GitHub Pages share link
  }

  currentLanUrl = `${window.location.origin}${window.location.pathname}`;
  urlEl.textContent = currentLanUrl;
  qrImg.src = `https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(currentLanUrl)}`;
  qrWrap.style.display = 'block';
}

function closeLanModal() {
  document.getElementById('lanModal').classList.remove('open');
}

function copyLanUrl() {
  if (navigator.clipboard && currentLanUrl.startsWith('http')) {
    navigator.clipboard.writeText(currentLanUrl);
    alert('คัดลอกลิงก์ ' + currentLanUrl + ' เรียบร้อยแล้ว!');
  }
}

// ==================== BOOTSTRAP ====================
document.addEventListener('DOMContentLoaded', async () => {
  loadLocalPrefs();
  await syncExamBankFromServer();
  updateAccountChipUI();
  renderDashboard();
  updatePomoUI();

  const urlParams = new URLSearchParams(window.location.search);
  // หากเปิดผ่านลิงก์ลับ ?admin=1 จะเด้งถามรหัสผ่านลับผู้ดูแลระบบทันที
  if (urlParams.get('admin') === '1') {
    openSecretAdminModal();
    return;
  }

  if (state.userId && state.role === 'student') {
    try {
      const res = await fetch('./api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: state.userId, name: state.userName })
      });
      if (res.ok) {
        const data = await res.json();
        if (data.user) {
          applyStudentProfile(data.user);
          checkUrlRoomParam();
          return;
        }
      }
    } catch (e) {
      // Online local session
      checkUrlRoomParam();
      return;
    }
  } else {
    openAuthModal(true);
  }
});
