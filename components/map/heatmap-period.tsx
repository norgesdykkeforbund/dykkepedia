import { useState } from "react";
import { CalendarDays } from "lucide-react";
import { periods, trafficRange, type TrafficRange } from "@/lib/traffic-range";

export function HeatmapPeriod({ range, onChange }: {
  range?: TrafficRange;
  onChange: (range: TrafficRange) => void;
}) {
  const [open, setOpen] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const { earliest, today } = trafficRange();
  function apply(next: TrafficRange | null) {
    setInvalid(!next);
    if (!next) return;
    onChange(next);
    setOpen(false);
  }
  return <>
    <button type="button" className="flex items-center gap-1.5 py-1 font-medium text-link" aria-expanded={open}
      onClick={() => setOpen(!open)}>
      <CalendarDays size={15} aria-hidden /> Velg periode
    </button>
    {open && <form className="my-2 grid gap-2 border-y border-border py-2" onSubmit={event => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      apply(trafficRange({ fra: String(data.get("fra")), til: String(data.get("til")) }).range);
    }}>
      <div className="flex flex-wrap gap-1">
        {periods.map(days => <button key={days} type="button" className="rounded border border-border px-1.5 py-2 hover:bg-muted"
          onClick={() => apply(trafficRange({ dager: String(days) }).range)}>
          {days === 1 ? "I dag" : days + " dager"}
        </button>)}
      </div>
      {(["fra", "til"] as const).map(key => <label key={key} className="flex items-center justify-between gap-2">
        {key === "fra" ? "Fra" : "Til"} (UTC)
        <input type="date" name={key} required min={earliest} max={today} className="min-w-0 rounded border border-border px-1 py-1 text-base"
          defaultValue={key === "fra" ? range?.from : range?.to} />
      </label>)}
      {invalid && <p role="alert">Startdatoen kan ikke være etter sluttdatoen.</p>}
      <button className="rounded bg-primary py-2 font-semibold text-white">Vis periode</button>
    </form>}
  </>;
}
