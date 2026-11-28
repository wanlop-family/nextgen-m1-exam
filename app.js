// ระบบหลักของแอปเตรียมสอบเข้า ม.1 โรงเรียนดัง + ระบบ USER ID เล่นต่อ & ADMIN Live Monitor

const STORAGE_KEY = 'nextgen_m1_prep_v2';
const ONLINE_USERS_KEY = 'nextgen_m1_online_users_v1';
const DB_PAGE_SIZE = 20;

const state = {
  // Identity & Role
  role: null, // 'student' | 'admin'
  userId: null,
  userName: '',

  // Student Progress
  xp: 0,
  streak: 1,
  theme: 'dark',
  solvedIds: [],
  mistakeIds: [],
  schoolFilter: 'all',

  // Active Quiz Session
  activeView: 'home',
  sessionMode: 'practice', // 'practice' | 'mock' | 'repair'
  sessionTitle: '',
  queue: [],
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

  // Real-time Sync & Admin Polling
  heartbeatInterval: null,
  adminPollInterval: null,
  selectedStudentId: null,
  lastAdminOverview: null
};

// เติมฟิลด์วิธีสอนจาก teachingData ให้พร้อมใช้งานทุกจุด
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

// คลังผู้เรียนสำรองในเบราว์เซอร์สำหรับโหมดเรียน Online บน GitHub Pages (Static Hosting)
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
  if (!id) return null;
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
    currentActivity: 'เรียนผ่านโหมด Online (GitHub Pages)',
    recentLogs: []
  };
  if (patch.name && patch.name.trim() && existing.name === id) existing.name = patch.name.trim();
  if (typeof patch.xp === 'number') existing.xp = patch.xp;
  if (typeof patch.streak === 'number') existing.streak = patch.streak;
  if (Array.isArray(patch.solvedIds)) existing.solvedIds = patch.solvedIds;
  if (Array.isArray(patch.mistakeIds)) existing.mistakeIds = patch.mistakeIds;
  if (patch.activity) existing.currentActivity = patch.activity;
  if (patch.deltaStudySeconds) existing.totalStudySeconds += patch.deltaStudySeconds;
  if (patch.event && patch.event.questionId) {
    const ev = patch.event;
    const sub = ev.subject || 'math';
    existing.attemptsCount += 1;
    existing.subjectStats[sub].attempts += 1;
    if (ev.status === 'correct') { existing.correctCount += 1; existing.subjectStats[sub].correct += 1; }
    else if (ev.status === 'wrong') { existing.wrongCount += 1; existing.subjectStats[sub].wrong += 1; }
    else if (ev.status === 'guided') { existing.guidedCount += 1; existing.subjectStats[sub].guided += 1; }
    existing.recentLogs.unshift({ at: now, ...ev });
    existing.recentLogs = existing.recentLogs.slice(0, 60);
  }
  existing.lastSeenAt = now;
  map[id] = existing;
  saveLocalUsersMap(map);
  return existing;
}

// ==================== LOCAL SESSION & THEME ====================
function loadLocalPrefs() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const saved = JSON.parse(raw);
      state.theme = saved.theme || 'dark';
      state.userId = saved.userId || null;
      state.role = saved.role || null;
      state.userName = saved.userName || '';
      // Offline fallback cache
      state.xp = saved.xp || 0;
      state.streak = saved.streak || 1;
      state.solvedIds = Array.isArray(saved.solvedIds) ? saved.solvedIds : [];
      state.mistakeIds = Array.isArray(saved.mistakeIds) ? saved.mistakeIds : [];
    }
  } catch (e) {
    console.warn('Local storage unavailable:', e);
  }
  applyTheme(state.theme);
}

function saveLocalPrefs() {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        theme: state.theme,
        userId: state.userId,
        role: state.role,
        userName: state.userName,
        xp: state.xp,
        streak: state.streak,
        solvedIds: state.solvedIds,
        mistakeIds: state.mistakeIds
      })
    );
  } catch (e) {
    // ignore
  }
}

function applyTheme(theme) {
  state.theme = theme;
  document.documentElement.setAttribute('data-theme', theme);
  const btn = document.getElementById('themeToggleBtn');
  if (btn) {
    btn.textContent = theme === 'dark' ? '☀️' : '🌙';
    btn.title = theme === 'dark' ? 'สลับเป็นโหมดสว่าง (Clean Light)' : 'สลับเป็นโหมดมืด (Study Dark)';
  }
}

function toggleTheme() {
  applyTheme(state.theme === 'dark' ? 'light' : 'dark');
  saveLocalPrefs();
}

// ==================== USER ID & ADMIN AUTHENTICATION ====================
function updateAccountChipUI() {
  const chip = document.getElementById('userAccountChip');
  const label = document.getElementById('activeUserLabel');
  const adminTab = document.getElementById('navAdminTab');

  if (state.role === 'admin' && state.userId) {
    chip.classList.add('is-admin');
    label.textContent = `ADMIN (${state.userId}) • สลับ ID`;
    adminTab.style.display = 'inline-flex';
  } else if (state.role === 'student' && state.userId) {
    chip.classList.remove('is-admin');
    const display = state.userName && state.userName !== state.userId
      ? `${state.userId} (${state.userName})`
      : state.userId;
    label.textContent = `${display} • สลับ ID`;
    adminTab.style.display = 'none';
  } else {
    chip.classList.remove('is-admin');
    label.textContent = 'เข้าสู่ระบบ ID';
    adminTab.style.display = 'none';
  }
}

function switchAuthTab(tab) {
  document.getElementById('tabBtnStudent').classList.toggle('active', tab === 'student');
  document.getElementById('tabBtnAdmin').classList.toggle('active', tab === 'admin');
  document.getElementById('authStudentPane').style.display = tab === 'student' ? 'block' : 'none';
  document.getElementById('authAdminPane').style.display = tab === 'admin' ? 'block' : 'none';
  document.getElementById('authErrorMsg').style.display = 'none';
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

  // Fetch suggested ID & existing users from LAN server (fallback to Online Local Store on GitHub Pages)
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
      btn.textContent = `👤 ${u.userId}${namePart} • ${u.solvedCount}/${QUESTIONS.length} ข้อ`;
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
  if (!rawId) {
    return showAuthError('กรุณากรอกรหัส ID USER เช่น M1-001');
  }

  const norm = rawId.toUpperCase().replace(/\s+/g, '-');
  if (['ADMIN', 'ADMIN-M1', 'TEACHER'].includes(norm)) {
    activateAdminSession(norm);
    return;
  }

  try {
    const res = await fetch('./api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: norm, name: rawName })
    });
    if (!res.ok) throw new Error('Static online mode');
    const data = await res.json();
    if (data.role === 'admin') {
      activateAdminSession(data.adminId);
      return;
    }
    applyStudentProfile(data.user);
    document.getElementById('authModal').classList.remove('open');
    switchView('home');
  } catch (e) {
    // Online GitHub Pages static mode fallback
    const localUser = upsertLocalUser(norm, { name: rawName });
    applyStudentProfile(localUser);
    document.getElementById('authModal').classList.remove('open');
    switchView('home');
  }
}

