export default function Feedback({ children, error = false }) {
  return (
    <p className={error ? 'feedback feedback-error' : 'feedback'} role={error ? 'alert' : 'status'}>
      {children}
    </p>
  );
}
