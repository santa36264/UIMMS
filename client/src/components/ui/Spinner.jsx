export default function Spinner({ className = '', message }) {
  return (
    <div className={`inline-flex items-center gap-2 text-slate-500 ${className}`} role="status">
      <span className="h-5 w-5 animate-spin rounded-full border-2 border-indigo-500 border-t-transparent" aria-hidden="true" />
      {message && <span className="text-sm">{message}</span>}
      <span className="sr-only">Loading</span>
    </div>
  );
}

export function CenterSpinner({ message }) {
  return (
    <div className="flex items-center justify-center p-10">
      <Spinner message={message} />
    </div>
  );
}