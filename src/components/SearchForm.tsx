"use client";
import { useEffect, useRef, useState } from "react";
import { dateRange, normalizeText, todayInTurkey, trSort, cityKey } from "@/lib/cineverse/filters";
import type { Cinema, Film, FormatCombo, SearchResult, RowRegion, SeatSide, TicketPreference } from "@/lib/cineverse/types";
import ResultList from "./ResultList";
import { HALL_OPTIONS, type HallType } from "@/lib/cineverse/hallTypes";

interface Props {
  cities: string[];
  films: Film[];
  cinemas: Cinema[];
}

const PREF_OPTIONS: Array<{ value: RowRegion; label: string }> = [
  { value: "front", label: "Ön" },
  { value: "middle", label: "Orta" },
  { value: "back", label: "Arka" },
];

const SIDE_OPTIONS: Array<{ value: SeatSide; label: string }> = [
  { value: "left", label: "Sol" },
  { value: "center", label: "Orta" },
  { value: "right", label: "Sağ" },
];

interface FormatOption {
  value: FormatCombo;
  label: string;
  dim: "2D" | "3D";
  lang: RegExp;
}

const FORMAT_OPTIONS: FormatOption[] = [
  { value: "2D-altyazili", label: "2D Altyazılı", dim: "2D", lang: /altyaz/i },
  { value: "2D-dublaj", label: "2D Dublaj", dim: "2D", lang: /dublaj/i },
  { value: "3D-altyazili", label: "3D Altyazılı", dim: "3D", lang: /altyaz/i },
  { value: "3D-dublaj", label: "3D Dublaj", dim: "3D", lang: /dublaj/i },
];

function isFormatAvailable(film: Film | undefined, o: FormatOption): boolean {
  if (!film) return true;
  return film.formats.includes(o.dim) && film.formats.some((f) => o.lang.test(f));
}

function toggle<T>(list: T[], v: T): T[] {
  return list.includes(v) ? list.filter((x) => x !== v) : [...list, v];
}

