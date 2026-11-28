const fs = require('fs');
const path = require('path');

const { generateMath1000 } = require('./gen-math');
const { generateSci1000 } = require('./gen-sci');
const { generateThai1000 } = require('./gen-thai');
const { generateEng1000 } = require('./gen-eng');
const { generateSoc1000 } = require('./gen-soc');

const SUBJECT_META = {
  math: {
    id: 'math',
    name: 'คณิตศาสตร์',
    enName: 'Mathematics',
    icon: '📐',
    color: '#7c5cff',
    tag: '1,000 ข้อ • Gifted/สสวท.',
    desc: 'เศษส่วนซ้อน ห.ร.ม.-ค.ร.น. ร้อยละ ของผสม ท่อน้ำ อายุ รถไฟ เรขาคณิต อนุกรม สถิติ ปริมาตร'
  },
  sci: {
    id: 'sci',
    name: 'วิทยาศาสตร์',
    enName: 'Science',
    icon: '🧪',
    color: '#00d4ff',
    tag: '1,000 ข้อ • จภ./สาธิต',
    desc: 'ความหนาแน่น แรง คาน ไฟฟ้า โซนาร์ แสง ความร้อน พันธุศาสตร์ ระบบร่างกาย พืช โลก-ดาราศาสตร์'
  },
  thai: {
    id: 'thai',
    name: 'ภาษาไทย',
    enName: 'Thai Language',
    icon: '✍️',
    color: '#ff9f43',
    tag: '1,000 ข้อ • สามเสน/สตรีวิทยา',
    desc: 'คำเป็น-ตาย ไตรยางศ์ ควบกล้ำ อักษรนำ คำยืม ราชาศัพท์ ประโยค สำนวน คำไวพจน์ อ่านคำยาก วิเคราะห์'
  },
  eng: {
    id: 'eng',
    name: 'ภาษาอังกฤษ',
    enName: 'English (EP/Gifted)',
    icon: '🌐',
    color: '#ff5ca8',
    tag: '1,000 ข้อ • EP/บดินทรเดชา',
    desc: 'S-V Agreement, If-Clauses, Question Tags, Gerund/Infinitive, Relative, Passive, Vocab, Reading'
  },
  soc: {
    id: 'soc',
    name: 'สังคมศึกษาฯ',
    enName: 'Social Studies',
    icon: '🌏',
    color: '#10b981',
    tag: '1,000 ข้อ • สวนกุหลาบ/สามัญ',
    desc: 'คำนวณเวลาโลก มาตราส่วนแผนที่ เทียบศักราช กลไกราคา หลักธรรม กฎหมาย ประวัติศาสตร์ อาเซียน'
  }
};

