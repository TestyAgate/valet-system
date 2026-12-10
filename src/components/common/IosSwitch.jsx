export default function IosSwitch({ checked, onChange, ariaLabel = 'Toggle' }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      onClick={(e) => {
        e.stopPropagation();
        onChange(!checked);
      }}
      className={`ios-switch ${checked ? 'on' : ''}`}
    >
      <span className="ios-switch-thumb" />
    </button>
  );
}