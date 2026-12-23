import { useEffect, useId, useRef } from 'react';
import Feedback from './Feedback.jsx';

export default function ConfirmDialog({ title, children, confirmLabel, busy, busyLabel, danger = false, error, onCancel, onConfirm }) {
  const dialog = useRef(null);
  const cancel = useRef(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const current = dialog.current;
    current.showModal();
    cancel.current.focus();
    return () => current.close();
  }, []);

  return (
    <dialog
      ref={dialog}
      className="confirm-dialog"
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onCancel();
      }}
    >
      <h2 id={titleId}>{title}</h2>
      <p id={descriptionId}>{children}</p>
      {error && <Feedback error>{error}</Feedback>}
      <div className="note-actions">
        <button ref={cancel} className="secondary" type="button" disabled={busy} onClick={onCancel}>Cancel</button>
        <button className={danger ? 'danger' : undefined} type="button" disabled={busy} onClick={onConfirm}>
          {busy ? busyLabel : confirmLabel}
        </button>
      </div>
    </dialog>
  );
}
