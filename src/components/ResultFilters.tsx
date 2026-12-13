"use client";
import { useState, type ReactNode } from "react";
import { HALL_OPTIONS } from "@/lib/cineverse/hallTypes";
import { EMPTY_FILTERS, activeFilterCount, type FilterOptions, type FormatKey, type ResultFilters, type TimeBand } from "@/lib/cineverse/resultFilters";

interface Props {
  options: FilterOptions;
  filters: ResultFilters;
  onChange: (next: ResultFilters) => void;
  shown: number;
}

const FORMAT_LABEL: Record<FormatKey, string> = {
  "2D-altyazili": "2D Altyazılı",
  "2D-dublaj": "2D Dublaj",
  "3D-altyazili": "3D Altyazılı",
  "3D-dublaj": "3D Dublaj",
  unknown: "Bilinmiyor",
};
const BAND_LABEL: Record<Exclude<TimeBand, "all">, [string, string]> = {
  day: ["Gündüz", "10:00–17:00"],
  evening: ["Akşam", "17:00–23:59"],
  night: ["Gece", "21:00–02:00"],
};
const SCORE_STEPS = [50, 70, 85];
const toggle = <T,>(list: T[], value: T) => list.includes(value) ? list.filter(x => x !== value) : [...list, value];
const dayLabel = (d: string) => d.length !== 8 ? d : new Date(`${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}T12:00:00Z`).toLocaleDateString("tr-TR", { day: "numeric", month: "short", weekday: "short", timeZone: "UTC" });

function Chip({ pressed, onClick, count, hint, children }: { pressed: boolean; onClick: () => void; count?: number; hint?: string; children: ReactNode }) {
  return <button type="button" className="fchip" aria-pressed={pressed} title={hint} onClick={onClick}>{children}{count !== undefined && <span className="fcount">{count}</span>}</button>;
}

function Group({ label, children }: { label: string; children: ReactNode }) {
  return <div className="filter-group" role="group" aria-label={label}><span className="filter-label">{label}</span><div className="filter-chips">{children}</div></div>;
}

export default function ResultFilterBar({ options: o, filters: f, onChange, shown }: Props) {
  const [open, setOpen] = useState(false);
  const set = (patch: Partial<ResultFilters>) => onChange({ ...f, ...patch });
  const active = activeFilterCount(f);
  const showCinemas = o.cinemas.length > 1;
  const showDays = o.days.length > 1;
  const showBands = o.timeBands.some(b => b.count < o.total);
  const showFormats = o.formats.length > 1;
  const showHalls = o.hallTypes.length > 1;
  const showPrice = !!o.priceRange && (o.priceRange.min < o.priceRange.max || o.hasUnknownPrice);
  if (!showCinemas && !showDays && !showBands && !showFormats && !showHalls && !showPrice && !o.hasScores) return null;

  return (
    <details className="filters" open={open} onToggle={e => setOpen(e.currentTarget.open)}>
      <summary><span className="filters-title">Filtrele</span>{active > 0 && <span className="filters-badge">{active} aktif</span>}<span className="filters-count" aria-live="polite">{active > 0 ? `${shown} / ${o.total} seans gösteriliyor` : `${o.total} seans`}</span></summary>
      <div className="filters-body">
        {showCinemas && <Group label="Sinema">
          <Chip pressed={!f.cinemaIds.length} onClick={() => set({ cinemaIds: [] })}>Tümü</Chip>
          {o.cinemas.map(c => <Chip key={c.id} pressed={f.cinemaIds.includes(c.id)} count={c.count} onClick={() => set({ cinemaIds: toggle(f.cinemaIds, c.id) })}>{c.title}</Chip>)}
        </Group>}
        {showDays && <Group label="Gün">
          <Chip pressed={!f.days.length} onClick={() => set({ days: [] })}>Tümü</Chip>
          {o.days.map(d => <Chip key={d.value} pressed={f.days.includes(d.value)} count={d.count} onClick={() => set({ days: toggle(f.days, d.value) })}>{dayLabel(d.value)}</Chip>)}
        </Group>}
        {showBands && <Group label="Saat">
          <Chip pressed={f.timeBand === "all"} onClick={() => set({ timeBand: "all" })}>Tümü</Chip>
          {o.timeBands.map(b => <Chip key={b.value} pressed={f.timeBand === b.value} count={b.count} hint={BAND_LABEL[b.value][1]} onClick={() => set({ timeBand: f.timeBand === b.value ? "all" : b.value })}>{BAND_LABEL[b.value][0]}</Chip>)}
        </Group>}
        {showFormats && <Group label="Format ve dil">
          <Chip pressed={!f.formats.length} onClick={() => set({ formats: [] })}>Tümü</Chip>
          {o.formats.map(x => <Chip key={x.value} pressed={f.formats.includes(x.value)} count={x.count} onClick={() => set({ formats: toggle(f.formats, x.value) })}>{FORMAT_LABEL[x.value]}</Chip>)}
        </Group>}
        {showHalls && <Group label="Salon türü">
          <Chip pressed={!f.hallTypes.length} onClick={() => set({ hallTypes: [] })}>Tümü</Chip>
          {o.hallTypes.map(h => <Chip key={h.value} pressed={f.hallTypes.includes(h.value)} count={h.count} onClick={() => set({ hallTypes: toggle(f.hallTypes, h.value) })}>{HALL_OPTIONS.find(x => x.value === h.value)!.label}</Chip>)}
        </Group>}
        {showPrice && <Group label="Kişi başı fiyat">
          <label className="fprice"><input type="number" min={0} step={10} inputMode="numeric" aria-label="En yüksek kişi başı fiyat (TL)" placeholder={String(Math.ceil(o.priceRange!.max))} value={f.maxPrice ?? ""} onChange={e => { const v = Number(e.target.value); set({ maxPrice: e.target.value === "" || !Number.isFinite(v) ? null : Math.max(0, v) }); }} /><span>TL'ye kadar</span></label>
          {o.hasUnknownPrice && <label className="fcheck"><input type="checkbox" checked={f.includeUnknownPrice} onChange={e => set({ includeUnknownPrice: e.target.checked })} />Fiyatı bilinmeyenleri de göster</label>}
        </Group>}
        {o.hasScores && <Group label="Koltuk puanı">
          <Chip pressed={f.minScore === null} onClick={() => set({ minScore: null })}>Tümü</Chip>
          {SCORE_STEPS.map(n => <Chip key={n} pressed={f.minScore === n} onClick={() => set({ minScore: f.minScore === n ? null : n })}>{n}+</Chip>)}
        </Group>}
        {active > 0 && <button type="button" className="filters-clear" onClick={() => onChange(EMPTY_FILTERS)}>Filtreleri temizle ×</button>}
      </div>
      <style>{css}</style>
    </details>
  );
}

