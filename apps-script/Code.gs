/**
 * meeting-to-tasks：タスク表の準備と、行を足す受け口（任意）
 *
 * 使い方
 *  1. タスク表（Googleスプレッドシート）で「拡張機能 → Apps Script」を開き、このファイルを丸ごと貼って保存
 *  2. 関数 setupSheet を選んで「実行」 → 4つのシートと見出し・プルダウン・色が付く（何度実行しても既存の行は消えない）
 *  3. （コネクタが使えない時だけ）TOKEN を変えて「デプロイ → ウェブアプリ」。URL を config.json の webhook_url に入れる
 *
 * doPost に送る JSON の形
 *  {
 *    "token": "...",
 *    "tasks":     [ { "ID": "...", "タスク": "...", ... } ],   // キーは見出しの名前。無いキーは空欄
 *    "decisions": [ { ... } ],
 *    "meetings":  [ { ... } ]
 *  }
 */

// コネクタが無い時の受け口を使う場合だけ、長いランダムな文字列に変える。空のままなら受け口は動かない。
const TOKEN = '';

const SHEETS = {
  'タスク': ['ID', '登録日', '状態', 'タスク', '期日', '期日の根拠', 'プロジェクト', '何のために', 'つながるゴール',
            'やる人', '本人がやる必要', '判断の理由', 'AIの次の一手', '会議名', '会議日', '議事録リンク', '元の発言'],
  '決定事項': ['ID', '登録日', '会議名', '会議日', '決まったこと', '決めた人', 'プロジェクト', '議事録リンク'],
  '会議': ['登録日', '会議名', '会議日', '参加者', '要約', '議事録リンク', 'タスク数', '本人のタスク数'],
  '設定': ['プロジェクト', 'ゴール', '人'],
};

function setupSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  Object.keys(SHEETS).forEach(function (name) {
    const sh = ss.getSheetByName(name) || ss.insertSheet(name);
    const head = SHEETS[name];
    const current = sh.getRange(1, 1, 1, head.length).getValues()[0];
    if (current.join('') === '') {
      sh.getRange(1, 1, 1, head.length).setValues([head]);
    }
    sh.getRange(1, 1, 1, head.length).setFontWeight('bold').setBackground('#1f3a5f').setFontColor('#ffffff');
    sh.setFrozenRows(1);
  });

  const task = ss.getSheetByName('タスク');
  const col = function (label) { return SHEETS['タスク'].indexOf(label) + 1; };
  const rows = Math.max(task.getMaxRows() - 1, 1000);

  const list = function (values) {
    return SpreadsheetApp.newDataValidation().requireValueInList(values, true).setAllowInvalid(true).build();
  };
  task.getRange(2, col('状態'), rows).setDataValidation(list(['未着手', '進行中', '待ち', '完了', 'やらない']));
  task.getRange(2, col('本人がやる必要'), rows).setDataValidation(list(['要', '不要']));
  task.getRange(2, col('やる人'), rows).setDataValidation(list(['AI', '本人', '本人＋AI', '他の人：']));
  task.getRange(2, col('期日'), rows).setNumberFormat('yyyy-mm-dd');

  // 本人がやる必要＝要 の行を薄い黄色、完了を灰色に
  const all = task.getRange(2, 1, rows, SHEETS['タスク'].length);
  const needCol = columnLetter(col('本人がやる必要'));
  const stateCol = columnLetter(col('状態'));
  task.setConditionalFormatRules([
    SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied('=$' + stateCol + '2="完了"')
      .setBackground('#eeeeee').setFontColor('#888888').setRanges([all]).build(),
    SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied('=$' + needCol + '2="要"')
      .setBackground('#fff4cc').setRanges([all]).build(),
  ]);

  task.setColumnWidth(col('タスク'), 320);
  task.setColumnWidth(col('何のために'), 260);
  task.setColumnWidth(col('判断の理由'), 260);

  // 1枚目に「本人がやる必要あり・未完了」を期日順で見るシート
  const viewName = '本人のタスク';
  const view = ss.getSheetByName(viewName) || ss.insertSheet(viewName, 0);
  view.clear();
  view.getRange('A2').setFormula(
    '=IFERROR(SORT(FILTER({タスク!D2:D,タスク!E2:E,タスク!G2:G,タスク!H2:H,タスク!L2:L,タスク!C2:C,タスク!P2:P},' +
    'タスク!K2:K="要",タスク!C2:C<>"完了",タスク!C2:C<>"やらない"),2,TRUE),"本人がやる必要のあるタスクはありません")'
  );
  view.getRange(1, 1, 1, 7).setValues([['タスク', '期日', 'プロジェクト', '何のために', '判断の理由', '状態', '議事録リンク']])
    .setFontWeight('bold').setBackground('#1f3a5f').setFontColor('#ffffff');
  view.setFrozenRows(1);

  SpreadsheetApp.getUi().alert('準備できました。このシートのURLを Claude に貼ってください。');
}

function doPost(e) {
  if (!TOKEN) return json({ ok: false, error: 'TOKEN が未設定です' });
  let body;
  try { body = JSON.parse(e.postData.contents); } catch (err) { return json({ ok: false, error: 'JSON が読めません' }); }
  if (body.token !== TOKEN) return json({ ok: false, error: 'token が違います' });

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const added = {
    tasks: appendRows(ss, 'タスク', body.tasks),
    decisions: appendRows(ss, '決定事項', body.decisions),
    meetings: appendRows(ss, '会議', body.meetings),
  };
  return json({ ok: true, added: added });
}

function appendRows(ss, name, items) {
  if (!items || !items.length) return 0;
  const sh = ss.getSheetByName(name);
  const head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
  const rows = items.map(function (it) {
    return head.map(function (h) { return it[h] === undefined ? '' : String(it[h]).slice(0, 2000); });
  });
  sh.getRange(sh.getLastRow() + 1, 1, rows.length, head.length).setValues(rows);
  return rows.length;
}

function columnLetter(n) {
  let s = '';
  while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); }
  return s;
}

function json(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
