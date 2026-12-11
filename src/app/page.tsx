import SearchForm from "@/components/SearchForm";
import { trSort } from "@/lib/cineverse/filters";
import { fetchCinemas, fetchFilms } from "@/lib/cineverse/client";

export const dynamic = "force-dynamic";

export default async function Home() {
  const [cinemas, films] = await Promise.all([
    fetchCinemas().catch(() => []),
    fetchFilms(null).catch(() => []),
  ]);
  const cities = [...new Set(cinemas.map((c) => c.city))].sort(trSort);
  return (
    <main className="page">
      <header className="hero">
        <h1>Sinema Bileti Alacağım</h1>
        <a className="wizard-link" href="/deneyim">Yeni interaktif aramayı dene ↗</a>
        <p className="tag">
          Paribu Cineverse'te şehir, film, gün ve saat aralığına göre{" "}
          <strong>yan yana boş koltukları</strong> tek seferde bulur.
        </p>
      </header>
      <SearchForm cities={cities} films={films} cinemas={cinemas} />
      <footer className="foot">
        <p>
          Veri kaynağı: paribucineverse.com. Resmî değildir. Bilet için her zaman
          önerilen salonun resmî linkinden ilerleyin.
        </p>
      </footer>
      <style>{globalCss}</style>
    </main>
  );
}

const globalCss = `
.page {
  max-width: 1080px;
  margin: 0 auto;
  padding: 2.5rem 1.5rem 4rem;
}
.hero { margin-bottom: 2rem; }
.wizard-link {display:inline-block;margin:.5rem 0 1rem;padding:.65rem .9rem;border:1px solid var(--accent-dim);border-radius:9px;text-decoration:none;}
.hero h1 {
  font-size: 2.2rem;
  margin: 0 0 .4rem;
  letter-spacing: -0.02em;
}
.hero .tag {
  color: var(--text-dim);
  margin: 0;
  font-size: 1rem;
  max-width: 640px;
}
.foot {
  margin-top: 4rem;
  padding-top: 1.5rem;
  border-top: 1px solid var(--border);
  color: var(--text-dim);
  font-size: .85rem;
}
`;