const css = `
.filters { background:var(--surface); border:1px solid var(--border); border-radius:12px; margin:1rem 0; }
.filters > summary { display:flex; align-items:center; gap:.6rem; padding:.8rem 1rem; cursor:pointer; list-style:none; font-size:.9rem; }
.filters > summary::-webkit-details-marker { display:none; }
.filters > summary::before { content:"▸"; color:var(--accent); transition:transform .15s; }
.filters[open] > summary::before { transform:rotate(90deg); }
.filters > summary:focus-visible { outline:2px solid var(--accent); outline-offset:3px; border-radius:12px; }
.filters-title { font-weight:700; }
.filters-badge { background:#d6f85b16; border:1px solid var(--accent); color:var(--accent); border-radius:999px; padding:.1rem .55rem; font-size:.72rem; font-weight:700; }
.filters-count { margin-left:auto; color:var(--text-dim); font-size:.8rem; font-variant-numeric:tabular-nums; text-align:right; }
.filters-body { display:grid; gap:.85rem; padding:.9rem 1rem 1rem; border-top:1px solid var(--border); }
.filter-group { display:grid; grid-template-columns:112px minmax(0,1fr); gap:.75rem; align-items:start; }
.filter-label { color:var(--text-dim); font-size:.72rem; font-weight:700; letter-spacing:.06em; text-transform:uppercase; padding-top:.6rem; }
.filter-chips { display:flex; flex-wrap:wrap; gap:.4rem; align-items:center; min-width:0; max-height:9.5rem; overflow-y:auto; padding:2px; }
.fchip { display:inline-flex; align-items:center; gap:.45rem; max-width:100%; border:1px solid var(--border); border-radius:10px; background:var(--surface-2); color:var(--text); padding:.45rem .75rem; font-size:.82rem; text-align:left; transition:background .15s,border-color .15s; }
.fchip:hover { border-color:var(--accent-dim); }
.fchip[aria-pressed="true"] { border-color:var(--accent); background:#d6f85b16; color:var(--accent); font-weight:700; }
.fcount { color:var(--text-dim); font-size:.72rem; font-weight:400; font-variant-numeric:tabular-nums; }
.fchip[aria-pressed="true"] .fcount { color:inherit; opacity:.75; }
.fprice { display:inline-flex; align-items:center; gap:.5rem; color:var(--text-dim); font-size:.82rem; }
.fprice input { width:6.5rem; background:#111418; border:1px solid var(--border); border-radius:10px; color:var(--text); padding:.45rem .6rem; font-size:.85rem; color-scheme:dark; }
.fprice input:focus { outline:2px solid var(--accent); outline-offset:2px; }
.fcheck { display:inline-flex; align-items:center; gap:.4rem; color:var(--text-dim); font-size:.82rem; cursor:pointer; }
.fcheck input { accent-color:var(--accent); width:1rem; height:1rem; margin:0; }
.filters-clear { justify-self:start; background:transparent; border:1px solid var(--border); color:var(--text-dim); border-radius:10px; padding:.45rem .75rem; font-size:.82rem; }
.filters-clear:hover { border-color:var(--accent); color:var(--accent); }
@media (max-width:520px) {
  .filters > summary { flex-wrap:wrap; padding:.7rem .8rem; }
  .filters-body { padding:.8rem; }
  .filter-group { grid-template-columns:minmax(0,1fr); gap:.3rem; }
  .filter-label { padding-top:0; }
  .fchip { overflow-wrap:anywhere; }
}
@media (prefers-reduced-motion:reduce) { .filters > summary::before, .fchip { transition:none; } }
`;
