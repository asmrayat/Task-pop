// v1.11: task descriptions, on the real main process as macOS or Windows (TP_PLATFORM=darwin|win32),
// used with real typing, clicks and the task menu. Type a title, then Tab (or click) to add a
// description under it; Return adds the task, Shift+Return starts a new line. The description
// shows under the title (two lines, all of it when the task is selected); double-click, D or
// "Add description…" / "Edit description…" in the menu changes it.
const P = require('../paths');
const PLATFORM = process.env.TP_PLATFORM || 'darwin';
Object.defineProperty(process, 'platform', { value: PLATFORM });
const electron = require('electron');
if (PLATFORM === 'darwin') electron.Menu.setApplicationMenu = () => {};
const { app, Tray, BrowserWindow, Menu, Notification, systemPreferences, clipboard, nativeTheme } = electron;
const fs = require('fs');
const path = require('path');

const SRC = process.env.TP_SRC || P.APP;
const tag = `${PLATFORM === 'win32' ? 'win' : 'mac'}${process.env.TP_DARK ? '-dark' : ''}`;
const results = [];
const check = (name, ok, detail = '') => {
  results.push(!!ok);
  console.log(`[d:${tag}] ${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
};

require(`${SRC}/doubletap.js`).createKeySource = () => ({ flags: () => 0, activity: () => 0, hasAccess: () => true, requestAccess: () => true });
require(`${SRC}/winfocus.js`).createWinFocus = () => () => {};
require(`${SRC}/updater.js`).config.api = 'http://127.0.0.1:9/none';
app.getVersion = () => '1.11.0';
if (!app.hide) app.hide = () => {};
if (!app.show) app.show = () => {};
Tray.prototype.setTitle = Tray.prototype.setTitle || function () {};
systemPreferences.getAccentColor = () => '0a84ffff';
Notification.isSupported = () => true;
const shown = [];
Notification.prototype.show = function () { shown.push({ title: this.title, body: this.body }); };
let lastMenu = null;
const realBuild = Menu.buildFromTemplate.bind(Menu);
Menu.buildFromTemplate = (tpl) => { const m = realBuild(tpl); m.popup = () => { lastMenu = tpl; }; return m; };

const errors = [];
process.on('uncaughtException', (e) => errors.push('MAIN ' + e.stack));
const UD = process.env.TP_USERDATA;
fs.mkdirSync(UD, { recursive: true });
const now = Date.now();
const d = new Date();
const today = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
const LONG = 'Flat 4B, 12 Hill Street\nRing twice, the bell is loud\nParking at the back\nBring the spare key\nCall if late';
fs.writeFileSync(path.join(UD, 'meta.json'), JSON.stringify({ firstRunDone: true, tourDone: true, lastVersion: '1.10.1', lastDay: today, lastSummaryDay: today }));
fs.writeFileSync(path.join(UD, 'settings.json'), JSON.stringify({ keepOpen: true }));
fs.writeFileSync(path.join(UD, 'tasks.json'), JSON.stringify({ version: 1, categories: [{ id: 'w', name: 'Work', color: 'blue' }], tasks: [
  // saved by 1.10: no description field
  { id: 'old', title: 'Reply to Sara', createdAt: now, category: 'w' },
  { id: 'visit', title: 'Visit Grandma', createdAt: now, description: `${LONG.replace(/\n/g, '\r\n')}   \n\n` },
  { id: 'due', title: 'Send the report', createdAt: now, remindAt: now - 60 * 1000, reminded: false, description: 'Attach the Q3 numbers' },
  { id: 'done', title: 'Book flights', createdAt: now, done: true, completedAt: now, description: 'Window seat\nNo checked bag' },
  { id: 'huge', title: 'Long one', createdAt: now, done: true, completedAt: now, description: 'x'.repeat(2500) },
] }));
app.setPath('userData', UD);
process.argv.push('--show');

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (fn, ms = 5000) => { const end = Date.now() + ms; while (Date.now() < end) { if (await fn()) return true; await wait(50); } return false; };
const panelWin = () => BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().endsWith('index.html'));
const readTasks = () => JSON.parse(fs.readFileSync(path.join(UD, 'tasks.json'), 'utf8')).tasks;
const saved = (id) => readTasks().find((t) => t.id === id);
const savedBy = (title) => readTasks().find((t) => t.title === title);
const menuLabels = () => (lastMenu || []).filter((i) => i.label).map((i) => i.label);
const menuItem = (label) => (lastMenu || []).find((i) => i.label === label);
const RET = PLATFORM === 'darwin' ? 'Return' : 'Enter';

require(`${SRC}/main.js`);

let panel;
let js;
const send = (ev) => panel.webContents.sendInputEvent(ev);
// The tests run on Linux, whose text boxes select all with Ctrl+A (the app never sees it: the box keeps its keys)
const SELECT_ALL = 'control';
const key = (k, modifiers = []) => { send({ type: 'keyDown', keyCode: k, modifiers }); if (!modifiers.length || k.length > 1) send({ type: 'char', keyCode: k, modifiers }); send({ type: 'keyUp', keyCode: k, modifiers }); };
const type = async (text) => { for (const ch of text) { send({ type: 'char', keyCode: ch }); await wait(6); } await wait(40); };
const click = async (x, y, clickCount = 1) => {
  send({ type: 'mouseDown', x: Math.round(x), y: Math.round(y), button: 'left', clickCount });
  await wait(15);
  send({ type: 'mouseUp', x: Math.round(x), y: Math.round(y), button: 'left', clickCount });
  await wait(80);
};
const dblclick = async (x, y) => { await click(x, y, 1); await click(x, y, 2); };
const box = (sel) => js(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e || !e.offsetParent) return null; const r = e.getBoundingClientRect(); return { x: (r.left + r.right) / 2, y: (r.top + r.bottom) / 2, left: r.left, w: r.width, h: r.height, bottom: r.bottom, top: r.top }; })()`);
const clickOn = async (sel) => { const b = await box(sel); if (!b) throw new Error(`nothing to click: ${sel}`); await click(b.x, b.y); };
const rowSel = (id) => `#list .row[data-id="${id}"]`;
const rowOf = (id) => js(`(() => { const r = document.querySelector('#list .row[data-id="${id}"]'); if (!r) return null; const d = r.querySelector('.desc'); const t = r.querySelector('.title'); return { desc: d ? d.textContent : null, descH: d ? d.getBoundingClientRect().height : 0, descTop: d ? d.getBoundingClientRect().top : 0, titleBottom: t ? t.getBoundingClientRect().bottom : 0, selected: r.classList.contains('selected'), editing: !!r.querySelector('.desc-edit'), hint: (r.querySelector('.desc-edit-hint') || {}).textContent || '' }; })()`);
const bar = () => js(`({
  title: newTask.value, desc: newDesc.value, descShown: !newDesc.hidden && !!newDesc.offsetParent,
  hint: descHint.hidden ? '' : descHint.textContent, focus: document.activeElement.id || document.activeElement.className,
  placeholder: newDesc.placeholder, descH: newDesc.getBoundingClientRect().height,
  picker: !!document.querySelector('.picker'), selected: selectedId,
})`);
const shot = async (name) => fs.writeFileSync(`${P.SHOTS}/${name}-${tag}.png`, (await panel.webContents.capturePage()).toPNG());
const menuFor = async (id) => { lastMenu = null; await js(`window.taskpop.showTaskMenu(${JSON.stringify(id)})`); await until(() => lastMenu); };

async function flow() {
  // ---------- What was there before ----------
  let t = saved('old');
  check('a task saved by 1.10 (no description) loads with an empty one', t && t.description === '' && (await rowOf('old')).desc === null, JSON.stringify(t && t.description));
  t = saved('visit');
  check('a description is saved tidy: line breaks kept, Windows line ends and spaces at the end gone', t && t.description === LONG, JSON.stringify(t && t.description));
  check('a description is cut at 2,000 characters', saved('huge').description.length === 2000);
  const reminder = shown.find((n) => n.title === 'TaskPop reminder');
  check('a reminder notification shows the title, then the description', reminder && reminder.body === 'Send the report\nAttach the Q3 numbers', JSON.stringify(reminder && reminder.body));

  // ---------- Adding: the description box ----------
  await clickOn('#newTask');
  let b = await bar();
  check('with no title typed, there\'s no description box', !b.descShown && b.focus === 'newTask');
  await type('Call the bank');
  b = await bar();
  const titleBox = await box('#newTask');
  const descBox = await box('#newDesc');
  check('typing a title shows "Add a description (optional)" under it', b.descShown && b.placeholder === 'Add a description (optional)' && descBox && descBox.top >= titleBox.bottom - 3 && Math.abs(descBox.left - titleBox.left) < 1, JSON.stringify(b));
  const lock = await box('#noteBtn');
  check('…the + and the lock stay level with the title', lock && Math.abs(lock.y - titleBox.y) < 2 && Math.abs((await box('.input-bar .plus')).y - titleBox.y) < 2);
  key('Tab');
  await wait(100);
  b = await bar();
  check(`Tab goes to it, with "${RET} to add · Shift+${RET} for a new line" under it`, b.focus === 'newDesc' && b.hint === `${RET} to add · Shift+${RET} for a new line`, `${b.focus} | ${b.hint}`);
  check('…on one line', (await box('#descHint')).h < 16, `${(await box('#descHint')).h}px`);
  await shot('desc-adding-empty');
  const h1 = b.descH;
  await type('Ask about the card');
  key('Enter', ['shift']);
  await type('Ref 4471');
  b = await bar();
  check('Shift+Return starts a new line, and the box grows', b.desc === 'Ask about the card\nRef 4471' && b.descH > h1 + 10, `${JSON.stringify(b.desc)} ${h1} → ${b.descH}`);
  check('…keys typed there never act on tasks (no timer picker, nothing selected)', !b.picker && !b.selected);
  await shot('desc-adding');
  key('Enter');
  await until(() => !!savedBy('Call the bank'));
  t = savedBy('Call the bank');
  b = await bar();
  check('Return adds the task with its description', t && t.description === 'Ask about the card\nRef 4471' && !t.done, JSON.stringify(t));
  check('…both boxes are emptied, the description box goes, and you\'re back in the title', b.title === '' && b.desc === '' && !b.descShown && b.focus === 'newTask' && !b.hint, JSON.stringify(b));
  let r = await rowOf(t.id);
  check('the description shows under the title in the list', r && r.desc === 'Ask about the card\nRef 4471' && r.descTop >= r.titleBottom - 3, JSON.stringify(r));

  // Return in the title adds it too, with what's in the description box
  await type('Pay rent');
  key('Tab');
  await type('Before Friday');
  key('Tab', ['shift']);
  await wait(80);
  check('Shift+Tab goes back to the title', (await bar()).focus === 'newTask');
  key('Enter');
  await until(() => !!savedBy('Pay rent'));
  check('Return in the title adds the task with the description typed under it', (savedBy('Pay rent') || {}).description === 'Before Friday');

  // No description: as before
  await type('Buy milk');
  key('Enter');
  await until(() => !!savedBy('Buy milk'));
  t = savedBy('Buy milk');
  check('a task with no description is added as before, nothing under its title', t && t.description === '' && (await rowOf(t.id)).desc === null);

  // ! and #category still work on the title, never on the description
  await type('!Pitch deck #work');
  key('Tab');
  await type('Slides 3 to 5 #todo !');
  key('Enter');
  await until(() => !!savedBy('Pitch deck'));
  t = savedBy('Pitch deck');
  check('! and #category are read from the title only; the description is kept as typed', t && t.important && t.category === 'w' && t.description === 'Slides 3 to 5 #todo !', JSON.stringify(t));
  await until(async () => !(await js(`undoToast.classList.contains('show')`)), 5000);

  // A description with no title: nothing is added, and the description waits
  await type('X');
  key('Tab');
  await type('Only a description');
  key('Tab', ['shift']);
  key('Backspace');
  key('Tab');
  await wait(80);
  const before = readTasks().length;
  key('Enter');
  await wait(300);
  b = await bar();
  check('with no title, Return adds nothing and goes back to the title; the description is kept', readTasks().length === before && b.focus === 'newTask' && b.desc === 'Only a description' && b.descShown, JSON.stringify(b));
  key('Tab');
  key('a', [SELECT_ALL]);
  key('Backspace');
  await wait(60);
  check('emptying it while you\'re in it keeps the box until you leave', (await bar()).descShown);
  key('Tab', ['shift']);
  await wait(80);
  check('…then it goes', !(await bar()).descShown);
  await js(`document.activeElement.blur()`);

  // ---------- In the list ----------
  r = await rowOf('visit');
  check('a long description shows two lines under the title', r.desc === LONG && r.descH > 28 && r.descH < 36, `${r.descH}px`);
  r = await rowOf('done');
  check('…a finished task\'s shows one line', r.descH > 13 && r.descH < 19, `${r.descH}px`);
  await clickOn(`${rowSel('visit')} .title`);
  await wait(120);
  r = await rowOf('visit');
  check('selecting the task shows all of it', r.selected && r.descH > 75, `${r.descH}px`);
  await shot('desc-list');

  // ---------- Editing: double-click ----------
  const descAt = await box(`${rowSel('visit')} .desc`);
  await dblclick(descAt.x, descAt.top + 6);
  await until(async () => (await rowOf('visit')).editing);
  r = await rowOf('visit');
  let field = await js(`(() => { const f = document.querySelector('.desc-edit'); return f && { value: f.value, focused: document.activeElement === f, caret: f.selectionStart, h: f.getBoundingClientRect().height }; })()`);
  check('double-clicking the description edits it in place, with the cursor at the end', r.editing && field && field.value === LONG && field.focused && field.caret === LONG.length && field.h > 75, JSON.stringify(field));
  check('…the box fits all of it (nothing to scroll)', await js(`(() => { const f = document.querySelector('.desc-edit'); return f.scrollHeight <= f.clientHeight; })()`));
  check(`…with "${RET} to save · Shift+${RET} for a new line · Esc to cancel"`, r.hint === `${RET} to save · Shift+${RET} for a new line · Esc to cancel`, r.hint);
  await shot('desc-editing');
  key('Enter', ['shift']);
  await type('Take flowers');
  key('Enter');
  await until(() => saved('visit').description.endsWith('Take flowers'));
  r = await rowOf('visit');
  check('Return saves it (Shift+Return added a line)', saved('visit').description === `${LONG}\nTake flowers` && !r.editing && r.desc === `${LONG}\nTake flowers`);
  check('…nothing else changed: no task done, deleted or starred while typing', readTasks().filter((x) => x.done).length === 2 && !saved('visit').important && readTasks().length === 9);

  // Esc cancels
  const at2 = await box(`${rowSel('visit')} .desc`);
  await dblclick(at2.x, at2.top + 6);
  await until(async () => (await rowOf('visit')).editing);
  await type(' zzz');
  key('Escape');
  await wait(200);
  r = await rowOf('visit');
  check('Esc cancels the change (and leaves the panel open)', !r.editing && saved('visit').description === `${LONG}\nTake flowers` && panel.isVisible());

  // ---------- D, and removing it ----------
  const bank = savedBy('Call the bank');
  await js(`selectedId = ${JSON.stringify(bank.id)}; render(); document.activeElement.blur();`);
  key('d');
  await until(async () => (await rowOf(bank.id)).editing);
  check('D edits the selected task\'s description', (await rowOf(bank.id)).editing);
  key('a', [SELECT_ALL]);
  key('Backspace');
  key('Enter');
  await until(() => savedBy('Call the bank').description === '');
  check('emptying it and pressing Return removes the description', savedBy('Call the bank').description === '' && (await rowOf(bank.id)).desc === null);

  // ---------- The menu ----------
  await menuFor('old');
  let labels = menuLabels();
  check('the task menu has "Add description…" right after Edit', labels[labels.indexOf('Edit') + 1] === 'Add description…', labels.join(', '));
  menuItem('Add description…').click();
  await until(async () => (await rowOf('old')).editing);
  field = await js(`(() => { const f = document.querySelector('.desc-edit'); return f && { value: f.value, placeholder: f.placeholder, focused: document.activeElement === f, under: f.previousElementSibling.className }; })()`);
  check('…which opens an empty box under the title', field && field.value === '' && field.placeholder === 'Add a description' && field.focused && field.under === 'title', JSON.stringify(field));
  await type('About the invoice dates');
  key('Enter');
  await until(() => saved('old').description === 'About the invoice dates');
  check('…saved with Return', saved('old').description === 'About the invoice dates');
  await menuFor('old');
  check('with a description, the menu says "Edit description…"', menuLabels().includes('Edit description…') && !menuLabels().includes('Add description…'));
  await clipboard.writeText('before');
  menuItem('Copy text').click();
  const copied = await clipboard.readText();
  check('Copy text copies the title and the description', copied === 'Reply to Sara\n\nAbout the invoice dates', JSON.stringify(copied));

  // Clicking away saves, like the title
  menuItem('Edit description…').click();
  await until(async () => (await rowOf('old')).editing);
  await type(' and amounts');
  await clickOn('header h1');
  await until(() => saved('old').description === 'About the invoice dates and amounts');
  check('clicking away saves it, like editing a title', saved('old').description === 'About the invoice dates and amounts' && !(await rowOf('old')).editing);

  // ---------- Google Calendar, and Time's up ----------
  await js(`openCalendar('visit')`);
  await until(() => js(`!calSheet.hidden`));
  check('"Add to Google Calendar" puts the description in Notes', (await js(`calNotes.value`)) === `${LONG}\nTake flowers`);
  await js(`closeCalendar()`);
  await menuFor('old');
  lastMenu.find((i) => i.label === 'Set a timer').submenu.find((i) => i.label === '15 minutes').click();
  await until(() => saved('old').timerEnd);
  const end = saved('old').timerEnd;
  await js(`(() => { const t = tasks.find((x) => x.id === 'old'); t.timerEnd = Date.now() + 1500; t.timerStart = Date.now() - 60000; save(); })()`);
  await until(() => shown.some((n) => n.title === 'Time’s up'), 6000);
  const up = shown.find((n) => n.title === 'Time’s up');
  check('"Time\'s up" shows the title and the description', end && up && up.body === 'Reply to Sara\nAbout the invoice dates and amounts', JSON.stringify(up && up.body));

  // ---------- After a reload ----------
  panel.webContents.reload();
  await until(() => js(`!!document.querySelector('#list .row')`).catch(() => false), 8000);
  await wait(300);
  r = await rowOf('visit');
  check('descriptions are still there after the panel reloads', r && r.desc === `${LONG}\nTake flowers` && (await rowOf('old')).desc === 'About the invoice dates and amounts');
}

app.whenReady().then(async () => {
  if (process.env.TP_DARK) nativeTheme.themeSource = 'dark';
  try {
    await wait(2500);
    panel = panelWin();
    panel.webContents.on('console-message', (e) => { if (e.level === 'error') errors.push('panel: ' + e.message); });
    js = (c) => panel.webContents.executeJavaScript(c, true);
    panel.focus();
    await until(() => panel.isVisible());
    await flow();
  } catch (err) {
    errors.push('TEST ' + err.stack);
  }
  console.log(`[d:${tag}] ${results.filter(Boolean).length}/${results.length} checks passed`);
  console.log(`[d:${tag}] errors:`, errors.length ? '\n' + errors.join('\n') : 'none');
  app.exit(0);
});
