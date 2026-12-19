export default function Pagination({ page, hasMore, onPageChange }) {
  if (page === 1 && !hasMore) return null;
  return (
    <nav className="notes-pagination" aria-label="Notes pages">
      <button className="secondary" type="button" disabled={page === 1} onClick={() => onPageChange(page - 1)}>
        Previous
      </button>
      <span aria-live="polite">Page {page}</span>
      <button className="secondary" type="button" disabled={!hasMore} onClick={() => onPageChange(page + 1)}>
        Next
      </button>
    </nav>
  );
}
