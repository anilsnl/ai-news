// To add a language: add it to LANGS and LANG_META, add a block to T and ABOUT, add tags.name_<lang>
// (migration), and have the routine write article_i18n rows for it (docs/EDITORIAL.md).
export const LANGS = ['tr', 'en', 'de'];

export const LANG_META = {
  tr: { name: 'Türkçe', short: 'TR', locale: 'tr-TR', voice: 'tr-TR', og: 'tr_TR', flag: 'tr' },
  en: { name: 'English', short: 'EN', locale: 'en-GB', voice: 'en-US', og: 'en_US', flag: 'gb' },
  de: { name: 'Deutsch', short: 'DE', locale: 'de-DE', voice: 'de-DE', og: 'de_DE', flag: 'de' },
};

// Tag names live in tags.name_<lang>; fall back to English when a name is missing.
export const tagName = (g, lang) => (g && (g[`name_${lang}`] || g.name_en)) || '';

// Section slugs per language. Keys are stable; values are the URL segment.
export const SLUGS = {
  about: { tr: 'hakkinda', en: 'about', de: 'ueber' },
  ratings: { tr: 'siralama', en: 'ratings', de: 'rangliste' },
  dev: { tr: 'yazilimcilar', en: 'developers', de: 'entwickler' },
  search: { tr: 'ara', en: 'search', de: 'suche' },
};
export const slugKey = (lang, seg) => Object.keys(SLUGS).find((k) => SLUGS[k][lang] === seg) || null;


