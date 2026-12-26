/**
 * The pill switch used across Settings. Previously this markup was pasted
 * inline wherever a toggle was needed, and none of the copies were wired to
 * state or reachable by keyboard.
 */
export function ToggleSwitch({
  checked,
  onChange,
  label,
  description,
  disabled = false,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  description?: string;
  disabled?: boolean;
}) {
  return (
    <label
      className={`flex items-start justify-between gap-4 ${
        disabled ? "opacity-50 cursor-not-allowed" : "cursor-pointer"
      }`}
    >
      <span className="min-w-0">
        <span className="block text-[14px] text-text-secondary">{label}</span>
        {description && (
          <span className="block text-[12px] text-text-muted mt-0.5">{description}</span>
        )}
      </span>

      <span className="relative shrink-0 mt-0.5">
        <input
          type="checkbox"
          className="sr-only peer"
          checked={checked}
          disabled={disabled}
          onChange={(e) => onChange(e.target.checked)}
        />
        <span className="block w-10 h-6 rounded-full bg-switch-background peer-checked:bg-primary peer-focus-visible:ring-2 peer-focus-visible:ring-primary/40 transition-colors" />
        <span className="absolute left-0.5 top-0.5 w-5 h-5 rounded-full bg-white shadow peer-checked:translate-x-4 transition-transform" />
      </span>
    </label>
  );
}
