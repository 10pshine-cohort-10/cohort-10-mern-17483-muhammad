import NoteCard from './NoteCard.jsx';

export default function NoteList({ notes, page, filtered }) {
  if (notes.length === 0) {
    let message = 'No notes on this page.';
    if (page === 1) message = filtered ? 'No notes match your filters.' : 'You haven’t created any notes yet.';
    return <p className="notes-empty">{message}</p>;
  }

  return (
    <ul className="notes-grid">
      {notes.map((note) => <NoteCard key={note.id} note={note} />)}
    </ul>
  );
}
