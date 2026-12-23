const textBlocks = new Set(['paragraph', 'heading']);
const listTypes = new Set(['bulletList', 'orderedList']);
const blockTypes = new Set([
  ...textBlocks, ...listTypes, 'blockquote', 'codeBlock', 'horizontalRule',
]);
const simpleMarks = new Set(['bold', 'italic', 'strike', 'code', 'underline']);
const inlineTypes = new Set(['text', 'hardBreak']);
const listItems = new Set(['listItem']);
const codeText = new Set(['text']);
const documents = new Set(['doc']);

function objectWithKeys(value, keys) {
  return value !== null && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype
    && Object.keys(value).every((key) => keys.includes(key));
}

function invalid() {
  throw new TypeError('Invalid notes editor content.');
}

function safeMark(mark) {
  if (!objectWithKeys(mark, ['type', 'attrs'])) invalid();
  if (simpleMarks.has(mark.type) && mark.attrs === undefined) return { type: mark.type };
  if (mark.type !== 'link' || !objectWithKeys(mark.attrs, ['href', 'target', 'rel', 'class', 'title'])) invalid();

  const href = mark.attrs.href;
  const url = typeof href === 'string' && href.length <= 2048
    && /^https?:\/\//i.test(href) && !/[\u0000-\u0020\u007f]/.test(href)
    ? URL.parse(href)
    : null;
  if (!url || url.href.length > 2048 || !['http:', 'https:'].includes(url.protocol)
    || url.username || url.password) invalid();
  return { type: 'link', attrs: { href: url.href } };
}

function attributes(node) {
  if (node.type === 'heading') {
    if (!objectWithKeys(node.attrs, ['level']) || !Number.isInteger(node.attrs.level)
      || node.attrs.level < 1 || node.attrs.level > 6) invalid();
    return { level: node.attrs.level };
  }
  if (node.type === 'orderedList') {
    if (node.attrs !== undefined && !objectWithKeys(node.attrs, ['start', 'type'])) invalid();
    const { start = 1, type = null } = node.attrs ?? {};
    if (!Number.isInteger(start) || start < 1 || start > 1_000_000
      || ![null, 'a', 'A', 'i', 'I', '1'].includes(type)) invalid();
    return { start, type };
  }
  if (node.type === 'codeBlock') {
    if (node.attrs !== undefined && !objectWithKeys(node.attrs, ['language'])) invalid();
    const language = node.attrs?.language ?? null;
    if (language !== null && (typeof language !== 'string' || !/^[a-zA-Z0-9_+#-]{1,32}$/.test(language))) invalid();
    return { language };
  }
  if (node.attrs !== undefined) invalid();
  return undefined;
}

function childrenOf(node) {
  if (node.type === 'doc' || node.type === 'blockquote' || node.type === 'listItem') return blockTypes;
  if (listTypes.has(node.type)) return listItems;
  return node.type === 'codeBlock' ? codeText : inlineTypes;
}

function visit(node, allowed, depth, budget, inCodeBlock = false) {
  budget.remaining -= 1;
  if (depth > 12 || budget.remaining < 0 || !objectWithKeys(node, ['type', 'attrs', 'content', 'text', 'marks'])
    || !allowed.has(node.type)) invalid();

  const { type } = node;
  if (type === 'text') {
    if (typeof node.text !== 'string' || node.text.length === 0 || node.content !== undefined || node.attrs !== undefined) invalid();
    const marks = node.marks === undefined ? [] : node.marks;
    if (!Array.isArray(marks) || marks.length > 6 || (inCodeBlock && marks.length > 0)) invalid();
    const result = { type, text: node.text };
    if (marks.length) result.marks = marks.map(safeMark);
    return { node: result, text: node.text };
  }

  if (node.text !== undefined || node.marks !== undefined) invalid();
  const result = { type };
  const attrs = attributes(node);
  if (attrs) result.attrs = attrs;
  if (type === 'hardBreak' || type === 'horizontalRule') {
    if (node.content !== undefined) invalid();
    return { node: result, text: type === 'hardBreak' ? '\n' : '' };
  }

  const children = node.content === undefined ? [] : node.content;
  if (!Array.isArray(children) || children.length > budget.remaining) invalid();
  if ((type === 'blockquote' || type === 'listItem' || listTypes.has(type)) && !children.length) invalid();
  if (type === 'listItem' && children[0]?.type !== 'paragraph') invalid();
  const allowedChildren = childrenOf(node);
  const mapped = children.map((child) => visit(child, allowedChildren, depth + 1, budget, type === 'codeBlock'));
  if (mapped.length || type === 'doc') result.content = mapped.map((item) => item.node);
  const separator = textBlocks.has(type) || type === 'codeBlock' ? '' : '\n';
  return { node: result, text: mapped.map((item) => item.text).join(separator) };
}

export function normalizeEditorContent(document) {
  const result = visit(document, documents, 0, { remaining: 2000 });
  return { contentJson: result.node, contentText: result.text };
}