export const T = {
  tr: {
    search: 'Ara',
    searchTitle: 'Haberlerde ara',
    searchLabel: 'Aranacak kelimeler',
    searchButton: 'Ara',
    searchHint: 'Başlık, özet ve haber metninde arar. Kelimenin başını yazmanız yeterli; ş, ğ, ı gibi harfler olmadan da bulur.',
    resultsFor: '“{q}” için {n} sonuç',
    noResults: '“{q}” için sonuç bulunamadı. Daha az ya da farklı kelimeler deneyin.',
    tagFilter: 'Etiket',
    anyTag: 'Tüm etiketler',
    share: 'Paylaş',
    shareNative: 'Paylaş…',
    shareOn: 'Paylaş:',
    email: 'E-posta ile gönder',
    copyLink: 'Bağlantıyı kopyala',
    copied: 'Bağlantı kopyalandı',
    newTab: 'yeni sekmede açılır',
    related: 'Benzer haberler',
    tagline: 'Resmi kaynaklardan, her gün yapay zeka',
    latest: 'Son haberler',
    featured: 'Öne çıkanlar',
    prev: 'Önceki',
    next: 'Sonraki',
    slide: 'Haber',
    breaking: 'Son dakika',
    development: 'Yeni gelişme',
    listen: 'Özeti dinle',
    listenAll: 'Haberin tamamını dinle',
    stop: 'Durdur',
    sources: 'Kaynaklar',
    timeline: 'Bu hikayedeki gelişmeler',
    tags: 'Etiketler',
    all: 'Tümü',
    older: 'Daha eski',
    newer: 'Daha yeni',
    empty: 'Henüz haber yok.',
    about: 'Hakkında',
    aboutSlug: 'hakkinda',
    readMore: 'Devamını oku',
    published: 'Kaynak tarihi',
    notFound: 'Sayfa bulunamadı',
    back: 'Ana sayfaya dön',
    disclaimer: 'Bu metin, listelenen resmi kaynaklar okunarak Claude tarafından kendi cümleleriyle yazılmıştır. Ayrıntılar ve kesin bilgi için kaynaklara başvurun.',
    coverNote: 'Kapak görseli bu site için otomatik üretilmiştir.',
    switchLang: 'English',
    primary: 'Birincil kaynak',
    rss: 'RSS',
    skip: 'İçeriğe geç',
    menu: 'Ana menü',
    imageCredit: 'Görsel',
    imageSource: 'Kaynak sayfa',
    imageSpoken: 'Görsel',
    ratings: 'Sıralamalar',
    ratingsSlug: 'siralama',
    pause: 'Otomatik geçişi durdur',
    play: 'Otomatik geçişi başlat',
    dev: 'Yazılımcılar için',
    devIntro: 'Ajan tabanlı kodlama araçları, SDK ve API değişiklikleri, yeni modellerin geliştiricilere etkisi ve açık kaynak geliştirici araçları.',
    language: 'Dil',
    readPause: 'Okumayı duraklat',
    readResume: 'Okumaya devam et',
    readStop: 'Okumayı bitir',
    speed: 'Okuma hızı',
    player: 'Sesli okuma kontrolleri',
    reading: 'Okunuyor',
    paused: 'Duraklatıldı',
    home: 'Ana sayfa',
  },
  en: {
    search: 'Search',
    searchTitle: 'Search the news',
    searchLabel: 'Search terms',
    searchButton: 'Search',
    searchHint: 'Searches titles, summaries and full text. The start of a word is enough, and accents are optional.',
    resultsFor: '{n} results for “{q}”',
    noResults: 'No results for “{q}”. Try fewer or different words.',
    tagFilter: 'Tag',
    anyTag: 'All tags',
    share: 'Share',
    shareNative: 'Share…',
    shareOn: 'Share on',
    email: 'Send by email',
    copyLink: 'Copy link',
    copied: 'Link copied',
    newTab: 'opens in a new tab',
    related: 'Related stories',
    tagline: 'AI news, every day, from official sources',
    latest: 'Latest news',
    featured: 'Featured',
    prev: 'Previous',
    next: 'Next',
    slide: 'Story',
    breaking: 'Breaking',
    development: 'New development',
    listen: 'Listen to summary',
    listenAll: 'Listen to full story',
    stop: 'Stop',
    sources: 'Sources',
    timeline: 'Developments in this story',
    tags: 'Tags',
    all: 'All',
    older: 'Older',
    newer: 'Newer',
    empty: 'No news yet.',
    about: 'About',
    aboutSlug: 'about',
    readMore: 'Read more',
    published: 'Source date',
    notFound: 'Page not found',
    back: 'Back to home',
    disclaimer: 'This text was written by Claude in its own words after reading the official sources listed above. Check the sources for full details.',
    coverNote: 'The cover image was generated for this site.',
    switchLang: 'Türkçe',
    primary: 'Primary source',
    rss: 'RSS',
    skip: 'Skip to content',
    menu: 'Main menu',
    imageCredit: 'Image',
    imageSource: 'Source page',
    imageSpoken: 'Image',
    ratings: 'Ratings',
    ratingsSlug: 'ratings',
    pause: 'Pause auto-advance',
    play: 'Start auto-advance',
    dev: 'For developers',
    devIntro: 'Agentic coding tools, SDK and API changes, what new models mean for developers, and open-source developer tooling.',
    language: 'Language',
    readPause: 'Pause reading',
    readResume: 'Resume reading',
    readStop: 'Stop reading',
    speed: 'Reading speed',
    player: 'Read-aloud controls',
    reading: 'Reading',
    paused: 'Paused',
    home: 'Home',
  },
  de: {
    search: 'Suche',
    searchTitle: 'Nachrichten durchsuchen',
    searchLabel: 'Suchbegriffe',
    searchButton: 'Suchen',
    searchHint: 'Durchsucht Titel, Zusammenfassungen und Volltext. Der Wortanfang genügt, Umlaute sind optional.',
    resultsFor: '{n} Treffer für „{q}“',
    noResults: 'Keine Treffer für „{q}“. Versuchen Sie weniger oder andere Wörter.',
    tagFilter: 'Schlagwort',
    anyTag: 'Alle Schlagwörter',
    share: 'Teilen',
    shareNative: 'Teilen …',
    shareOn: 'Teilen auf',
    email: 'Per E-Mail senden',
    copyLink: 'Link kopieren',
    copied: 'Link kopiert',
    newTab: 'öffnet in neuem Tab',
    related: 'Ähnliche Meldungen',
    tagline: 'KI-Nachrichten, jeden Tag, aus offiziellen Quellen',
    latest: 'Neueste Meldungen',
    featured: 'Im Fokus',
    prev: 'Zurück',
    next: 'Weiter',
    slide: 'Meldung',
    breaking: 'Eilmeldung',
    development: 'Neue Entwicklung',
    listen: 'Zusammenfassung anhören',
    listenAll: 'Ganzen Artikel anhören',
    stop: 'Stopp',
    sources: 'Quellen',
    timeline: 'Entwicklungen in dieser Geschichte',
    tags: 'Themen',
    all: 'Alle',
    older: 'Ältere',
    newer: 'Neuere',
    empty: 'Noch keine Meldungen.',
    about: 'Über',
    aboutSlug: 'ueber',
    readMore: 'Weiterlesen',
    published: 'Datum der Quelle',
    notFound: 'Seite nicht gefunden',
    back: 'Zur Startseite',
    disclaimer: 'Dieser Text wurde von Claude nach dem Lesen der oben genannten offiziellen Quellen in eigenen Worten verfasst. Einzelheiten stehen in den Quellen.',
    coverNote: 'Das Titelbild wurde für diese Website erzeugt.',
    switchLang: 'Sprache',
    primary: 'Primärquelle',
    rss: 'RSS',
    skip: 'Zum Inhalt springen',
    menu: 'Hauptmenü',
    imageCredit: 'Bild',
    imageSource: 'Quellseite',
    imageSpoken: 'Bild',
    ratings: 'Ranglisten',
    ratingsSlug: 'rangliste',
    pause: 'Automatischen Wechsel anhalten',
    play: 'Automatischen Wechsel starten',
    dev: 'Für Entwickler',
    devIntro: 'Agentische Coding-Werkzeuge, Änderungen an SDKs und APIs, was neue Modelle für Entwickler bedeuten, und Open-Source-Werkzeuge für Entwickler.',
    language: 'Sprache',
    readPause: 'Vorlesen pausieren',
    readResume: 'Vorlesen fortsetzen',
    readStop: 'Vorlesen beenden',
    speed: 'Lesegeschwindigkeit',
    player: 'Steuerung für das Vorlesen',
    reading: 'Wird vorgelesen',
    paused: 'Pausiert',
    home: 'Startseite',
  },
};

