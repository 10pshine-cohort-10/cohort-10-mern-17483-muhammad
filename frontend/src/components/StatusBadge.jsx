export default function StatusBadge({ status }) {
  return <span className={`note-status note-status-${status}`}>{status === 'archived' ? 'Archived' : 'Active'}</span>;
}
