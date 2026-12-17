import type { ToggleProps } from './ToggleProps.js';

/** An on/off switch; name it with a <label htmlFor={id}>. */
export function Toggle({ id, checked, onChange, disabled = false, describedBy }: ToggleProps) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-describedby={describedBy}
      className="toggle"
      disabled={disabled}
      onClick={() => onChange(!checked)}
    >
      <span className="toggle__knob" />
    </button>
  );
}
