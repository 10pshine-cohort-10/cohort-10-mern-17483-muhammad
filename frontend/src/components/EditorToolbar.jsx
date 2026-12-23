import { useEditorState } from '@tiptap/react';
import { useId, useRef, useState } from 'react';
import { safeLink } from '../utils/editor.js';

const controls = [
  ['Bold', 'bold', 'toggleBold'],
  ['Italic', 'italic', 'toggleItalic'],
  ['Underline', 'underline', 'toggleUnderline'],
  ['Heading', 'heading', 'toggleHeading', { level: 2 }],
  ['Bullets', 'bulletList', 'toggleBulletList'],
  ['Numbered list', 'orderedList', 'toggleOrderedList'],
  ['Quote', 'blockquote', 'toggleBlockquote'],
  ['Code block', 'codeBlock', 'toggleCodeBlock'],
];

export default function EditorToolbar({ editor, disabled }) {
  const [link, setLink] = useState(null);
  const [invalidLink, setInvalidLink] = useState(false);
  const input = useRef(null);
  const linkId = useId();
  const state = useEditorState({
    editor,
    selector: ({ editor: current }) => ({
      controls: controls.map(([, type, action, options]) => ({
        active: current.isActive(type, options),
        enabled: current.can()[action](options),
      })),
      link: current.isActive('link'),
      hasSelection: !current.state.selection.empty,
    }),
  });

  function openLink() {
    setInvalidLink(false);
    setLink(editor.getAttributes('link').href ?? '');
  }

  function applyLink() {
    if (disabled) return;
    const href = link.trim();
    if (!safeLink(href)) {
      setInvalidLink(true);
      input.current?.focus();
      return;
    }
    editor.chain().focus().extendMarkRange('link').setLink({ href }).run();
    setLink(null);
    setInvalidLink(false);
  }

  return (
    <>
      <div className="editor-buttons" role="group" aria-label="Text formatting">
        {controls.map(([label, type, action, options], index) => (
          <button
            key={type}
            type="button"
            className="secondary"
            disabled={disabled || !state.controls[index].enabled}
            aria-pressed={state.controls[index].active}
            onClick={() => editor.chain().focus()[action](options).run()}
          >
            {label}
          </button>
        ))}
        <button
          type="button"
          className="secondary"
          disabled={disabled || (!state.hasSelection && !state.link && link === null)}
          aria-expanded={link !== null}
          aria-controls={link !== null ? linkId : undefined}
          onClick={link === null ? openLink : () => setLink(null)}
        >
          Link
        </button>
      </div>
      {link !== null && (
        <div id={linkId} className="editor-link">
          <label>
            Link URL
            <input
              ref={input}
              autoFocus
              type="text"
              inputMode="url"
              value={link}
              disabled={disabled}
              aria-invalid={invalidLink}
              aria-describedby={invalidLink ? `${linkId}-error` : undefined}
              onChange={(event) => setLink(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  applyLink();
                }
              }}
            />
          </label>
          <button type="button" className="secondary" disabled={disabled} onClick={applyLink}>Apply link</button>
          {state.link && (
            <button type="button" className="secondary" disabled={disabled} onClick={() => {
              editor.chain().focus().extendMarkRange('link').unsetLink().run();
              setLink(null);
            }}>Remove link</button>
          )}
          {invalidLink && <p id={`${linkId}-error`} role="alert">Enter a valid HTTP or HTTPS URL.</p>}
        </div>
      )}
    </>
  );
}
