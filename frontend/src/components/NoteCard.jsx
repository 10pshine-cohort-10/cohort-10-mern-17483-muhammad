import { Link } from 'react-router';
import StatusBadge from './StatusBadge.jsx';

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export default function NoteCard({ note }) {
  return (
    <li className="note-card">
      <StatusBadge status={note.status} />
      <h2><Link to={`/notes/${note.id}`}>{note.title}</Link></h2>
      <p>Updated <time dateTime={note.updatedAt}>{dateFormat.format(new Date(note.updatedAt))}</time></p>
    </li>
  );
}
