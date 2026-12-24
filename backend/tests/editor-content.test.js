import assert from 'node:assert/strict';
import { normalizeEditorContent } from '../src/utils/editor-content.js';

describe('Notes editor content', () => {
  it('preserves supported formatting and derives plain text across blocks and lists', () => {
    const document = { type: 'doc', content: [
      { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Heading' }] },
      { type: 'paragraph', content: [
        { type: 'text', text: 'Bold', marks: [{ type: 'bold' }] },
        { type: 'hardBreak' }, { type: 'text', text: 'Line two' },
      ] },
      { type: 'orderedList', attrs: { start: 3 }, content: [
        { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'List item' }] }] },
      ] },
    ] };
    const normalized = normalizeEditorContent(document);
    assert.equal(normalized.contentText, 'Heading\nBold\nLine two\nList item');
    assert.deepEqual(normalized.contentJson.content[1].content[0].marks, [{ type: 'bold' }]);
    assert.equal(normalized.contentJson.content[2].attrs.start, 3);
    assert.deepEqual(normalizeEditorContent({ type: 'doc', content: [] }).contentJson, { type: 'doc', content: [] });
  });

  it('keeps an HTTP or HTTPS link destination and strips client-supplied rendering attributes', () => {
    const link = (attrs) => ({ type: 'doc', content: [{ type: 'paragraph', content: [{
      type: 'text', text: 'Link', marks: [{ type: 'link', attrs }],
    }] }] });
    const result = normalizeEditorContent(link({
      href: 'https://example.test/path', target: '_blank', rel: 'opener', class: 'style-from-input',
    }));
    assert.deepEqual(result.contentJson.content[0].content[0].marks,
      [{ type: 'link', attrs: { href: 'https://example.test/path' } }]);
    for (const href of ['data:text/plain,example', '//example.test/path', 'https://user@example.test/']) {
      assert.throws(() => normalizeEditorContent(link({ href })), TypeError);
    }
  });

  it('rejects unknown nodes, invalid nesting, node attributes, and oversized structures', () => {
    for (const content of [
      [{ type: 'image', attrs: { src: 'https://example.test/image' } }],
      [{ type: 'paragraph', content: [{ type: 'heading', attrs: { level: 1 } }] }],
      [{ type: 'paragraph', attrs: { class: 'unknown' } }],
      [{ type: 'heading', attrs: { level: 7 } }],
      Array.from({ length: 2000 }, () => ({ type: 'paragraph' })),
      [Array.from({ length: 13 }).reduce((child) => ({ type: 'blockquote', content: [child] }), { type: 'paragraph' })],
    ]) {
      assert.throws(() => normalizeEditorContent({ type: 'doc', content }), TypeError);
    }
  });
});
