"use client";
import { useMemo, useRef, useState } from "react";
import { trSort } from "@/lib/cineverse/filters";
import { seatBlocks } from "@/lib/cineverse/seatLayout";
import { hallLabels } from "@/lib/cineverse/hallTypes";
import { EMPTY_FILTERS, activeFilterCount, filterOptions, matchesSessionFilters, matchesShowtimeFilters, pruneFilters, sessionKey as keyOf, sessionPrice } from "@/lib/cineverse/resultFilters";
import ResultFilterBar from "./ResultFilters";
import type { SearchResult, SearchResultSession, Showtime } from "@/lib/cineverse/types";

interface Props {
  result: SearchResult;
}

const REGION_LABEL: Record<string, string> = {
  front: "Ön sıra",
  middle: "Orta sıra",
  back: "Arka sıra",
};

const SIDE_LABEL: Record<string, string> = {
  left: "solda",
  center: "ortada",
  right: "sağda",
};

function formatName(st: Showtime): string {
  const lang = st.language === "altyazili" ? "Altyazılı" : st.language === "dublaj" ? "Dublaj" : "";
  return [st.dimension, lang].filter(Boolean).join(" ") || st.formatLabel;
}

export default function ResultList({ result }: Props) {
  const [sort,setSort] = useState("score");
  const [rawFilters,setFilters] = useState(EMPTY_FILTERS);
  const options = useMemo(() => filterOptions(result), [result]);
  // Sonuç değişirse artık var olmayan seçenekler seçimden düşer.
  const filters = useMemo(() => pruneFilters(rawFilters, options), [rawFilters, options]);
  const filtering = activeFilterCount(filters) > 0;
  const sessions = result.sessions.filter(s => matchesSessionFilters(s, filters));
  const price = (s: SearchResultSession) => sessionPrice(s) ?? Infinity;
  const chronological = (a: SearchResultSession,b: SearchResultSession) => a.showtime.showtimeKey.localeCompare(b.showtime.showtimeKey) || trSort(a.cinema.title,b.cinema.title);
  const withSeats = sessions.filter((s) => s.suggestedGroups.length > 0).sort((a,b) => (sort === "score" ? (b.suggestedGroups[0]?.score ?? 0)-(a.suggestedGroups[0]?.score ?? 0) : sort === "free" ? b.seatMap.availableSeats-a.seatMap.availableSeats : sort === "price" ? price(a)-price(b) : sort === "cinema" ? trSort(a.cinema.title,b.cinema.title) : 0) || chronological(a,b));
  const withoutSeats = sessions.filter((s) => s.suggestedGroups.length === 0).sort(chronological);
  const mapped = new Set(result.sessions.map(keyOf));
  const unscanned = (result.matches ?? []).filter(s => !mapped.has(keyOf(s)) && matchesShowtimeFilters(s, filters));
  const issues = new Map((result.seatIssues ?? []).map(issue => [issue.sessionKey,issue]));
  const unavailable = unscanned.filter(s => ["insufficient","ticket-unavailable"].includes(issues.get(keyOf(s))?.kind ?? ""));
  const unresolved = unscanned.filter(s => !unavailable.includes(s));
  const shown = withSeats.length + withoutSeats.length + unscanned.length;
  const allWithSeats = result.sessions.filter(s => s.suggestedGroups.length > 0).length;

  return (
    <section className="results">
      <header className="rh">
        <h2>{result.movieTitle}</h2>
        <p>
          {result.partySize} kişi için{" "}
          <strong>{withSeats.length}</strong>{filtering && ` (filtresiz ${allWithSeats})`} seansta yan yana koltuk bulundu.{" "}
          <span className="dim">({result.sessions.length} harita alındı / {result.matchedSessions ?? result.sessions.length} eşleşen seans)</span>
        </p>
      </header>
      <ResultFilterBar options={options} filters={filters} onChange={setFilters} shown={shown} />
      <label className="sort">Sırala <select value={sort} onChange={e => setSort(e.target.value)}><option value="score">Koltuk puanı</option><option value="time">Tarih ve saat</option><option value="free">Uygun koltuk sayısı</option><option value="price">Bilet fiyatı</option><option value="cinema">Sinema adı</option></select></label>
      {result.scanStopped && <p role="status" className="dim">{result.scanStopped}</p>}
      {unavailable.length > 0 && <p className="dim">{unavailable.length} seansta seçilen bilet türü veya kişi sayısı karşılanamadı.</p>}
      {unresolved.length > 0 && <p className="dim">{unresolved.length} seansın koltuk durumu doğrulanamadı.</p>}

      {shown === 0 && filtering && (
        <div className="empty" role="status">Bu filtrelerle eşleşen seans yok.<br /><button type="button" className="plan-open empty-clear" onClick={() => setFilters(EMPTY_FILTERS)}>Filtreleri temizle</button></div>
      )}
      {shown === 0 && !filtering && (
        <div className="empty">Verilen kriterlere uyan seans yok. Saat aralığını genişletmeyi veya tarihi değiştirmeyi deneyin.</div>
      )}

      <div className="grid">
        {withSeats.map(s => <SessionCard key={s.showtime.cinemaCode+':'+s.showtime.sessionId} s={s} />)}
      </div>

      {withoutSeats.length > 0 && <details className="without">
        <summary>{withoutSeats.length} seansta seçilen kriterlerde yan yana yer yok</summary>
        <div className="grid">{withoutSeats.map(s => <SessionCard key={keyOf(s)} s={s} />)}</div>
      </details>}

      {[{title:"Bilet türü veya kişi sayısı uygun olmayan seanslar",items:unavailable},{title:"Koltuk durumu doğrulanamayan seanslar",items:unresolved}].filter(group=>group.items.length).map(group=><details className="without" key={group.title}><summary>{group.title} ({group.items.length})</summary>
        <ul>{group.items.map(s => <li key={keyOf(s)}><strong>{s.cinema.title}</strong> · {formatDate(s.showtime.dateStr)} {s.showtime.time} · {formatName(s.showtime)} · {hallLabels(s.showtime.hallTech,s.showtime.formatLabel).join(" / ")} · <a href={s.bookingUrl} target="_blank" rel="noopener noreferrer">Resmî sitede kontrol et</a>{issues.has(keyOf(s)) && <div className="dim">{issues.get(keyOf(s))?.message}</div>}</li>)}</ul>
      </details>)}

      {result.errors.length > 0 && (
        <details className="errors">
          <summary>{result.errors.length} uyarı</summary>
          <ul>
            {result.errors.map((e, i) => (
              <li key={i}><code>{e.where}</code>: {e.message}</li>
            ))}
          </ul>
        </details>
      )}

      <style>{css}</style>
    </section>
  );
}

