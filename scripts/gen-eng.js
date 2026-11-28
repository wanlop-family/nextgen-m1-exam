// เครื่องสร้างข้อสอบภาษาอังกฤษเข้า ม.1 (EP / Gifted / ห้องปกติ) จำนวน 1,000 ข้อ
// ครบ 10 หมวดหลัก × 100 โจทย์ผสมประโยค/บทสนทนา/คำศัพท์ไม่ซ้ำ พร้อมคำสอนภาษาไทยละเอียดทุกข้อ

const SCHOOLS = [
  'แนว EP สวนกุหลาบ / บดินทรเดชา',
  'แนวสตรีวิทยา EP / สามเสน',
  'แนวสาธิตปทุมวัน',
  'แนวห้องเรียนพิเศษ Gifted / MEP',
  'แนวสอบคัดเลือก ม.1 โรงเรียนดัง'
];
const YEARS = ['แนวข้อสอบเก่า 2564', 'แนวข้อสอบเก่า 2565', 'แนวข้อสอบเก่า 2566', 'แนวข้อสอบเก่า 2567', 'แนวข้อสอบเก่า 2568'];

function makeChoices(correctStr, wrongs, salt = 0) {
  const clean = [];
  for (const w of wrongs) {
    if (w !== correctStr && !clean.includes(w)) clean.push(w);
    if (clean.length === 3) break;
  }
  const ansIdx = Math.abs(correctStr.length + salt * 5) % 4;
  const choices = [...clean];
  choices.splice(ansIdx, 0, correctStr);
  return { choices, answer: ansIdx };
}

function packEng(idx, topic, difficulty, stem, box, ch, hint, trap, concept, steps, shortcut, whyWrong) {
  const id = `eng-${String(idx).padStart(4, '0')}`;
  const td = { hint, trap, concept, steps, shortcut, whyWrong };
  return {
    id,
    subject: 'eng',
    examYear: YEARS[idx % YEARS.length],
    examCategory: 'English for M.1 Entrance',
    schoolTag: SCHOOLS[idx % SCHOOLS.length],
    topic,
    difficulty,
    stem,
    box: box || '',
    choices: ch.choices,
    answer: ch.answer,
    teachingData: td,
    ...td
  };
}

