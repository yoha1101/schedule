/**
 * 촬영 일정 캘린더 - 데이터 서버 (구글 시트 + Apps Script)
 *
 * 설치 방법
 * 1. 새 구글 시트를 만든다 (이름 예: 촬영 일정 데이터)
 * 2. 확장 프로그램 > Apps Script 에서 이 파일 내용을 전부 붙여넣고 저장
 * 3. 배포 > 새 배포 > 유형: 웹 앱
 *    - 실행 계정: 나
 *    - 액세스 권한: 모든 사용자
 * 4. 나온 웹 앱 URL(https://script.google.com/macros/s/.../exec)을 index.html 의 API_URL 에 넣는다
 *
 * 시트 탭(openSlots, bookings)은 처음 실행할 때 자동으로 만들어진다.
 */

// 비밀번호는 여기에만 둔다 (페이지 소스에는 노출되지 않음)
const PASSWORDS = {
  vivid: '전기호 vivid film',
  kihoon: '김기훈 kihoonphoto',
  now: '배상현 nowfilm',
  hfilm: '김형태 h film',
  arctic: '김대현 arcticfoxxi',
  admin: 'admin',
};

const SLOT_HEADERS = ['key', 'fm', 'date', 'time', 'updatedAt', 'resort'];
const BOOKING_HEADERS = ['key', 'fm', 'date', 'time', 'name', 'phone', 'createdAt'];

function doGet(e) {
  return handle_(e.parameter || {});
}

function doPost(e) {
  let body = {};
  try {
    body = JSON.parse(e.postData.contents);
  } catch (err) {
    return json_({ ok: false, error: 'bad_request' });
  }
  return handle_(body);
}

function handle_(p) {
  const who = whoAmI_(p.pw);
  try {
    switch (p.action) {
      case 'list':
        return json_(list_(who));
      case 'toggleSlot':
        return json_(toggleSlot_(who, p));
      case 'setResort':
        return json_(setResort_(who, p));
      case 'book':
        return json_(book_(p));
      case 'cancel':
        return json_(cancel_(who, p));
      default:
        return json_({ ok: false, error: 'unknown_action' });
    }
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}

// ── 권한 ──────────────────────────────────────────────
function whoAmI_(pw) {
  const name = PASSWORDS[pw || ''];
  if (!name) return { role: 'rider', fm: null };
  if (name === 'admin') return { role: 'admin', fm: null };
  return { role: 'filmmaker', fm: name };
}

function canManage_(who, fm) {
  return who.role === 'admin' || (who.role === 'filmmaker' && who.fm === fm);
}

// ── 읽기 ──────────────────────────────────────────────
function list_(who) {
  const slotRows = rows_(sheet_('openSlots', SLOT_HEADERS));
  const openSlots = slotRows.map((r) => r.key);
  const resorts = {};
  slotRows.forEach((r) => {
    if (r.resort) resorts[r.key] = r.resort;
  });
  const bookings = {};
  rows_(sheet_('bookings', BOOKING_HEADERS)).forEach((r) => {
    const showPhone = canManage_(who, r.fm);
    bookings[r.key] = {
      fm: r.fm,
      date: r.date,
      time: r.time,
      name: r.name,
      phone: showPhone ? r.phone : '',
    };
  });
  return { ok: true, role: who.role, fm: who.fm, openSlots, resorts, bookings };
}

// ── 쓰기 ──────────────────────────────────────────────
function toggleSlot_(who, p) {
  if (!canManage_(who, p.fm)) return { ok: false, error: 'forbidden' };
  return withLock_(() => {
    const key = slotKey_(p.fm, p.date, p.time);
    const sh = sheet_('openSlots', SLOT_HEADERS);
    const row = findRow_(sh, key);
    if (row) {
      if (findRow_(sheet_('bookings', BOOKING_HEADERS), key)) return { ok: false, error: 'already_booked' };
      sh.deleteRow(row);
      return { ok: true, open: false };
    }
    sh.appendRow([key, p.fm, "'" + p.date, p.time, new Date(), clean_(p.resort, 30)]);
    return { ok: true, open: true };
  });
}

// 이미 열어둔 일정의 스키장만 바꾼다
function setResort_(who, p) {
  if (!canManage_(who, p.fm)) return { ok: false, error: 'forbidden' };
  return withLock_(() => {
    const sh = sheet_('openSlots', SLOT_HEADERS);
    const row = findRow_(sh, slotKey_(p.fm, p.date, p.time));
    if (!row) return { ok: false, error: 'slot_closed' };
    sh.getRange(row, SLOT_HEADERS.indexOf('resort') + 1).setValue(clean_(p.resort, 30));
    return { ok: true };
  });
}

function book_(p) {
  const name = clean_(p.name, 30);
  const phone = clean_(p.phone, 20);
  if (!name || !phone) return { ok: false, error: 'missing_fields' };
  return withLock_(() => {
    const key = slotKey_(p.fm, p.date, p.time);
    if (!findRow_(sheet_('openSlots', SLOT_HEADERS), key)) return { ok: false, error: 'slot_closed' };
    const sh = sheet_('bookings', BOOKING_HEADERS);
    if (findRow_(sh, key)) return { ok: false, error: 'already_booked' };
    sh.appendRow([key, p.fm, "'" + p.date, p.time, name, "'" + phone, new Date()]);
    return { ok: true };
  });
}

function cancel_(who, p) {
  if (!canManage_(who, p.fm)) return { ok: false, error: 'forbidden' };
  return withLock_(() => {
    const key = slotKey_(p.fm, p.date, p.time);
    const sh = sheet_('bookings', BOOKING_HEADERS);
    const row = findRow_(sh, key);
    if (row) sh.deleteRow(row);
    return { ok: true };
  });
}

// ── 도우미 ────────────────────────────────────────────
function slotKey_(fm, date, time) {
  return fm + '_' + date + '_' + time;
}

function clean_(v, max) {
  return String(v || '').replace(/[<>"'`]/g, '').trim().slice(0, max);
}

function sheet_(name, headers) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.appendRow(headers);
    sh.setFrozenRows(1);
  }
  // 예전에 만든 시트에 새 칸(예: resort)이 없으면 머리글을 채워 넣는다
  const current = sh.getRange(1, 1, 1, headers.length).getDisplayValues()[0];
  headers.forEach((h, i) => {
    if (current[i] !== h) sh.getRange(1, i + 1).setValue(h);
  });
  return sh;
}

function rows_(sh) {
  const values = sh.getDataRange().getDisplayValues();
  const headers = values.shift() || [];
  return values
    .filter((r) => r[0])
    .map((r) => Object.fromEntries(headers.map((h, i) => [h, r[i]])));
}

function findRow_(sh, key) {
  const keys = sh.getRange(1, 1, Math.max(sh.getLastRow(), 1), 1).getDisplayValues();
  for (let i = 1; i < keys.length; i++) {
    if (keys[i][0] === key) return i + 1;
  }
  return 0;
}

function withLock_(fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    return fn();
  } finally {
    lock.releaseLock();
  }
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