export default function SearchForm({ cities, films, cinemas }: Props) {
  const today = todayInTurkey();
  const [city, setCity] = useState(cities.find((c) => normalizeText(c) === "ankara") ?? cities[0] ?? "");
  const [citySearch, setCitySearch] = useState("");
  const [filmSearch, setFilmSearch] = useState("");
  const [cinemaIds, setCinemaIds] = useState<string[]>([]);
  const [ticketPreference, setTicketPreference] = useState<TicketPreference>("full");
  const cityCinemas = cinemas.filter(c => cityKey(c.city) === cityKey(city)).sort((a,b) => trSort(a.title,b.title));
  useEffect(() => { try { const saved = localStorage.getItem("cine-seans-city"); const match = cities.find(c=>cityKey(c)===cityKey(saved)); if(saved&&match)setCity(match);else if(saved)localStorage.removeItem("cine-seans-city"); } catch {} }, [cities]);
  const [movieId, setMovieId] = useState("");
  const visibleFilms = films.filter(f => f.id === movieId || normalizeText(f.title).includes(normalizeText(filmSearch))).sort((a,b) => trSort(a.title,b.title));
  const nowShowing = visibleFilms.filter((f) => !f.presale);
  const presale = visibleFilms.filter((f) => f.presale);
  const selectedFilm = films.find((f) => f.id === movieId);
  const [firstDay, setFirstDay] = useState(today);
  const [lastDay, setLastDay] = useState(today);
  const [timeStart, setTimeStart] = useState("00:00");
  const [timeEnd, setTimeEnd] = useState("23:59");
  const [partySize, setPartySize] = useState(2);
  const [prefs, setPrefs] = useState<RowRegion[]>([]);
  const [sides, setSides] = useState<SeatSide[]>([]);
  const [formats, setFormats] = useState<FormatCombo[]>([]);
  const [hallTypes, setHallTypes] = useState<HallType[]>([]);
  const [loading, setLoading] = useState(false);
  const activeSearch = useRef<AbortController | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<SearchResult | null>(null);
  const hasAnyFormat = FORMAT_OPTIONS.some((o) => isFormatAvailable(selectedFilm, o));

  const onFilmChange = (id: string) => {
    setMovieId(id);
    const film = films.find((f) => f.id === id);
    setFormats((cur) => cur.filter((v) => isFormatAvailable(film, FORMAT_OPTIONS.find((o) => o.value === v)!)));
  };

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (activeSearch.current) return;
    const controller = new AbortController();
    activeSearch.current = controller;
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const res = await fetch("/api/search", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/x-ndjson" },
        signal: controller.signal,
        body: JSON.stringify({
          city,
          movie: selectedFilm?.title ?? "",
          movieId,
          dates: dateRange(firstDay, lastDay),
          cinemaIds,
          ticketPreference,
          orientation: "bottom",
          timeRangeStart: timeStart,
          timeRangeEnd: timeEnd,
          partySize,
          rowPreferences: prefs,
          seatSides: sides,
          formats,
          hallTypes,
        }),
      });
      if (!res.ok) { const data = await res.json(); throw new Error(data.error ?? "Arama başarısız"); }
      if (!res.body) throw new Error("Sonuç akışı alınamadı.");
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      const receive = (line:string) => {
        if (!line.trim()) return;
        const event = JSON.parse(line) as {result?:SearchResult;error?:string};
        if (event.error) throw new Error(event.error);
        if (event.result) setResult(event.result);
      };
      while (true) {
        const {done,value} = await reader.read();
        if (done) break;
        buffer += decoder.decode(value,{stream:true});
        const lines = buffer.split("\n"); buffer = lines.pop() ?? "";
        lines.forEach(receive);
      }
      receive(buffer+decoder.decode());
    } catch (e) {
      if (controller.signal.aborted) setError("Tarama durduruldu. Alınan sonuçlar korunuyor.");
      else setError(e instanceof Error ? e.message : String(e));
    } finally {
      activeSearch.current = null;
      setLoading(false);
    }
  };

  return (
    <>
      <form className="form" onSubmit={onSubmit}>
        <div className="row">
          <label>
            <span>Şehir</span>
            <input type="search" aria-label="Şehir ara" placeholder="Şehir ara…" value={citySearch} onChange={e => setCitySearch(e.target.value)} />
            <select value={city} onChange={(e) => { setCity(e.target.value); setCinemaIds([]); try { localStorage.setItem("cine-seans-city", e.target.value); } catch {} }} required>
              {cities.length === 0 && <option value="">(yüklenemedi)</option>}
              {[...cities].sort(trSort).filter(c => c === city || normalizeText(c).includes(normalizeText(citySearch))).map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </label>
          <label className="movie">
            <span>Film</span>
            <input type="search" aria-label="Film ara" placeholder="Film adı ara…" value={filmSearch} onChange={e => setFilmSearch(e.target.value)} />
            <select value={movieId} onChange={(e) => onFilmChange(e.target.value)} required>
              <option value="" disabled>
                {films.length === 0 ? "(film listesi yüklenemedi)" : "Film seç…"}
              </option>
              {presale.length > 0 && (
                <optgroup label="Ön satışta">
                  {presale.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.title}{f.releaseDate ? ` · ${f.releaseDate}` : ""}
                    </option>
                  ))}
                </optgroup>
              )}
              {nowShowing.length > 0 && (
                <optgroup label="Vizyonda">
                  {nowShowing.map((f) => (
                    <option key={f.id} value={f.id}>{f.title}</option>
                  ))}
                </optgroup>
              )}
            </select>
          </label>
        </div>
        <div className="row">
          <label>
            <span>İlk gün</span>
            <input type="date" required min={today} value={firstDay} onChange={e => { setFirstDay(e.target.value); setLastDay(e.target.value); }} />
          </label>
          <label>
            <span>Son gün (dahil)</span>
            <input type="date" required min={firstDay} value={lastDay} onChange={e => setLastDay(e.target.value)} />
          </label>
          <label>
            <span>Saat aralığı</span>
            <div className="time-row">
              <input type="time" value={timeStart} onChange={(e) => setTimeStart(e.target.value)} />
              <span>→</span>
              <input type="time" value={timeEnd} onChange={(e) => setTimeEnd(e.target.value)} />
            </div>
          </label>
          <label>
            <span>Kişi sayısı</span>
            <input
              type="number"
              min={1}
              max={12}
              value={partySize}
              onChange={(e) => setPartySize(parseInt(e.target.value) || 1)}
              required
            />
          </label>
        </div>
        <div className="field"><span>Sinema seçimi (boşsa tümü)</span><div className="pills">{cityCinemas.map(c => <button type="button" key={c.id} className={`pill ${cinemaIds.includes(c.id) ? "active" : ""}`} onClick={() => setCinemaIds(cur => toggle(cur,c.id))}>{c.title}</button>)}</div></div>
        <div className="row">
          <label><span>Bilet türü</span><select value={ticketPreference} onChange={e => setTicketPreference(e.target.value as TicketPreference)}><option value="full">Tam</option><option value="student">Öğrenci (uygunsan)</option><option value="cinema-day">Sinema Günü</option><option value="any">En ucuz genel bilet</option></select></label>
        </div>
        <div className="row">
          <div className="field">
            <span>Sıra (perdeye göre)</span>
            <div className="pills">
              {PREF_OPTIONS.map((p) => (
                <button
                  type="button"
                  key={p.value}
                  className={`pill ${prefs.includes(p.value) ? "active" : ""}`}
                  onClick={() => setPrefs((cur) => toggle(cur, p.value))}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>
          <div className="field">
            <span>Koltuk konumu (perdeye bakarken)</span>
            <div className="pills">
              {SIDE_OPTIONS.map((p) => (
                <button
                  type="button"
                  key={p.value}
                  className={`pill ${sides.includes(p.value) ? "active" : ""}`}
                  onClick={() => setSides((cur) => toggle(cur, p.value))}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>
          <div className="field">
            <span>Format</span>
            <div className="pills">
              {FORMAT_OPTIONS.map((o) => (
                <button
                  type="button"
                  key={o.value}
                  disabled={!isFormatAvailable(selectedFilm, o)}
                  className={`pill ${formats.includes(o.value) ? "active" : ""}`}
                  onClick={() => setFormats((cur) => toggle(cur, o.value))}
                >
                  {o.label}
                </button>
              ))}
            </div>
            {selectedFilm && !hasAnyFormat && (
              <span className="note">Bu filmde altyazılı/dublajlı seans yok.</span>
            )}
          </div>
        </div>
        <div className="field hall-field">
          <span>Salon türü / ayrıcalıklı salonlar</span>
          <div className="pills">
            <button type="button" aria-pressed={!hallTypes.length} className={`pill ${hallTypes.length ? "" : "active"}`} onClick={()=>setHallTypes([])}>Tümü</button>
            {HALL_OPTIONS.map(o=><button type="button" key={o.value} aria-pressed={hallTypes.includes(o.value)} className={`pill ${hallTypes.includes(o.value) ? "active" : ""}`} onClick={()=>setHallTypes(cur=>toggle(cur,o.value))}>{o.label}</button>)}
          </div>
          <p className="note">Birden fazla salon türü seçebilirsin. Sadece Standart seçilirse ayrıcalıklı salonlar hariç tutulur.</p>
        </div>
        <p className="note">En fazla 7 gün seçilebilir. Seçilen tarih ve sinemalardaki tüm eşleşen seanslar listelenir. Koltuk planları sırayla analiz edilir.</p>
        <div className="actions">
          <button type="submit" className="go" disabled={loading}>
            {loading ? "Aranıyor…" : "Yan yana koltuk ara"}
          </button>
          {loading && <button type="button" className="pill" onClick={() => activeSearch.current?.abort()}>Durdur</button>}
        </div>
      </form>
      {error && (
        <div className="error">
          <strong>Hata:</strong> {error}
        </div>
      )}
      {loading ? <SearchProgress result={result} /> : result && <ResultList result={result} />}
      <style>{css}</style>
    </>
  );
}

function SearchProgress({result}: {result: SearchResult | null}) {
  const total = result?.matchedSessions ?? 0;
  const completed = result?.attemptedSessions ?? 0;
  const mapped = result?.sessions.length ?? 0;
  const percent = total ? Math.min(100,Math.round(completed/total*100)) : 0;
  return <section className="search-progress" role="status" aria-live="polite" aria-atomic="true">
    <div className="progress-heading">
      <span className="search-spinner" aria-hidden="true" />
      <div><h2>{result ? "Koltuk haritaları analiz ediliyor" : "Uygun seanslar bulunuyor"}</h2>
      <p>{result ? "Boş koltuklar, yan yana oturma seçenekleri ve fiyatlar kontrol ediliyor." : "Seçtiğin şehir, film ve tarihlere göre seanslar araştırılıyor."}</p></div>
    </div>
    <div className="progress-track" role="progressbar" aria-label="Seans analizi" aria-valuemin={0} aria-valuemax={100} aria-valuenow={total ? percent : undefined}>
      <div className={total ? "progress-fill" : "progress-fill indeterminate"} style={total ? {width:percent+"%"} : undefined}/>
    </div>
    <div className="progress-caption"><span>{result ? `${completed} / ${total} seans kontrol edildi · ${mapped} harita alındı` : "Seans listesi hazırlanıyor…"}</span>{total > 0 && <strong>%{percent}</strong>}</div>
    <p className="progress-note">Arama tamamlandığında sonuçlar tek seferde gösterilecek.</p>
    <div className="loading-skeletons" aria-hidden="true">{[0,1,2].map(i=><div key={i} className="loading-card"><i/><i/><i/><i/></div>)}</div>
  </section>;
}

const css = `
.search-progress { margin-top:1.5rem; padding:1.4rem; border-radius:16px; background:var(--surface); border:1px solid var(--border); }
.progress-heading { display:flex; gap:1rem; align-items:center; }
.progress-heading h2 { margin:0; font-size:1.2rem; }
.progress-heading p,.progress-note { margin:.4rem 0; color:var(--text-dim); font-size:.86rem; }
.search-spinner { width:32px; height:32px; flex-shrink:0; border:3px solid var(--border); border-top-color:var(--accent); border-radius:50%; animation:cine-spin .8s linear infinite; }
.progress-track { margin-top:1.3rem; height:8px; background:var(--surface-2); border-radius:999px; overflow:hidden; }
.progress-fill { height:100%; background:var(--accent); border-radius:999px; transition:width .3s ease; }
.progress-fill.indeterminate { width:35%; animation:cine-progress 1.5s ease-in-out infinite; }
.progress-caption { display:flex; justify-content:space-between; gap:1rem; margin-top:.6rem; color:var(--text-dim); font-size:.85rem; }
.progress-caption strong { color:var(--accent); }
.loading-skeletons { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,180px),1fr)); gap:1rem; margin-top:1.25rem; }
.loading-card { padding:1rem; border:1px solid var(--border); border-radius:12px; display:grid; gap:.8rem; }
.loading-card i { height:12px; background:var(--surface-2); border-radius:5px; animation:cine-pulse 1.5s ease-in-out infinite; }
.loading-card i:first-child { width:70%; height:18px; }
.loading-card i:nth-child(2) { width:45%; }
.loading-card i:last-child { height:30px; }
@keyframes cine-spin { to { transform:rotate(360deg); } }
@keyframes cine-progress { 0% {transform:translateX(-100%)} 100% {transform:translateX(385%)} }
@keyframes cine-pulse { 50% {opacity:.4} }
@media(prefers-reduced-motion:reduce) { .search-spinner,.progress-fill.indeterminate,.loading-card i {animation:none} .progress-fill {transition:none} }

.form {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 16px;
  padding: 1.5rem;
  display: flex;
  flex-direction: column;
  gap: 1rem;
}
.row {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 1rem;
}
.row label, .row .field {
  display: flex;
  flex-direction: column;
  gap: .4rem;
}
.row label.movie { grid-column: span 2; }
label > span, .field > span:first-child {
  font-size: .85rem;
  color: var(--text-dim);
  font-weight: 500;
}
.note { color: var(--text-dim); font-size: .8rem; margin: 0; }
input, select {
  background: var(--surface-2);
  border: 1px solid var(--border);
  color: var(--text);
  padding: .6rem .8rem;
  border-radius: 8px;
  font-size: .95rem;
  width: 100%;
}
input:focus, select:focus {
  outline: 2px solid var(--accent);
  outline-offset: 0;
  border-color: var(--accent);
}
.time-row { display: flex; align-items: center; gap: .5rem; }
.time-row span { color: var(--text-dim); }
.pills { display: flex; gap: .5rem; flex-wrap: wrap; }
.hall-field { display:grid; gap:.5rem; }
.pill {
  background: var(--surface-2);
  border: 1px solid var(--border);
  color: var(--text);
  padding: .5rem 1rem;
  border-radius: 999px;
  font-size: .9rem;
  transition: all .15s;
}
.pill.active {
  background: var(--accent);
  color: #0f1012;
  border-color: var(--accent);
  font-weight: 600;
}
.pill:disabled { opacity: .3; cursor: not-allowed; }
.actions { display: flex; align-items: center; gap: 1rem; margin-top: .5rem; }
.go {
  background: var(--accent);
  color: #0f1012;
  border: none;
  border-radius: 999px;
  padding: .8rem 1.6rem;
  font-weight: 600;
  font-size: .95rem;
}
.go:disabled { opacity: .5; cursor: wait; }
.hint { color: var(--text-dim); font-size: .85rem; }
.error {
  margin-top: 1rem;
  padding: 1rem;
  background: rgba(224, 75, 75, .1);
  border: 1px solid var(--danger);
  color: #ffb4b4;
  border-radius: 12px;
}

@media (max-width: 640px) {
  .row label.movie { grid-column: span 1; }
}
`;
