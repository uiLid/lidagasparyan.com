/**
 * Beyou* Drop 01 — waitlist + emails (Google Apps Script + Google Sheet)
 *
 * SETUP (about 5 minutes, once). Do it in the Google account you want emails to come FROM.
 *  1. Create a new Google Sheet, name it "Beyou Drop 01 waitlist".
 *  2. Extensions → Apps Script. Delete the sample code, paste this whole file, Save (disk icon).
 *  3. In the function dropdown at the top choose "setup" → Run → Review permissions → your account
 *     → Advanced → Go to project → Allow. This creates the tabs Waitlist, Emails, Settings, Summary
 *     and an hourly timer that sends the follow-up emails.
 *  4. Deploy → New deployment → gear icon → Web app.
 *     Execute as: Me.  Who has access: Anyone.  → Deploy → copy the Web app URL (ends with /exec).
 *  5. Paste the URL into Settings → WEB_APP_URL in the sheet, and send it to Claude
 *     (it goes into ENDPOINT in merch/drop-01/index.html).
 *
 * EVERYDAY USE (menu "Beyou*" appears in the sheet after reload)
 *  - Edit any email text on the Emails tab. Keep the {{placeholders}}.
 *  - "Send test of an email to me" — preview any email in your inbox.
 *  - "Send broadcast to the whole waitlist" — for pre-order news (soon / open / progress / last call / made it / refund).
 *    Big lists are sent in batches: Gmail allows about 100 emails a day on a free account
 *    (1,500 on Google Workspace). The rest go out automatically over the next days.
 *
 * After you change this code: Deploy → Manage deployments → pencil → Version: New version → Deploy.
 */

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
  'Best game time (s)', 'Best game moves', 'Source', 'Device', 'Emails sent', 'Queue', 'Unsubscribed']
  .concat(ITEMS.map(i => i[1]));

// Automatic emails: id → days after sign-up (0 = right away)
const SEQUENCE = [['welcome', 0], ['story', 2], ['friends', 5]];

