/**
 * 레코 홈페이지 견적 요청 접수 (Google Apps Script)
 * 요청을 구글 시트에 저장한 뒤 메일로 알립니다.
 *
 * 1. script.google.com 에서 새 프로젝트를 만들고 이 코드를 붙여 넣습니다.
 * 2. 함수 목록에서 setup 을 골라 실행하고 권한을 허용합니다. 시험 메일이 옵니다.
 * 3. 배포 > 새 배포 > 웹 앱. 실행 사용자는 "나", 액세스 권한은 "모든 사용자".
 * 4. 나온 주소(https://script.google.com/macros/s/.../exec)를 index.html 의 form action 에 넣습니다.
 *
 * 코드를 고치면 배포 > 배포 관리 > 수정 > 새 버전으로 올려야 반영됩니다. 주소는 그대로입니다.
 */
var MAIL_TO = 'recycleeco@naver.com';
var KEEP_DAYS = 365;
var FIELDS = ['폐기물 종류', '한 번에 나오는 양', '배출 주기', '사업장 위치', '회사명과 담당자', '연락처', '더 알려 주실 내용'];
var OPTIONAL = '더 알려 주실 내용';
var CONSTRUCTION = /(건설|건축)\s*폐기물|폐\s*콘크리트|폐\s*아스콘/;

/* 처음 한 번 직접 실행합니다. */
function setup() {
  var sheet = getSheet_();
  MailApp.sendEmail(MAIL_TO, '[레코 홈페이지] 견적 요청 메일 연결 확인', '이 메일이 보이면 정상입니다.\n\n접수 내역 시트: ' + sheet.getParent().getUrl());
}

function doPost(e) {
  try {
    var p = (e && e.parameter) || {};
    if (p._honey) return reply_(true); // 자동 입력 프로그램

    var values = FIELDS.map(function (name) { return String(p[name] || '').trim().slice(0, 2000); });
    var missing = FIELDS.some(function (name, i) { return name !== OPTIONAL && !values[i]; });
    if (missing) return reply_(false, '빈 항목이 있습니다.');
    if (CONSTRUCTION.test(values[0])) return reply_(false, '건설폐기물은 취급하지 않습니다.');

    save_(values);
    mail_(values);
    return reply_(true);
  } catch (error) {
    console.error(error);
    return reply_(false, '접수 중 오류가 났습니다.');
  }
}

function save_(values) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var sheet = getSheet_();
    removeOld_(sheet);
    // 앞의 ' 는 전화번호의 0이 사라지거나 입력값이 수식으로 실행되는 것을 막는다
    sheet.appendRow([new Date()].concat(values.map(function (v) { return v ? "'" + v : ''; })));
    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }
}

/* 보관 기간이 지난 접수 내역을 지운다. 오래된 것이 위에 있다. */
function removeOld_(sheet) {
  var rows = sheet.getLastRow() - 1;
  if (rows < 1) return;
  var limit = Date.now() - KEEP_DAYS * 24 * 60 * 60 * 1000;
  var dates = sheet.getRange(2, 1, rows, 1).getValues();
  var old = 0;
  while (old < rows && dates[old][0] instanceof Date && dates[old][0].getTime() < limit) old++;
  if (old) sheet.deleteRows(2, old);
}

function mail_(values) {
  var cycle = values[2] === '정기적으로' ? '정기' : '한 번';
  var subject = ('[견적 요청] ' + values[1] + ', ' + cycle + ' / ' + values[0] + ' / ' + values[3]).replace(/\s+/g, ' ').slice(0, 200);
  var text = FIELDS.map(function (name, i) { return name + ': ' + (values[i] || '-'); }).join('\n');
  var rows = FIELDS.map(function (name, i) {
    return '<tr><th style="padding:10px 16px 10px 0;text-align:left;vertical-align:top;white-space:nowrap;border-bottom:1px solid #dde1ea">' + name +
      '</th><td style="padding:10px 0;border-bottom:1px solid #dde1ea">' + escape_(values[i] || '-').replace(/\n/g, '<br>') + '</td></tr>';
  }).join('');
  MailApp.sendEmail({
    to: MAIL_TO,
    subject: subject,
    body: text,
    htmlBody: '<table style="border-collapse:collapse;font-size:15px;line-height:1.6;color:#1d2c59">' + rows + '</table>',
    name: '레코 홈페이지'
  });
}

function getSheet_() {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty('SHEET_ID');
  if (id) return SpreadsheetApp.openById(id).getSheets()[0];
  var book = SpreadsheetApp.create('레코 견적 요청 접수');
  props.setProperty('SHEET_ID', book.getId());
  var sheet = book.getSheets()[0];
  sheet.appendRow(['접수 시각'].concat(FIELDS));
  sheet.setFrozenRows(1);
  return sheet;
}

function escape_(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function reply_(ok, message) {
  return ContentService.createTextOutput(JSON.stringify({ success: ok, message: message || '' })).setMimeType(ContentService.MimeType.JSON);
}
