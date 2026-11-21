import { useId, useState } from 'react';
import Button from './Button';
import { UploadCloudIcon } from '../icons';

function formatSize(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function FileUpload({
  value,
  onChange,
  accept = '*',
  error,
  label,
  hint,
  maxSize,
  disabled = false,
  removeLabel = 'Remove selected file',
}) {
  // Stable across renders — the previous Math.random id broke label wiring.
  const generatedId = useId();
  const id = `file-${generatedId}`;
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const [dragging, setDragging] = useState(false);
  const [localError, setLocalError] = useState('');

  const hints = [hint, accept && accept !== '*' ? `Accepted: ${accept}` : '', maxSize ? `Max ${formatSize(maxSize)}` : '']
    .filter(Boolean)
    .join(' · ');
  const shownError = error || localError;

  const handleFiles = (files) => {
    const file = files?.[0] || null;
    if (!file) {
      setLocalError('');
      onChange(null);
      return;
    }
    if (maxSize && file.size > maxSize) {
      setLocalError(`File is too large (max ${formatSize(maxSize)}).`);
      onChange(null);
      return;
    }
    setLocalError('');
    onChange(file);
  };

  return (
    <div>
      {label && (
        <label htmlFor={id} className="mb-1 block text-sm font-medium text-slate-700">
          {label}
        </label>
      )}
      <input
        id={id}
        type="file"
        className="peer sr-only"
        accept={accept}
        disabled={disabled}
        aria-invalid={shownError ? 'true' : undefined}
        aria-describedby={[hints ? hintId : null, shownError ? errorId : null].filter(Boolean).join(' ') || undefined}
        onChange={(event) => handleFiles(event.target.files)}
      />
      <label
        htmlFor={id}
        onDragOver={(event) => {
          if (disabled) return;
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          if (disabled) return;
          event.preventDefault();
          setDragging(false);
          handleFiles(event.dataTransfer?.files);
        }}
        className={`mt-1 flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed px-4 py-6 text-center transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-brand-500 peer-focus-visible:ring-offset-2 ${
          disabled ? 'cursor-not-allowed opacity-60' : ''
        } ${
          shownError
            ? 'border-red-300 bg-red-50'
            : dragging
              ? 'border-brand-500 bg-brand-50'
              : 'border-slate-300 bg-slate-50 hover:border-brand-400 hover:bg-brand-50/50'
        }`}
      >
        <UploadCloudIcon className="mb-2 h-6 w-6 text-brand-500" />
        {value ? (
          <p className="break-all text-xs font-semibold text-brand-700">{value}</p>
        ) : (
          <p className="text-xs font-medium text-slate-500">Click to choose a file or drop it here</p>
        )}
        {hints && (
          <p id={hintId} className="mt-1 text-[11px] leading-relaxed text-slate-400">
            {hints}
          </p>
        )}
      </label>
      {value && (
        <Button
          variant="ghost"
          size="sm"
          className="mt-1"
          disabled={disabled}
          onClick={() => {
            setLocalError('');
            onChange(null);
          }}
          aria-label={removeLabel}
        >
          Remove
        </Button>
      )}
      {shownError && (
        <p id={errorId} role="alert" className="mt-1 text-xs font-medium text-red-600">
          {shownError}
        </p>
      )}
    </div>
  );
}
