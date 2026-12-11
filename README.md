# Sinema Bileti Alacağım

**Hemen dene: [sinemabiletialacagim.aardabayram.workers.dev](https://sinemabiletialacagim.aardabayram.workers.dev)**

[![CI](https://github.com/aardabayram/sinemabiletialacagim/actions/workflows/ci.yml/badge.svg)](https://github.com/aardabayram/sinemabiletialacagim/actions/workflows/ci.yml)
[![Lisans: MIT](https://img.shields.io/badge/lisans-MIT-green.svg)](LICENSE)

Paribu Cineverse'te bilet bakmak için seans seans dolaşmaya gerek yok. Kaç kişi olduğunuzu, hangi filme gitmek istediğinizi, hangi gün ve saat aralığında müsait olduğunuzu söyleyin. Araç, uygun seansların hangilerinde **yan yana boş koltuk** olduğunu tek seferde bulur ve önerdiği koltuklarla birlikte bilet sayfasının linkini verir.

İki şekilde kullanılır:

- **Web arayüzü** (Next.js): formu doldurup aratırsınız.
- **MCP sunucusu**: Claude Code, Claude Desktop veya MCP destekleyen başka bir istemcide "Cumartesi akşamı Ankara'da Avengers'a 3 kişi gideceğiz, orta sıralarda yer var mı?" diye sorarsınız.

![Arayüz](docs/arayuz.png)

> Bu proje resmî değildir; Paribu Cineverse ile bir bağlantısı yoktur. Ayrıntılar için [Yasal uyarı](#yasal-uyarı) bölümüne bakın.

## Özellikler

- **Yan yana koltuk arama:** Aynı sırada, arada boşluk ya da dolu koltuk olmadan N kişilik koltuk grupları bulunur.
- **Film listesi siteden gelir:** Vizyondaki ve ön satıştaki filmler açılır menüde listelenir, film adı yazmanız gerekmez.
- **Sıra filtresi (ön / orta / arka):** Perdeye uzaklığa göre belirlenir. Salonun sıraları üçe bölünür, perdeye en yakın üçte bir "ön" sayılır.
- **Koltuk konumu filtresi (sol / orta / sağ):** Perdeye bakarken soldan sağa üçe bölünür.
- **Format filtresi:** 2D Altyazılı, 2D Dublaj, 3D Altyazılı, 3D Dublaj. Seçtiğiniz filmde olmayan formatlar pasif görünür.
- **Sadece filmi gösteren salonlar taranır:** Seçtiğiniz şehirde, seçtiğiniz filmi gösteren salonlara bakılır.
- **Doğrudan bilet linki:** Her sonuç, sitedeki ilgili seansın bilet adımına götürür.

- Türkçe alfabetik şehir ve film listeleri, arama kutuları, Ankara varsayılanı ve seçili şehrin hatırlanması.
- İlk/son gün (dahil, 7 gün), gece yarısını geçen saat aralığı ve sinema seçimi.
- Koltuk haritası, fiziksel boşluklar ve çiftli koltuklar, bilet kategorisi, 0–100 konum puanı.
- Seans kartlarında seçili bilet türünün fiyatı ve puan/fiyat/saat/sinema/uygun koltuk sıralaması.
- Sinema ve seans sayısına uygulama kaynaklı bir üst sınır yoktur. Tüm eşleşmeler ve haritalar arka planda sırayla analiz edilir; kullanıcı gerçek ilerlemeyi görür ve tamamlandığında sonuçlar birlikte gösterilir. Orijinal biletleme akışı kullanılır; her haritadan sonra normal çıkış adresi bir kez çağrılır. Bu çağrı sunucu tarafında geçici oturumun kapatıldığını kanıtlamaz. Koltuk seçimi ya da ödeme yapılmaz. Site erişim veya istek kısıtlaması döndürürse tarama durur; diğer seanslar bilinmiyor olarak görünür.
- MCP yanıtında puan ve fiyatlar da bulunur. Canlı fiyat ve haritalar anlık olup resmî siteden doğrulanmalıdır.

Bütün filtreler çoklu seçimlidir. Hiçbir şey seçmezseniz o filtrede tüm seçenekler aranır.

## Yeni arama deneyimi

`/deneyim` adresinde klasik aramadan bağımsız, altı adımlı deneysel arayüz: şehir, afişli film listesi, tarih/saat, kişi sayısı, 9 bölgeli koltuk tercihi, salon/format/sinema filtreleri. Afişler film verisinden veya resmî film detay sayfasından okunur; bulunamazsa film adını gösteren yer tutucu kullanılır. Arama aynı API ve sonuç bileşenini kullanır.

Yeni aramada şehirde satışta olan filmler ve filme ait sinemalar kaynak veriden alınır. Takvim yalnızca satışa açık gerçek seans günlerini seçilebilir gösterir; ön satış günleri işaretlenir. Salon/format seçenekleri seçilen tarih ve saatlerdeki seanslardan üretilir. Bu ön kontroller koltuk veya bilet işlemi yapmaz; veriler kısa süreli önbelleğe alınır ve nihai arama güncel seansları yeniden kontrol eder.

## Kurulum

Gereksinim: **Node.js 20 veya üstü**.

```bash
git clone https://github.com/aardabayram/sinemabiletialacagim.git
cd sinemabiletialacagim
npm install
npm run dev
```

Ardından tarayıcıda <http://localhost:3000> adresini açın.

## MCP sunucusu

MCP sunucusu stdio üzerinden çalışır. Ayrıca derlemeye gerek yoktur, `tsx` ile doğrudan başlar.

### Claude Code

```bash
claude mcp add paribu-cineverse-seats -- npx tsx /tam/yol/sinemabiletialacagim/src/mcp/server.ts
```

Windows'ta `npx`'i `cmd /c` ile çağırın:

```bash
claude mcp add paribu-cineverse-seats -- cmd /c npx tsx C:/tam/yol/sinemabiletialacagim/src/mcp/server.ts
```

### Claude Desktop

`claude_desktop_config.json` dosyasına ekleyin:

```json
{
  "mcpServers": {
    "paribu-cineverse-seats": {
      "command": "npx",
      "args": ["tsx", "/tam/yol/sinemabiletialacagim/src/mcp/server.ts"]
    }
  }
}
```

Araçları bir istemciye bağlamadan denemek isterseniz MCP Inspector'ı açabilirsiniz:

```bash
npm run mcp:inspect
```

### Araçlar

**`find_adjacent_seats`**: Verilen kriterlere uyan seansları ve her seans için önerilen yan yana koltuk gruplarını döndürür.

| Parametre | Tür | Açıklama |
| --- | --- | --- |
| `city` | metin, **zorunlu** | Şehir adı, kısmi eşleşme yapılır (`Ankara`, `İstanbul`) |
| `movie` / `movieId` | metin, **birisi zorunlu** | Film adı veya `list_films` ile alınmış kesin film kimliği |
| `partySize` | 1–12, **zorunlu** | Kişi sayısı |
| `dates` | `YYYY-MM-DD` listesi | Boş bırakılırsa satıştaki tüm günler |
| `timeRangeStart`, `timeRangeEnd` | `HH:MM` | En erken ve en geç seans saati. Varsayılan `00:00`–`23:59` |
| `rowPreferences` | `front`, `middle`, `back` | Perdeye göre sıra bölgesi |
| `seatSides` | `left`, `center`, `right` | Perdeye bakarken koltuk konumu |
| `seatZones` | `front-left`, `middle-center`, `back-right` vb. | Dokuz bölgeden çoklu kesin seçim; sıra ve yatay konum filtreleriyle birlikte çalışır. |
| `hallTypes` | `standard`, `imax`, `4dx`, `screenx`, `premium`, `skybox`, `goldclass`, `starium`, `d-box`, `other` | Salon türleri; boşsa tümü. Seans bazında koltuk sorgusundan önce filtrelenir. |
| `formats` | `2D-altyazili`, `2D-dublaj`, `3D-altyazili`, `3D-dublaj` | Seans formatı |

**`list_cities`**: Salonu olan şehirleri ve her şehirdeki salonları kimlikleriyle listeler.

**`list_films`** (`city`): Şehirdeki filmler, film kimlikleri ve ön satış bilgisi.

**`get_film_availability`** (`city`, `movieId`): Filmi gösteren sinemalar ve yayınlanmış iş günü tarihleri.

**`list_showtimes`** (`city`, `movieId`, `first`, `last`, isteğe bağlı `timeRangeStart`, `timeRangeEnd`): En fazla 7 gün için gerçek seans tarihi, saat, salon türü ve format. Bu üç keşif aracı bilet sepeti açmaz ve web arayüzüyle ortak veri katmanını kullanır.

Örnek istek:

> Yarın 19:00 ile 23:00 arasında Ankara'da Avengers'a 3 kişi gideceğiz. 3D altyazılı olsun, orta ya da arka sıralarda, ortaya yakın yer var mı?

## Terminalden deneme

Arayüz ya da MCP istemcisi olmadan uçtan uca hızlı bir test:

```bash
npm run probe -- --city Ankara --movie avengers --party 2 --from 18:00 --to 23:59 --pref middle --pref back
```

Şehirleri listelemek için `npm run probe -- --list-cities` komutunu kullanın.

## Nasıl çalışır?

Paribu Cineverse'in herkese açık, belgelenmiş bir API'si yok. Araç, sitenin kendi arayüzünün kullandığı uç noktaları çağırır:

1. `POST /Film/GetAllowedSalesFilmsByFilterView`: Satıştaki filmler.
2. `POST /Cinema/GetCinemaListsByFilter`: Salonlar. Filme göre süzülür, sonra şehre göre daraltılır.
3. `POST /Film/GetFilmSessionDatesView`: Filmin o salondaki gösterim günleri.
4. `POST /Film/GetFilmSessionsView`: Seans saatleri ve formatları (`3D - ALTY`, `2D - DUB` gibi).
5. Bilet adımı sayfası: Geçici oturum kimliği ve CSRF token'ı alınır.
6. `POST /Ticketing/AddTicketWithConcession` (form-urlencoded): Koltuk planını açabilmek için bu geçici oturuma istenen kişi sayısında bilet eklenir. Koltuk seçilmez.
7. `POST /Ticketing/BookingSeat`: Koltuk planı HTML tablo olarak gelir.

Koltuk planı ayrıştırıldıktan sonra her sırada ardışık boş koltuk pencereleri aranır. Bulunan gruplar sıraya ve konuma göre sınıflandırılır, filtrelenir, sıranın ortasına yakın olanlar öne alınır.

Site koltuk planını tarayıcıda 180° döndürülmüş olarak çiziyor. Ön/arka ve sol/sağ hesabı, sitenin perdeyle birlikte çizdiği gerçek plan üzerinden doğrulanmıştır: perdeye en yakın sıra "ön", perdeye bakarken sağdaki koltuklar "sağ" sayılır.

## Proje yapısı

```
src/
├── lib/cineverse/
│   ├── types.ts        # Ortak tipler
│   ├── http.ts         # fetch sarmalayıcısı (çerez + CSRF)
│   ├── cookies.ts      # Basit çerez kavanozu
│   ├── client.ts       # Uç nokta çağrıları ve HTML ayrıştırma
│   ├── seatFinder.ts   # Yan yana grup bulma, sıra/konum sınıflandırma, sıralama
│   └── search.ts       # Tüm akışı yöneten arama
├── mcp/server.ts       # MCP sunucusu (stdio)
├── app/                # Next.js App Router: sayfa ve /api/search
└── components/         # Arama formu ve sonuç listesi
scripts/probe.ts        # Terminalden uçtan uca test
```

## Komutlar

| Komut | Ne yapar |
| --- | --- |
| `npm run dev` | Web arayüzünü geliştirme modunda başlatır |
| `npm run build` / `npm start` | Üretim derlemesi ve sunucusu |
| `npm run preview` | Uygulamayı Cloudflare Workers ortamında yerelde çalıştırır |
| `npm run deploy` | Cloudflare Workers'a deploy eder |
| `npm run mcp` | MCP sunucusunu stdio'da başlatır |
| `npm run mcp:inspect` | MCP sunucusunu MCP Inspector ile açar |
| `npm run probe -- ...` | Terminalden arama yapar |
| `npm run typecheck` | TypeScript tip kontrolü |

## Cloudflare'e deploy

Uygulama [OpenNext](https://opennext.js.org/cloudflare) ile Cloudflare Workers'a çıkar:

```bash
npx wrangler login
npm run deploy
```

Deploy bittiğinde `https://sinemabiletialacagim.<hesabınız>.workers.dev` adresinde yayında olur. Bilmeniz gerekenler:

- `wrangler` **Node.js 22.19 veya üstünü** ister.
- **Ücretli Workers planı önerilir.** Ücretsiz planda bir istek içinden en fazla 50 dış istek atılabiliyor ve istek başına 10 ms işlemci süresi var. Bir arama bu sınırları aşabilir.
- **Analitik scripti:** `src/app/layout.tsx` içinde bu sitenin DataFast analitik scripti var. Kendi deploy'unuzda bu satırı silin ya da kendi kimliğinizle değiştirin.

## Sınırlamalar

- **Resmî bir API değil.** Site yapısını değiştirirse araç bozulabilir.
- **Tarama sırayla yapılır.** Her seansın koltuk planı için 3 istek gider. Çok sayıda salon ve seans taramak birkaç saniyeden uzun sürebilir. Web arayüzü arama sırasında ilerlemeyi, bitince sonuçları gösterir; Durdur düğmesi sonraki sepetlerin açılmasını durdurur. Barındırma sağlayıcısının süre ve istek sınırları geçerlidir.
- **Özel salonlarda format bilgisi eksik.** ScreenX gibi salonlarda seans etiketinde 2D/3D yazmıyor. Format filtresi seçiliyken bu seanslar sonuçlara girmez.
- **Şehir adları tutarsız.** Site aynı şehri farklı yazımlarla listeleyebiliyor (`İstanbul`, `İSTANBUL`, `Istanbul/Anadolu` gibi).
- **Bölgeler yaklaşık.** Ön/orta/arka ve sol/orta/sağ, salonun sıra ve sütun sayısının üçe bölünmesiyle belirlenir.

## Yasal uyarı

Bu proje Paribu Cineverse, Paribu veya Mars Entertainment ile bağlantılı değildir ve onlar tarafından onaylanmamıştır. "Paribu Cineverse" adı yalnızca aracın hangi siteyle çalıştığını belirtmek için kullanılır.

Araç, sitenin herkese açık sayfalarında zaten görünen bilgileri okur. Koltuk seçmez, rezervasyon ya da ödeme yapmaz. Kullanırken sitenin kullanım koşullarına uymak ve sunuculara makul sayıda istek göndermek kullanıcının sorumluluğundadır. Bilet satın almak için her zaman resmî siteyi kullanın.

## Katkı

Hata bildirimleri ve pull request'ler memnuniyetle karşılanır. Göndermeden önce `npm run typecheck` komutunun temiz geçtiğinden emin olun. Site yapısı değiştiği için bir şey bozulduysa, hangi adımın ve hangi uç noktanın etkilendiğini issue'ya yazmanız işi çok hızlandırır.

## Lisans

[MIT](LICENSE)