function SessionCard({ s }: { s: SearchResultSession }) {
  return (
    <article className="card">
      <header className="ch">
        <div>
          <div className="cinema">{s.cinema.title}</div>
          <div className="city dim">{s.cinema.city}</div>
        </div>
        <div className="when">
          <div className="time">{s.showtime.time}</div>
          <div className="date dim">{formatDate(s.showtime.dateStr)}</div>
        </div>
      </header>
      <div className="meta">
        {formatName(s.showtime) && <span className="chip tech">{formatName(s.showtime)}</span>}
        {hallLabels(s.showtime.hallTech,s.showtime.formatLabel).map(label=><span key={label} className="chip tech">{label}</span>)}
        <span className="chip">{s.seatMap.availableSeats} / {s.seatMap.totalSeats} uygun</span>
        {s.suggestedGroups[0]?.score !== undefined && <span className="chip tech">{s.suggestedGroups[0].score}/100</span>}
        {s.seatMap.ticketPrices?.filter(t => t.name === s.seatMap.ticketName).map(t => <span className="chip" key={t.name}>{t.name}: {t.price.toLocaleString("tr-TR",{style:"currency",currency:"TRY"})}/kişi</span>)}
      </div>
      <ul className="groups">
        {s.suggestedGroups.map((g, i) => (
          <li key={i}>
            <span className="row">Sıra {g.row}</span>
            <span className="seats">{g.seatNumbers.join(", ")}</span>
            <span className="region">{REGION_LABEL[g.region]} · {SIDE_LABEL[g.side]}{g.score !== undefined ? ` · ${g.score}/100` : ""}</span>
          </li>
        ))}
      </ul>
      <SeatPlan s={s} />
      {s.seatMap.capturedAt && <small className="dim">Harita: {new Date(s.seatMap.capturedAt).toLocaleTimeString("tr-TR",{timeZone:"Europe/Istanbul"})} · anlık veri, garanti değildir.</small>}
      <a className="buy" href={s.bookingUrl} target="_blank" rel="noopener noreferrer">
        Paribu Cineverse'te al →
      </a>
    </article>
  );
}