async function submitAdminLogin() {
  const rawAdmin = document.getElementById('loginAdminIdInput').value.trim().toUpperCase();
  if (!['ADMIN', 'ADMIN-M1', 'TEACHER'].includes(rawAdmin)) {
    return showAuthError('รหัส ADMIN ไม่ถูกต้อง! กรุณาใช้รหัส ADMIN หรือ ADMIN-M1');
  }

  try {
    const res = await fetch('./api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: rawAdmin })
    });
    if (res.ok) {
      const data = await res.json();
      if (data.role === 'admin') {
        activateAdminSession(data.adminId);
        return;
      }
    }
  } catch (e) {
    // Static GitHub Pages mode
  }
  activateAdminSession(rawAdmin);
}

function activateAdminSession(adminId) {
  state.role = 'admin';
  state.userId = adminId;
  state.userName = 'ผู้ดูแลระบบ';
  stopStudentHeartbeat();
  saveLocalPrefs();
  updateAccountChipUI();
  document.getElementById('authModal').classList.remove('open');
  switchView('admin');
}

function applyStudentProfile(user) {
  state.role = 'student';
  state.userId = user.userId;
  state.userName = user.name || user.userId;
  state.xp = user.xp || 0;
  state.streak = user.streak || 1;
  state.solvedIds = Array.isArray(user.solvedIds) ? user.solvedIds : [];
  state.mistakeIds = Array.isArray(user.mistakeIds) ? user.mistakeIds : [];
  stopAdminPolling();
  saveLocalPrefs();
  updateAccountChipUI();
  renderTopStats();
  startStudentHeartbeat();
}