export const ABOUT = {
  tr: `Bu site yapay zeka dünyasındaki gelişmeleri yalnızca resmi kaynaklardan derler: şirket blogları (Anthropic, OpenAI, Google DeepMind ve diğerleri), üniversite ve araştırma laboratuvarı siteleri, makaleler ve resmi dokümantasyon.

**Nasıl çalışır?** Her gün Claude resmi kaynakları okur, her haberi Türkçe, İngilizce ve Almanca olarak kendi cümleleriyle yazar ve kullandığı tüm kaynakları haberin altında listeler. Son dakika gelişmeleri resmi RSS akışlarından takip edilir.

**Telif hakkı.** Kaynaklardan metin ya da görsel kopyalanmaz. Haberler özgün özetlerdir; kapak görselleri bu site için otomatik üretilir. Asıl içerik her zaman kaynağın kendisidir.

**Tekrar yok.** Aynı resmi sayfa iki kez haber olmaz. Bir hikayede gerçek bir yeni gelişme olduğunda ayrı bir haber olarak eklenir ve önceki haberle birbirine bağlanır.

**Sesli okuma.** Hoparlör simgesi, cihazınızın tarayıcısındaki yerleşik sesle özeti okur; hiçbir ses verisi sunucuya gönderilmez.

**Gizlilik ve ölçüm.** Ziyaret sayılarını görmek için Cloudflare Web Analytics kullanıyoruz. Çerez kullanmaz, sizi siteler arasında izlemez ve kişisel veri toplamaz; yalnızca sayfa görüntüleme ve yükleme süresi gibi toplu sayılar tutar. Bu yüzden çerez onayı istemiyoruz. Reklam ya da başka bir izleme aracı yoktur.`,
  en: `This site collects developments in AI from official sources only: company blogs (Anthropic, OpenAI, Google DeepMind and others), university and research lab sites, papers and official documentation.

**How it works.** Every day Claude reads the official sources, writes each story in its own words in Turkish, English and German, and lists every source it used under the story. Breaking news is tracked through official RSS feeds.

**Copyright.** No text or images are copied from sources. Stories are original summaries, and cover images are generated for this site. The source itself is always the real content.

**No duplicates.** The same official page never becomes two stories. When a story has a real new development, it is added as a separate story and linked to the earlier one.

**Read aloud.** The speaker icon reads the summary with your browser's built-in voice; no audio data is sent to any server.

**Privacy and measurement.** We use Cloudflare Web Analytics to see visit counts. It sets no cookies, does not follow you across sites and collects no personal data; it keeps only totals such as page views and load times. That is why there is no cookie prompt. There are no ads or other trackers.`,
  de: `Diese Website sammelt Entwicklungen aus der KI-Welt ausschließlich aus offiziellen Quellen: Unternehmensblogs (Anthropic, OpenAI, Google DeepMind und andere), Websites von Universitäten und Forschungslaboren, Fachartikel und offizielle Dokumentation.

**So funktioniert es.** Claude liest jeden Tag die offiziellen Quellen, schreibt jede Meldung in eigenen Worten auf Türkisch, Englisch und Deutsch und nennt unter jeder Meldung alle verwendeten Quellen. Eilmeldungen werden über offizielle RSS-Feeds verfolgt.

**Urheberrecht.** Aus den Quellen werden weder Texte noch Bilder kopiert. Die Meldungen sind eigene Zusammenfassungen, die Titelbilder werden für diese Website erzeugt. Maßgeblich ist immer die Quelle selbst.

**Keine Dubletten.** Dieselbe offizielle Seite wird nie zu zwei Meldungen. Gibt es in einer Geschichte eine echte neue Entwicklung, erscheint sie als eigene Meldung und wird mit der früheren verknüpft.

**Vorlesen.** Das Lautsprechersymbol liest die Zusammenfassung mit der eingebauten Stimme Ihres Browsers vor; es werden keine Audiodaten an einen Server gesendet.

**Datenschutz und Messung.** Wir nutzen Cloudflare Web Analytics, um Besuchszahlen zu sehen. Es setzt keine Cookies, verfolgt Sie nicht über Websites hinweg und erhebt keine personenbezogenen Daten; es speichert nur Gesamtwerte wie Seitenaufrufe und Ladezeiten. Deshalb gibt es keinen Cookie-Hinweis. Es gibt keine Werbung und keine anderen Tracker.`,
};