// ---------- setup ----------
function setup() {
  const ss = SpreadsheetApp.getActive();
  const sh = ss.getSheetByName('Waitlist') || ss.insertSheet('Waitlist');
  sh.getRange(1, 1, 1, HEAD.length).setValues([HEAD]).setFontWeight('bold').setBackground('#FFD23F');
  sh.setFrozenRows(1);
  sh.setColumnWidths(1, HEAD.length, 140);

  const st = ss.getSheetByName('Settings') || ss.insertSheet('Settings');
  if (st.getLastRow() < 2) {
    st.getRange(1, 1, 9, 3).setValues([
      ['Setting', 'Value', 'What it is'],
      ['WEB_APP_URL', '', 'Paste the Web app URL (ends with /exec) after Deploy'],
      ['SITE', 'https://lidagasparyan.com/merch/drop-01/', 'Waitlist page'],
      ['PREORDER_LINK', 'https://lidagasparyan.com/merch/drop-01/', 'Checkout link when the pre-order opens (Gumroad etc.)'],
      ['ORDERS', 0, 'Paid pre-orders so far (for the progress email)'],
      ['GO', 50, 'Go number: orders needed to start production'],
      ['SENDER_NAME', 'Lida from Beyou*', 'Name people see in their inbox'],
      ['OWNER_EMAIL', Session.getActiveUser().getEmail(), 'Where tests and new sign-up alerts go'],
      ['NOTIFY_OWNER', false, 'TRUE = email me on every new sign-up']
    ]);
    st.getRange('A1:C1').setFontWeight('bold').setBackground('#FFD23F');
    st.setColumnWidth(1, 160); st.setColumnWidth(2, 380); st.setColumnWidth(3, 420);
  }

  const em = ss.getSheetByName('Emails') || ss.insertSheet('Emails');
  if (em.getLastRow() < 2) {
    const cols = ['id', 'when', 'lang', 'subject', 'preheader', 'body', 'button text', 'button link'];
    em.getRange(1, 1, 1, cols.length).setValues([cols]).setFontWeight('bold').setBackground('#FFD23F');
    em.getRange(2, 1, EMAILS.length, cols.length).setValues(EMAILS);
    em.setFrozenRows(1);
    em.setColumnWidth(4, 280); em.setColumnWidth(5, 240); em.setColumnWidth(6, 620);
    em.getRange(2, 6, EMAILS.length, 1).setWrap(true);
  }

  summary_(ss);
  ScriptApp.getProjectTriggers().forEach(t => { if (t.getHandlerFunction() === 'hourly') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('hourly').timeBased().everyHours(1).create();
  ss.setActiveSheet(ss.getSheetByName('Summary'));
}

function summary_(ss) {
  const su = ss.getSheetByName('Summary') || ss.insertSheet('Summary');
  su.clear();
  const w = "'Waitlist'!";
  const rows = [['Beyou* Drop 01 — waitlist summary', ''],
    ['People on the waitlist', '=COUNTA(' + w + 'C2:C)'],
    ['Unsubscribed', '=COUNTIF(' + w + col_(HEAD.indexOf('Unsubscribed') + 1) + '2:' + col_(HEAD.indexOf('Unsubscribed') + 1) + ',TRUE)'],
    ['Joined from a friend’s link', '=COUNTIF(' + w + 'L2:L,"?*")'],
    ['', ''], ['Item', 'People who want it']];
  ITEMS.forEach((it, i) => {
    const c = col_(HEAD.length - ITEMS.length + i + 1);
    rows.push([it[1], '=COUNTIF(' + w + c + '2:' + c + ',1)']);
  });
  rows.push(['', ''], ['Top countries', '']);
  su.getRange(1, 1, rows.length, 2).setValues(rows);
  su.getRange(rows.length + 1, 1).setFormula('=IFERROR(QUERY(' + w + 'E2:E,"select E, count(E) where E <> \'\' group by E order by count(E) desc label count(E) \'\'",0),"")');
  su.getRange('A1').setFontWeight('bold').setFontSize(14);
  su.getRange('A6:B6').setFontWeight('bold').setBackground('#DDF0D4');
  su.setColumnWidth(1, 300); su.setColumnWidth(2, 180);
}

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Beyou*')
    .addItem('Send test of an email to me', 'menuTest')
    .addItem('Send broadcast to the whole waitlist', 'menuBroadcast')
    .addItem('Send queued emails now', 'hourly')
    .addSeparator()
    .addItem('Rebuild Summary tab', 'menuSummary')
    .addToUi();
}
function menuSummary() { summary_(SpreadsheetApp.getActive()); }

function menuTest() {
  const ui = SpreadsheetApp.getUi();
  const r = ui.prompt('Send a test', 'Email id (welcome, story, friends, soon, open, progress, last, made, refund) and language, e.g.  welcome ru', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  const p = r.getResponseText().trim().split(/\s+/);
  const person = { name: 'Lida', email: setting_('OWNER_EMAIL'), lang: p[1] || 'en', position: 37, code: 'TEST01', items: 'Bundle: tote + 6 pins + card ($65)' };
  const ok = send_(p[0], person);
  ui.alert(ok ? 'Sent to ' + person.email : 'No email with id "' + p[0] + '"');
}

function menuBroadcast() {
  const ui = SpreadsheetApp.getUi();
  const r = ui.prompt('Broadcast to the waitlist', 'Email id to send to everyone (soon, open, progress, last, made, refund):', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  const id = r.getResponseText().trim();
  if (!template_(id, 'en')) { ui.alert('No email with id "' + id + '"'); return; }
  const sure = ui.alert('Send "' + id + '" to everyone on the waitlist who is not unsubscribed?', ui.ButtonSet.YES_NO);
  if (sure !== ui.Button.YES) return;
  const sh = sheet_(), data = sh.getDataRange().getValues();
  const iQ = HEAD.indexOf('Queue'), iU = HEAD.indexOf('Unsubscribed'), iS = HEAD.indexOf('Emails sent');
  let n = 0;
  for (let r2 = 1; r2 < data.length; r2++) {
    if (data[r2][iU] === true || String(data[r2][iS]).split(',').indexOf(id) > -1) continue;
    const q = String(data[r2][iQ] || '').split(',').filter(Boolean);
    if (q.indexOf(id) < 0) { q.push(id); sh.getRange(r2 + 1, iQ + 1).setValue(q.join(',')); n++; }
  }
  hourly();
  ui.alert(n + ' people queued. Sent now: as many as today’s Gmail limit allows (' + MailApp.getRemainingDailyQuota() + ' left today). The rest go out automatically every hour/day.');
}

// ---------- web endpoints ----------
function doGet(e) {
  const p = (e && e.parameter) || {};
  if (p.unsub) return unsubscribe_(p.unsub, p.k);
  const sh = sheet_();
  return json_({ ok: true, total: sh ? Math.max(0, sh.getLastRow() - 1) : 0 });
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const d = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (d.website) return json_({ ok: true, position: 0 });          // honeypot: bots fill it
    const sh = sheet_();
    if (!sh) return json_({ ok: false, error: 'Run setup() first' });
    if (d.action === 'score') return score_(sh, d);
    return join_(sh, d);
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

function join_(sh, d) {
  const email = clean_(d.email, 120).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json_({ ok: false, error: 'email' });
  const items = Array.isArray(d.items) ? d.items.filter(k => ITEMS.some(i => i[0] === k)) : [];
  const flags = ITEMS.map(i => (items.indexOf(i[0]) > -1 ? 1 : ''));
  const labels = ITEMS.filter(i => items.indexOf(i[0]) > -1).map(i => i[1]).join(', ');
  const data = sh.getDataRange().getValues();
  const iEmail = HEAD.indexOf('Email'), iCode = HEAD.indexOf('Ref code');

  for (let r = 1; r < data.length; r++) {            // already on the list → update choices
    if (String(data[r][iEmail]).toLowerCase() === email) {
      const row = data[r];
      if (items.length) {
        row[HEAD.indexOf('Items wanted')] = labels;
        flags.forEach((f, k) => (row[HEAD.length - ITEMS.length + k] = f));
      }
      row[HEAD.indexOf('Unsubscribed')] = '';
      sh.getRange(r + 1, 1, 1, HEAD.length).setValues([row]);
      return json_({ ok: true, position: r, code: row[iCode], total: data.length - 1, existing: true });
    }
  }

  const code = makeCode_(data, iCode);
  const ref = clean_(d.ref, 12).toUpperCase();
  const row = [new Date(), clean_(d.name, 80), email, clean_(d.social, 80), clean_(d.country, 60),
    clean_(d.city, 60), d.lang === 'ru' ? 'ru' : 'en', labels, clean_(d.qty, 10), clean_(d.comment, 400), code,
    ref, 0, '', '', clean_(d.source, 120), clean_(d.ua, 160), '', '', ''].concat(flags);
  sh.appendRow(row);
  const position = data.length;

  if (ref) {                                          // credit the friend who shared the link
    const iRefs = HEAD.indexOf('Referrals');
    for (let r = 1; r < data.length; r++) {
      if (String(data[r][iCode]) === ref) { sh.getRange(r + 1, iRefs + 1).setValue((Number(data[r][iRefs]) || 0) + 1); break; }
    }
  }

  const person = { row: position + 1, name: row[1], email: email, lang: row[6], position: position, code: code, items: labels };
  if (send_('welcome', person)) markSent_(sh, position + 1, 'welcome');
  if (String(setting_('NOTIFY_OWNER')).toUpperCase() === 'TRUE' && setting_('OWNER_EMAIL')) {
    MailApp.sendEmail(setting_('OWNER_EMAIL'), 'Drop 01 waitlist #' + position + ' · ' + row[4], email + '\n' + labels + '\n' + row[9]);
  }
  return json_({ ok: true, position: position, code: code, total: position });
}

function score_(sh, d) {
  const email = clean_(d.email, 120).toLowerCase();
  const t = Number(d.time), m = Number(d.moves);
  if (!email || !(t > 0) || !(m > 0)) return json_({ ok: false, error: 'score' });
  const data = sh.getDataRange().getValues();
  const iEmail = HEAD.indexOf('Email'), iT = HEAD.indexOf('Best game time (s)'), iM = HEAD.indexOf('Best game moves'), iC = HEAD.indexOf('Ref code');
  for (let r = 1; r < data.length; r++) {
    if (String(data[r][iEmail]).toLowerCase() === email && String(data[r][iC]) === String(d.code)) {
      const best = Number(data[r][iT]);
      if (!best || t < best) { sh.getRange(r + 1, iT + 1).setValue(Math.round(t)); sh.getRange(r + 1, iM + 1).setValue(Math.round(m)); }
      return json_({ ok: true });
    }
  }
  return json_({ ok: false, error: 'not found' });
}

function unsubscribe_(email, k) {
  const sh = sheet_(), data = sh.getDataRange().getValues();
  const iE = HEAD.indexOf('Email'), iC = HEAD.indexOf('Ref code'), iU = HEAD.indexOf('Unsubscribed');
  let ok = false;
  for (let r = 1; r < data.length; r++) {
    if (String(data[r][iE]).toLowerCase() === String(email).toLowerCase() && String(data[r][iC]) === String(k)) {
      sh.getRange(r + 1, iU + 1).setValue(true); ok = true; break;
    }
  }
  return HtmlService.createHtmlOutput('<div style="font-family:Arial,sans-serif;max-width:420px;margin:60px auto;text-align:center">' +
    '<h2>' + (ok ? 'You’re unsubscribed / Вы отписаны' : 'Link not found') + '</h2>' +
    '<p>' + (ok ? 'No more Drop 01 emails. Changed your mind? Join again on the website.' : 'Write to @be_you_ux on Instagram and we will remove you.') + '</p></div>')
    .setTitle('Beyou*');
}

// ---------- sending ----------
function hourly() {
  const sh = sheet_(); if (!sh) return;
  const data = sh.getDataRange().getValues(), now = Date.now();
  const iS = HEAD.indexOf('Emails sent'), iQ = HEAD.indexOf('Queue'), iU = HEAD.indexOf('Unsubscribed');
  for (let r = 1; r < data.length; r++) {
    if (MailApp.getRemainingDailyQuota() < 5) return;         // keep a small reserve for new sign-ups
    const row = data[r];
    if (row[iU] === true || !row[HEAD.indexOf('Email')]) continue;
    const sent = String(row[iS] || '').split(',').filter(Boolean);
    const person = personFromRow_(row, r + 1);
    // 1) automatic sequence
    for (const [id, days] of SEQUENCE) {
      if (sent.indexOf(id) > -1) continue;
      if (now - new Date(row[0]).getTime() < days * 864e5) break;
      if (send_(id, person)) { sent.push(id); sh.getRange(r + 1, iS + 1).setValue(sent.join(',')); }
      break;                                                   // max one sequence email per person per hour
    }
    // 2) broadcasts in the queue
    let q = String(row[iQ] || '').split(',').filter(Boolean);
    while (q.length && MailApp.getRemainingDailyQuota() >= 5) {
      const id = q.shift();
      if (sent.indexOf(id) < 0 && send_(id, person)) sent.push(id);
      sh.getRange(r + 1, iS + 1).setValue(sent.join(','));
      sh.getRange(r + 1, iQ + 1).setValue(q.join(','));
    }
  }
}

function send_(id, p) {
  const lang = p.lang === 'ru' ? 'ru' : 'en';
  const t = template_(id, lang) || template_(id, 'en');
  if (!t) return false;
  const site = setting_('SITE');
  const unsub = setting_('WEB_APP_URL') ? setting_('WEB_APP_URL') + '?unsub=' + encodeURIComponent(p.email) + '&k=' + encodeURIComponent(p.code) : site;
  const vars = {
    name: p.name || (lang === 'ru' ? 'друг' : 'friend'),
    position: p.position, items: p.items || (lang === 'ru' ? 'пока не выбрано' : 'nothing picked yet'),
    ref_link: site + '?ref=' + p.code, game_link: site + '?play=' + p.code + '&n=' + p.position, site: site,
    preorder_link: setting_('PREORDER_LINK'), orders: setting_('ORDERS'), go: setting_('GO'),
    left: Math.max(0, Number(setting_('GO')) - Number(setting_('ORDERS'))), unsub_link: unsub
  };
  const fill = s => String(s || '').replace(/\{\{(\w+)\}\}/g, (m, k) => (vars[k] !== undefined ? vars[k] : m));
  const subject = fill(t.subject), body = fill(t.body), btnText = fill(t.btnText), btnLink = fill(t.btnLink);
  try {
    MailApp.sendEmail({
      to: p.email, subject: subject, name: setting_('SENDER_NAME') || 'Beyou*',
      body: body + (btnLink ? '\n\n' + btnText + ': ' + btnLink : '') + '\n\n—\n' + (lang === 'ru' ? 'Отписаться: ' : 'Unsubscribe: ') + unsub,
      htmlBody: html_(fill(t.preheader), body, btnText, btnLink, unsub, lang)
    });
    return true;
  } catch (e) { console.error(e); return false; }
}

function html_(pre, body, btnText, btnLink, unsub, lang) {
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const link = s => s.replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" style="color:#2F5BEA">$1</a>');
  const blocks = body.split(/\n\s*\n/).map(b => {
    const lines = b.split('\n'), isLi = l => /^\s*[-•]\s+/.test(l);
    const first = lines.findIndex(isLi);
    if (first > -1 && lines.slice(first).every(isLi)) {
      const lead = first > 0 ? '<p style="margin:0 0 8px">' + link(esc(lines.slice(0, first).join('\n'))).replace(/\n/g, '<br>') + '</p>' : '';
      return lead + '<ul style="margin:0 0 16px 20px;padding:0">' + lines.slice(first).map(l => '<li style="margin:0 0 6px">' + link(esc(l.replace(/^\s*[-•]\s+/, ''))) + '</li>').join('') + '</ul>';
    }
    return '<p style="margin:0 0 16px">' + link(esc(b)).replace(/\n/g, '<br>') + '</p>';
  }).join('');
  const btn = btnLink ? '<p style="margin:8px 0 24px"><a href="' + esc(btnLink) + '" style="display:inline-block;background:#141414;color:#FFD23F;text-decoration:none;font-weight:bold;padding:14px 26px;border-radius:999px">' + esc(btnText || 'Open') + '</a></p>' : '';
  return '<div style="display:none;max-height:0;overflow:hidden">' + esc(pre) + '</div>' +
    '<div style="background:#FFF6E6;padding:24px 12px;font-family:Arial,Helvetica,sans-serif;color:#141414">' +
    '<div style="max-width:520px;margin:0 auto;background:#ffffff;border:2px solid #141414;border-radius:20px;overflow:hidden">' +
    '<div style="background:#FFD23F;padding:18px 24px;font-size:24px;font-weight:bold">Beyou<span style="color:#6AB658">*</span>' +
    '<span style="float:right;font-size:12px;letter-spacing:2px;margin-top:8px">DROP 01</span></div>' +
    '<div style="padding:24px;font-size:16px;line-height:1.55">' + blocks + btn + '</div></div>' +
    '<p style="max-width:520px;margin:14px auto 0;font-size:12px;color:#777;text-align:center">Beyou* · Yerevan · @be_you_ux<br>' +
    '<a href="' + esc(unsub) + '" style="color:#777">' + (lang === 'ru' ? 'Отписаться' : 'Unsubscribe') + '</a></p></div>';
}

// ---------- helpers ----------
function template_(id, lang) {
  const em = SpreadsheetApp.getActive().getSheetByName('Emails'); if (!em) return null;
  const rows = em.getDataRange().getValues();
  for (let r = 1; r < rows.length; r++) {
    if (rows[r][0] === id && rows[r][2] === lang) return { subject: rows[r][3], preheader: rows[r][4], body: rows[r][5], btnText: rows[r][6], btnLink: rows[r][7] };
  }
  return null;
}
function personFromRow_(row, rowNum) {
  return { row: rowNum, name: row[1], email: row[2], lang: row[6], position: rowNum - 1, code: row[HEAD.indexOf('Ref code')], items: row[HEAD.indexOf('Items wanted')] };
}
function markSent_(sh, rowNum, id) {
  const c = sh.getRange(rowNum, HEAD.indexOf('Emails sent') + 1);
  const s = String(c.getValue() || '').split(',').filter(Boolean); if (s.indexOf(id) < 0) s.push(id); c.setValue(s.join(','));
}
let SETTINGS_;
function setting_(k) {
  if (!SETTINGS_) {
    SETTINGS_ = {};
    const st = SpreadsheetApp.getActive().getSheetByName('Settings');
    if (st) st.getDataRange().getValues().forEach(r => (SETTINGS_[r[0]] = r[1]));
  }
  return SETTINGS_[k] === undefined ? '' : SETTINGS_[k];
}
function sheet_() { return SpreadsheetApp.getActive().getSheetByName('Waitlist'); }
function makeCode_(data, iCode) {
  const used = {}; for (let r = 1; r < data.length; r++) used[data[r][iCode]] = 1;
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let c; do { c = ''; for (let i = 0; i < 6; i++) c += abc[Math.floor(Math.random() * abc.length)]; } while (used[c]);
  return c;
}
function clean_(v, n) {
  let s = String(v == null ? '' : v).replace(/[\r\n\t]+/g, ' ').trim().slice(0, n);
  if (/^[=+\-@]/.test(s)) s = "'" + s;               // stop formulas being injected into the sheet
  return s;
}
function col_(n) { let s = ''; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; }
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

// ---------- email texts (copied into the Emails tab by setup; edit them there) ----------
// [id, when, lang, subject, preheader, body, button text, button link]
const EMAILS = [
['welcome', 'right after sign-up', 'en', 'You’re #{{position}} on the Drop 01 list ✳', 'Your spot is saved. Here’s what happens next.',
`Hi {{name}},

You’re in. You are number {{position}} on the Beyou* Drop 01 “Ապրես” waitlist.

What you picked: {{items}}

What happens next:
- We open the pre-order for 2 weeks. You hear first and get the early price.
- We make the pins when 50 paid orders come in. If we don’t get there, everyone gets a full refund.
- Your order ships from Yerevan in one flat pouch, tracked.

Want to move up the list? Send this link to a friend:
{{ref_link}}

And while you wait, beat your Pin Match time.

Ապրես (that means “well done”),
Lida`, 'Play Pin Match', '{{game_link}}'],

['welcome', 'right after sign-up', 'ru', 'Ты №{{position}} в листе Drop 01 ✳', 'Место за тобой. Вот что будет дальше.',
`Привет, {{name}}!

Ты в списке: номер {{position}} в листе ожидания Beyou* Drop 01 «Ապրես».

Что ты выбрал(а): {{items}}

Что дальше:
- Мы откроем предзаказ на 2 недели. Ты узнаешь первым и получишь раннюю цену.
- Значки делаем, когда наберётся 50 оплаченных заказов. Если не наберём — всем вернём деньги.
- Заказ приедет из Еревана в плоском пакете, с трекингом.

Хочешь подняться в списке? Отправь эту ссылку другу:
{{ref_link}}

А пока ждёшь, побей свой рекорд в Pin Match.

Ապրես (это «молодец» по-армянски),
Лида`, 'Играть в Pin Match', '{{game_link}}'],

['story', '2 days after sign-up', 'en', 'Why six pins say “well done”', 'The story behind Drop 01 and Asti.',
`Hi {{name}},

Quick story. I’m Lida, a designer in Yerevan. I speak three languages in one sentence, and the phrases I love most don’t exist on any merch I can buy. So I made them.

Drop 01 is six of them:
- Ապրես: “well done”. Armenian praise for anything, from a project to a good dinner.
- Ջան: “dear”. Add it to a name and the person feels loved. Our Ջան pin is a pomegranate, of course.
- ну такое: the polite Russian “meh”.
- всё будет: “it will all be fine”.
- me vs me: the only competition that matters.
- Asti: our asterisk. A footnote that says “there is more to me”.

Each design is made once, 150 pieces, and never reprinted. Every drop brings a new character, so the collection grows with you.

Which one is most you? Hit reply and tell me. I read every answer.

Lida`, 'See the pins', '{{site}}'],

['story', '2 days after sign-up', 'ru', 'Почему шесть значков говорят «молодец»', 'История Drop 01 и Asti.',
`Привет, {{name}}!

Коротко о том, откуда всё. Я Лида, дизайнер из Еревана. Говорю на трёх языках в одном предложении, и самых любимых фраз нет ни на одном мерче. Поэтому я их сделала.

В Drop 01 их шесть:
- Ապրես: «молодец». Армянская похвала за что угодно, от проекта до ужина.
- Ջան: «дорогой/дорогая». Добавь к имени — и человеку тепло. Значок Ջան, конечно, в форме граната.
- ну такое: вежливое «так себе».
- всё будет: и этого иногда достаточно.
- me vs me: единственное соревнование, которое имеет значение.
- Asti: наша звёздочка. Сноска, которая говорит: «во мне есть больше».

Каждый дизайн выпускается один раз, 150 штук, без допечатки. В каждом дропе — новый персонаж, так что коллекция растёт вместе с тобой.

Какой из них больше всего про тебя? Ответь на это письмо — я читаю всё.

Лида`, 'Посмотреть значки', '{{site}}'],

['friends', '5 days after sign-up', 'en', 'Bring one friend, move up the list', 'Plus: what should Drop 02 say?',
`Hi {{name}},

Two small things before the pre-order opens.

1. Your personal link: {{ref_link}}
Every friend who joins with it moves you up the list. The first 50 people on the list get the early price.

2. Drop 02 is in the works, with a new character called Bloom. What phrase should be on it? Armenian, Russian, English, or all three mixed. Reply with your idea. If we use it, the pin is yours for free.

Lida`, 'Share my link', '{{ref_link}}'],

['friends', '5 days after sign-up', 'ru', 'Приведи друга — поднимись в списке', 'И ещё: что написать на Drop 02?',
`Привет, {{name}}!

Две вещи до открытия предзаказа.

1. Твоя личная ссылка: {{ref_link}}
Каждый друг, который придёт по ней, поднимает тебя в списке. Первые 50 человек получат раннюю цену.

2. Мы уже готовим Drop 02 с новым персонажем Bloom. Какая фраза должна быть на значке? Армянская, русская, английская или всё вперемешку. Ответь на письмо. Если возьмём твою — значок тебе бесплатно.

Лида`, 'Поделиться ссылкой', '{{ref_link}}'],

['soon', 'broadcast: 2 days before pre-order', 'en', 'Pre-order opens in 48 hours', 'Early price for the waitlist only.',
`Hi {{name}},

Drop 01 “Ապրես” pre-order opens in 48 hours. You’ll get the link first, with the early price, before we post it anywhere.

You told us you want: {{items}}

Set a reminder. 150 of each design, never reprinted.

Lida`, 'See Drop 01', '{{site}}'],

['soon', 'broadcast: 2 days before pre-order', 'ru', 'Предзаказ через 48 часов', 'Ранняя цена только для листа ожидания.',
`Привет, {{name}}!

Через 48 часов откроем предзаказ Drop 01 «Ապրես». Ты получишь ссылку первым, по ранней цене, раньше чем мы где-то это опубликуем.

Ты выбрал(а): {{items}}

Поставь напоминание. 150 штук каждого дизайна, без допечатки.

Лида`, 'Посмотреть Drop 01', '{{site}}'],

['open', 'broadcast: pre-order day', 'en', 'It’s open: Drop 01 at the early price', 'Your link is inside. 2 weeks only.',
`Hi {{name}},

The Drop 01 pre-order is open, and you get the early price.

- Bundle (tote + 6 pins + collector card): $65
- Set of 6 on a numbered card: $45
- Pin-parking tote: $30
- Single pin: $10

How it works: you pay now, we start production when we reach {{go}} orders. If we don’t, you get a full refund. Orders ship from Yerevan.

The pre-order closes in 2 weeks.

Lida`, 'Pre-order now', '{{preorder_link}}'],

['open', 'broadcast: pre-order day', 'ru', 'Открыто: Drop 01 по ранней цене', 'Твоя ссылка внутри. Только 2 недели.',
`Привет, {{name}}!

Предзаказ Drop 01 открыт, и для тебя — ранняя цена.

- Набор (шопер + 6 значков + карта коллекционера): $65
- Сет из 6 на номерной карточке: $45
- Шопер «pin parking»: $30
- Один значок: $10

Как это работает: ты платишь сейчас, мы запускаем производство, когда наберём {{go}} заказов. Если не наберём — вернём деньги полностью. Отправка из Еревана.

Предзаказ закроется через 2 недели.

Лида`, 'Сделать предзаказ', '{{preorder_link}}'],

['progress', 'broadcast: mid pre-order', 'en', '{{orders}} of {{go}}: we’re close', 'Only {{left}} more orders until production starts.',
`Hi {{name}},

Quick update: {{orders}} of {{go}} pre-orders are in. We need {{left}} more and Drop 01 goes into production.

If you were waiting for a sign, this is it. And if you already ordered: thank you. Send your link to one friend and we’ll get there faster: {{ref_link}}

Lida`, 'Pre-order Drop 01', '{{preorder_link}}'],

['progress', 'broadcast: mid pre-order', 'ru', '{{orders}} из {{go}}: мы близко', 'Ещё {{left}} заказов — и запускаем производство.',
`Привет, {{name}}!

Коротко: {{orders}} из {{go}} предзаказов уже есть. Нужно ещё {{left}} — и Drop 01 уходит в производство.

Если ждал(а) знака — вот он. А если уже заказал(а) — спасибо! Отправь ссылку одному другу, и мы доберёмся быстрее: {{ref_link}}

Лида`, 'Сделать предзаказ', '{{preorder_link}}'],

['last', 'broadcast: last 24 hours', 'en', 'Last 24 hours for Drop 01', 'After this, these six are gone for good.',
`Hi {{name}},

The Drop 01 pre-order closes in 24 hours. We don’t reprint, so after tomorrow these six pins won’t be made again.

Lida`, 'Get Drop 01', '{{preorder_link}}'],

['last', 'broadcast: last 24 hours', 'ru', 'Последние 24 часа Drop 01', 'После этого этих шести больше не будет.',
`Привет, {{name}}!

Предзаказ Drop 01 закрывается через 24 часа. Мы не допечатываем, так что после завтра этих шести значков больше не будет.

Лида`, 'Забрать Drop 01', '{{preorder_link}}'],

['made', 'broadcast: go number reached', 'en', 'We made it. Drop 01 is happening ✳', 'Production starts now. Here’s the timeline.',
`Hi {{name}},

We reached {{go}} orders. Drop 01 is going into production. Thank you for making it real.

If you ordered: pins take about 3–4 weeks to make, then we pack and ship from Yerevan. You’ll get tracking by email.

If you didn’t order this time: Drop 02 with Bloom is next, and you’re already on the list.

Ապրես to all of us,
Lida`, '', ''],

['made', 'broadcast: go number reached', 'ru', 'Получилось! Drop 01 будет ✳', 'Запускаем производство. Вот сроки.',
`Привет, {{name}}!

Мы набрали {{go}} заказов. Drop 01 уходит в производство. Спасибо, что сделали это реальным.

Если ты заказал(а): значки делаются около 3–4 недель, потом упакуем и отправим из Еревана. Трекинг придёт на почту.

Если в этот раз не заказал(а): дальше Drop 02 с Bloom, и ты уже в списке.

Ապրես всем нам,
Лида`, '', ''],

['refund', 'broadcast: go number not reached', 'en', 'Drop 01 update and your refund', 'We didn’t reach {{go}}. Your money is on its way back.',
`Hi {{name}},

Honest update: we got {{orders}} of the {{go}} orders we needed, so we won’t produce Drop 01 this time.

If you paid, your full refund is already on its way. It usually shows up in 5–10 days.

We’re listening and coming back with a better drop. Reply and tell me what would make you say yes next time.

Lida`, '', ''],

['refund', 'broadcast: go number not reached', 'ru', 'Новости Drop 01 и возврат денег', 'Мы не набрали {{go}}. Деньги уже возвращаются.',
`Привет, {{name}}!

Честно: у нас {{orders}} из {{go}} нужных заказов, поэтому в этот раз Drop 01 не производим.

Если ты оплатил(а), полный возврат уже в пути. Обычно он приходит за 5–10 дней.

Мы слушаем и вернёмся с дропом лучше. Ответь на письмо: что бы заставило тебя сказать «да» в следующий раз?

Лида`, '', '']
];