const CHEATSHEETS = [
  {
    subject: 'math',
    title: '📐 คณิตศาสตร์ 1,000 ข้อ — สูตรลับสร้างความมั่นใจก่อนเข้าห้องสอบ',
    items: [
      '<b>ห.ร.ม. & ค.ร.น. ประยุกต์:</b> ปักเสาล้อมรูปปิด = <code>เส้นรอบรูป ÷ ห.ร.ม.</code> | หารเหลือเศษไม่เท่ากันแต่ขาด k เท่ากัน = <code>(ค.ร.น.) - k</code>',
      '<b>ร้อยละ & ของผสม:</b> กำไร-ลดราคาป้าย ให้สมมติ <code>ทุน = 100</code> เสมอ | ของผสม <code>C_รวม = (C₁V₁ + C₂V₂) ÷ (V₁ + V₂)</code>',
      '<b>อัตราเร็ว & รถไฟ:</b> แปลง กม./ชม. เป็น ม./วิ คูณ <code>5/18</code> | พ้นสะพาน = <code>ยาวสะพาน + ยาวรถไฟ</code> | สวนกัน = บวกความเร็ว',
      '<b>ท่อน้ำ & อนุกรมตัดกัน:</b> สมมติความจุถัง = <code>ค.ร.น. เวลา</code> | อนุกรม <code>1/[n(n+1)] = 1/n - 1/(n+1)</code> เหลือแค่หัวลบหาง',
      '<b>เรขาคณิต & ปริมาตรแทนที่น้ำ:</b> มุมภายในรูป n เหลี่ยม = <code>(n-2)×180°</code> | ระดับน้ำที่สูงขึ้น = <code>ปริมาตรวัตถุจม ÷ พื้นที่ฐานภาชนะ</code>'
    ]
  },
  {
    subject: 'sci',
    title: '🧪 วิทยาศาสตร์ 1,000 ข้อ — คอนเซปต์แม่นยำระดับ สสวท. / จภ.',
    items: [
      '<b>ฟิสิกส์คำนวณ:</b> ความหนาแน่น <code>D = m/V</code> | สมดุลคาน <code>F₁L₁ = F₂L₂</code> | โซนาร์เสียงสะท้อน <code>d = vt ÷ 2</code> | หน่วยไฟ <code>(วัตต์×ชม.) ÷ 1,000</code>',
      '<b>แสง & ความร้อน:</b> มุมตกกระทบวัดกับ<b>เส้นแนวฉาก</b> (= 90° - มุมกับกระจก) | สั้น-เว้า ยาว-นูน | ขณะเปลี่ยนสถานะอุณหภูมิคงที่เสมอ',
      '<b>ชีววิทยา & พันธุศาสตร์:</b> ตับสร้างน้ำดี ถุงน้ำดีแค่เก็บ | ทดสอบสารอาหาร: แป้ง(ไอโอดีนม่วงน้ำเงิน), น้ำตาล(ต้มเบเนดิกต์แดงอิฐ), โปรตีน(ไบยูเร็ตม่วง) | <code>Aa × Aa</code> เด่น 75% : ด้อย 25%',
      '<b>โลก & ดาราศาสตร์:</b> โทรโพสเฟียร์(เมฆฝน) ➔ สตราโทสเฟียร์(โอโซน/เครื่องบิน) ➔ มีโซสเฟียร์(เผาอุกกาบาต) | มุมทิศ N=0°, E=90°, S=180°, W=270°'
    ]
  },
  {
    subject: 'thai',
    title: '✍️ ภาษาไทย 1,000 ข้อ — หลักภาษาและวรรณคดีฉบับจำแม่นไม่มีพลาด',
    items: [
      '<b>คำเป็น - คำตาย & ไตรยางศ์:</b> มีตัวสะกดดูแม่สะกดเท่านั้น (<code>นมยวง=เป็น</code>, <code>กบด=ตาย</code>) | อักษรกลาง 9 ตัว (ไก่จิกเด็กตายบนปากโอ่ง) ผันครบ 5 เสียง',
      '<b>ควบกล้ำ - อักษรนำ - คำอ่าน:</b> ควบไม่แท้ <code>ทร=ซ</code> (ยกเว้น นิทรา/จันทรา ควบแท้) | ปรอท(ปะ-หรอด) เป็นอักษรนำ | ขมา(ขะ-มา) สมาธิ(สะ-มา-ทิ) ไม่อ่าน ห นำ',
      '<b>คำราชาศัพท์ & คำยืม:</b> ห้ามใช้ <code>ทรง + กริยาราชาศัพท์</code> หรือ <code>ทรงมี + พระราช...</code> | เห็น <code>ศ ษ ฤ รร</code> มักเป็นสันสกฤต | ตัวสะกดซ้ำวรรคเป็นบาลี',
      '<b>ประโยค & การคิดวิเคราะห์:</b> <code>และ/แต่/หรือ/จึง</code> = ประโยครวม | <code>ผู้/ที่/ซึ่ง/อัน/ว่า/เมื่อ</code> = ประโยคซ้อน | มีคำว่า <code>ควร/น่าจะ/คงจะ</code> = ข้อคิดเห็น'
    ]
  },
  {
    subject: 'eng',
    title: '🌐 ภาษาอังกฤษ 1,000 ข้อ — Grammar & Reading Hacks สำหรับห้อง EP/Gifted',
    items: [
      '<b>S-V Agreement & Modifiers:</b> <code>The number of / Each of / Everyone + V.เอกพจน์</code> | <code>A number of / The police + V.พหูพจน์</code> | ขีดหน้าคำนามห้ามมี s (<code>a two-hour exam</code>)',
      '<b>If-Clauses 3 แบบ:</b> Type 1 (<code>V.1 ➔ will V</code>) | Type 2 (<code>V.2 ➔ would V</code>) | Type 3 (<code>had V.3 ➔ would have V.3</code>)',
      '<b>Question Tags & Gerund/Inf:</b> มี <code>seldom/rarely/never/Nobody</code> ➔ Tag เป็นบอกเล่า! | <code>Let\'s ➔ shall we</code> | <code>I am ➔ aren\'t I</code> | <code>enjoy/finish/mind/avoid + V.ing</code>',
      '<b>Relative & Passive:</b> <code>คน + whose + คำนาม</code> | <code>สถานที่ + where + S + V</code> | ประธานเป็นสิ่งของต้องเช็ก Passive (<code>be + V.3</code>)'
    ]
  },
  {
    subject: 'soc',
    title: '🌏 สังคมศึกษาฯ 1,000 ข้อ — สูตรคำนวณและสรุปคีย์เวิร์ด 5 สาระ',
    items: [
      '<b>ภูมิศาสตร์คำนวณ:</b> ลองจิจูด <code>15° = 1 ชั่วโมง</code> (ตะวันออกบวก ตะวันตกลบ ไทย=105°E GMT+7) | มาตราส่วนซม.เป็นกม. ให้<b>ตัดศูนย์ออก 5 ตัว</b>',
      '<b>เทียบศักราชประวัติศาสตร์:</b> <code>พ.ศ. - 543 = ค.ศ.</code> | <code>พ.ศ. - 621 = ม.ศ.</code> | <code>พ.ศ. - 1181 = จ.ศ.</code> | <code>พ.ศ. - 2324 = ร.ศ.</code>',
      '<b>เศรษฐศาสตร์:</b> สินค้าทดแทน (ราคา A ขึ้น ➔ อุปสงค์ B ขึ้น) | สินค้าใช้คู่กัน (ราคา A ขึ้น ➔ อุปสงค์ B ลด) | เงินเฟ้อแก้ด้วยขึ้นดอกเบี้ย | สหกรณ์ = 1 คน 1 เสียง',
      '<b>หน้าที่พลเมือง & ศาสนา:</b> 7 ปีทำบัตร, 15 ปีทำพินัยกรรม, 18 ปีเลือกตั้ง, 20 ปีบรรลุนิติภาวะ | ซื้อขายที่ดินต้องทำหนังสือและจดทะเบียน | เศรษฐกิจพอเพียง 3 ห่วง 2 เงื่อนไข'
    ]
  }
];

