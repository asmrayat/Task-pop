// v1.11/1.12: task descriptions, on the real main process as macOS or Windows (TP_PLATFORM=darwin|win32),
// used with real typing, clicks and the task menu. Type a title, then Tab (or click "Add a
// description") to open a box under it; Return adds the task, Shift+Return starts a new line.
// In the list a description is hidden: a small arrow after the title shows it in a card, where
// web links can be clicked. The pencil, a double-click, D or the menu changes it (Cancel, Save).
const P = require('../paths');
const PLATFORM = process.env.TP_PLATFORM || 'darwin';
Object.defineProperty(process, 'platform', { value: PLATFORM });
const electron = require('electron');
if (PLATFORM === 'darwin') electron.Menu.setApplicationMenu = () => {};
const { app, Tray, BrowserWindow, Menu, Notification, systemPreferences, clipboard, nativeTheme, shell } = electron;
const opened = [];
shell.openExternal = async (url) => { opened.push(url); };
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
app.getVersion = () => '1.12.0';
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
const LINKY = 'Form: https://forms.gle/AbC123. Repo github.com/asmrayat/Task-pop\nAsk me@sam.co.uk about README.md';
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
  { id: 'links', title: 'Research proposal', createdAt: now, description: LINKY },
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
const SAVE = PLATFORM === 'darwin' ? 'meta' : 'control'; // ⌘Return / Ctrl+Enter saves a description you're editing
const SAVE_KEYS = PLATFORM === 'darwin' ? '⌘Return' : 'Ctrl+Enter';
const key = (k, modifiers = []) => { send({ type: 'keyDown', keyCode: k, modifiers }); if (!modifiers.length || k.length > 1) send({ type: 'char', keyCode: k, modifiers }); send({ type: 'keyUp', keyCode: k, modifiers }); };
const type = async (text) => { for (const ch of text) { send({ type: 'char', keyCode: ch }); await wait(6); } await wait(40); };
const click = async (x, y, clickCount = 1) => {
  send({ type: 'mouseDown', x: Math.round(x), y: Math.round(y), button: 'left', clickCount });
  await wait(15);
  send({ type: 'mouseUp', x: Math.round(x), y: Math.round(y), button: 'left', clickCount });
  await wait(80);
};
const dblclick = async (x, y) => { await click(x, y, 1); await click(x, y, 2); };
const box = (sel) => js(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e || !e.offsetParent) return null; if (e.closest('#list')) e.scrollIntoView({ block: 'nearest' }); const r = e.getClientRects()[0] || e.getBoundingClientRect(); return { x: (r.left + r.right) / 2, y: (r.top + r.bottom) / 2, left: r.left, w: r.width, h: r.height, bottom: r.bottom, top: r.top }; })()`);
const clickOn = async (sel) => { const b = await box(sel); if (!b) throw new Error(`nothing to click: ${sel}`); await click(b.x, b.y); };
const rowSel = (id) => `#list .row[data-id="${id}"]`;
const rowOf = (id) => js(`(() => {
  const r = document.querySelector('#list .row[data-id="${id}"]'); if (!r) return null;
  const tg = r.querySelector('.desc-toggle'); const c = r.querySelector('.desc-card:not(.editing)'); const t = r.querySelector('.title');
  return {
    has: !!tg && tg.classList.contains('has-desc'), open: !!tg && tg.classList.contains('open'), toggleTitle: tg ? tg.title : '',
    toggleShown: !!tg && getComputedStyle(tg).opacity === '1', toggleInTitle: !!tg && tg.parentElement === t,
    card: !!c, cardText: c ? c.querySelector('.desc-text').textContent : null, cardTop: c ? c.getBoundingClientRect().top : 0,
    titleBottom: t ? t.getBoundingClientRect().bottom : 0, selected: r.classList.contains('selected'), editing: !!r.querySelector('.desc-card.editing'),
  };
})()`);
const editor = () => js(`(() => {
  const c = document.querySelector('.desc-card.editing'); if (!c) return null; const f = c.querySelector('textarea');
  const btns = [...c.querySelectorAll('.desc-btn')]; const cr = c.getBoundingClientRect();
  return { value: f.value, placeholder: f.placeholder, focused: document.activeElement === f, caret: f.selectionStart, fits: f.scrollHeight <= f.clientHeight,
    buttons: btns.map((x) => x.textContent + '(' + x.title + ')').join(), inside: btns.every((x) => { const r = x.getBoundingClientRect(); return r.right <= cr.right && r.left >= cr.left; }) };
})()`);
const bar = () => js(`({
  title: newTask.value, desc: newDesc.value, boxShown: !newDescBox.hidden && !!newDescBox.offsetParent,
  addShown: !descAddBtn.hidden && !!descAddBtn.offsetParent, addText: descAddBtn.textContent.trim(),
  hint: descHint.hidden ? '' : descHint.textContent, focus: document.activeElement.id || document.activeElement.className,
  placeholder: newDesc.placeholder, descH: newDesc.getBoundingClientRect().height,
  picker: !!document.querySelector('.picker'), selected: selectedId,
})`);
const shot = async (name) => fs.writeFileSync(`${P.SHOTS}/${name}-${tag}.png`, (await panel.webContents.capturePage()).toPNG());
const menuFor = async (id) => { lastMenu = null; await js(`window.taskpop.showTaskMenu(${JSON.stringify(id)})`); await until(() => lastMenu); };

