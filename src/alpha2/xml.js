// -----------------------------------------------------------------------------
// A small XML reader for the documents of the Alpha 2 base (`/data/static.xml`):
// elements, `nr="…"` attributes, text, self-closing tags, comments (the base
// writes "<!-- XML-BUF: Out of Memory! -->" in the middle of an element when
// its buffer runs short) and the five predefined entities plus numeric ones.
// No DTD, no namespaces, no CDATA in what the base sends: no dependency for
// that, the container stays small.
// -----------------------------------------------------------------------------

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

export class XmlError extends Error {}

export function decodeEntities(text) {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, body) => {
    if (body[0] === '#') {
      const code =
        body[1] === 'x' || body[1] === 'X' ? parseInt(body.slice(2), 16) : Number(body.slice(1));
      return Number.isInteger(code) && code >= 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : match;
    }
    return ENTITIES[body] ?? match;
  });
}

export function escapeXml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const ATTRIBUTE = /([A-Za-z_][\w.-]*)\s*=\s*("([^"]*)"|'([^']*)')/g;

function parseAttributes(source) {
  const attributes = {};
  for (const match of source.matchAll(ATTRIBUTE)) {
    attributes[match[1]] = decodeEntities(match[3] ?? match[4]);
  }
  return attributes;
}

/**
 * Parses a document into `{ name, attributes, children, text }` nodes.
 * @param {string} source
 * @returns {{ name: string, attributes: object, children: object[], text: string }} the root element
 */
export function parseXml(source) {
  if (typeof source !== 'string') {
    throw new XmlError('Not a text document');
  }
  const root = { name: '#document', attributes: {}, children: [], text: '' };
  const stack = [root];
  let index = 0;
  while (index < source.length) {
    const open = source.indexOf('<', index);
    const top = stack[stack.length - 1];
    if (open === -1) {
      top.text += source.slice(index);
      break;
    }
    if (open > index) {
      top.text += source.slice(index, open);
    }
    if (source.startsWith('<!--', open)) {
      const end = source.indexOf('-->', open + 4);
      if (end === -1) {
        throw new XmlError('Unterminated comment');
      }
      index = end + 3;
      continue;
    }
    if (source.startsWith('<?', open) || source.startsWith('<!', open)) {
      const end = source.indexOf('>', open);
      if (end === -1) {
        throw new XmlError('Unterminated declaration');
      }
      index = end + 1;
      continue;
    }
    const close = source.indexOf('>', open);
    if (close === -1) {
      throw new XmlError('Unterminated tag');
    }
    const tag = source.slice(open + 1, close);
    index = close + 1;
    if (tag.startsWith('/')) {
      const name = tag.slice(1).trim();
      if (stack.length < 2 || top.name !== name) {
        throw new XmlError(`Unexpected closing tag </${name}>`);
      }
      top.text = decodeEntities(top.text).trim();
      stack.pop();
      continue;
    }
    const selfClosing = tag.endsWith('/');
    const body = selfClosing ? tag.slice(0, -1) : tag;
    const nameMatch = body.match(/^\s*([A-Za-z_][\w.-]*)/);
    if (!nameMatch) {
      throw new XmlError(`Invalid tag <${tag}>`);
    }
    const node = {
      name: nameMatch[1],
      attributes: parseAttributes(body.slice(nameMatch[0].length)),
      children: [],
      text: '',
    };
    top.children.push(node);
    if (!selfClosing) {
      stack.push(node);
    }
  }
  if (stack.length !== 1) {
    throw new XmlError(`Unclosed element <${stack[stack.length - 1].name}>`);
  }
  const element = root.children[0];
  if (!element) {
    throw new XmlError('Empty document');
  }
  return element;
}

/** The first child named `name`, or undefined. */
export const child = (node, name) => node?.children.find((item) => item.name === name);

/** Every child named `name`. */
export const children = (node, name) =>
  node ? node.children.filter((item) => item.name === name) : [];

/** The leaf children as a plain `{ NAME: text }` object (the first one wins). */
export function fields(node) {
  const result = {};
  for (const item of node?.children ?? []) {
    if (item.children.length === 0 && !(item.name in result)) {
      result[item.name] = item.text;
    }
  }
  return result;
}
