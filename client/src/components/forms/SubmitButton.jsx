import Button from '../ui/Button.jsx';

/**
 * SubmitButton — a Button with sensible submit defaults (components.md §8).
 *
 * - Automatically disabled while `loading` is true (prevents double-submit).
 * - Defaults to primary variant and type="submit".
 * - Accepts all Button props as pass-through.
 *
 * Usage:
 *   <SubmitButton loading={busy}>Save changes</SubmitButton>
 *   <SubmitButton loading={busy} disabled={!isDirty}>Submit</SubmitButton>
 */
export default function SubmitButton({ children = 'Submit', loading = false, disabled = false, ...props }) {
  return (
    <Button
      type="submit"
      loading={loading}
      disabled={disabled || loading}
      {...props}
    >
      {children}
    </Button>
  );
}
