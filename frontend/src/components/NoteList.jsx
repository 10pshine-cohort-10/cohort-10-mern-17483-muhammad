import NoteCard from './NoteCard.jsx';

export default function NoteList({ notes, page }) {
  if (notes.length === 0) {
    return <p className="notes-empty">{page === 1 ? 'You haven’t created any notes yet.' : 'No notes on this page.'}</p>;
  }

  return (
    <ul className="notes-grid">
      {notes.map((note) => <NoteCard key={note.id} note={note} />)}
    </ul>
  );
}
