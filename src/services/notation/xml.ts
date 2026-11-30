/**
 * Tiny XML access layer for the MusicXML parser.
 *
 * In the browser documents are parsed with the native `DOMParser`. When no
 * DOMParser exists (unit tests run in plain Node) a small, strict-enough
 * fallback parser produces objects with the same minimal surface, so the
 * MusicXML → PlaybackScore logic is identical in both environments.
 */

export interface XmlEl {
  readonly tagName: string;
  getAttribute(name: string): string | null;
  readonly children: ArrayLike<XmlEl>;
  readonly textContent: string | null;
}

export class XmlParseError extends Error {}

export function parseXml(text: string): XmlEl {
  if (typeof DOMParser !== 'undefined') {
    const doc = new DOMParser().parseFromString(text, 'application/xml');
    const err = doc.getElementsByTagName('parsererror')[0];
    if (err || !doc.documentElement) throw new XmlParseError(`Not well-formed XML: ${(err?.textContent ?? '').trim().slice(0, 160)}`);
    return doc.documentElement;
  }
  return parseXmlFallback(text);
}

/* ---------------- helpers used by the parser ---------------- */

export function kids(el: XmlEl, tag?: string): XmlEl[] {
  const out: XmlEl[] = [];
  const c = el.children;
  for (let i = 0; i < c.length; i++) if (!tag || c[i].tagName === tag) out.push(c[i]);
  return out;
}

export function child(el: XmlEl | undefined | null, tag: string): XmlEl | undefined {
  if (!el) return undefined;
  const c = el.children;
  for (let i = 0; i < c.length; i++) if (c[i].tagName === tag) return c[i];
  return undefined;
}

/** child by path, e.g. `path(note, 'notations', 'technical', 'fret')` */
export function path(el: XmlEl | undefined | null, ...tags: string[]): XmlEl | undefined {
  let cur: XmlEl | undefined = el ?? undefined;
  for (const t of tags) {
    cur = child(cur, t);
    if (!cur) return undefined;
  }
  return cur;
}

/** all descendants with a tag (depth-first, document order) */
export function descendants(el: XmlEl, tag: string, out: XmlEl[] = []): XmlEl[] {
  const c = el.children;
  for (let i = 0; i < c.length; i++) {
    if (c[i].tagName === tag) out.push(c[i]);
    descendants(c[i], tag, out);
  }
  return out;
}

export function text(el: XmlEl | undefined | null): string | undefined {
  const t = el?.textContent?.trim();
  return t ? t : undefined;
}

export function num(el: XmlEl | undefined | null): number | undefined {
  const t = text(el);
  if (t === undefined) return undefined;
  const n = Number(t);
  return Number.isFinite(n) ? n : undefined;
}

/* ---------------- fallback parser ---------------- */

class FallbackEl implements XmlEl {
  readonly children: FallbackEl[] = [];
  private texts: string[] = [];
  constructor(
    readonly tagName: string,
    private readonly attrs: Record<string, string>,
  ) {}
  getAttribute(name: string): string | null {
    return Object.prototype.hasOwnProperty.call(this.attrs, name) ? this.attrs[name] : null;
  }
  addText(t: string) {
    this.texts.push(t);
  }
  get textContent(): string {
    // mimic DOM: concatenation of all descendant text in document order is not
    // tracked precisely; own text followed by children's text is enough here.
    return this.texts.join('') + this.children.map((c) => c.textContent).join('');
  }
}

const ENTITY: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

function decode(s: string): string {
  return s.replace(/&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z]+);/g, (m, e: string) => {
    if (e[0] === '#') {
      const code = e[1] === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : m;
    }
    return ENTITY[e] ?? m;
  });
}

const ATTR_RE = /([A-Za-z_:][-A-Za-z0-9_:.]*)\s*=\s*("([^"]*)"|'([^']*)')/g;

export function parseXmlFallback(src: string): XmlEl {
  let i = 0;
  const n = src.length;
  const stack: FallbackEl[] = [];
  let root: FallbackEl | undefined;
  const fail = (msg: string): never => {
    throw new XmlParseError(`Not well-formed XML: ${msg} (at offset ${i})`);
  };
  while (i < n) {
    const lt = src.indexOf('<', i);
    if (lt < 0) {
      if (stack.length) stack[stack.length - 1].addText(decode(src.slice(i)));
      break;
    }
    if (lt > i && stack.length) stack[stack.length - 1].addText(decode(src.slice(i, lt)));
    i = lt;
    if (src.startsWith('<?', i)) {
      const e = src.indexOf('?>', i);
      if (e < 0) fail('unterminated processing instruction');
      i = e + 2;
    } else if (src.startsWith('<!--', i)) {
      const e = src.indexOf('-->', i);
      if (e < 0) fail('unterminated comment');
      i = e + 3;
    } else if (src.startsWith('<![CDATA[', i)) {
      const e = src.indexOf(']]>', i);
      if (e < 0) fail('unterminated CDATA');
      if (stack.length) stack[stack.length - 1].addText(src.slice(i + 9, e));
      i = e + 3;
    } else if (src.startsWith('<!', i)) {
      // DOCTYPE (optionally with an internal subset)
      let depth = 0;
      let j = i + 2;
      for (; j < n; j++) {
        const ch = src[j];
        if (ch === '[') depth++;
        else if (ch === ']') depth--;
        else if (ch === '>' && depth <= 0) break;
      }
      i = j + 1;
    } else if (src.startsWith('</', i)) {
      const e = src.indexOf('>', i);
      if (e < 0) fail('unterminated end tag');
      const name = src.slice(i + 2, e).trim();
      const open = stack.pop();
      if (!open || open.tagName !== name) fail(`mismatched </${name}>`);
      i = e + 1;
    } else {
      // start tag; find the closing '>' outside quotes
      let j = i + 1;
      let quote = '';
      for (; j < n; j++) {
        const ch = src[j];
        if (quote) {
          if (ch === quote) quote = '';
        } else if (ch === '"' || ch === "'") quote = ch;
        else if (ch === '>') break;
      }
      if (j >= n) fail('unterminated start tag');
      let body = src.slice(i + 1, j);
      const selfClosing = body.endsWith('/');
      if (selfClosing) body = body.slice(0, -1);
      const m = /^([A-Za-z_:][-A-Za-z0-9_:.]*)/.exec(body);
      if (!m) fail('bad tag name');
      const name = m![1];
      const attrs: Record<string, string> = {};
      ATTR_RE.lastIndex = 0;
      const rest = body.slice(name.length);
      let am: RegExpExecArray | null;
      while ((am = ATTR_RE.exec(rest))) attrs[am[1]] = decode(am[3] ?? am[4] ?? '');
      const el = new FallbackEl(name, attrs);
      if (stack.length) stack[stack.length - 1].children.push(el);
      else if (!root) root = el;
      else fail('multiple root elements');
      if (!selfClosing) stack.push(el);
      i = j + 1;
    }
  }
  if (stack.length) fail(`unclosed <${stack[stack.length - 1].tagName}>`);
  if (!root) fail('no root element');
  return root!;
}
