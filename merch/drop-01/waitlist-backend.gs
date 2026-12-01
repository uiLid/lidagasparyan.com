/**
 * Beyou* Drop 01 — waitlist backend (Google Apps Script + Google Sheet)
 *
 * Setup (about 5 minutes, once):
 *  1. Create a new Google Sheet, name it "Beyou Drop 01 waitlist".
 *  2. Extensions → Apps Script. Delete the sample code, paste this whole file, Save.
 *  3. In the function dropdown choose "setup" → Run → allow access (your own Google account).
 *     This creates the "Waitlist" and "Summary" tabs.
 *  4. Deploy → New deployment → type "Web app".
 *     Execute as: Me. Who has access: Anyone. → Deploy → copy the Web app URL (ends with /exec).
 *  5. Send the URL to Claude (or paste it into ENDPOINT in merch/drop-01/index.html).
 *
 * After you change this code: Deploy → Manage deployments → edit → Version: New version → Deploy
 * (the URL stays the same).
 */

const CONFIG = {
  SHEET: 'Waitlist',
  SUMMARY: 'Summary',
  SEND_CONFIRMATION: true,           // email the buyer "you're on the list"
  NOTIFY_OWNER: false,               // email yourself on every sign-up
  OWNER_EMAIL: '',                   // used when NOTIFY_OWNER is true
  SITE: 'https://lidagasparyan.com/merch/drop-01/'
};

const ITEMS = [
  ['pin_apres', 'Pin · Ապրես'],
  ['pin_jan', 'Pin · Ջան'],
  ['pin_nutakoe', 'Pin · ну такое'],
  ['pin_vsyobudet', 'Pin · всё будет'],
  ['pin_mevsme', 'Pin · me vs me'],
  ['pin_asti', 'Pin · Asti'],
  ['set6', 'Set of 6 pins ($45)'],
  ['tote', 'Pin-parking tote ($30)'],
  ['bundle', 'Bundle: tote + 6 pins + card ($65)']
];

const HEAD = ['Date', 'Name', 'Email', 'Instagram / TikTok', 'Country', 'City', 'Language',
  'Items wanted', 'How many bundles/sets', 'Comment', 'Ref code', 'Referred by', 'Referrals',
  'Best game time (s)', 'Best game moves', 'Source', 'Device']
  .concat(ITEMS.map(i => i[1]));

function setup() {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName(CONFIG.SHEET) || ss.insertSheet(CONFIG.SHEET);
  sh.getRange(1, 1, 1, HEAD.length).setValues([HEAD]).setFontWeight('bold').setBackground('#FFD23F');
  sh.setFrozenRows(1);
  sh.setColumnWidths(1, HEAD.length, 140);

  let su = ss.getSheetByName(CONFIG.SUMMARY) || ss.insertSheet(CONFIG.SUMMARY);
  su.clear();
  const w = "'" + CONFIG.SHEET + "'!";
  const rows = [['Beyou* Drop 01 — waitlist summary', ''],
    ['People on the waitlist', '=COUNTA(' + w + 'C2:C)'],
    ['Go number (paid pre-orders needed)', 50],
    ['', ''],
    ['Item', 'People who want it']];
  ITEMS.forEach((it, i) => {
    const col = columnLetter(HEAD.length - ITEMS.length + i + 1);
    rows.push([it[1], '=COUNTIF(' + w + col + '2:' + col + ',1)']);
  });
  rows.push(['', ''], ['Top countries (count)', '']);
  su.getRange(1, 1, rows.length, 2).setValues(rows);
  su.getRange(rows.length + 1, 1).setFormula('=IFERROR(QUERY(' + w + 'E2:E,"select E, count(E) where E <> \'\' group by E order by count(E) desc label count(E) \'\'",0),"")');
  su.getRange('A1').setFontWeight('bold').setFontSize(14);
  su.getRange('A5:B5').setFontWeight('bold').setBackground('#DDF0D4');
  su.setColumnWidth(1, 300); su.setColumnWidth(2, 180);
  ss.setActiveSheet(su);
}

