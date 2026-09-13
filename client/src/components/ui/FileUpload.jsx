import Button from './Button';

export function FileUpload({ value, onChange, accept = '*', error, label }) {
  const id = `file-${Math.random().toString(36).slice(2, 9)}`;
  return (
    <div>
      {label && (
        <label htmlFor={id} className="mb-1 block text-sm font-medium text-slate-700">
          {label}
        </label>
      )}
      <label
        htmlFor={id}
        className={`flex cursor-pointer flex-col items-center justify-center rounded-md border border-dashed px-4 py-6 text-center transition ${
          error ? 'border-red-300 bg-red-50' : 'border-slate-300 bg-slate-50 hover:border-indigo-400 hover:bg-indigo-50'
        }`}
      >
        <svg className="mb-1 h-6 w-6 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 13a7 7 0 11-9 6.71M8 12l4-4m0 0l4 4m-4-4v8" />
        </svg>
        {value ? (
          <p className="text-xs font-medium text-indigo-600">{value}</p>
        ) : (
          <p className="text-xs text-slate-500">Click to choose a file</p>
        )}
      </label>
      <input
        id={id}
        type="file"
        className="sr-only"
        accept={accept}
        onChange={(e) => onChange(e.target.files?.[0] || null)}
      />
      {value && (
        <Button variant="ghost" size="sm" className="mt-1" onClick={() => onChange(null)}>
          Remove
        </Button>
      )}
      {error && <p className="mt-1 text-xs font-medium text-red-600">{error}</p>}
    </div>
  );
}