/**
 * RequiredIndicator — inline red asterisk for required fields (components.md §8).
 * Renders aria-hidden so screen-readers rely on the label's `required` prop,
 * not the visual symbol.
 *
 * Usage:
 *   <label>Email <RequiredIndicator /></label>
 */
export default function RequiredIndicator() {
  return (
    <span className="ml-0.5 text-red-500" aria-hidden="true">*</span>
  );
}
