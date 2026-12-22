import { isLogoPosition, logoPositions, type LogoPosition } from "@/lib/ndf-logo";

export function LogoPositionSelect({ value, onChange, disabled }: {
  value: LogoPosition;
  onChange: (value: LogoPosition) => void;
  disabled?: boolean;
}) {
  return (
    <label className="mt-4 flex flex-wrap items-center gap-2 text-sm font-semibold text-ink">
      NDF-logo på Om
      <select
        className="h-10 rounded-lg border border-border bg-card px-3 font-normal"
        value={value}
        disabled={disabled}
        onChange={event => {
          if (isLogoPosition(event.target.value)) onChange(event.target.value);
        }}
      >
        {Object.entries(logoPositions).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select>
    </label>
  );
}