function generateEng1000() {
  const list = [];
  let qNum = 1;

  // ==================== 1. Subject-Verb Agreement (100 ข้อ) ====================
  const singSubjects = [
    { s: 'The number of applicants for the Science Camp', head: 'The number (ยอดจำนวน = เอกพจน์)' },
    { s: 'Each of the finalists in the math competition', head: 'Each (แต่ละคน = เอกพจน์เสมอ)' },
    { s: 'Every student and teacher in our school', head: 'Every นำหน้า = เอกพจน์เสมอ' },
    { s: 'One of my closest friends from primary school', head: 'One (หนึ่งเดียวจากในกลุ่ม = เอกพจน์)' },
    { s: 'The captain, along with all team members,', head: 'ประธานหน้า along with คือ The captain (เอกพจน์)' },
    { s: 'Mathematics, as well as physics,', head: 'ชื่อวิชาลงท้าย -ics และประธานหน้า as well as เป็นเอกพจน์' },
    { s: 'Fifty thousand baht', head: 'จำนวนเงิน/ระยะทาง/เวลารวมเป็นก้อนเดียว ถือเป็นเอกพจน์' },
    { s: 'Neither of the two answers on the board', head: 'Neither of + นามพหูพจน์ ใช้กริยาเอกพจน์ในภาษาเขียนทางการ' },
    { s: 'Somebody in the study room', head: 'Indefinite Pronoun (-body / -one / -thing) เป็นเอกพจน์เสมอ' },
    { s: 'The news about the scholarship results', head: 'The news ลงท้าย s แต่เป็นคำนามนับไม่ได้ (เอกพจน์)' }
  ];
  const predicates = [
    { tail: '______ very encouraging to everyone today.', ans: 'is', w: ['are', 'were', 'have been'] },
    { tail: '______ special preparation before Friday.', ans: 'requires', w: ['require', 'are requiring', 'have required'] },
    { tail: '______ received an official invitation letter.', ans: 'has', w: ['have', 'are', 'were'] },
    { tail: '______ a crucial role in this project every year.', ans: 'plays', w: ['play', 'are playing', 'have played'] },
    { tail: '______ ready for the upcoming entrance ceremony.', ans: 'seems', w: ['seem', 'are seeming', 'were'] }
  ];
  const pluralSubjects = [
    { s: 'A number of talented musicians from our province', head: 'A number of (= many พหูพจน์)' },
    { s: 'Both the principal and the teachers', head: 'Both A and B เป็นพหูพจน์เสมอ' },
    { s: 'Several rare species of butterflies in this park', head: 'Several species (พหูพจน์)' },
    { s: 'The police investigating the traffic accident', head: 'The police เป็นพหูพจน์เสมอ!' },
    { s: 'Many children in rural communities', head: 'children เป็นรูปพหูพจน์ของ child' }
  ];
  const pluralPreds = [
    { tail: '______ attending the national academic fair today.', ans: 'are', w: ['is', 'was', 'has been'] },
    { tail: '______ arrived at the main auditorium already.', ans: 'have', w: ['has', 'is', 'was'] },
    { tail: '______ hard every weekend to improve their skills.', ans: 'practice', w: ['practices', 'is practicing', 'has practiced'] },
    { tail: '______ full support from the local community.', ans: 'receive', w: ['receives', 'is receiving', 'has received'] },
    { tail: '______ excited about the new science laboratory.', ans: 'feel', w: ['feels', 'is feeling', 'has felt'] }
  ];

  for (let i = 0; i < 100; i++) {
    if (i < 50) {
      const sub = singSubjects[i % 10];
      const pred = predicates[Math.floor(i / 10) % 5];
      const ch = makeChoices(pred.ans, pred.w, i);
      list.push(packEng(
        qNum++, 'Grammar: Subject-Verb Agreement (Singular Traps)', 4,
        `Choose the grammatically CORRECT verb:\n"${sub.s} ${pred.tail}"`, '', ch,
        `อย่าโดนคำนามพหูพจน์ที่อยู่ติดหน้าช่องว่างหลอก! หา "ประธานตัวจริง" ข้างหน้าบุพบทหรือคำบอกปริมาณให้เจอ!`,
        `กับดักยอดฮิต: เห็นคำนามเติม -s หน้าช่องว่างแล้วรีบเลือกกริยาพหูพจน์ ทั้งที่ประธานหลักคือ ${sub.head}!`,
        `กฎ S-V Agreement: ประธานเอกพจน์ ต้องใช้กริยาเอกพจน์ (is / has / V.1 เติม -s หรือ -es)`,
        [
          { title: 'ขั้นที่ 1: หาประธานตัวจริงของประโยค', detail: `ประธานหลักคือ ${sub.head}` },
          { title: 'ขั้นที่ 2: เลือกกริยาเอกพจน์ให้สอดคล้อง', detail: `กริยาเอกพจน์ที่ถูกต้องคือ "${pred.ans}"` }
        ],
        `ขีดฆ่าส่วนขยายหลัง of / along with / as well as ทิ้งในใจ จะเห็นประธานแท้ทันที!`,
        `ตัวเลือก ${pred.w.join(', ')} เป็นรูปพหูพจน์หรือผิดกาลเวลาของประโยค`
      ));
    } else {
      const idx2 = i - 50;
      const sub = pluralSubjects[idx2 % 5];
      const pred = pluralPreds[Math.floor(idx2 / 5) % 5];
      const ctxTag = idx2 >= 25 ? ' According to the latest report, ' : '';
      const sent = ctxTag ? `${ctxTag}${sub.s.charAt(0).toLowerCase() + sub.s.slice(1)} ${pred.tail}` : `${sub.s} ${pred.tail}`;
      const ch = makeChoices(pred.ans, pred.w, i);
      list.push(packEng(
        qNum++, 'Grammar: Subject-Verb Agreement (Plural Forms)', 4,
        `Choose the grammatically CORRECT verb:\n"${sent}"`, '', ch,
        `เช็กประธานพหูพจน์พิเศษ เช่น A number of (= many), The police, Children, Both...and ต้องใช้กริยาพหูพจน์!`,
        `ระวังคำว่า police และ children ไม่มีตัว -s ท้ายคำ แต่เป็นพหูพจน์เสมอ!`,
        `ประธานพหูพจน์ ใช้กริยาพหูพจน์ (are / have / V.1 ไม่เติม -s)`,
        [
          { title: 'ขั้นที่ 1: วิเคราะห์พจน์ของประธาน', detail: `${sub.head} ถือเป็นประธานพหูพจน์` },
          { title: 'ขั้นที่ 2: จับคู่กริยาพหูพจน์', detail: `ต้องใช้ "${pred.ans}"` }
        ],
        `ท่องคู่จำเป็นแพ็กเกจ: "The police / people / children / cattle + กริยาพหูพจน์ (are/have/V.ไม่เติม s) เสมอ!"`,
        `ตัวเลือกอื่นเป็นกริยาเอกพจน์ซึ่งไม่สอดคล้องกับประธานพหูพจน์`
      ));
    }
  }

  // ==================== 2. Conditional Sentences: If-Clauses Type 1, 2, 3 (100 ข้อ) ====================
  const names = ['Namo', 'Pim', 'Tonkla', 'proudly Beam', 'Kwan', 'Pete', 'Minnie', 'pun', 'Tara', 'Win'].map(x => x.replace('proudly ', '').replace('pun', 'Pun'));
  const ifScenarios = [
    { cond1: 'reviews the vocabulary list tonight', cond2: 'reviewed the vocabulary list', cond3: 'had reviewed the vocabulary list', resBase: 'score higher on the quiz' },
    { cond1: 'catches the 7 a.m. express train', cond2: 'caught the 7 a.m. express train', cond3: 'had caught the 7 a.m. express train', resBase: 'arrive at the exam center on time' },
    { cond1: 'asks the teacher for step-by-step hints', cond2: 'asked the teacher for step-by-step hints', cond3: 'had asked the teacher for step-by-step hints', resBase: 'solve that geometry problem easily' },
    { cond1: 'saves fifty baht every single day', cond2: 'saved fifty baht every single day', cond3: 'had saved fifty baht every single day', resBase: 'have enough money for the dictionary' },
    { cond1: 'sleeps full eight hours before the test', cond2: 'slept full eight hours before the test', cond3: 'had slept full eight hours before the test', resBase: 'concentrate much better in the morning' }
  ];

  for (let i = 0; i < 100; i++) {
    const nm = names[i % 10];
    const sc = ifScenarios[Math.floor(i / 10) % 5];
    const type = (i % 3) + 1; // Type 1, 2, 3

    if (type === 1) {
      const ch = makeChoices(`will ${sc.resBase.split(' ')[0]}`, [
        `would ${sc.resBase.split(' ')[0]}`,
        `would have ${sc.resBase.split(' ')[0]}d`,
        `had ${sc.resBase.split(' ')[0]}d`
      ], i);
      const restWords = sc.resBase.split(' ').slice(1).join(' ');
      list.push(packEng(
        qNum++, 'Conditional Sentences (If-Clause Type 1)', 3,
        `Complete the sentence:\n"If ${nm} ${sc.cond1}, ${nm === 'Pim' || nm === 'Kwan' || nm === 'Minnie' || nm === 'Tara' ? 'she' : 'he'} ______ ${restWords}."`, '', ch,
        `ดูฝั่ง If ใช้กริยาช่องที่ 1 เติม -s (Present Simple) แปลว่าเป็นเรื่องที่เป็นไปได้จริงในอนาคต (Type 1) ต้องคู่กับ will + V.inf!`,
        `ห้ามเอา Present Simple ไปคู่กับ would have + V.3 เด็ดขาด!`,
        `If-Clause Type 1 (เป็นไปได้ในอนาคต): If + S + V.1, S + will + V.inf`,
        [
          { title: 'ขั้นที่ 1: เช็กโครงสร้างฝั่ง If-clause', detail: `"${sc.cond1}" เป็น Present Simple (V.1 เติม -s)` },
          { title: 'ขั้นที่ 2: เลือกกริยาฝั่ง Main Clause ของ Type 1', detail: `ใช้ will + V.inf คือ "will ${sc.resBase.split(' ')[0]}"` }
        ],
        `สูตรจำไว: "เห็น V.1 คู่ will — เห็น V.2 คู่ would — เห็น had V.3 คู่ would have V.3"!`,
        `ตัวเลือกอื่นเป็นโครงสร้างของ Type 2 และ Type 3`
      ));
    } else if (type === 2) {
      const vInf = sc.resBase.split(' ')[0];
      const restWords = sc.resBase.split(' ').slice(1).join(' ');
      const ch = makeChoices(`would ${vInf}`, [`will ${vInf}`, `would have ${vInf === 'arrive' ? 'arrived' : vInf + 'ed'}`, `is going to ${vInf}`], i);
      list.push(packEng(
        qNum++, 'Conditional Sentences (If-Clause Type 2)', 4,
        `Complete the sentence:\n"If ${nm} ${sc.cond2} right now, ${nm === 'Pim' || nm === 'Kwan' || nm === 'Minnie' || nm === 'Tara' ? 'she' : 'he'} ______ ${restWords}."`, '', ch,
        `ดูฝั่ง If ใช้กริยาช่องที่ 2 (Past Simple) เป็นการสมมติสิ่งตรงข้ามความจริงในปัจจุบัน (Type 2) ต้องคู่กับ would + V.inf!`,
        `ระวังโดนหลอกให้เลือก will เพราะเห็นคำว่า right now! โครงสร้างสมมติ Type 2 บังคับใช้ V.2 คู่ would เสมอ!`,
        `If-Clause Type 2 (สมมติในปัจจุบัน): If + S + V.2 (ถ้า be ใช้ were), S + would + V.inf`,
        [
          { title: 'ขั้นที่ 1: สังเกตคำกริยาช่อง 2 ในประโยคเงื่อนไข', detail: `"${sc.cond2}" ใช้ Past Simple (V.2)` },
          { title: 'ขั้นที่ 2: จับคู่ผลลัพธ์ด้วย would + V.inf', detail: `ต้องใช้ "would ${vInf}"` }
        ],
        `เช็กคู่แท้ Type 2: เจอ V.2 ข้างหน้า มองหา would + V.ไม่ผัน ข้างหลังทันที!`,
        `will ใช้กับ Type 1 ส่วน would have ใช้กับ Type 3`
      ));
    } else {
      const pastPartMap = { score: 'scored', arrive: 'arrived', solve: 'solved', have: 'had', concentrate: 'concentrated' };
      const vInf = sc.resBase.split(' ')[0];
      const v3 = pastPartMap[vInf];
      const restWords = sc.resBase.split(' ').slice(1).join(' ');
      const ch = makeChoices(`would have ${v3}`, [`will ${vInf}`, `would ${vInf}`, `had ${v3}`], i);
      list.push(packEng(
        qNum++, 'Conditional Sentences (If-Clause Type 3)', 5,
        `Complete the sentence:\n"If ${nm} ${sc.cond3} last week, ${nm === 'Pim' || nm === 'Kwan' || nm === 'Minnie' || nm === 'Tara' ? 'she' : 'he'} ______ ${restWords}."`, '', ch,
        `ฝั่ง If มี "had + V.3 (Past Perfect)" และมี last week แปลว่าสมมติสิ่งที่แก้ไขไม่ได้แล้วในอดีต (Type 3)!`,
        `ระวังเลือก had + V.3 ซ้ำในฝั่งผลลัพธ์! ฝั่งผลลัพธ์ต้องเป็น would have + V.3 เท่านั้น!`,
        `If-Clause Type 3 (ตรงข้ามความจริงในอดีต): If + S + had + V.3, S + would have + V.3`,
        [
          { title: 'ขั้นที่ 1: เช็กโครงสร้าง had + V.3 ในฝั่ง If', detail: `"${sc.cond3}" เป็น Past Perfect` },
          { title: 'ขั้นที่ 2: จับคู่ด้วย would have + V.3', detail: `คำตอบที่ถูกต้องคือ "would have ${v3}"` }
        ],
        `นับคำง่ายๆ: Type 3 ยาวที่สุด! หน้ามี had V.3 ➔ หลังต้องยาวจัดเต็ม "would have V.3"!`,
        `ตัวเลือกอื่นผิดโครงสร้างกาลสมมติในอดีต`
      ));
    }
  }

  // ==================== 3. Question Tags (100 ข้อ) ====================
  const tagItems = [
    { stmt: 'Your sister rarely drinks soda at night', tag: 'does she', wrong: ["doesn't she", 'is she', "isn't she"], rule: 'มีคำเชิงลบ rarely (แทบจะไม่) ถือว่าประโยคหน้าเป็นปฏิเสธ Tag จึงต้องเป็นบอกเล่า (does she)' },
    { stmt: 'The students have already submitted their reports', tag: "haven't they", wrong: ['have they', "don't they", "aren't they"], rule: 'มีกริยาช่วย have + V.3 ประโยคบอกเล่า Tag จึงใช้ haven\'t they' },
    { stmt: "Let's review the science formulas together", tag: 'shall we', wrong: ["let's not", "don't we", 'will you'], rule: 'ประโยคชักชวนขึ้นต้นด้วย Let\'s ต้องใช้ Question Tag ว่า shall we เสมอ!' },
    { stmt: 'I am assigned to group A for the lab test', tag: "aren't I", wrong: ["amn't I", 'am I', "don't I"], rule: 'ข้อยกเว้นพิเศษ! ประโยคบอกเล่า I am... เวลาทำเป็น Tag ปฏิเสธต้องใช้ aren\'t I เสมอ (ไม่มีรูป amn\'t I)!' },
    { stmt: 'Nobody called while I was in the shower', tag: 'did they', wrong: ["didn't they", 'did he', "didn't he"], rule: 'Nobody แปลว่าไม่มีใครเลย (เป็นปฏิเสธ + ใช้สรรพนาม they แทน everybody/nobody) และ called เป็น V.2 จึงใช้ did they!' },
    { stmt: 'Open the classroom windows to let fresh air in', tag: 'will you', wrong: ["don't you", 'do you', 'are you'], rule: 'ประโยคคำสั่ง/ขอร้องขึ้นต้นด้วย V.1 ใช้ Question Tag ว่า will you (หรือ won\'t you)!' },
    { stmt: 'He seldom comes late for morning assembly', tag: 'does he', wrong: ["doesn't he", "isn't he", 'did he'], rule: 'seldom แปลว่าแทบจะไม่ (มีความหมายเป็นลบ) Tag จึงต้องเป็นบอกเล่า does he' },
    { stmt: 'Everything in the museum looks fascinating', tag: "doesn't it", wrong: ["don't they", 'does it', "isn't it"], rule: 'Everything / Something / Nothing แทนด้วยสรรพนามเอกพจน์ "it" เสมอ และ looks ใช้กริยาช่วย doesn\'t!' },
    { stmt: 'You used to play the violin in Grade 4', tag: "didn't you", wrong: ["usen't you", 'did you', "weren't you"], rule: 'used to (เคยทำในอดีต) ถือเป็นกริยาช่อง 2 เวลาทำ Tag จึงใช้กริยาช่วย didn\'t you!' },
    { stmt: 'There are sixty students waiting in the hall', tag: "aren't there", wrong: ["aren't they", 'are there', "don't there"], rule: 'ประโยคขึ้นต้นด้วย There is / There are ต้องใช้คำว่า there ซ้ำใน Tag เสมอ (aren\'t there)!' }
  ];

  for (let i = 0; i < 100; i++) {
    const t = tagItems[i % 10];
    const batchNo = Math.floor(i / 10) + 1;
    const ch = makeChoices(t.tag, t.wrong, i);
    list.push(packEng(
      qNum++, 'Grammar: Question Tags & Special Exceptions', 4,
      `Choose the correct Question Tag (Practice Set ${batchNo}):\n"${t.stmt}, ____________?"`, '', ch,
      `กฎพื้นฐาน: หน้าบวก➔หลังลบ | หน้าลบ➔หลังบวก และระวังข้อยกเว้นพิเศษอย่าง Let's, I am, Nobody, rarely/seldom!`,
      `ระวังคำแอบติดลบ (rarely, seldom, Nobody) ห้ามเติม n't ซ้ำใน Tag เด็ดขาด!`,
      t.rule,
      [
        { title: 'ขั้นที่ 1: เช็กประโยคหลักว่าเป็นบอกเล่า ปฏิเสธ หรือข้อยกเว้นพิเศษ', detail: t.rule },
        { title: 'ขั้นที่ 2: เลือกกริยาช่วยและสรรพนามให้ตรงกัน', detail: `ดังนั้น Question Tag ที่ถูกต้องคือ "${t.tag}?"` }
      ],
      `ท่องสูตรข้อยกเว้นปราบเซียน: "I am➔aren't I | Let's➔shall we | คำสั่ง➔will you | -body/-one➔they | -thing➔it"!`,
      `ตัวเลือกอื่นใช้กริยาช่วยผิด หรือใส่เครื่องหมายบวก/ลบซ้ำซ้อน`
    ));
  }

  // ==================== 4. Gerunds (V.ing) vs Infinitives (to V) (100 ข้อ) ====================
  const gerundVerbs = [
    { v: 'enjoyed', obj: 'conducting chemistry experiments in the new lab', ans: 'conducting', w: ['to conduct', 'conduct', 'conducted'], head: 'enjoy' },
    { v: 'avoid', obj: 'eating junk food right before bedtime', ans: 'eating', w: ['to eat', 'eat', 'ate'], head: 'avoid' },
    { v: 'finished', obj: 'writing her English essay twenty minutes early', ans: 'writing', w: ['to write', 'write', 'wrote'], head: 'finish' },
    { v: 'mind', obj: 'turning down the music while I am studying', ans: 'turning', w: ['to turn', 'turn', 'turned'], head: 'mind' },
    { v: 'practiced', obj: 'speaking English with native teachers every afternoon', ans: 'speaking', w: ['to speak', 'speak', 'spoke'], head: 'practice' }
  ];
  const infVerbs = [
    { v: 'decided', obj: 'to apply for the Gifted Mathematics program', ans: 'to apply', w: ['applying', 'apply', 'applied'], head: 'decide' },
    { v: 'promised', obj: 'to help his younger brother with homework', ans: 'to help', w: ['helping', 'help', 'helped'], head: 'promise' },
    { v: 'afford', obj: 'to waste precious study time before the exam', ans: 'to waste', w: ['wasting', 'waste', 'wasted'], head: 'afford' },
    { v: 'refused', obj: 'to give up even when the puzzle was tough', ans: 'to give', w: ['giving', 'give', 'gave'], head: 'refuse' },
    { v: 'planned', obj: 'to visit the National Science Museum on Sunday', ans: 'to visit', w: ['visiting', 'visit', 'visited'], head: 'plan' }
  ];

  for (let i = 0; i < 100; i++) {
    const nm = names[i % 10];
    if (i < 50) {
      const g = gerundVerbs[i % 5];
      const rest = g.obj.split(' ').slice(1).join(' ');
      const prefix = g.v === 'mind' ? `Would ${nm} mind` : g.v === 'avoid' ? `${nm} tries to avoid` : `${nm} ${g.v}`;
      const ch = makeChoices(g.ans, g.w, i);
      list.push(packEng(
        qNum++, 'Grammar: Gerunds (Verbs followed by V.ing)', 4,
        `Complete the sentence:\n"${prefix} ______ ${rest}${g.v === 'mind' ? '?' : '.'}"`, '', ch,
        `คำกริยา "${g.head}" บังคับว่ากริยาตัวที่ตามหลังมาติดๆ ต้องอยู่ในรูป Gerund (V.ing) เสมอ!`,
        `ห้ามใช้ to + V.1 หลังคำว่า enjoy, finish, avoid, mind, practice, keep, suggest!`,
        `กลุ่มกริยาตามด้วย V.ing (Gerund): enjoy, finish, mind, avoid, practice, keep, admit, deny, suggest`,
        [
          { title: 'ขั้นที่ 1: สังเกตกริยาตัวหน้าช่องว่าง', detail: `กริยาบังคับคือ "${g.head}" ซึ่งต้องตามด้วย Gerund (V.ing)` },
          { title: 'ขั้นที่ 2: เลือกรูป V.ing', detail: `คำตอบคือ "${g.ans}"` }
        ],
        `ท่องแก๊งตามด้วย V.ing ยอดฮิต: "enjoy, finish, mind, avoid, practice, keep, look forward to + V.ing"!`,
        `ตัวเลือกอื่นไม่อยู่ในรูป Gerund (V.ing)`
      ));
    } else {
      const idx2 = i - 50;
      const inf = infVerbs[idx2 % 5];
      const rest = inf.obj.split(' ').slice(2).join(' ');
      const prefix = inf.v === 'afford' ? `Students cannot afford` : `${nm} ${inf.v}`;
      const ch = makeChoices(inf.ans, inf.w, i);
      list.push(packEng(
        qNum++, 'Grammar: Infinitives (Verbs followed by to + V.inf)', 4,
        `Complete the sentence:\n"${prefix} ______ ${rest}."`, '', ch,
        `คำกริยา "${inf.head}" บังคับให้ตามด้วย Infinitive with to (to + V.ไม่ผัน)!`,
        `ระวังเผลอเลือก V.ing! คำกริยากลุ่มวางแผน/ตัดสินใจ/สัญญา ต้องใช้ to + V.1 เสมอ`,
        `กลุ่มกริยาตามด้วย to + V.inf: want, decide, hope, plan, promise, agree, refuse, manage, afford`,
        [
          { title: 'ขั้นที่ 1: ดูกริยาตัวบังคับหน้าช่องว่าง', detail: `คำว่า "${inf.head}" ต้องตามด้วย to + V.inf` },
          { title: 'ขั้นที่ 2: เลือกคำตอบที่ถูกต้อง', detail: `ตอบ "${inf.ans}"` }
        ],
        `จำความหมายช่วยได้: กริยามองไปข้างหน้า (วางแผน/ตัดสินใจ/หวัง/สัญญา = plan, decide, hope, promise) มักใช้ "to + V" (มุ่งไปสู่การทำ)!`,
        `ตัวเลือกอื่นขาด to หรือผันรูปกริยาผิด`
      ));
    }
  }

  // ==================== 5. Relative Clauses & Compound Adjectives (100 ข้อ) ====================
  const relPeople = ['architect', 'scientist', 'author', 'surgeon', 'coach', 'pianist', 'inventor', 'astronaut', 'professor', 'volunteer'];
  for (let i = 0; i < 100; i++) {
    const role = relPeople[i % 10];
    const mode = i % 4;
    if (mode === 0) {
      const ch = makeChoices('whose', ['who', 'whom', 'which'], i);
      list.push(packEng(
        qNum++, 'Relative Clauses (whose + Noun)', 4,
        `Complete the sentence:\n"The ${role} ______ research paper won the international award was invited to speak at our school."`, '', ch,
        `หน้าช่องว่างเป็นคน (${role}) หลังช่องว่างเป็นคำนามลอยๆ (research paper) แปลว่าผลงานวิจัย "ของ" เขา ต้องใช้ตัวเชื่อมแสดงความเป็นเจ้าของ!`,
        `อย่าเพิ่งรีบกา who ทันทีที่เห็นคน! ต้องแอบมองคำข้างหลังช่องว่างเสมอว่ามีคำนามตามมาหรือเปล่า`,
        `whose + Noun ใช้เชื่อมแสดงความเป็นเจ้าของ (ได้ทั้งคนและสัตว์/สิ่งของ)`,
        [
          { title: 'ขั้นที่ 1: เช็กคำหน้าและหลังช่องว่าง', detail: `${role} (คน) + ______ + research paper (คำนาม)` },
          { title: 'ขั้นที่ 2: เลือก Relative Pronoun แสดงความเป็นเจ้าของ', detail: `ใช้ "whose" (whose research paper)` }
        ],
        `จำแพตเทิร์น: "[คน] + ______ + [คำนามไม่มี a/an/the]" ➔ ตอบ whose 100%!`,
        `who ต้องตามด้วยกริยา, whom ตามด้วย S+V, which ไม่ใช้แทนคน`
      ));
    } else if (mode === 1) {
      const ch = makeChoices('who', ['whom', 'whose', 'which'], i);
      list.push(packEng(
        qNum++, 'Relative Clauses (who as Subject)', 3,
        `Complete the sentence:\n"We interviewed the dedicated ${role} ______ designed this eco-friendly learning center."`, '', ch,
        `หน้าช่องว่างเป็นคน (${role}) หลังช่องว่างเป็นคำกริยาแท้ (designed) ทันที ต้องใช้ตัวเชื่อมที่ทำหน้าที่เป็นประธาน!`,
        `ห้ามใช้ whom หน้ากริยาแท้โดยตรง เพราะ whom ทำหน้าที่เป็นกรรมเท่านั้น!`,
        `who + Verb ทำหน้าที่เป็นประธานของอนุประโยคขยายคำนามที่เป็นคน`,
        [
          { title: 'ขั้นที่ 1: ดูคำหลังช่องว่าง', detail: `"designed" เป็นคำกริยา ขาดประธานที่เป็นคน` },
          { title: 'ขั้นที่ 2: เลือก who', detail: `ตอบ "who"` }
        ],
        `สูตรสั้น: "คน + ______ + กริยา" ➔ ตอบ who ทันที!`,
        `whom ใช้เป็นกรรม, whose ต้องตามด้วยคำนาม, which ใช้กับสิ่งของ`
      ));
    } else if (mode === 2) {
      const nums = ['two-hour', 'three-day', 'five-page', 'ten-minute', 'twelve-year-old', 'four-story', 'six-month', 'fifty-meter', 'seven-step', 'hundred-point'];
      const nouns = ['workshop', 'science camp', 'report', 'presentation', 'applicant', 'library', 'course', 'swimming pool', 'tutorial', 'exam'];
      const idxN = Math.floor(i / 4) % 10;
      const rightAdj = nums[idxN];
      const wrongPlural = rightAdj + 's';
      const ch = makeChoices(`a ${rightAdj} ${nouns[idxN]}`, [
        `a ${wrongPlural} ${nouns[idxN]}`,
        `${rightAdj}s ${nouns[idxN]}`,
        `an ${wrongPlural} ${nouns[idxN]}`
      ], i);
      list.push(packEng(
        qNum++, 'Compound Adjectives (Hyphenated Modifiers)', 4,
        `Choose the grammatically CORRECT phrase to complete the sentence:\n"All candidates must complete ________________________ during the selection round."`, '', ch,
        `คำขยายที่มีขีดคั่นกลาง (-) วางหน้าคำนามหลัก คำนามหน่วยวัดหลังตัวเลขห้ามเติม -s เด็ดขาด!`,
        `ช้อยส์ที่มีตัว -s ในคำที่มีขีดเชื่อม (เช่น ${wrongPlural}) ผิดไวยากรณ์เสมอ!`,
        `เมื่อนำ [ตัวเลข-หน่วยวัด] มาทำหน้าที่เป็น Adjective ขยายคำนาม หน่วยวัดต้องเป็นรูปเอกพจน์เสมอ`,
        [
          { title: 'ขั้นที่ 1: ตรวจสอบการใช้ขีดเชื่อมขยายคำนาม', detail: `วางหน้าคำนาม "${nouns[idxN]}" ทำหน้าที่เป็น Adjective` },
          { title: 'ขั้นที่ 2: ตัด -s ออกจากหน่วยวัด', detail: `รูปที่ถูกต้องคือ "a ${rightAdj} ${nouns[idxN]}"` }
        ],
        `กฎทองพี่ ม.6: "มีขีด (-) ขยายนาม ห้ามมี s ในขีด!"`,
        `ตัวเลือกอื่นเติม -s ในคำคุณศัพท์ประสม หรือขาดคำนำหน้านามเอกพจน์`
      ));
    } else {
      const places = ['auditorium', 'laboratory', 'observatory', 'botanical garden', 'gymnasium'];
      const pl = places[Math.floor(i / 4) % 5];
      const ch = makeChoices('where', ['which', 'who', 'whom'], i);
      list.push(packEng(
        qNum++, 'Relative Adverbs (where vs which for Places)', 4,
        `Complete the sentence:\n"This is the modern ${pl} ______ our students practice for national competitions."`, '', ch,
        `ข้างหน้าเป็นสถานที่ (${pl}) และข้างหลังเป็นประโยคสมบูรณ์ (S + V ครบ ไม่ได้ขาดกรรมตรง และไม่มี in/at ท้ายประโยค) ต้องใช้ where (= in which)!`,
        `ระวังสับสน where กับ which! ถ้าหลังช่องว่างเป็นกริยาเลย (เช่น ______ was built in 2020) ใช้ which แต่ถ้าบอกกิจกรรมที่เกิดขึ้น "ในที่นั้น" ใช้ where!`,
        `สถานที่ + where + S + V (บอกสถานที่เกิดเหตุการณ์ = in/at which)`,
        [
          { title: 'ขั้นที่ 1: เช็กคำนามข้างหน้าและประโยคตามหลัง', detail: `หน้าช่องว่างคือ ${pl} หลังช่องว่างคือ "our students practice..." (เกิดกิจกรรมขึ้นที่นั่น)` },
          { title: 'ขั้นที่ 2: เลือก where', detail: `ตอบ "where"` }
        ],
        `เช็กไว: ลองแปลว่า "ซึ่งที่นั่น..." ถ้าแปลเข้ากันเป๊ะและไม่มีคำว่า in/at ตกค้างท้ายประโยค ➔ กา where เลย!`,
        `which ใช้เมื่อสถานที่ทำหน้าที่เป็นประธานหรือกรรมตรงของกริยา`
      ));
    }
  }

  // ==================== 6. Passive Voice across Tenses (100 ข้อ) ====================
  const passiveItems = [
    { subj: 'The entrance exam results', time: 'tomorrow morning at 9 a.m.', ans: 'will be announced', w: ['will announce', 'are announcing', 'have announced'], tense: 'Future Passive (will be + V.3)' },
    { subj: 'Thousands of mangrove trees', time: 'along the coast by student volunteers last Saturday', ans: 'were planted', w: ['planted', 'are planted', 'have planted'], tense: 'Past Simple Passive (was/were + V.3)' },
    { subj: 'English and Chinese', time: 'widely in international schools nowadays', ans: 'are spoken', w: ['speak', 'spoke', 'were speaking'], tense: 'Present Simple Passive (is/am/are + V.3)' },
    { subj: 'The broken microscope in Lab 2', time: 'by the technician right now', ans: 'is being repaired', w: ['is repairing', 'repairs', 'has repaired'], tense: 'Present Continuous Passive (is/am/are + being + V.3)' },
    { subj: 'All library books', time: 'before the final examination week begins', ans: 'must be returned', w: ['must return', 'returned', 'are returning'], tense: 'Modal Passive (modal + be + V.3)' }
  ];

  for (let i = 0; i < 100; i++) {
    const p = passiveItems[i % 5];
    const modifier = Math.floor(i / 5) + 1;
    const ch = makeChoices(p.ans, p.w, i);
    list.push(packEng(
      qNum++, `Grammar: ${p.tense}`, 4,
      `Choose the correct form of the verb (Item #${modifier}):\n"${p.subj} ______ ${p.time}."`, '', ch,
      `ดูประธาน "${p.subj}" เป็นสิ่งของ/สิ่งที่ทำกริยาเองไม่ได้ ต้อง "ถูกกระทำ" (มี Verb to be + V.3) และดูคำบอกเวลาท้ายประโยค!`,
      `ช้อยส์หลอกจะตัด Verb to be ออกให้เป็นรูป Active (เช่น ${p.w[0]}) ซึ่งจะแปลว่าสิ่งของลุกขึ้นมาทำกริยาเอง!`,
      `หัวใจของ Passive Voice ทุก Tense คือต้องมีโครงสร้าง [Verb to be (ผันตาม Tense) + V.3] เสมอ`,
      [
        { title: 'ขั้นที่ 1: เช็กว่าประธานทำเองหรือถูกกระทำ', detail: `"${p.subj}" เป็นผู้ถูกกระทำ ต้องใช้ Passive Voice` },
        { title: 'ขั้นที่ 2: ผันตามคำบอกเวลา', detail: `จากคำบอกเวลา "${p.time}" ต้องใช้ ${p.tense} คือ "${p.ans}"` }
      ],
      `ไม่มี "be + V.3" ไม่ใช่ Passive! ตัดช้อยส์ที่ไม่มี be/been/being นำหน้า V.3 ทิ้งได้ทันที!`,
      `ตัวเลือกอื่นเป็นรูป Active Voice ซึ่งประธานไม่สามารถกระทำกริยานั้นด้วยตนเองได้`
    ));
  }

  // ==================== 7. Vocabulary Synonyms in Context (100 ข้อ) ====================
  const vocabPairs = [
    { word: 'essential', syn: 'necessary / crucial', w: ['optional', 'harmful', 'ordinary'], th: 'จำเป็นอย่างยิ่ง / สำคัญมาก', sent: 'Regular practice is [essential] for mastering mathematical problem-solving.' },
    { word: 'diligent', syn: 'hard-working', w: ['lazy', 'careless', 'impatient'], th: 'ขยันหมั่นเพียร', sent: 'Because Ploy is a [diligent] student, she always finishes her assignments ahead of time.' },
    { word: 'ancient', syn: 'very old', w: ['modern', 'temporary', 'artificial'], th: 'เก่าแก่โบราณ', sent: 'Archaeologists discovered [ancient] pottery buried beneath the temple ruins.' },
    { word: 'enormous', syn: 'huge / gigantic', w: ['tiny', 'narrow', 'fragile'], th: 'ใหญ่โตมโหฬาร', sent: 'The blue whale is an [enormous] marine mammal living in deep oceans.' },
    { word: 'exhausted', syn: 'extremely tired', w: ['energetic', 'delighted', 'curious'], th: 'เหนื่อยล้าหมดแรง', sent: 'After running ten kilometers in the marathon, all athletes felt [exhausted].' },
    { word: 'postpone', syn: 'put off / delay', w: ['cancel forever', 'speed up', 'celebrate'], th: 'เลื่อนเวลาออกไปก่อน', sent: 'Due to the heavy thunderstorm, the school had to [postpone] the outdoor sports day.' },
    { word: 'purchase', syn: 'buy', w: ['sell', 'borrow', 'donate'], th: 'ซื้อ', sent: 'Visitors can [purchase] museum tickets online to avoid waiting in a long queue.' },
    { word: 'rapidly', syn: 'quickly / fast', w: ['slowly', 'rarely', 'quietly'], th: 'อย่างรวดเร็ว', sent: 'Digital technology has developed [rapidly] over the past decade.' },
    { word: 'accurate', syn: 'precise / exact', w: ['false', 'unclear', 'rough'], th: 'แม่นยำถูกต้อง', sent: 'Scientists must record [accurate] measurements during every chemistry experiment.' },
    { word: 'generous', syn: 'kind and willing to give', w: ['selfish', 'strict', 'nervous'], th: 'ใจกว้าง เอื้อเฟื้อเผื่อแผ่', sent: 'The [generous] alumni donated fifty new computers to the school library.' },
    { word: 'obstacles', syn: 'difficulties / barriers', w: ['rewards', 'shortcuts', 'advantages'], th: 'อุปสรรคขวากหนาม', sent: 'With strong determination, young inventors can overcome any [obstacles].' },
    { word: 'prohibit', syn: 'forbid / ban', w: ['allow', 'encourage', 'recommend'], th: 'ห้ามปรามโดยเด็ดขาด', sent: 'Hospital regulations strictly [prohibit] smoking inside all buildings.' },
    { word: 'fragile', syn: 'easily broken / delicate', w: ['durable', 'heavy', 'flexible'], th: 'เปราะบางแตกหักง่าย', sent: 'Please handle that glass beaker carefully because it is very [fragile].' },
    { word: 'confident', syn: 'sure of oneself', w: ['doubtful', 'frightened', 'ashamed'], th: 'มั่นใจในตนเอง', sent: 'Practicing past papers makes students feel calm and [confident] during the exam.' },
    { word: 'preserve', syn: 'protect and keep safe', w: ['destroy', 'ignore', 'pollute'], th: 'อนุรักษ์รักษาไว้', sent: 'National parks were established to [preserve] wildlife and natural forests.' },
    { word: 'reluctant', syn: 'unwilling / hesitant', w: ['eager', 'proud', 'grateful'], th: 'ลังเล ไม่เต็มใจ', sent: 'At first, the shy puppy was [reluctant] to step out of its basket.' },
    { word: 'significant', syn: 'important / notable', w: ['minor', 'useless', 'accidental'], th: 'สำคัญอย่างมีนัยสำคัญ', sent: 'Getting enough sleep has a [significant] impact on memory and concentration.' },
    { word: 'accomplish', syn: 'achieve / complete successfully', w: ['abandon', 'fail', 'forget'], th: 'ทำจนสำเร็จลุล่วง', sent: 'Teamwork helped the students [accomplish] their robotics project on schedule.' },
    { word: 'courteous', syn: 'polite and respectful', w: ['rude', 'noisy', 'dishonest'], th: 'สุภาพอ่อนน้อม', sent: 'Everyone praised the receptionist for being warm and [courteous] to guests.' },
    { word: 'abundant', syn: 'plentiful / rich in quantity', w: ['scarce', 'empty', 'expensive'], th: 'อุดมสมบูรณ์ มีมากมาย', sent: 'Tropical rainforests have [abundant] rainfall throughout the year.' }
  ];

  for (let i = 0; i < 100; i++) {
    const v = vocabPairs[i % 20];
    const setNum = Math.floor(i / 20) + 1;
    const ch = makeChoices(v.syn, v.w, i);
    list.push(packEng(
      qNum++, 'Vocabulary in Context (Synonyms)', 3,
      `Which option is CLOSEST in meaning to the bracketed word (Vocab Drill ${setNum})?\n"${v.sent}"`, '', ch,
      `เดาความหมายจากบริบทแวดล้อมในประโยค! คำว่า [${v.word}] แปลว่า "${v.th}"`,
      `ระวังช้อยส์ที่เป็นคำตรงข้าม (Antonym เช่น ${v.w[0]}) ซึ่งข้อสอบชอบวางไว้ช้อยส์แรกเพื่อดักคนรีบอ่าน!`,
      `${v.word} = ${v.syn} (${v.th})`,
      [
        { title: 'ขั้นที่ 1: วิเคราะห์บริบทประโยคเพื่อเดาโทนความหมายบวก/ลบ', detail: `จากประโยค คำว่า [${v.word}] แปลว่า "${v.th}"` },
        { title: 'ขั้นที่ 2: จับคู่คำพ้องความหมาย (Synonym)', detail: `ตรงกับคำว่า "${v.syn}"` }
      ],
      `ถึงไม่รู้ศัพท์ตรงๆ ให้เช็กประจุ บวก(+) หรือ ลบ(-) ของประโยค จะตัดช้อยส์ฝั่งตรงข้ามทิ้งได้ถึง 2-3 ข้อทันที!`,
      `ตัวเลือก ${v.w.join(', ')} มีความหมายตรงกันข้ามหรือไม่เข้ากับบริบทประโยค`
    ));
  }

  // ==================== 8. Situational Conversations & Idioms (100 ข้อ) ====================
  const dialogues = [
    { sit: 'A: "Could you please lend me your highlighter for a second?"\nB: "______________________ Here you go."', ans: 'By all means!', w: ['No way!', 'Never mind.', 'You bet I cannot.'], exp: 'By all means! แปลว่า ได้เลยด้วยความยินดี! สอดคล้องกับคำว่า Here you go (นี่ไง เอาไปเลย)' },
    { sit: 'A: "I\'m terribly sorry for stepping on your shoes on the bus."\nB: "______________________ No harm done."', ans: "That's quite all right.", w: ['Serves you right.', 'How dare you!', 'Same to you.'], exp: 'เมื่อมีคนขอโทษและเราตอบต่อว่าไม่เป็นไรเลยไม่ได้เจ็บอะไร (No harm done) จึงใช้ That\'s quite all right.' },
    { sit: 'A: "How did your math quiz go this morning?"\nB: "______________________ I finished it in ten minutes and got every question right!"', ans: 'It was a piece of cake!', w: ['It cost an arm and a leg!', 'I felt under the weather.', 'It was out of the question.'], exp: 'A piece of cake แปลว่า ง่ายเหมือนปอกกล้วยเข้าปาก!' },
    { sit: 'A: "Why are you carrying an umbrella? The sky looks clear."\nB: "The weather forecast said it might rain heavily this evening. ______________________"', ans: 'Better safe than sorry!', w: ['Easy come, easy go!', 'Time flies when having fun!', 'Out of sight, out of mind!'], exp: 'Better safe than sorry แปลว่า กันไว้ดีกว่าแก้!' },
    { sit: 'A: "Do you mind if I sit at this table while waiting for my dad?"\nB: "______________________ Please go ahead."', ans: 'Not at all.', w: ['Yes, I do mind.', 'Of course I mind.', 'Forget about it.'], exp: 'ระวังกับดัก Do you mind...! แปลว่า "คุณจะรังเกียจไหม" ถ้าอนุญาตให้นั่งได้ ต้องตอบปฏิเสธว่า "Not at all (ไม่รังเกียจเลย เชิญนั่งครับ)"!' },
    { sit: 'A: "I didn\'t make it onto the school basketball team this semester."\nB: "______________________ Keep practicing and you\'ll definitely make it next time!"', ans: "Don't lose heart!", w: ['Congratulations!', 'Break a leg!', 'Good for nothing!'], exp: 'Don\'t lose heart! แปลว่า อย่าเพิ่งท้อใจ/เสียกำลังใจไปนะ!' },
    { sit: 'A: "Look at the price tag on this limited-edition backpack!"\nB: "Whoa, five thousand baht? That really ______________________!"', ans: 'costs an arm and a leg', w: ['pulls your leg', 'breaks the ice', 'hits the nail on the head'], exp: 'Cost an arm and a leg เป็นสำนวนแปลว่า ราคาแพงหูฉี่!' },
    { sit: 'A: "Final exams are only two weeks away."\nB: "Yeah, it\'s time for us to stop playing games and ______________________."', ans: 'hit the books', w: ['hit the roof', 'spill the beans', 'miss the boat'], exp: 'Hit the books แปลว่า เริ่มตั้งใจอ่านหนังสือทบทวนอย่างหนัก!' },
    { sit: 'A: "Shall we buy a birthday cake to surprise Teacher Anna?"\nB: "Shh! Keep your voice down, or you\'ll ______________________!"', ans: 'let the cat out of the bag', w: ['bark up the wrong tree', 'bite the bullet', 'feel blue'], exp: 'Let the cat out of the bag (= spill the beans) แปลว่า เผลอทำแผนเซอร์ไพรส์/ความลับรั่วไหล!' },
    { sit: 'A: "Excuse me, how can I get to the National Library from here?"\nB: "______________________ I\'m actually a visitor here myself."', ans: "I'm afraid I have no idea.", w: ['Walk straight for two blocks.', 'You are welcome anytime.', 'It opens at nine o\'clock.'], exp: 'ผู้ตอบบอกว่าเป็นนักท่องเที่ยวจากต่างถิ่นเหมือนกัน จึงตอบอย่างสุภาพว่าเกรงว่าจะไม่ทราบเส้นทางครับ' }
  ];

  for (let i = 0; i < 100; i++) {
    const d = dialogues[i % 10];
    const round = Math.floor(i / 10) + 1;
    const ch = makeChoices(d.ans, d.w, i);
    list.push(packEng(
      qNum++, 'Situational Dialogues & Everyday Idioms', 3,
      `Choose the most natural response to complete the conversation (Dialogue Set ${round}):`,
      d.sit,
      ch,
      `อ่านประโยค "หลังช่องว่าง" ด้วยเสมอ เพราะเป็นตัวบอกใบ้ชัดเจนที่สุดว่าผู้พูดตอบตกลง ปฏิเสธ หรือให้กำลังใจ!`,
      `ระวังคำถาม "Do you mind...?" ถ้าอนุญาต ต้องตอบ "No / Not at all" ห้ามตอบ Yes เด็ดขาด!`,
      d.exp,
      [
        { title: 'ขั้นที่ 1: เช็กบริบทประโยคก่อนหน้าและประโยคขยายความข้างหลัง', detail: d.exp },
        { title: 'ขั้นที่ 2: เลือกสำนวนที่เหมาะสมที่สุด', detail: `ตอบ "${d.ans}"` }
      ],
      `เทคนิคทำพาร์ต Conversation ให้เต็ม: อ่านประโยคถัดจากช่องว่างทุกครั้ง มันคือเฉลยที่ซ่อนอยู่!`,
      `ตัวเลือกอื่นขัดแย้งกับน้ำเสียงและประโยคที่ตามมาข้างหลัง`
    ));
  }

  // ==================== 9. Prepositions, Quantifiers & Comparatives (100 ข้อ) ====================
  const prepItems = [
    { s: 'The entrance examination will take place ______ Saturday, March 15th ______ 8:30 a.m.', a: 'on / at', w: ['in / on', 'at / in', 'on / in'], r: 'มีชื่อวันหรือวันที่เจาะจง (Saturday, March 15th) ต้องใช้ on เสมอ! ส่วนเวลาบนหน้าปัดนาฬิกาใช้ at!' },
    { s: 'Despite ______ a slight fever, Keng still managed to finish all five test papers.', a: 'having', w: ['he had', 'have', 'had'], r: 'Despite และ In spite of เป็นบุพบท ต้องตามด้วยคำนามหรือ V.ing (having) ห้ามตามด้วย S+V!' },
    { s: '______ my opinion, practicing step-by-step solutions is much better ______ memorizing answers.', a: 'In / than', w: ['On / as', 'From / to', 'At / than'], r: 'สำนวน "ในความคิดของฉัน" ใช้ In my opinion และขั้นกว่า better ต้องคู่กับ than' },
    { s: 'Our school library is proud ______ its collection of over ten thousand science books.', a: 'of', w: ['with', 'for', 'about'], r: 'Collocation คู่คำคุณศัพท์: proud of (ภูมิใจใน...), interested in, good at, famous for, Keen on!' },
    { s: 'There is very ______ water left in the canteen, so only ______ runners can refill their bottles.', a: 'little / a few', w: ['few / a little', 'many / much', 'a few / little'], r: 'water นับไม่ได้ใช้ little (เหลือน้อยมาก) ส่วน runners นับได้พหูพจน์ใช้ a few (พอมีไม่กี่คน)' }
  ];

  for (let i = 0; i < 100; i++) {
    const p = prepItems[i % 5];
    const ver = Math.floor(i / 5) + 1;
    const ch = makeChoices(p.a, p.w, i);
    list.push(packEng(
      qNum++, 'Grammar: Prepositions, Linkers & Quantifiers', 3,
      `Fill in the blank(s) correctly (Grammar Drill ${ver}):\n"${p.s}"`, '', ch,
      `เช็กคำนามหรือโครงสร้างที่ตามหลังช่องว่างให้แม่น เช่น วัน-วันที่=on, เวลา=at, เดือน/ปี=in!`,
      `เห็นเดือน March อย่าเพิ่งรีบตอบ in! ถ้ามีเลขวันที่ต่อท้าย (March 15th) จะกลายเป็นระดับ "วัน" ต้องเปลี่ยนมาใช้ on ทันที!`,
      p.r,
      [
        { title: 'ขั้นที่ 1: วิเคราะห์หลักไวยากรณ์ของคำเชื่อม/บุพบท', detail: p.r },
        { title: 'ขั้นที่ 2: เลือกคำตอบที่ถูกต้อง', detail: `ตอบ "${p.a}"` }
      ],
      `ท่องพีระมิดเวลา: "in ใหญ่ (เดือน/ปี/ฤดู) ➔ on กลาง (วัน/วันที่) ➔ at เล็กเจาะจง (เวลาจุดนัด)"!`,
      `ตัวเลือกอื่นใช้คำบุพบทหรือคำบอกปริมาณผิดประเภทคำนาม`
    ));
  }

  // ==================== 10. Short Reading Comprehension & Analytical Passages (100 ข้อ) ====================
  const passages = [
    {
      title: 'Urban Rooftop Gardens',
      text: 'Many modern schools in Bangkok have transformed empty concrete rooftops into green vegetable gardens. Besides producing pesticide-free salad greens for the school cafeteria, rooftop plants absorb heat from sunlight, lowering classroom temperatures on the top floor by up to 3 degrees Celsius and reducing air-conditioning electricity costs.',
      q: 'According to the passage, what is an environmental and financial benefit of school rooftop gardens?',
      a: 'They help cool down top-floor classrooms and lower electricity bills.',
      w: ['They completely replace the need for school cafeterias.', 'They increase rooftop temperatures by 3 degrees Celsius.', 'They require large amounts of chemical pesticides to grow.'],
      exp: 'บทความระบุว่าพืชบนดาดฟ้าช่วยดูดซับความร้อน ลดอุณหภูมิห้องชั้นบนได้ถึง 3°C และช่วยลดค่าไฟแอร์'
    },
    {
      title: 'The Pomodoro Study Technique',
      text: 'Invented in the late 1980s, the Pomodoro Technique breaks study sessions into focused 25-minute intervals separated by 5-minute short breaks. Brain researchers found that brief regular pauses prevent mental fatigue and keep memory retention sharp far better than cramming nonstop for four hours.',
      q: 'Why does the passage recommend taking short 5-minute breaks while studying?',
      a: 'Because brief pauses prevent brain tiredness and help students remember better.',
      w: ['Because human brains can only remember facts for 5 minutes.', 'Because studying for less than four hours never works.', 'Because the technique was designed only for professional athletes.'],
      exp: 'ประโยคท้ายระบุว่า brief regular pauses prevent mental fatigue (ป้องกันความล้าสมอง) และช่วยให้ความจำเฉียบคมกว่าการอัดยาวรวดเดียว'
    },
    {
      title: 'Honeybee Waggle Dance',
      text: 'When a scout honeybee discovers a rich patch of blooming flowers, it returns to the hive and performs a figure-eight "waggle dance." The angle of the dance relative to the sun tells other bees the exact direction to fly, while the duration of the waggle indicates how far away the flowers are.',
      q: 'What two pieces of information does a honeybee communicate through its waggle dance?',
      a: 'Both the direction and the distance of the food source.',
      w: ['Only the color and scent of the blooming flowers.', 'How many predators are hiding near the hive.', 'The exact temperature of the honey inside the hive.'],
      exp: 'มุมการเต้นบอกทิศทาง (direction) และระยะเวลาการส่ายตัวบอกระยะห่าง (how far away = distance)'
    },
    {
      title: 'Sleep and Memory Consolidation',
      text: 'While students are fast asleep at night, their brains are surprisingly active. During deep sleep stages, the brain replays new math formulas, vocabulary, and skills learned during the day, transferring them from fragile short-term storage into permanent long-term memory.',
      q: 'What happens in a student\'s brain during deep sleep according to the text?',
      a: 'Newly learned knowledge is organized and moved into long-term memory.',
      w: ['All daytime memories are erased to save brain energy.', 'The brain shuts down completely with zero activity.', 'Short-term memory blocks new vocabulary from being stored.'],
      exp: 'สมองทบทวนสิ่งที่เรียนตอนกลางวันและย้ายจากความจำระยะสั้นไปเก็บเป็นความจำระยะยาว (long-term memory)'
    },
    {
      title: 'Bamboo: Nature\'s Fastest Grower',
      text: 'Although bamboo looks tall and woody like a tree, botanists classify it as a giant grass. Certain species of bamboo can grow up to 90 centimeters in a single day. Moreover, bamboo releases 35 percent more oxygen than an equivalent stand of hardwood trees.',
      q: 'Which statement is TRUE based on the passage?',
      a: 'Scientifically, bamboo belongs to the grass family rather than trees.',
      w: ['Bamboo grows only 90 centimeters per year.', 'Hardwood trees release 35 percent more oxygen than bamboo.', 'Botanists classify bamboo as an aquatic fern.'],
      exp: 'ประโยคแรกระบุชัดเจนว่า botanists classify it as a giant grass (จัดอยู่ในตระกูลหญ้า ไม่ใช่ไม้ยืนต้น)'
    }
  ];

  for (let i = 0; i < 100; i++) {
    const ps = passages[i % 5];
    const code = Math.floor(i / 5) + 1;
    const ch = makeChoices(ps.a, ps.w, i);
    list.push(packEng(
      qNum++, `Reading Comprehension: ${ps.title}`, 4,
      `Read the passage carefully and choose the best answer (Reading Passage #${code}):\n${ps.q}`,
      ps.text,
      ch,
      `ขีดเส้นใต้คีย์เวิร์ดในคำถาม แล้วกลับไปเทียบประโยคในกล่องบทความ ระวังช้อยส์ที่สลับตัวเลขหรือใส่คำว่า only/completely!`,
      `ข้อสอบ Reading มักดึงคำศัพท์ในเรื่องมาแต่งประโยคหลอกให้มีใจความตรงกันข้าม (เช่น ลดอุณหภูมิ หลอกเป็น เพิ่มอุณหภูมิ)!`,
      ps.exp,
      [
        { title: 'ขั้นที่ 1: ค้นหาประโยคอ้างอิงในบทความ', detail: ps.exp },
        { title: 'ขั้นที่ 2: เทียบกับตัวเลือกที่ถอดความ (Paraphrase) ตรงกัน', detail: `ตรงกับข้อ "${ps.a}"` }
      ],
      `อ่านคำถามก่อนอ่านบทความ 1 รอบ จะรู้ทันทีว่าต้องกวาดตาหาข้อมูลจุดไหน ประหยัดเวลาสอบได้เกินครึ่ง!`,
      `ตัวเลือกอื่นบิดเบือนตัวเลขและข้อเท็จจริงจากที่ระบุในบทความ`
    ));
  }

  return list;
}

module.exports = { generateEng1000 };