// ==================== REAL-TIME STUDENT SYNC & HEARTBEAT ====================
function describeCurrentActivity() {
  if (state.activeView === 'home') return '🏠 อยู่หน้าแรก (กำลังเลือกวิชา)';
  if (state.activeView === 'databank') return '🗂️ กำลังค้นดูคลังข้อสอบเก่า & DATA วิธีสอน';
  if (state.activeView === 'mistakes') return `🔧 กำลังทบทวนคลังซ่อมจุดอ่อน (${state.mistakeIds.length} ข้อ)`;
  if (state.activeView === 'cheatsheet') return '⚡ กำลังอ่านสรุปสูตรลับ 5 วิชา';
  if (state.activeView === 'quiz') {
    const q = state.queue[state.currentIndex];
    if (!q) return '🏁 กำลังดูหน้าสรุปผลคะแนน';
    const sub = SUBJECT_META[q.subject];
    const ans = state.answers[state.currentIndex];
    const modeTag = state.sessionMode === 'mock' ? '[สอบจับเวลา] ' : state.sessionMode === 'repair' ? '[ซ่อมจุดอ่อน] ' : '';
    if (ans?.status === 'guided') {
      return `🆘 ${modeTag}กำลังเรียนโหมดสอนทีละสเต็ป: ${sub.name} (${q.topic})`;
    }
    return `✍️ ${modeTag}กำลังทำ ${sub.name} ข้อที่ ${state.currentIndex + 1}/${state.queue.length} (${q.topic})`;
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
    mistakeIds: state.mistakeIds,
    activity: extraPayload.activity || describeCurrentActivity(),
    deltaStudySeconds: extraPayload.deltaStudySeconds || 0,
    event: extraPayload.event || null
  };

  // บันทึกใน Online Local Store เสมอเผื่อใช้งานผ่าน GitHub Pages
  upsertLocalUser(state.userId, payload);

  try {
    await fetch('./api/user/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
  } catch (e) {
    // Static hosting mode uses local multi-user store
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
  if (xp >= 500) {
    return { badge: 'RANK S • GRANDMASTER', title: '👑 ว่าที่เด็กห้องคิง / Gifted', nextXp: 800, baseXp: 500 };
  }
  if (xp >= 250) {
    return { badge: 'RANK A • CHALLENGER', title: '🔥 ตัวเต็งโรงเรียนดัง', nextXp: 500, baseXp: 250 };
  }
  if (xp >= 100) {
    return { badge: 'RANK B • RISING STAR', title: '⚡ นักรบห้องเรียนพิเศษ', nextXp: 250, baseXp: 100 };
  }
  return { badge: 'RANK C • ROOKIE', title: '🌱 นักล่าสนามสอบ ม.1', nextXp: 100, baseXp: 0 };
}

function renderTopStats() {
  document.getElementById('xpValue').textContent = `${state.xp} XP`;
  document.getElementById('streakValue').textContent = `${state.streak}`;

  const mistakeBadge = document.getElementById('navMistakeCount');
  mistakeBadge.textContent = state.mistakeIds.length;
  mistakeBadge.style.display = state.mistakeIds.length > 0 ? 'inline-block' : 'none';

  const bankBadge = document.getElementById('navBankCount');
  if (bankBadge) bankBadge.textContent = QUESTIONS.length;

  const rank = getRankInfo(state.xp);
  document.getElementById('rankBadge').textContent = rank.badge;
  document.getElementById('rankTitle').textContent = rank.title;

  const span = rank.nextXp - rank.baseXp;
  const pct = Math.min(100, Math.round(((state.xp - rank.baseXp) / span) * 100));
  document.getElementById('xpBarFill').style.width = `${pct}%`;
  document.getElementById('xpProgressText').textContent = `สะสมแล้ว ${state.solvedIds.length}/${QUESTIONS.length} ข้อ`;
  document.getElementById('xpNextText').textContent = `อีก ${Math.max(0, rank.nextXp - state.xp)} XP อัปแรงก์`;
}

// ==================== NAVIGATION ====================
function switchView(viewName) {
  if (viewName === 'admin' && state.role !== 'admin') {
    openAuthModal();
    switchAuthTab('admin');
    return;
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

  if (viewName === 'admin') {
    startAdminPolling();
  } else {
    stopAdminPolling();
  }

  if (viewName === 'home') renderDashboard();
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
          <span class="subject-difficulty">${sub.tag} • ${filteredQs.length} ข้อ</span>
        </div>
        <div class="subject-info" style="margin-top: 0.9rem;">
          <h3>${sub.name}</h3>
          <p>${sub.desc}</p>
        </div>
      </div>
      <div>
        <div class="subject-progress">
          <div class="subject-progress-meta">
            <span>เคลียร์แล้ว ${solvedCount}/${allSubQs.length} ข้อ</span>
            <span>${pct}%</span>
          </div>
          <div class="mini-track">
            <div class="mini-fill" style="width: ${pct}%"></div>
          </div>
        </div>
        <div class="subject-card-actions" style="margin-top: 0.95rem;">
          <button class="mini-btn" onclick="event.stopPropagation(); startSubjectQuiz('${sub.id}')">🚀 ลุยโจทย์</button>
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

// ==================== QUIZ SESSIONS ====================
function shuffleArray(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function startSubjectQuiz(subjectId) {
  const meta = SUBJECT_META[subjectId];
  let pool = QUESTIONS.filter(q => q.subject === subjectId && matchesSchoolFilter(q, state.schoolFilter));
  if (pool.length === 0) {
    pool = QUESTIONS.filter(q => q.subject === subjectId);
  }
  // คัดข้อที่น้องยังไม่เคยทำผ่านขึ้นมาก่อน รอบละ 20 ข้อไม่ซ้ำจากคลัง 1,000 ข้อ!
  const unsolved = shuffleArray(pool.filter(q => !state.solvedIds.includes(q.id)));
  const solved = shuffleArray(pool.filter(q => state.solvedIds.includes(q.id)));
  const roundSet = [...unsolved, ...solved].slice(0, 20);
  launchQuizSession(roundSet, 'practice', `ติวเข้ม ${meta.name} (สุ่มชุด 20 ข้อจากคลัง ${pool.length.toLocaleString()} ข้อ)`);
}

function startMixedArena() {
  let selected = [];
  Object.keys(SUBJECT_META).forEach(subId => {
    const subPool = shuffleArray(QUESTIONS.filter(q => q.subject === subId));
    selected.push(...subPool.slice(0, 3));
  });
  launchQuizSession(shuffleArray(selected), 'practice', 'Mixed Arena รวม 5 วิชาหลัก (สุ่ม 15 ข้อจากคลังข้อสอบเก่า)');
}

function startMockExam() {
  let selected = [];
  Object.keys(SUBJECT_META).forEach(subId => {
    const subPool = shuffleArray(QUESTIONS.filter(q => q.subject === subId));
    selected.push(...subPool.slice(0, 4));
  });
  launchQuizSession(shuffleArray(selected), 'mock', 'สนามจำลองสอบเข้า ม.1 เต็มรูปแบบ (20 ข้อ • 25 นาที)', 25 * 60);
}

function startMistakeRepair(singleQuestionId = null) {
  let pool = singleQuestionId
    ? QUESTIONS.filter(q => q.id === singleQuestionId)
    : QUESTIONS.filter(q => state.mistakeIds.includes(q.id));
  if (pool.length === 0) return;
  launchQuizSession(pool, 'repair', 'โหมดซ่อมจุดอ่อน — เคลียร์ข้อที่เคยพลาดให้แม่น 100%');
}

function launchQuizSession(questions, mode, title, countdownSec = 0) {
  state.queue = questions;
  state.sessionMode = mode;
  state.sessionTitle = title;
  state.currentIndex = 0;
  state.answers = {};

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

// ==================== QUESTION & STEP-BY-STEP TUTOR ====================
function renderCurrentQuestion() {
  const q = state.queue[state.currentIndex];
  if (!q) return;

  const sub = SUBJECT_META[q.subject];
  const ansState = state.answers[state.currentIndex] || null;

  const pill = document.getElementById('qSubjectPill');
  pill.textContent = `${sub.icon} ${sub.name}`;
  pill.style.background = sub.color;
  document.getElementById('qSchoolBadge').textContent = q.schoolTag;
  document.getElementById('qSessionTitle').textContent = state.sessionTitle;

  const dotsWrap = document.getElementById('questionDots');
  dotsWrap.innerHTML = '';
  state.queue.forEach((_, idx) => {
    const dot = document.createElement('button');
    dot.className = 'q-dot';
    if (idx === state.currentIndex) dot.classList.add('current');
    const st = state.answers[idx]?.status;
    if (st === 'correct') dot.classList.add('correct');
    if (st === 'wrong' || st === 'guided') dot.classList.add('wrong');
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

  const keys = ['ก', 'ข', 'ค', 'ง'];
  const enKeys = ['A', 'B', 'C', 'D'];
  const keyLabels = q.subject === 'eng' ? enKeys : keys;

  const choicesList = document.getElementById('choicesList');
  choicesList.innerHTML = '';

  q.choices.forEach((choiceText, cIdx) => {
    const btn = document.createElement('button');
    btn.className = 'choice-btn';
    btn.disabled = Boolean(ansState);

    if (ansState) {
      if (cIdx === q.answer) {
        const allStepsUnlocked = ansState.unlockedSteps >= q.steps.length;
        if (ansState.status !== 'guided' || allStepsUnlocked) {
          btn.classList.add('correct');
        }
      }
      if (ansState.selected === cIdx && cIdx !== q.answer) {
        btn.classList.add('wrong');
      }
    }

    btn.innerHTML = `
      <span class="choice-key">${keyLabels[cIdx]}</span>
      <span>${choiceText}</span>
    `;
    btn.onclick = () => submitAnswer(cIdx);
    choicesList.appendChild(btn);
  });

  const hintBanner = document.getElementById('hintBanner');
  hintBanner.classList.remove('visible');
  hintBanner.innerHTML = `<strong>💡 คำใบ้จากพี่ ม.6:</strong> ${q.hint}`;

  document.getElementById('btnTeachMe').disabled = Boolean(ansState);
  document.getElementById('btnPrevQ').disabled = state.currentIndex === 0;

  const nextBtn = document.getElementById('btnNextQ');
  nextBtn.textContent = state.currentIndex === state.queue.length - 1 ? 'สรุปผลคะแนน 🏁' : 'ข้อถัดไป ➔';

  renderTutorPanel(q, ansState);
}

function toggleHint() {
  document.getElementById('hintBanner').classList.toggle('visible');
}

function submitAnswer(choiceIdx) {
  const q = state.queue[state.currentIndex];
  if (!q || state.answers[state.currentIndex]) return;

  const isCorrect = choiceIdx === q.answer;
  state.answers[state.currentIndex] = {
    selected: choiceIdx,
    status: isCorrect ? 'correct' : 'wrong',
    unlockedSteps: isCorrect ? q.steps.length : 1
  };

  if (isCorrect) {
    state.xp += 25;
    state.streak += 1;
    if (!state.solvedIds.includes(q.id)) {
      state.solvedIds.push(q.id);
    }
    if (state.sessionMode === 'repair') {
      state.mistakeIds = state.mistakeIds.filter(id => id !== q.id);
    }
  } else {
    state.xp += 5;
    if (!state.mistakeIds.includes(q.id)) {
      state.mistakeIds.push(q.id);
    }
  }

  renderTopStats();
  renderCurrentQuestion();

  syncStudentToServer({
    event: {
      questionId: q.id,
      subject: q.subject,
      topic: q.topic,
      status: isCorrect ? 'correct' : 'wrong',
      choiceText: q.choices[choiceIdx] || ''
    }
  });

  setTimeout(() => {
    document.getElementById('tutorPanel').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, 120);
}

function activateGuidedTutor() {
  const q = state.queue[state.currentIndex];
  if (!q || state.answers[state.currentIndex]) return;

  if (!state.mistakeIds.includes(q.id)) {
    state.mistakeIds.push(q.id);
  }
  state.xp += 10;

  state.answers[state.currentIndex] = {
    selected: null,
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
      choiceText: 'กดโหมดสอนทีละสเต็ป'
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
    chip.textContent = '✅ ตอบถูกต้อง! (+25 XP)';
    headline.textContent = 'เฉียบมากน้อง! มาเช็กวิธีคิดลัดของพี่ ม.6 กัน';
    subline.textContent = 'ดูทริคข้างล่างไว้ใช้ประหยัดเวลาในห้องสอบจริงได้เลย';
  } else if (ansState.status === 'wrong') {
    chip.className = 'result-chip wrong';
    chip.textContent = '🔧 พลาดนิดเดียว! เก็บเข้าคลังซ่อมจุดอ่อนแล้ว';
    headline.textContent = 'ไม่ต้องเสียดาย! ข้อนี้เด็กโดนหลอกเยอะ มาค่อยๆ แกะทีละขั้นกัน';
    subline.textContent = 'พี่แยกวิธีคิดเป็นสเต็ปสั้นๆ ให้แล้ว ลองไล่อ่านทีละขั้นนะ';
  } else {
    chip.className = 'result-chip guided';
    chip.textContent = '🧑‍🏫 โหมดจับมือสอนทีละสเต็ป (+10 XP)';
    headline.textContent = 'ทำไม่ได้ไม่เป็นไรเลย! เดี๋ยวพี่พาเริ่มตั้งแต่ก้าวแรก';
    subline.textContent = 'อ่านจุดระวังกับหลักการก่อน แล้วกดเปิดดูวิธีทำทีละขั้นเพื่อคิดตามได้เลย!';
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
          <span class="step-title">${st.title} (คลิกเพื่อเปิดขั้นนี้)</span>
        </div>
        <div class="step-body">ลองคิดต่อจากขั้นบนดูก่อนนะ ถ้าพร้อมแล้วคลิกเพื่อดูคำอธิบายขั้นนี้ได้เลย!</div>
      `;
      item.onclick = () => {
        ansState.unlockedSteps = idx + 1;
        renderCurrentQuestion();
      };
    }
    stepList.appendChild(item);
  });

  const btnNextStep = document.getElementById('btnUnlockNextStep');
  const btnAllSteps = document.getElementById('btnUnlockAllSteps');
  const allRevealed = ansState.unlockedSteps >= q.steps.length;

  btnNextStep.style.display = allRevealed ? 'none' : 'inline-flex';
  btnAllSteps.style.display = allRevealed ? 'none' : 'inline-flex';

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
  const sumEl = document.getElementById('quizSummary');
  sumEl.style.display = 'block';

  const total = state.queue.length;
  let correctCount = 0;
  const bySub = {};

  state.queue.forEach((q, idx) => {
    if (!bySub[q.subject]) bySub[q.subject] = { total: 0, correct: 0 };
    bySub[q.subject].total++;
    if (state.answers[idx]?.status === 'correct') {
      correctCount++;
      bySub[q.subject].correct++;
    }
  });

  const pct = total > 0 ? Math.round((correctCount / total) * 100) : 0;
  document.getElementById('summaryRing').style.setProperty('--pct', `${pct}%`);
  document.getElementById('summaryScoreBig').textContent = `${correctCount}/${total}`;
  document.getElementById('summaryScorePct').textContent = `แม่นยำ ${pct}%`;

  let msg = '';
  if (pct >= 80) {
    msg = '🔥 ฟอร์มโหดมาก! ระดับนี้ลุ้นติดห้อง Gifted / โรงเรียนดังได้สบาย รักษาความสม่ำเสมอไว้นะ!';
  } else if (pct >= 50) {
    msg = '⚡ พื้นฐานมาดีเลย! ลองเข้าไปเก็บข้อที่พลาดใน "คลังซ่อมจุดอ่อน" อีกนิด คะแนนพุ่งทะลุ 80% แน่นอน';
  } else {
    msg = '🌱 ไม่ต้องท้อเลยนะ! โจทย์คัดเข้าโรงเรียนดังมีจุดหลอกเยอะ กดเข้าไปทบทวนทีละสเต็ปในคลังซ่อมจุดอ่อน รอบหน้าทำได้ชัวร์!';
  }
  document.getElementById('summaryFeedback').textContent = msg;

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
        <span>${stat.correct}/${stat.total} ข้อ (${sPct}%)</span>
      </div>
      <div class="mini-track">
        <div class="mini-fill" style="width:${sPct}%; background:${meta.color};"></div>
      </div>
    `;
    breakdown.appendChild(row);
  });

  syncStudentToServer({ activity: `🏁 เพิ่งทำชุดข้อสอบเสร็จ ได้คะแนน ${correctCount}/${total} (${pct}%)` });
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// ==================== MISTAKE NOTEBOOK ====================
function renderMistakesView() {
  const container = document.getElementById('mistakesContainer');
  const repairAllBtn = document.getElementById('btnRepairAll');
  const mistakeQs = QUESTIONS.filter(q => state.mistakeIds.includes(q.id));

  repairAllBtn.style.display = mistakeQs.length > 0 ? 'inline-flex' : 'none';

  if (mistakeQs.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="emoji">🏆</div>
        <h3>คลังซ่อมจุดอ่อนว่างเปล่า!</h3>
        <p style="color:var(--text-secondary); margin-top:0.4rem;">
          เวลาทำโจทย์ผิดหรือกดปุ่ม "ทำไม่ได้ สอนทีละสเต็ป" ระบบจะเก็บข้อนั้นมาไว้ที่นี่อัตโนมัติ เพื่อให้กลับมาฝึกซ้ำจนแม่น
        </p>
        <button class="btn btn-primary" style="margin-top:1.25rem;" onclick="switchView('home')">ไปเลือกวิชาฝึกโจทย์กัน</button>
      </div>
    `;
    return;
  }

  container.innerHTML = '';
  mistakeQs.forEach(q => {
    const meta = SUBJECT_META[q.subject];
    const card = document.createElement('div');
    card.className = 'mistake-card';
    const stepsHtml = q.steps
      .map((s, i) => `<div style="margin-bottom:0.45rem;"><strong>ขั้นที่ ${i + 1} (${s.title}):</strong> ${s.detail}</div>`)
      .join('');

    card.innerHTML = `
      <div class="mistake-card-top">
        <div style="display:flex; gap:0.5rem; align-items:center; flex-wrap:wrap;">
          <span class="subject-pill" style="background:${meta.color}">${meta.icon} ${meta.name}</span>
          <span class="school-badge">${q.topic}</span>
        </div>
        <div style="display:flex; gap:0.5rem;">
          <button class="mini-btn" onclick="startMistakeRepair('${q.id}')">🎯 ลองทำซ้ำข้อนี้</button>
          <button class="mini-btn" onclick="removeMistake('${q.id}')" title="แม่นแล้ว ลบออกจากคลัง">✓ แม่นแล้ว</button>
        </div>
      </div>
      <div style="font-weight:600; font-size:1rem;">${q.stem}</div>
      <details style="background:var(--bg-elevated); padding:0.85rem 1rem; border-radius:12px; cursor:pointer;">
        <summary style="font-weight:700; color:var(--accent-secondary); font-size:0.9rem;">📖 เปิดดูวิธีสอนละเอียดทีละสเต็ป & ทริคลัดพี่ ม.6</summary>
        <div style="margin-top:0.8rem; font-size:0.9rem; line-height:1.7; white-space:pre-line;">
          <p style="color:var(--accent-danger); margin-bottom:0.5rem;"><strong>🚨 ระวังจุดหลอก:</strong> ${q.trap}</p>
          <div style="margin-bottom:0.6rem;">${stepsHtml}</div>
          <p style="color:var(--accent-pink);"><strong>⚡ ทริคลัดพี่ ม.6:</strong> ${q.shortcut}</p>
        </div>
      </details>
    `;
    container.appendChild(card);
  });
}

function removeMistake(qId) {
  state.mistakeIds = state.mistakeIds.filter(id => id !== qId);
  renderTopStats();
  renderMistakesView();
  syncStudentToServer();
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

// ==================== ADMIN LIVE MONITOR DASHBOARD ====================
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
  if (state.role !== 'admin' || !state.userId) return;
  const badge = document.getElementById('adminSyncBadge');

  try {
    const res = await fetch(`./api/admin/overview?adminId=${encodeURIComponent(state.userId)}`);
    if (!res.ok) throw new Error('Static mode');
    const data = await res.json();
    state.lastAdminOverview = data;

    const nowTime = new Date(data.serverTime).toLocaleTimeString('th-TH');
    badge.textContent = `🟢 อัปเดตสด LAN เมื่อ ${nowTime}`;
    renderAdminOverview(data);
  } catch (e) {
    // Fallback for Online GitHub Pages static mode
    const localMap = getLocalUsersMap();
    const nowMs = Date.now();
    const users = Object.values(localMap).map(u => {
      const lastMs = new Date(u.lastSeenAt || u.createdAt).getTime();
      return {
        ...u,
        isOnline: nowMs - lastMs <= 60000,
        secondsAgo: Math.max(0, Math.round((nowMs - lastMs) / 1000))
      };
    });
    const liveFeed = [];
    users.forEach(u => (u.recentLogs || []).slice(0, 10).forEach(l => liveFeed.push({ userId: u.userId, userName: u.name, ...l })));
    liveFeed.sort((a, b) => new Date(b.at) - new Date(a.at));
    const fallbackData = {
      serverTime: new Date().toISOString(),
      totalQuestionsInBank: QUESTIONS.length,
      totalStudents: users.length,
      onlineCount: users.filter(u => u.isOnline).length,
      users,
      liveFeed: liveFeed.slice(0, 25)
    };
    state.lastAdminOverview = fallbackData;
    badge.textContent = `🌐 โหมด Online บนเบราว์เซอร์นี้ (${new Date().toLocaleTimeString('th-TH')})`;
    renderAdminOverview(fallbackData);
  }
}

function renderAdminOverview(data) {
  document.getElementById('kpiOnline').textContent = `${data.onlineCount} คน`;
  document.getElementById('kpiTotalUsers').textContent = `${data.totalStudents} คน`;

  let totalAttempts = 0;
  let totalCorrect = 0;
  let totalGuided = 0;
  data.users.forEach(u => {
    totalAttempts += u.attemptsCount || 0;
    totalCorrect += u.correctCount || 0;
    totalGuided += u.guidedCount || 0;
  });

  const avgAcc = totalAttempts > 0 ? Math.round((totalCorrect / totalAttempts) * 100) : 0;
  document.getElementById('kpiAvgAcc').textContent = `${avgAcc}%`;
  document.getElementById('kpiGuidedTotal').textContent = `${totalGuided} ครั้ง`;

  // Render Students List
  const listEl = document.getElementById('adminStudentsList');
  if (data.users.length === 0) {
    listEl.innerHTML = `
      <div style="text-align:center; padding:1.75rem; color:var(--text-secondary);">
        ยังไม่มีนักเรียนในระบบ — สามารถสร้าง ID USER จากช่องด้านบน หรือให้น้องกรอก ID เข้าเรียนจากเครื่องอื่นได้เลย!
      </div>
    `;
    document.getElementById('adminStudentDetailPanel').style.display = 'none';
  } else {
    if (!state.selectedStudentId || !data.users.some(u => u.userId === state.selectedStudentId)) {
      state.selectedStudentId = data.users[0].userId;
    }

    listEl.innerHTML = '';
    data.users.forEach(u => {
      const acc = u.attemptsCount > 0 ? Math.round(((u.correctCount || 0) / u.attemptsCount) * 100) : 0;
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
            <div style="font-weight:800; font-size:0.95rem;">เคลียร์ ${u.solvedIds?.length || 0}/${QUESTIONS.length} ข้อ (${pctDone}%)</div>
            <div style="font-size:0.8rem; color:var(--text-secondary);">
              แม่นยำ ${acc}% • ติดค้าง ${u.mistakeIds?.length || 0} ข้อ • ${u.xp || 0} XP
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
    if (selectedUser) {
      renderAdminStudentDetail(selectedUser);
    }
  }

  // Render Live Activity Feed
  const feedEl = document.getElementById('adminLiveFeed');
  if (!data.liveFeed || data.liveFeed.length === 0) {
    feedEl.innerHTML = `<div style="color:var(--text-secondary); font-size:0.88rem; padding:1rem 0;">รอรับข้อมูลการทำโจทย์สดจากผู้เรียน...</div>`;
  } else {
    feedEl.innerHTML = data.liveFeed
      .map(item => {
        const meta = SUBJECT_META[item.subject] || SUBJECT_META.math;
        const icon = item.status === 'correct' ? '✅ ตอบถูก' : item.status === 'wrong' ? '❌ ตอบผิด' : '🆘 ขอสอนทีละสเต็ป';
        const timeStr = new Date(item.at).toLocaleTimeString('th-TH');
        return `
          <div class="feed-item ${item.status}">
            <div style="display:flex; justify-content:space-between; font-weight:700;">
              <span>${item.userId} (${item.userName})</span>
              <span style="font-size:0.74rem; color:var(--text-secondary);">${timeStr}</span>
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

  document.getElementById('detailStudentTitle').textContent =
    `🔍 เจาะลึกความคืบหน้า: ${user.userId} (${user.name})`;
  document.getElementById('detailStudentMeta').textContent =
    `ทำโจทย์ทั้งหมด ${user.attemptsCount || 0} ครั้ง • ตอบถูก ${user.correctCount || 0} • ตอบผิด ${user.wrongCount || 0} • กดขอให้สอน ${user.guidedCount || 0} ครั้ง`;

  const delBtn = document.getElementById('btnDeleteStudent');
  delBtn.onclick = () => adminDeleteUser(user.userId);

  // Subject Breakdown Bars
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
        <span>${sub.icon} ${sub.name} (ผ่านแล้ว ${solvedInSub}/${subQs.length} ข้อ)</span>
        <span>ความแม่นยำ ${acc}% (ถูก ${st.correct} / ผิด ${st.wrong} / ขอสอน ${st.guided})</span>
      </div>
      <div class="mini-track">
        <div class="mini-fill" style="width:${pctSolved}%; background:${sub.color};"></div>
      </div>
    `;
    barsEl.appendChild(div);
  });

  // Pending Mistakes List
  const misEl = document.getElementById('detailMistakesList');
  const misQs = QUESTIONS.filter(q => (user.mistakeIds || []).includes(q.id));
  if (misQs.length === 0) {
    misEl.innerHTML = `<div style="font-size:0.86rem; color:var(--accent-emerald);">🎉 ไม่มีข้อติดค้างในคลังจุดอ่อน!</div>`;
  } else {
    misEl.innerHTML = misQs
      .map(q => {
        const meta = SUBJECT_META[q.subject];
        return `
          <div style="background:var(--bg-elevated); padding:0.65rem 0.9rem; border-radius:10px; margin-bottom:0.45rem; font-size:0.86rem;">
            <strong>${meta.icon} ${meta.name} (${q.topic}):</strong> ${q.stem.slice(0, 95)}...
          </div>
        `;
      })
      .join('');
  }

  // Recent Logs of this student
  const logsEl = document.getElementById('detailRecentLogs');
  const logs = (user.recentLogs || []).slice(0, 8);
  if (logs.length === 0) {
    logsEl.innerHTML = `<div style="font-size:0.84rem; color:var(--text-secondary);">ยังไม่มีประวัติการส่งคำตอบ</div>`;
  } else {
    logsEl.innerHTML = logs
      .map(l => {
        const meta = SUBJECT_META[l.subject] || SUBJECT_META.math;
        const statusTag = l.status === 'correct' ? '✅ ถูก' : l.status === 'wrong' ? '❌ ผิด' : '🆘 ขอสอน';
        return `
          <div style="display:flex; justify-content:space-between; padding:0.45rem 0; border-bottom:1px solid var(--border-subtle); font-size:0.84rem; gap:0.5rem;">
            <span><strong>${statusTag}</strong> • ${meta.name} — ${l.topic}</span>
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
  if (!newId && !newName) {
    return alert('กรุณากรอกรหัส ID USER หรือชื่อเล่นน้องอย่างน้อย 1 ช่อง');
  }

  const res = await fetch('/api/admin/create-user', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      adminId: state.userId,
      userId: newId,
      name: newName
    })
  });
  const data = await res.json();
  if (!res.ok) {
    return alert(data.error || 'สร้าง ID ไม่สำเร็จ');
  }

  document.getElementById('adminNewUserId').value = '';
  document.getElementById('adminNewUserName').value = '';
  state.selectedStudentId = data.user.userId;
  refreshAdminData();
  alert(`✅ สร้างรหัสผู้เรียน "${data.user.userId}" (${data.user.name}) เรียบร้อย! ให้น้องพิมพ์รหัสนี้เข้าเล่นจากมือถือ/แท็บเล็ตได้เลย`);
}

async function adminDeleteUser(targetId) {
  if (!confirm(`ยืนยันการลบข้อมูลของรหัส ${targetId} ทั้งหมดหรือไม่?`)) return;
  await fetch('/api/admin/delete-user', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ adminId: state.userId, userId: targetId })
  });
  state.selectedStudentId = null;
  refreshAdminData();
}

// ==================== POMODORO FOCUS TIMER ====================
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
        state.xp += 50;
        renderTopStats();
        syncStudentToServer({ activity: '🎉 เพิ่งโฟกัสครบ Pomodoro 25 นาที (+50 XP)' });
        alert('🎉 โฟกัสครบ 25 นาทีแล้ว! รับโบนัส +50 XP พักสายตา 5 นาทีนะน้อง!');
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

// ==================== KEYBOARD SHORTCUTS ====================
document.addEventListener('keydown', e => {
  if (document.getElementById('authModal').classList.contains('open')) return;
  if (state.activeView !== 'quiz') return;
  if (document.getElementById('quizWorkspace').style.display === 'none') return;

  if (['1', '2', '3', '4'].includes(e.key)) {
    submitAnswer(parseInt(e.key, 10) - 1);
  } else if (e.key.toLowerCase() === 'h') {
    toggleHint();
  } else if (e.key.toLowerCase() === 't') {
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
    const res = await fetch('/api/lan');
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
    // Offline fallback
  }

  if (window.location.protocol === 'file:') {
    currentLanUrl = 'กรุณาดับเบิลคลิกไฟล์ start-lan.bat เพื่อเปิดโหมดวงแลน';
    urlEl.textContent = currentLanUrl;
    qrWrap.style.display = 'none';
  } else {
    currentLanUrl = window.location.origin;
    urlEl.textContent = currentLanUrl;
  }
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

// ==================== PAST EXAM & TEACHING DATA BANK EXPLORER (5,000 ITEMS) ====================
async function syncExamBankFromServer() {
  try {
    // โหลดไฟล์ JSON แยกรายวิชาแบบขนาน (ทำงานได้ทั้งบน GitHub Pages Online และบน LAN Server!)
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

    // หากเปิดผ่าน LAN Server ดึงข้อสอบเพิ่มเติมที่ Admin สร้างไว้มาผสานด้วย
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
      // Static GitHub Pages mode
    }

    if (combined.length > 0) {
      QUESTIONS = combined;
      const bankBadge = document.getElementById('navBankCount');
      if (bankBadge) bankBadge.textContent = QUESTIONS.length.toLocaleString();
      renderTopStats();
      if (state.activeView === 'home') renderDashboard();
      if (state.activeView === 'databank') renderDataBankView();
    }
  } catch (e) {
    // Offline file:// fallback uses starter QUESTIONS in questions.js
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
      const hay = [
        q.id,
        q.topic,
        q.stem,
        q.schoolTag,
        q.examYear,
        td.concept,
        td.trap,
        td.shortcut
      ].join(' ').toLowerCase();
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
        หน้า ${state.dbPage} จาก ${totalPages.toLocaleString()} (แสดงหน้าละ ${DB_PAGE_SIZE} ข้อ จากที่พบ ${totalItems.toLocaleString()} ข้อ)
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

  const filtered = getFilteredDataBankQuestions();
  const totalPages = Math.max(1, Math.ceil(filtered.length / DB_PAGE_SIZE));
  if (state.dbPage > totalPages) state.dbPage = totalPages;

  sumEl.textContent = `พบ ${filtered.length.toLocaleString()} ข้อ จากคลังทั้งหมด ${QUESTIONS.length.toLocaleString()} ข้อ (วิชาละ 1,000 ข้อ • มี DATA วิธีการสอนครบ 100%)`;

  if (filtered.length === 0) {
    if (pagTop) pagTop.innerHTML = '';
    if (pagBot) pagBot.innerHTML = '';
    listEl.innerHTML = `
      <div class="empty-state">
        <div class="emoji">🔎</div>
        <h3>ไม่พบข้อสอบที่ตรงกับเงื่อนไขการค้นหา</h3>
        <p style="color:var(--text-secondary); margin-top:0.4rem;">ลองล้างคำค้นหาหรือปรับตัวกรองวิชา/ปี พ.ศ. ใหม่</p>
      </div>
    `;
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
          ${isSolved ? '<span class="result-chip correct" style="padding:0.15rem 0.55rem; font-size:0.74rem;">✓ เคลียร์แล้ว</span>' : ''}
        </div>
        <div style="display:flex; gap:0.45rem;">
          <button class="mini-btn" onclick="startSingleQuestionPractice('${q.id}')">🎯 ฝึกทำข้อนี้</button>
          <button class="mini-btn" onclick="copyQuestionDataJson('${q.id}')" title="คัดลอกโครงสร้าง JSON ของข้อนี้">📋 DATA JSON</button>
        </div>
      </div>

      <div style="font-size:0.84rem; font-weight:700; color:var(--accent-secondary); margin-bottom:0.3rem;">
        หัวข้อ: ${q.topic} • ความยาก ${'★'.repeat(q.difficulty)}${'☆'.repeat(5 - q.difficulty)}
      </div>
      <div style="font-weight:600; font-size:1rem; margin-bottom:0.55rem; white-space:pre-line;">${q.stem}</div>
      ${q.box ? `<div class="q-code-box" style="margin-bottom:0.65rem; padding:0.65rem 0.9rem; font-size:0.88rem;">${q.box}</div>` : ''}
      <div style="margin-bottom:0.65rem; line-height:1.7;">${choicesHtml}</div>

      <details>
        <summary style="cursor:pointer; font-weight:700; font-size:0.88rem; color:#b59dff; user-select:none;">
          📖 เรียกดู DATA วิธีการสอนละเอียด & เฉลยของข้อนี้ (${(td.steps || []).length} ขั้นตอน)
        </summary>
        <div class="teaching-data-drawer">
          <div style="margin-bottom:0.75rem; font-weight:800; color:var(--accent-emerald);">
            ✅ เฉลยที่ถูกต้อง: ${keys[q.answer]}. ${q.choices[q.answer]}
          </div>
          <div class="td-grid">
            <div class="td-cell"><b>💡 คำใบ้ (Hint):</b>\n${td.hint}</div>
            <div class="td-cell" style="border-left:3px solid var(--accent-danger);"><b>🚨 จุดหลอก (Trap):</b>\n${td.trap}</div>
            <div class="td-cell" style="border-left:3px solid var(--accent-secondary);"><b>🧠 หลักการ/สูตร (Concept):</b>\n${td.concept}</div>
          </div>
          <div class="td-cell" style="margin-bottom:0.75rem;">
            <div style="font-weight:800; color:var(--accent-primary); margin-bottom:0.4rem;">🪜 วิธีสอนทีละสเต็ป (Steps DATA):</div>
            ${stepsHtml}
          </div>
          <div class="td-grid" style="margin-bottom:0;">
            <div class="td-cell" style="border-left:3px solid var(--accent-pink);"><b>⚡ ทริคคิดลัดพี่ ม.6 (Shortcut):</b>\n${td.shortcut}</div>
            <div class="td-cell"><b>🔍 วิเคราะห์ช้อยส์หลอก (Why Wrong):</b>\n${td.whyWrong}</div>
          </div>
        </div>
      </details>
    `;
    listEl.appendChild(card);
  });
}

function exportAllExamDataJson() {
  const filtered = getFilteredDataBankQuestions();
  const blob = new Blob(
    [JSON.stringify({ exportedAt: new Date().toISOString(), count: filtered.length, questions: filtered }, null, 2)],
    { type: 'application/json;charset=utf-8' }
  );
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `nextgen-m1-exams-${filtered.length}-items.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function startSingleQuestionPractice(qId) {
  const found = QUESTIONS.filter(q => q.id === qId);
  if (found.length === 0) return;
  launchQuizSession(found, 'practice', `ฝึกเจาะจงข้อสอบรหัส ${qId}`);
}

function startFilteredDataBankQuiz() {
  const filtered = getFilteredDataBankQuestions();
  if (filtered.length === 0) {
    return alert('ไม่มีข้อสอบในตัวกรองปัจจุบัน กรุณาปรับตัวกรองก่อนครับ');
  }
  const picked = shuffleArray(filtered).slice(0, Math.min(20, filtered.length));
  launchQuizSession(picked, 'practice', `ชุดทดสอบจากคลังข้อสอบเก่า (${picked.length} ข้อ)`);
}

function copyQuestionDataJson(qId) {
  const found = QUESTIONS.find(q => q.id === qId);
  if (!found) return;
  const jsonStr = JSON.stringify(found, null, 2);
  if (navigator.clipboard) {
    navigator.clipboard.writeText(jsonStr);
    alert(`คัดลอกโครงสร้าง DATA + วิธีสอนของรหัส ${qId} ลงคลิปบอร์ดเรียบร้อย!`);
  }
}

function toggleAddExamPanel() {
  const el = document.getElementById('addExamPanel');
  if (!el) return;
  el.style.display = el.style.display === 'none' ? 'block' : 'none';
}

async function submitNewExamToBank() {
  if (state.role !== 'admin') {
    alert('กรุณาสลับเข้าสู่ระบบด้วยรหัส ADMIN ก่อนเพิ่มข้อสอบถาวรลงเซิร์ฟเวอร์ครับ');
    openAuthModal();
    switchAuthTab('admin');
    return;
  }

  const stem = document.getElementById('newQStem').value.trim();
  const choices = [
    document.getElementById('newQChoice0').value.trim(),
    document.getElementById('newQChoice1').value.trim(),
    document.getElementById('newQChoice2').value.trim(),
    document.getElementById('newQChoice3').value.trim()
  ];

  if (!stem || choices.some(c => !c)) {
    return alert('กรุณากรอกโจทย์และตัวเลือกทั้ง 4 ข้อให้ครบถ้วน');
  }

  const rawStepsLines = document.getElementById('newQSteps').value
    .split('\n')
    .map(l => l.trim())
    .filter(Boolean);

  const steps = rawStepsLines.length > 0
    ? rawStepsLines.map((line, i) => ({
        title: `ขั้นตอนที่ ${i + 1}`,
        detail: line
      }))
    : [{ title: 'ขั้นตอนที่ 1: วิเคราะห์และหาคำตอบ', detail: document.getElementById('newQConcept').value.trim() || 'คำนวณตามหลักการข้างต้น' }];

  const payload = {
    adminId: state.userId,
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

  const res = await fetch('/api/admin/exams', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const data = await res.json();
  if (!res.ok) {
    return alert(data.error || 'บันทึกไม่สำเร็จ');
  }

  await syncExamBankFromServer();
  toggleAddExamPanel();
  renderDataBankView();
  alert(`✅ บันทึกข้อสอบรหัส ${data.item.id} พร้อม DATA วิธีการสอนลงฐานข้อมูลสำเร็จ! (รวมทั้งหมด ${data.totalQuestions} ข้อ)`);
}

async function importExamJsonFile(event) {
  const file = event.target.files?.[0];
  if (!file) return;
  if (state.role !== 'admin') {
    alert('กรุณาเข้าสู่ระบบด้วยรหัส ADMIN ก่อนนำเข้าไฟล์ JSON');
    event.target.value = '';
    return;
  }

  try {
    const text = await file.text();
    const parsed = JSON.parse(text);
    const questions = Array.isArray(parsed) ? parsed : parsed.questions;
    const res = await fetch('/api/admin/exams/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ adminId: state.userId, questions })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Import failed');
    await syncExamBankFromServer();
    renderDataBankView();
    alert(`✅ นำเข้าสำเร็จ! เพิ่มใหม่ ${data.added} ข้อ / อัปเดต ${data.updated} ข้อ (รวมในคลัง ${data.totalQuestions} ข้อ)`);
  } catch (err) {
    alert('ไฟล์ JSON ไม่ถูกต้อง: ' + err.message);
  }
  event.target.value = '';
}

// ==================== BOOTSTRAP ====================
document.addEventListener('DOMContentLoaded', async () => {
  loadLocalPrefs();
  await syncExamBankFromServer();
  updateAccountChipUI();
  renderDashboard();
  updatePomoUI();

  if (state.userId && state.role) {
    // Auto-resume saved session from server
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: state.userId, name: state.userName })
      });
      if (res.ok) {
        const data = await res.json();
        if (data.role === 'admin') {
          activateAdminSession(data.adminId);
          return;
        } else if (data.user) {
          applyStudentProfile(data.user);
          renderDashboard();
          return;
        }
      }
    } catch (e) {
      // keep local session
    }
  } else {
    openAuthModal(true);
  }
});
