// v1.11: finds web links in a task's description, so they can be clicked.
// Used by the panel (a plain <script>) and by the unit tests (require).
(function (root) {
  // https://… and www.…, or a bare address on a well-known ending (github.com/…, gov.uk, bbc.co.uk)
  const ENDINGS = 'com|org|net|io|dev|app|co|ai|edu|gov|uk|bd|sg|ca|au|de|fr|info|agency|tv|me|us|eu|ly|gg|so|xyz|site|page|link';
  const LINK = new RegExp(
    String.raw`\bhttps?:\/\/[^\s<>"'\`]+`
    + String.raw`|\bwww\.[a-z0-9-]+(?:\.[a-z0-9-]+)+[^\s<>"'\`]*`
    + String.raw`|(?<![@\w.\/-])(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+(?:${ENDINGS})(?![\w@-])(?:[\/?#][^\s<>"'\`]*)?`,
    'gi',
  );
  const CLOSERS = { ')': '(', ']': '[', '}': '{' };

  /** Drops what ends a sentence rather than the link: "see bbc.co.uk." or "(at example.com)". */
  function trimEnd(text) {
    let s = text;
    for (;;) {
      const last = s.slice(-1);
      if ('.,;:!?\'"*”’»›…'.includes(last) && s.length > 1) s = s.slice(0, -1);
      else if (CLOSERS[last] && s.split(CLOSERS[last]).length < s.split(last).length) s = s.slice(0, -1);
      else return s;
    }
  }

  /** The links in a piece of text: where each is, its text, and the address it opens. */
  function findLinks(text) {
    const out = [];
    const s = String(text || '');
    LINK.lastIndex = 0;
    let m;
    while ((m = LINK.exec(s))) {
      const shown = trimEnd(m[0]);
      if (!/[a-z0-9]/i.test(shown.replace(/^https?:\/\/|^www\./i, ''))) continue;
      const href = /^https?:\/\//i.test(shown) ? shown : `https://${shown}`;
      try {
        const u = new URL(href);
        if (!u.hostname.includes('.') && u.hostname !== 'localhost') continue;
      } catch {
        continue;
      }
      out.push({ start: m.index, end: m.index + shown.length, text: shown, href });
    }
    return out;
  }

  /** Only web pages are opened: anything else (file:, javascript:, an app's own links) is refused. */
  function isWebLink(url) {
    try {
      const u = new URL(String(url));
      return (u.protocol === 'https:' || u.protocol === 'http:') && !!u.hostname && !u.username && !u.password;
    } catch {
      return false;
    }
  }

  const api = { findLinks, isWebLink };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.TaskPopLinks = api;
})(typeof window !== 'undefined' ? window : globalThis);
