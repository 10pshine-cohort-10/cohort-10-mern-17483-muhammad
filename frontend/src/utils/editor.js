import StarterKit from '@tiptap/starter-kit';

export const blankDocument = { type: 'doc', content: [{ type: 'paragraph' }] };

export function safeLink(value) {
  if (!/^https?:\/\//i.test(value) || value.length > 2048 || /[\u0000-\u0020\u007f]/.test(value)) return false;
  try {
    const url = new URL(value);
    return url.href.length <= 2048 && !url.username && !url.password;
  } catch {
    return false;
  }
}

export const noteExtensions = [StarterKit.configure({
  link: {
    openOnClick: false,
    autolink: false,
    linkOnPaste: false,
    isAllowedUri: safeLink,
    HTMLAttributes: { target: null, rel: 'noopener noreferrer' },
  },
})];
