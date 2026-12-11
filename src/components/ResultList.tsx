"use client";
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
  const withSeats = result.sessions.filter((s) => s.suggestedGroups.length > 0);
  const withoutSeats = result.sessions.filter((s) => s.suggestedGroups.length === 0);

  return (
    <section className="results">
      <header className="rh">
        <h2>{result.movieTitle}</h2>
        <p>
          {result.partySize} kişi için{" "}
          <strong>{withSeats.length}</strong> seansta yan yana koltuk bulundu.{" "}
          <span className="dim">({result.sessions.length} seans tarandı)</span>
        </p>
      </header>

      {withSeats.length === 0 && withoutSeats.length === 0 && (
        <div className="empty">Verilen kriterlere uyan seans yok. Saat aralığını genişletmeyi veya tarihi değiştirmeyi deneyin.</div>
      )}

      <div className="grid">
        {withSeats.map((s, i) => <SessionCard key={i} s={s} />)}
      </div>

      {withoutSeats.length > 0 && (
        <details className="without">
          <summary>{withoutSeats.length} seansta seçtiğin sıralarda yan yana yer yok</summary>
          <ul>
            {withoutSeats.map((s, i) => (
              <li key={i}>
                <strong>{s.cinema.title}</strong> · {formatDate(s.showtime.dateStr)} {s.showtime.time}
                {formatName(s.showtime) && ` · ${formatName(s.showtime)}`}{" "}
                <span className="dim">({s.seatMap.availableSeats}/{s.seatMap.totalSeats} boş)</span>
              </li>
            ))}
          </ul>
        </details>
      )}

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
        {s.showtime.hallTech && <span className="chip tech">{s.showtime.hallTech}</span>}
        <span className="chip">{s.seatMap.availableSeats} / {s.seatMap.totalSeats} boş</span>
      </div>
      <ul className="groups">
        {s.suggestedGroups.map((g, i) => (
          <li key={i}>
            <span className="row">Sıra {g.row}</span>
            <span className="seats">{g.seatNumbers.join(", ")}</span>
            <span className="region">{REGION_LABEL[g.region]} · {SIDE_LABEL[g.side]}</span>
          </li>
        ))}
      </ul>
      <a className="buy" href={s.bookingUrl} target="_blank" rel="noopener noreferrer">
        Paribu Cineverse'te al →
      </a>
    </article>
  );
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
.grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
  gap: 1rem;
}
.card {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 14px;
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
.groups .row {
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