function doGet() {
  const sh = SpreadsheetApp.getActive().getSheetByName(CONFIG.SHEET);
  return json({ ok: true, total: sh ? Math.max(0, sh.getLastRow() - 1) : 0 });
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const d = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (d.website) return json({ ok: true, position: 0 });          // honeypot: bots fill it
    const sh = SpreadsheetApp.getActive().getSheetByName(CONFIG.SHEET);
    if (!sh) return json({ ok: false, error: 'Run setup() first' });
    if (d.action === 'score') return score(sh, d);
    return join(sh, d);
  } catch (err) {
    return json({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

function join(sh, d) {
  const email = clean(d.email, 120).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ ok: false, error: 'email' });
  const items = Array.isArray(d.items) ? d.items.filter(k => ITEMS.some(i => i[0] === k)) : [];
  const flags = ITEMS.map(i => (items.indexOf(i[0]) > -1 ? 1 : ''));
  const labels = ITEMS.filter(i => items.indexOf(i[0]) > -1).map(i => i[1]).join(', ');
  const data = sh.getDataRange().getValues();
  const iEmail = HEAD.indexOf('Email'), iCode = HEAD.indexOf('Ref code');

  for (let r = 1; r < data.length; r++) {            // already on the list → update choices
    if (String(data[r][iEmail]).toLowerCase() === email) {
      const row = data[r];
      row[HEAD.indexOf('Items wanted')] = labels || row[HEAD.indexOf('Items wanted')];
      if (items.length) flags.forEach((f, k) => (row[HEAD.length - ITEMS.length + k] = f));
      sh.getRange(r + 1, 1, 1, HEAD.length).setValues([row]);
      return json({ ok: true, position: r, code: row[iCode], total: data.length - 1, existing: true });
    }
  }

  const code = makeCode(data, iCode);
  const ref = clean(d.ref, 12).toUpperCase();
  const row = [new Date(), clean(d.name, 80), email, clean(d.social, 80), clean(d.country, 60),
    clean(d.city, 60), clean(d.lang, 5), labels, clean(d.qty, 10), clean(d.comment, 400), code,
    ref, 0, '', '', clean(d.source, 120), clean(d.ua, 160)].concat(flags);
  sh.appendRow(row);

  if (ref) {                                          // credit the friend who shared the link
    const iRefs = HEAD.indexOf('Referrals');
    for (let r = 1; r < data.length; r++) {
      if (String(data[r][iCode]) === ref) {
        sh.getRange(r + 1, iRefs + 1).setValue((Number(data[r][iRefs]) || 0) + 1);
        break;
      }
    }
  }
  const position = data.length;                       // header row + previous rows
  if (CONFIG.SEND_CONFIRMATION) confirm(email, clean(d.name, 80), position, code, clean(d.lang, 5));
  if (CONFIG.NOTIFY_OWNER && CONFIG.OWNER_EMAIL) {
    MailApp.sendEmail(CONFIG.OWNER_EMAIL, 'Drop 01 waitlist #' + position, email + '\n' + labels);
  }
  return json({ ok: true, position: position, code: code, total: position });
}

function score(sh, d) {
  const email = clean(d.email, 120).toLowerCase();
  const t = Number(d.time), m = Number(d.moves);
  if (!email || !(t > 0) || !(m > 0)) return json({ ok: false, error: 'score' });
  const data = sh.getDataRange().getValues();
  const iEmail = HEAD.indexOf('Email'), iT = HEAD.indexOf('Best game time (s)'), iM = HEAD.indexOf('Best game moves');
  for (let r = 1; r < data.length; r++) {
    if (String(data[r][iEmail]).toLowerCase() === email && String(data[r][HEAD.indexOf('Ref code')]) === String(d.code)) {
      const best = Number(data[r][iT]);
      if (!best || t < best) {
        sh.getRange(r + 1, iT + 1).setValue(Math.round(t));
        sh.getRange(r + 1, iM + 1).setValue(Math.round(m));
      }
      return json({ ok: true });
    }
  }
  return json({ ok: false, error: 'not found' });
}

function confirm(email, name, pos, code, lang) {
  const ru = lang === 'ru';
  const link = CONFIG.SITE + '?ref=' + code;
  const subject = ru ? 'Ты в списке Drop 01 · Beyou*' : "You're on the Drop 01 list · Beyou*";
  const body = ru
    ? 'Привет' + (name ? ', ' + name : '') + '!\n\nТы №' + pos + ' в листе ожидания Drop 01 «Ապրես».\n' +
      'Когда откроется предзаказ, ты узнаешь первым и получишь раннюю цену.\n\n' +
      'Поделись ссылкой с другом: ' + link + '\n\nBeyou* · Yerevan · @be_you_ux'
    : 'Hi' + (name ? ' ' + name : '') + '!\n\nYou are #' + pos + ' on the Drop 01 "Ապրես" waitlist.\n' +
      'When the pre-order opens you will hear first and get the early price.\n\n' +
      'Share your link with a friend: ' + link + '\n\nBeyou* · Yerevan · @be_you_ux';
  try { MailApp.sendEmail(email, subject, body, { name: 'Beyou*' }); } catch (e) {}
}

function makeCode(data, iCode) {
  const used = {}; for (let r = 1; r < data.length; r++) used[data[r][iCode]] = 1;
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let c; do { c = ''; for (let i = 0; i < 6; i++) c += abc[Math.floor(Math.random() * abc.length)]; } while (used[c]);
  return c;
}
function clean(v, n) {
  let s = String(v == null ? '' : v).replace(/[\r\n\t]+/g, ' ').trim().slice(0, n);
  if (/^[=+\-@]/.test(s)) s = "'" + s;               // stop formulas being injected into the sheet
  return s;
}
function columnLetter(n) { let s = ''; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; }
function json(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