async function flow() {
  // ---------- What was there before ----------
  let t = saved('old');
  check('a task saved by 1.10 (no description) loads with an empty one', t && t.description === '' && !(await rowOf('old')).has, JSON.stringify(t && t.description));
  t = saved('visit');
  check('a description is saved tidy: line breaks kept, Windows line ends and spaces at the end gone', t && t.description === LONG, JSON.stringify(t && t.description));
  check('a description is cut at 2,000 characters', saved('huge').description.length === 2000);
  const reminder = shown.find((n) => n.title === 'TaskPop reminder');
  check('a reminder notification shows the title, then the description', reminder && reminder.body === 'Send the report\nAttach the Q3 numbers', JSON.stringify(reminder && reminder.body));

  // ---------- Adding ----------
  await clickOn('#newTask');
  let b = await bar();
  check('with no title typed, there\'s nothing about descriptions', !b.addShown && !b.boxShown && b.focus === 'newTask');
  await type('Call the bank');
  b = await bar();
  await shot('desc-adding-button');
  const titleBox = await box('#newTask');
  const addBox = await box('#descAddBtn');
  check('typing a title shows a small "Add a description  Tab" under it, and no box yet', b.addShown && !b.boxShown && b.addText === 'Add a descriptionTab' && addBox.top >= titleBox.bottom - 3, JSON.stringify(b));
  const lock = await box('#noteBtn');
  check('…the + and the lock stay level with the title', lock && Math.abs(lock.y - titleBox.y) < 2 && Math.abs((await box('.input-bar .plus')).y - titleBox.y) < 2);
  key('Tab');
  await wait(120);
  b = await bar();
  check('Tab opens the box, ready to type, with "Notes, a link, anything useful…"', b.boxShown && !b.addShown && b.focus === 'newDesc' && b.placeholder === 'Notes, a link, anything useful…', JSON.stringify(b));
  check(`…and "${RET} to add · Shift+${RET} for a new line" under it, on one line`, b.hint === `${RET} to add · Shift+${RET} for a new line` && (await box('#descHint')).h < 16, b.hint);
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
  check('…the box closes and empties, and you\'re back in the title', b.title === '' && b.desc === '' && !b.boxShown && !b.addShown && b.focus === 'newTask' && !b.hint, JSON.stringify(b));
  let r = await rowOf(t.id);
  check('in the list the description is hidden: the task shows a small arrow after its title', r && r.has && r.toggleShown && !r.card && r.toggleInTitle, JSON.stringify(r));

  // The button, with the mouse; Return in the title adds what's in the box too
  await type('Pay rent');
  await clickOn('#descAddBtn');
  await wait(100);
  b = await bar();
  check('clicking "Add a description" opens the box too', b.boxShown && b.focus === 'newDesc');
  await type('Before Friday');
  key('Tab', ['shift']);
  await wait(80);
  check('Shift+Tab goes back to the title; the box stays, with what you typed', (await bar()).focus === 'newTask' && (await bar()).boxShown);
  key('Enter');
  await until(() => !!savedBy('Pay rent'));
  check('Return in the title adds the task with the description', (savedBy('Pay rent') || {}).description === 'Before Friday');

  // No description: as before
  await type('Buy milk');
  key('Enter');
  await until(() => !!savedBy('Buy milk'));
  t = savedBy('Buy milk');
  r = await rowOf(t.id);
  check('a task with no description is added as before; its arrow only shows when you point at it', t && t.description === '' && !r.has && !r.toggleShown, JSON.stringify(r));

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
  check('with no title, Return adds nothing and goes back to the title; the description is kept', readTasks().length === before && b.focus === 'newTask' && b.desc === 'Only a description' && b.boxShown, JSON.stringify(b));
  key('Tab');
  key('a', [SELECT_ALL]);
  key('Backspace');
  await wait(60);
  check('emptying it while you\'re in it keeps the box until you leave', (await bar()).boxShown);
  key('Tab', ['shift']);
  await wait(80);
  check('…then it closes', !(await bar()).boxShown);
  await js(`document.activeElement.blur()`);

  // ---------- The arrow and the card ----------
  r = await rowOf('visit');
  check('a task with a description shows the arrow, but not the description', r.has && r.toggleShown && !r.card && r.toggleTitle === 'Show the description');
  await clickOn(`${rowSel('visit')} .desc-toggle`);
  await until(async () => (await rowOf('visit')).card);
  r = await rowOf('visit');
  check('clicking the arrow shows all of it in a card under the task', r.card && r.cardText === LONG && r.cardTop >= r.titleBottom && r.open && r.toggleTitle === 'Hide the description' && r.selected, JSON.stringify(r));
  check('…its text can be selected', await js(`getComputedStyle(document.querySelector('${rowSel('visit')} .desc-text')).userSelect === 'text'`));
  await shot('desc-list');
  await js(`toggleTask('done')`);
  await wait(150);
  check('it stays open when the list changes', (await rowOf('visit')).card);
  await js(`toggleTask('done')`);
  await clickOn(`${rowSel('visit')} .desc-toggle`);
  await wait(120);
  check('clicking the arrow again hides it', !(await rowOf('visit')).card && !(await rowOf('visit')).open);
  await js(`selectedId = 'visit'; render(); document.activeElement.blur();`);
  key('d');
  await wait(120);
  check('D shows the selected task\'s description…', (await rowOf('visit')).card);
  key('d');
  await wait(120);
  check('…and hides it', !(await rowOf('visit')).card);
  const milk = savedBy('Buy milk');
  const milkRow = await box(rowSel(milk.id));
  send({ type: 'mouseMove', x: Math.round(milkRow.x), y: Math.round(milkRow.y) });
  await wait(250);
  check('pointing at a task without one shows its arrow ("Add a description")', (await rowOf(milk.id)).toggleShown && (await rowOf(milk.id)).toggleTitle === 'Add a description');

  // ---------- Links ----------
  await clickOn(`${rowSel('links')} .desc-toggle`);
  await until(async () => (await rowOf('links')).card);
  const links = await js(`[...document.querySelectorAll('${rowSel('links')} .desc-link')].map((a) => a.textContent + ' → ' + a.getAttribute('href'))`);
  check('web links in it are links: a full address and a bare one; an email address and a file name aren\'t',
    links.join(' | ') === 'https://forms.gle/AbC123 → https://forms.gle/AbC123 | github.com/asmrayat/Task-pop → https://github.com/asmrayat/Task-pop', links.join(' | '));
  check('…the full stop after a link isn\'t part of it, and the text reads as before', (await rowOf('links')).cardText === LINKY);
  const url = panel.webContents.getURL();
  await clickOn(`${rowSel('links')} .desc-link`);
  await until(() => opened.length, 3000);
  check('clicking a link opens it in your browser (the panel stays as it was)', opened[0] === 'https://forms.gle/AbC123' && panel.webContents.getURL() === url && (await rowOf('links')).card, JSON.stringify(opened));
  await clickOn(`${rowSel('links')} .desc-link:nth-of-type(2)`);
  await until(() => opened.length > 1, 3000);
  check('…a bare one opens as https://', opened[1] === 'https://github.com/asmrayat/Task-pop', JSON.stringify(opened));
  const refused = await js(`Promise.all(['file:///etc/passwd', 'javascript:alert(1)', 'x-apple.systempreferences:x', 'https://user:pw@example.com'].map((u) => window.taskpop.openLink(u)))`);
  check('only web pages are ever opened (not files, scripts or other apps)', refused.every((x) => x === false) && opened.length === 2, JSON.stringify(refused));
  await shot('desc-links');
  // dragging across the text selects it, and doesn't move the task
  const textAt = await box(`${rowSel('links')} .desc-text`);
  const order = readTasks().map((x) => x.id).join();
  send({ type: 'mouseDown', x: Math.round(textAt.left + 3), y: Math.round(textAt.top + 5), button: 'left', clickCount: 1 });
  for (let k = 1; k <= 8; k++) { send({ type: 'mouseMove', x: Math.round(textAt.left + 3 + k * 14), y: Math.round(textAt.top + 5 + k * 3), button: 'left', modifiers: ['leftButtonDown'] }); await wait(20); }
  send({ type: 'mouseUp', x: Math.round(textAt.left + 115), y: Math.round(textAt.top + 29), button: 'left', clickCount: 1 });
  await wait(150);
  const picked = await js(`String(getSelection())`);
  check('dragging across the text selects it (to copy), and doesn\'t move the task', picked.length > 3 && readTasks().map((x) => x.id).join() === order && !(await js(`document.body.classList.contains('reordering')`)), JSON.stringify(picked));
  await js(`getSelection().removeAllRanges()`);
  await clickOn(`${rowSel('links')} .desc-toggle`);

  // ---------- Editing: the pencil, Save and Cancel ----------
  await clickOn(`${rowSel('visit')} .desc-toggle`);
  await until(async () => (await rowOf('visit')).card);
  await clickOn(`${rowSel('visit')} .desc-edit-btn`);
  await until(async () => (await rowOf('visit')).editing);
  r = await rowOf('visit');
  let field = await editor();
  check('the pencil turns the card into a box, with the cursor at the end', field && field.value === LONG && field.focused && field.caret === LONG.length && field.fits, JSON.stringify(field));
  check(`…with Cancel (Esc) and Save (${SAVE_KEYS}) under it`, field.buttons === `Cancel(Esc),Save(${SAVE_KEYS})` && field.inside, JSON.stringify(field));
  await shot('desc-editing');
  key('Enter');
  await wait(60);
  check(`${RET} starts a new line there (it doesn't save)`, (await editor()).value === `${LONG}\n` && (await rowOf('visit')).editing);
  await type('Take flowers');
  await clickOn(`${rowSel('visit')} .desc-btn.primary`);
  await until(() => saved('visit').description.endsWith('Take flowers'));
  r = await rowOf('visit');
  check('Save saves it, and the card shows the new text', saved('visit').description === `${LONG}\nTake flowers` && !r.editing && r.cardText === `${LONG}\nTake flowers`, JSON.stringify(r));
  check('…nothing else changed: no task done, deleted or starred while typing', readTasks().filter((x) => x.done).length === 2 && !saved('visit').important && readTasks().length === 10);

  await clickOn(`${rowSel('visit')} .desc-edit-btn`);
  await until(async () => (await rowOf('visit')).editing);
  await type(' zzz');
  await clickOn(`${rowSel('visit')} .desc-btn:not(.primary)`);
  await wait(200);
  r = await rowOf('visit');
  check('Cancel leaves it as it was (still showing)', !r.editing && r.card && saved('visit').description === `${LONG}\nTake flowers`);

  const textBox = await box(`${rowSel('visit')} .desc-text`);
  await dblclick(textBox.x, textBox.top + 6);
  await until(async () => (await rowOf('visit')).editing);
  check('double-clicking the text edits it too', (await rowOf('visit')).editing);
  await type(' zzz');
  key('Escape');
  await wait(200);
  check('Esc cancels (and leaves the panel open)', !(await rowOf('visit')).editing && saved('visit').description === `${LONG}\nTake flowers` && panel.isVisible());

  // The arrow on a task without one: an empty box; Return saves; emptying it removes it
  await js(`selectRow(${JSON.stringify(milk.id)})`);
  await clickOn(`${rowSel(milk.id)} .desc-toggle`);
  await until(async () => (await rowOf(milk.id)).editing);
  field = await editor();
  check('the arrow on a task without one opens an empty box to write it', field && field.value === '' && field.placeholder === 'Notes, a link, anything useful…' && field.focused, JSON.stringify(field));
  await type('Oat milk, 2 litres');
  key('Enter', [SAVE]);
  await until(() => savedBy('Buy milk').description === 'Oat milk, 2 litres');
  r = await rowOf(milk.id);
  check(`${SAVE_KEYS} saves it, and it stays open to see`, r.has && r.card && r.cardText === 'Oat milk, 2 litres', JSON.stringify(r));
  await clickOn(`${rowSel(milk.id)} .desc-edit-btn`);
  await until(async () => (await rowOf(milk.id)).editing);
  key('a', [SELECT_ALL]);
  key('Backspace');
  await clickOn(`${rowSel(milk.id)} .desc-btn.primary`);
  await until(() => savedBy('Buy milk').description === '');
  r = await rowOf(milk.id);
  check('emptying it and saving removes it: no card, the arrow goes back to hiding', savedBy('Buy milk').description === '' && !r.card && !r.has, JSON.stringify(r));

  // ---------- The menu ----------
  await menuFor('old');
  let labels = menuLabels();
  check('the task menu has "Add description…" right after Edit', labels[labels.indexOf('Edit') + 1] === 'Add description…', labels.join(', '));
  menuItem('Add description…').click();
  await until(async () => (await rowOf('old')).editing);
  field = await editor();
  check('…which opens the empty box under the task', field && field.value === '' && field.focused, JSON.stringify(field));
  await type('About the invoice dates');
  await clickOn(`${rowSel('old')} .desc-btn.primary`);
  await until(() => saved('old').description === 'About the invoice dates');
  check('…saved with Save', saved('old').description === 'About the invoice dates');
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
  check('descriptions are still there after the panel reloads (hidden again, behind the arrow)', r && r.has && !r.card && saved('visit').description === `${LONG}\nTake flowers` && (await rowOf('old')).has);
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
