// Tests for app/links.js: which parts of a task's description become links, and which links open.
const P = require('../paths');
const { findLinks, isWebLink } = require(P.APP + '/links.js');
let pass = 0; let fail = 0;
const ok = (name, got, want) => {
  if (got === want) pass += 1;
  else { fail += 1; console.log(`FAIL  ${name}\n      want ${want}\n      got  ${got}`); }
};
// text → the links found, as "shown text → address" joined by " | "
const t = (text, want) => ok(JSON.stringify(text), findLinks(text).map((l) => `${l.text} → ${l.href}`).join(' | '), want);

t('Form: https://forms.gle/AbC123. Due Friday', 'https://forms.gle/AbC123 → https://forms.gle/AbC123');
t('Zoom https://us02web.zoom.us/j/123?pwd=xyz#top', 'https://us02web.zoom.us/j/123?pwd=xyz#top → https://us02web.zoom.us/j/123?pwd=xyz#top');
t('http://example.com, then', 'http://example.com → http://example.com');
t('see www.gcu.ac.uk/library, then', 'www.gcu.ac.uk/library → https://www.gcu.ac.uk/library');
t('repo github.com/asmrayat/Task-pop (the app)', 'github.com/asmrayat/Task-pop → https://github.com/asmrayat/Task-pop');
t('(https://en.wikipedia.org/wiki/Foo_(bar))', 'https://en.wikipedia.org/wiki/Foo_(bar) → https://en.wikipedia.org/wiki/Foo_(bar)');
t('[docs.google.com/document/d/1x]', 'docs.google.com/document/d/1x → https://docs.google.com/document/d/1x');
t('“https://example.org/a”', 'https://example.org/a → https://example.org/a');
t('gov.uk and bbc.co.uk!', 'gov.uk → https://gov.uk | bbc.co.uk → https://bbc.co.uk');
t('Two: a.com/x b.io', 'a.com/x → https://a.com/x | b.io → https://b.io');
t('http://localhost:3000/admin', 'http://localhost:3000/admin → http://localhost:3000/admin');
t('http://192.168.1.5/x', 'http://192.168.1.5/x → http://192.168.1.5/x');
t('Line one\nhttps://a.com\nline three', 'https://a.com → https://a.com');
// not links
t('email me@sam.co.uk or sam@gmail.com', '');
t('README.md, file.txt, node.js, e.g. this, v1.11.0', '');
t('Ref 4471, flat 4B', '');
t('javascript:alert(1) and file:///etc/passwd', '');
t('https://', '');
t('www.', '');
t('', '');
t(null, '');
// where each link is, so the text around it reads as before
const s = 'Go to https://a.com. Now';
const [l] = findLinks(s);
ok('positions', `${s.slice(0, l.start)}[${s.slice(l.start, l.end)}]${s.slice(l.end)}`, 'Go to [https://a.com]. Now');
ok('twice in a row (the search starts again each time)', findLinks('x https://a.com').length + findLinks('y https://b.com').length, 2);

// What the app will open: web pages only
for (const [url, want] of [
  ['https://forms.gle/AbC123', true], ['http://example.com', true], ['https://github.com/asmrayat/Task-pop', true],
  ['file:///etc/passwd', false], ['javascript:alert(1)', false], ['data:text/html,hi', false],
  ['x-apple.systempreferences:com.apple.preference.security', false], ['ms-settings:signinoptions', false],
  ['https://user:pw@example.com', false], ['not a url', false], ['', false], [null, false],
]) ok(`isWebLink(${JSON.stringify(url)})`, isWebLink(url), want);

console.log(`${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
