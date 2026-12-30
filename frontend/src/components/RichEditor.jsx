import { EditorContent, useEditor } from '@tiptap/react';
import { useEffect } from 'react';
import { blankDocument, noteExtensions } from '../utils/editor.js';
import EditorToolbar from './EditorToolbar.jsx';

export default function RichEditor({ initialContent, disabled, onChange }) {
  const content = initialContent?.content?.length ? initialContent : blankDocument;
  const editor = useEditor({
    extensions: noteExtensions,
    content,
    editable: !disabled,
    editorProps: {
      attributes: { class: 'note-content', role: 'textbox', 'aria-label': 'Note content', 'aria-multiline': 'true' },
    },
    onUpdate: ({ editor: instance }) => onChange(instance.getJSON()),
  });

  useEffect(() => {
    editor?.setEditable(!disabled, false);
  }, [editor, disabled]);

  return (
    <div className="rich-editor">
      {editor && <EditorToolbar editor={editor} disabled={disabled} />}
      <EditorContent editor={editor} />
    </div>
  );
}