function slimQuestion(q) {
  // รับประกันว่าทุกข้อมีตัวเลือกไม่ซ้ำกันครบ 4 ตัวเลือกเสมอ 100%
  const actualAnsIdx = Math.min(q.choices.length - 1, Math.max(0, q.answer));
  const correctText = q.choices[actualAnsIdx];
  const uniqueWrongs = [];
  for (let i = 0; i < q.choices.length; i++) {
    if (i !== actualAnsIdx && q.choices[i] && q.choices[i] !== correctText && !uniqueWrongs.includes(q.choices[i])) {
      uniqueWrongs.push(q.choices[i]);
    }
  }
  const fallbackDistractors = [
    'ไม่เกิดการเปลี่ยนแปลงใดๆ ตลอดการสังเกต',
    'ข้อมูลที่กำหนดให้ยังไม่เพียงพอต่อการสรุปผล',
    'เกิดผลตรงกันข้ามกับสมมติฐานทุกประการ'
  ];
  for (const fb of fallbackDistractors) {
    if (uniqueWrongs.length >= 3) break;
    if (fb !== correctText && !uniqueWrongs.includes(fb)) uniqueWrongs.push(fb);
  }
  const ansIdx = Math.min(3, Math.max(0, q.answer));
  const finalChoices = uniqueWrongs.slice(0, 3);
  finalChoices.splice(ansIdx, 0, correctText);

  return {
    id: q.id,
    subject: q.subject,
    examYear: q.examYear,
    examCategory: q.examCategory,
    schoolTag: q.schoolTag,
    topic: q.topic,
    difficulty: q.difficulty,
    stem: q.stem,
    box: q.box || '',
    choices: finalChoices,
    answer: ansIdx,
    teachingData: q.teachingData
  };
}