function SeatPlan({s}: {s: SearchResultSession}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const sourceOrientation = s.seatMap.orientation ?? "bottom";
  const [selectedGroup,setSelectedGroup] = useState(0);
  const rotate = sourceOrientation === "bottom";
  const rawRows = [...s.seatMap.rows].reverse();
  const rows = rotate ? [...rawRows].reverse() : rawRows;
  const cols = rows.flatMap(r => r.seats.map(seat => seat.col));
  if (!cols.length) return null;
  const min = Math.min(...cols), max = Math.max(...cols);
  const recommended = new Set(s.suggestedGroups[selectedGroup]?.seats.map(seat => seat.rowIndex+":"+seat.col) ?? []);
  return <div className="plan"><button type="button" className="plan-open" onClick={()=>dialog.current?.showModal()}>Koltuk haritasını aç ↗</button><dialog ref={dialog} className="plan-dialog"><header className="plan-head"><div><strong>{s.cinema.title}</strong><div className="dim">{formatDate(s.showtime.dateStr)} · {s.showtime.time} · {formatName(s.showtime)}</div></div><button type="button" className="plan-open" onClick={()=>dialog.current?.close()}>Kapat ×</button></header>
    {s.suggestedGroups.length > 1 && <label className="dim">Öneri <select value={selectedGroup} onChange={e => setSelectedGroup(Number(e.target.value))}>{s.suggestedGroups.map((g,i)=><option value={i} key={i}>{g.row} · {g.seatNumbers.join(", ")} · {g.score ?? "—"}/100</option>)}</select></label>}
    <div className="plan-scroll"><div className="plan-inner">
      <div className="screen">PERDE</div>
      {rows.map(row => <div className="seat-row" key={row.rowIndex} style={{gridTemplateColumns:`25px repeat(${max-min+1},24px)`}}>
        <span className="row-letter" style={{gridRow:1,gridColumn:1}}>{row.letter}</span>
        {seatBlocks(row.seats, min, max, rotate).map(block => {
          const paired = block.seats.length > 1;
          return <span key={block.column} className={`seat-block${paired ? " seat-pair" : ""}`} style={{gridRow:1,gridColumn:`${block.column} / span ${block.seats.length}`,gridTemplateColumns:`repeat(${block.seats.length},minmax(0,1fr))`}}>
            {block.seats.map(seat => {
              const state = recommended.has(seat.rowIndex+":"+seat.col) ? "recommended" : seat.state ?? (seat.occupied ? "occupied" : "free");
              return <span key={seat.col} title={`${row.letter}${seat.number} · ${state}${paired ? " · çiftli" : ""}`} aria-label={`${row.letter}${seat.number} ${state}`} className={`seat ${state}`}>{seat.number}</span>;
            })}
          </span>;
        })}
      </div>)}
    </div></div>
    <div className="legend"><span>🟩 Uygun</span><span>🟨 Öneri</span><span>⬛ Dolu</span><span>🟦 Farklı kategori</span><span>⬜ Belirsiz</span><span>Birleşik: çiftli koltuk</span></div>
    <small className="dim">Harita perde üstte olacak şekilde gösterilir. Koltuk durumu anlıktır.</small>
  </dialog></div>;
}

function formatDate(yyyymmdd: string): string {
  if (yyyymmdd.length !== 8) return yyyymmdd;
  const y = yyyymmdd.slice(0, 4);
  const m = yyyymmdd.slice(4, 6);
  const d = yyyymmdd.slice(6, 8);
  return `${d}.${m}.${y}`;
}

const css = `
.results { margin-top: 2rem; }
.sort { display:flex; gap:.5rem; align-items:center; margin:1rem 0; }
.sort select,.plan select { background:var(--surface-2); color:var(--text); padding:.4rem; border:1px solid var(--border); border-radius:6px; }
.plan-open { cursor:pointer; background:var(--surface-2); border:1px solid var(--border); color:var(--accent); border-radius:8px; padding:.55rem .8rem; }
.plan-dialog { position:fixed; inset:0; margin:auto; box-sizing:border-box; width:min(96vw,1050px); max-height:90dvh; overflow:auto; padding:1rem; background:var(--surface); color:var(--text); border:1px solid var(--border); border-radius:14px; }
.plan-dialog::backdrop { background:rgba(0,0,0,.75); }
.plan-head { display:flex; justify-content:space-between; align-items:flex-start; gap:1rem; margin-bottom:1rem; }
.plan-dialog .plan-scroll { max-height:62dvh; overflow:auto; padding:.5rem; background:var(--surface-2); border-radius:10px; }
.plan-scroll { overflow-x:auto; margin:.6rem 0; }
.plan-inner { width:max-content; padding:.3rem; margin-inline:auto; }
.seat-row { display:grid; grid-template-rows:24px; gap:3px; align-items:center; margin:3px 0; font-size:.7rem; }
.row-letter { text-align:center; color:var(--text-dim); font-weight:600; }
.plan label { display:flex; gap:.5rem; align-items:center; margin:.5rem 0; }
.plan .seat { min-width:0; }
.seat { display:grid; place-items:center; height:23px; border-radius:4px; background:#4b9362; color:white; font-size:.68rem; }
.seat.occupied { background:#383b40; color:#aaa; }
.seat.other { background:#355d88; }
.seat.unknown { background:#777; }
.seat.recommended { background:#e0bb49; color:#111; font-weight:700; }
.seat-block { display:grid; gap:0; min-width:0; height:23px; border-radius:4px; overflow:hidden; }
.seat-pair { border-radius:7px; outline:1px solid rgba(255,255,255,.72); outline-offset:-1px; }
.seat-pair .seat { border-radius:0; }
.seat-pair .seat + .seat { box-shadow:inset 1px 0 rgba(0,0,0,.16); }
.without a {color:var(--accent);}
.screen { text-align:center; padding:.3rem; border-bottom:3px solid var(--accent); color:var(--text-dim); font-size:.75rem; margin:.5rem 0; }
.legend { display:flex; flex-wrap:wrap; gap:.4rem; font-size:.7rem; }
.rh { margin-bottom: 1rem; }
.rh h2 { margin: 0 0 .25rem; font-size: 1.4rem; }
.rh p { margin: 0; color: var(--text-dim); }
.dim { color: var(--text-dim); }
.empty {
  padding: 2rem;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 12px;
  text-align: center;
  color: var(--text-dim);
}
.empty-clear { margin-top:.9rem; }
.grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 300px), 1fr));
  gap: 1rem;
}
.card {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 14px;
  min-width:0;
  padding: 1.1rem;
  display: flex;
  flex-direction: column;
  gap: .75rem;
}
.ch { display: flex; justify-content: space-between; align-items: flex-start; gap: 1rem; }
.cinema { font-weight: 600; font-size: 1.05rem; }
.city, .date { font-size: .85rem; }
.when { text-align: right; }
.time { font-weight: 600; font-size: 1.15rem; color: var(--accent); }
.meta { display: flex; gap: .4rem; flex-wrap: wrap; }
.chip {
  background: var(--surface-2);
  border: 1px solid var(--border);
  padding: .25rem .6rem;
  border-radius: 999px;
  font-size: .78rem;
  color: var(--text-dim);
}
.chip.tech { background: rgba(152, 167, 38, .15); color: var(--accent); border-color: var(--accent-dim); }
.groups {
  list-style: none;
  padding: 0;
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: .4rem;
}
.groups li {
  display: flex;
  align-items: center;
  gap: .75rem;
  background: var(--surface-2);
  padding: .55rem .8rem;
  border-radius: 10px;
  font-size: .9rem;
}
.groups .row { display:inline;
  font-weight: 600;
  min-width: 60px;
  color: var(--accent);
}
.groups .seats { flex: 1; font-variant-numeric: tabular-nums; }
.groups .region {
  font-size: .75rem;
  color: var(--text-dim);
  padding: .15rem .5rem;
  border: 1px solid var(--border);
  border-radius: 999px;
}
.buy {
  margin-top: auto;
  background: transparent;
  border: 1px solid var(--accent);
  color: var(--accent);
  text-align: center;
  padding: .55rem .8rem;
  border-radius: 10px;
  text-decoration: none;
  font-size: .9rem;
  transition: all .15s;
}
.buy:hover { background: var(--accent); color: #0f1012; }
.without, .errors {
  margin-top: 2rem;
  padding: 1rem;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 12px;
}
.without summary, .errors summary { cursor: pointer; color: var(--text-dim); }
.without ul, .errors ul { margin: .75rem 0 0; padding-left: 1.25rem; line-height: 1.6; font-size: .9rem; }
.errors code { color: var(--accent); }
`;