const bySubject = {
  math: generateMath1000().map(slimQuestion),
  sci: generateSci1000().map(slimQuestion),
  thai: generateThai1000().map(slimQuestion),
  eng: generateEng1000().map(slimQuestion),
  soc: generateSoc1000().map(slimQuestion)
};

const dataDir = path.join(__dirname, '..', 'data');
if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });

let allQuestions = [];
for (const [subId, arr] of Object.entries(bySubject)) {
  if (arr.length !== 1000) {
    throw new Error(`Expected 1000 questions for ${subId}, got ${arr.length}`);
  }
  // บันทึกแยกไฟล์รายวิชาสำหรับโหลดแบบขนานความเร็วสูงบน GitHub Pages & LAN
  fs.writeFileSync(
    path.join(dataDir, `exams-${subId}.json`),
    JSON.stringify({ subject: subId, count: arr.length, questions: arr }),
    'utf8'
  );
  allQuestions = allQuestions.concat(arr);
}

// บันทึกไฟล์รวม exam-bank.json สำหรับ Server API และการดาวน์โหลดทั้งคลัง
const fullPayload = {
  schemaVersion: '3.0',
  updatedAt: new Date().toISOString(),
  totalQuestions: allQuestions.length,
  perSubjectCount: 1000,
  subjects: SUBJECT_META,
  cheatsheets: CHEATSHEETS,
  questions: allQuestions
};
fs.writeFileSync(path.join(dataDir, 'exam-bank.json'), JSON.stringify(fullPayload), 'utf8');

// สร้างไฟล์ questions.js ที่มีเมทาดาทา + ชุดตัวอย่างเริ่มต้น 100 ข้อ (วิชาละ 20 ข้อ) สำหรับกรณีดับเบิลคลิกเปิดไฟล์ออฟไลน์ตรงๆ
// ส่วนเมื่อเปิดผ่านเว็บ GitHub Pages หรือ LAN แอปจะโหลดครบทั้ง 5,000 ข้อจาก ./data/exams-*.json ทันที!
const offlineStarter = [
  ...bySubject.math.slice(0, 20),
  ...bySubject.sci.slice(0, 20),
  ...bySubject.thai.slice(0, 20),
  ...bySubject.eng.slice(0, 20),
  ...bySubject.soc.slice(0, 20)
];

const jsContent = `// ข้อมูลหลักและชุดเริ่มต้น (เมื่อเปิดผ่าน GitHub Pages หรือ LAN ระบบจะโหลดครบ 5,000 ข้อจาก ./data/exams-*.json อัตโนมัติ)
const SUBJECT_META = ${JSON.stringify(SUBJECT_META, null, 2)};

const CHEATSHEETS = ${JSON.stringify(CHEATSHEETS, null, 2)};

let QUESTIONS = ${JSON.stringify(offlineStarter)};
`;

fs.writeFileSync(path.join(__dirname, '..', 'questions.js'), jsContent, 'utf8');

console.log('====================================================');
console.log('✅ สร้างคลังข้อสอบครบ 5,000 ข้อ พร้อม DATA วิธีสอนสำเร็จ!');
Object.entries(bySubject).forEach(([k, v]) => {
  const sizeKB = Math.round(fs.statSync(path.join(dataDir, `exams-${k}.json`)).size / 1024);
  console.log(`   - ${k.toUpperCase()}: ${v.length} ข้อ (${sizeKB} KB)`);
});
console.log(`   รวมทั้งหมด: ${allQuestions.length} ข้อ`);
console.log('====================================================');
