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
// Slugs that were renamed: still answer with a 301 to the current page.
export const OLD_SLUGS = { 'model-takvimi': 'timeline', 'model-timeline': 'timeline', 'modell-zeitleiste': 'timeline' };

export const SLUGS = {
  about: { tr: 'hakkinda', en: 'about', de: 'ueber' },
  ratings: { tr: 'siralama', en: 'ratings', de: 'rangliste' },
  dev: { tr: 'yazilimcilar', en: 'developers', de: 'entwickler' },
  health: { tr: 'saglik', en: 'health', de: 'gesundheit' },
  search: { tr: 'ara', en: 'search', de: 'suche' },
  weekly: { tr: 'haftanin-ozeti', en: 'week-in-review', de: 'wochenrueckblick' },
  daily: { tr: 'gunun-ozeti', en: 'daily-brief', de: 'tagesueberblick' },
  orgs: { tr: 'firmalar', en: 'companies', de: 'firmen' },
  favs: { tr: 'favoriler', en: 'favorites', de: 'favoriten' },
  inbox: { tr: 'bildirimler', en: 'notifications', de: 'mitteilungen' },
  glossary: { tr: 'terimler', en: 'glossary', de: 'glossar' },
  timeline: { tr: 'model-cikislari', en: 'model-releases', de: 'modellstarts' },
  privacy: { tr: 'gizlilik', en: 'privacy', de: 'datenschutz' },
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
    reaction: 'Tepkiler',
    reactionNote: 'Bu bir gündem yazısıdır: resmi duyuruyu ve geliştiricilerle toplulukların ona verdiği tepkileri derler. Tepkiler, adı geçen kişi ve kuruluşlara aittir; bu sitenin görüşü değildir.',
    srcPress: 'Basın',
    srcCommunity: 'Topluluk',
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
    disclaimer: 'Yapay zeka (Claude) bu metni yukarıdaki kaynaklardan kendi cümleleriyle yazdı. Kesin bilgi için kaynaklara bakın.',
    coverNote: 'Otomatik üretilmiş görsel',
    switchLang: 'English',
    primary: 'Birincil kaynak',
    rss: 'RSS',
    weekly: 'Haftanın özeti',
    glossary: 'Terimler',
    releases: 'Model çıkışları', releasesShort: 'Modeller', weeklyShort: 'Haftalık',
    more: 'Daha fazla', editTabs: 'Sekmeleri düzenle', tabsInBar: 'Alt çubukta', tabsInMore: '“Daha fazla” içinde', tabsHint: 'Telefonda ilk dört sekme alt çubukta durur, geniş ekranda üst menüde ilk dördü ya da altısı görünür. Kalanlar “Daha fazla” içindedir. Sırayı oklarla değiştir.', tabsReset: 'Varsayılan sıraya dön', moveUp: '{x}: yukarı taşı', moveDown: '{x}: aşağı taşı', tabsMoved: '{x} artık {n}. sırada', setGroupView: 'Görünüm', setGroupPrivacy: 'Bildirimler ve gizlilik', setGroupInfo: 'Bilgi', done: 'Bitti', edit: 'Düzenle',
    orgs: 'Firmalar',
    orgsTitle: 'Firmalar ve laboratuvarlar',
    orgsIntro: 'Bir firmaya ya da laboratuvara dokun, onunla ilgili haberleri gör.',
    orgIntro: '{name} ile ilgili haberler.',
    storyCount: '{n} haber',
    storyOne: '1 haber',
    orgNew: 'son 48 saatte yeni haber var',
    weeklyShort: 'Haftalık',
    weekNo: '{n}. hafta',
    weeklyRead: 'Özeti oku',
    weeklyListen: 'Özeti dinle',
    weeklyArchive: 'Tüm haftalar',
    weeklyArchiveIntro: 'Her pazar, o haftanın önemli yapay zeka gelişmeleri kısa notlar ve haberlerin bağlantılarıyla.',
    weeklyCount: '{n} haber',
    readMin: '{n} dk okuma',
    weeklyAllNews: 'Bu haftanın tüm haberleri',
    weeklyThemes: 'Konular',
    prevWeek: 'Önceki hafta',
    nextWeek: 'Sonraki hafta',
    thisWeek: 'En yeni', weeklyOut: 'Haftanın özeti yayında', summaries: 'Özetler', today: 'Bugün', yesterday: 'Dün', thisWeekStrip: 'Bu hafta', lastWeek: 'Geçen hafta', dayStrip: 'Günler', weekStrip: 'Haftalar', newBadge: 'Yeni', weeklyHide: 'Bu haftanın özet bildirimini kapat',
    weeklyEmpty: 'Henüz yayınlanmış bir haftalık özet yok.',
    daily: 'Günün özeti', dailyShort: 'Bugün', dailyListen: 'Özeti dinle', dailyRead: 'Yazılı oku',
    dailyArchive: 'Tüm günler', dailyArchiveIntro: 'Her akşam, günün öne çıkan yapay zeka haberleri kısa notlarla. Sesli dinlenebilir.',
    dailyEmpty: 'Henüz yayınlanmış bir günlük özet yok.', prevDay: 'Önceki gün', nextDay: 'Sonraki gün',
    dailyVoiceTip: 'Cihazının sesiyle okunur.',
    readAloud: 'Sesli okuma', readAloudSettings: 'Ses ayarları', voice: 'Ses', voiceAuto: 'Otomatik (en iyi ses)', voiceTry: 'Dinle',
    voiceSample: 'Merhaba. Günün yapay zeka özeti bu sesle okunacak.', voiceNone: 'Bu cihazda bu dil için bir ses bulunamadı.',
    voiceNote: 'Sesler cihazınızdan ve tarayıcınızdan gelir; bu site metni hiçbir yere göndermez. ☁ işaretli sesler metni tarayıcının kendi hizmetine gönderir.',
    voiceGuideTitle: 'Daha doğal bir ses edinmek için',
    voiceGuide: ['iPhone ve iPad: Ayarlar › Erişilebilirlik › Sözlü İçerik › Sesler › Türkçe. “Gelişmiş” yazan sesi indirin, sonra uygulamayı kapatıp yeniden açın.', 'Mac: Sistem Ayarları › Erişilebilirlik › Sözlü İçerik › Sistem sesi › Sesleri Yönet.', 'Android: Ayarlar › Metin okuma çıkışı › Google ile Konuşma › ses verilerini yükleyin.', 'Windows: Edge tarayıcısı “Doğal” (Natural) sesleri kendiliğinden sunar.', 'İndirdiğiniz ses listede görünmüyorsa, tarayıcınız o sesi sayfalara açmıyor demektir.'],
    themes: { models: 'Modeller', developers: 'Geliştiriciler ve araçlar', safety: 'Güvenlik ve güven', policy: 'Politika ve düzenleme', research: 'Araştırma ve bilim', industry: 'Sektör' },
    shareX: "X'te paylaş",
    shareLinkedIn: "LinkedIn'de paylaş",
    shareWhatsApp: 'WhatsApp ile gönder',
    shareTelegram: 'Telegram ile gönder',
    copyFail: 'Kopyalanamadı. Bağlantıyı aşağıdan seçip kopyalayın.',
    skip: 'İçeriğe geç', loadingPage: 'Sayfa yükleniyor',
    menu: 'Ana menü',
    imageCredit: 'Görsel',
    imageSource: 'Kaynak sayfa',
    imageSpoken: 'Görsel',
    ratings: 'Sıralamalar',
    ratingsSlug: 'siralama',
    pause: 'Otomatik geçişi durdur',
    play: 'Otomatik geçişi başlat',
    dev: 'Yazılımcılar için',
    health: 'Sağlık ve tıp', healthShort: 'Sağlık',
    healthIntro: 'Tıpta, sağlık hizmetlerinde, ilaç keşfinde, hastalık takibinde ve insan sağlığına yönelik biyoloji araştırmalarında yapay zeka.',
    devIntro: 'Ajan tabanlı kodlama araçları, SDK ve API değişiklikleri, yeni modellerin geliştiricilere etkisi ve açık kaynak geliştirici araçları.',
    language: 'Dil',
    inbox: "Bildirimler", inboxUnread: "Bildirimler, {n} okunmamış", inboxIntro: "Gelen bildirimler burada durur, açmadıkların da. Liste yalnızca bu cihazda tutulur; sunucumuza gönderilmez.", inboxEmptyTitle: "Henüz bildirim yok", inboxEmpty: "Bildirimleri Ayarlar'dan açtığında gelenler burada listelenir. Günde en fazla iki tane gelir: Günün özeti ve gerçekten önemli bir gelişme olursa bir son dakika.", inboxMarkAll: "Tümünü okundu say", inboxCount: "{n} okunmamış", inboxAllRead: "Hepsi okundu", inboxNoJs: "Bildirim listesi için JavaScript gerekiyor.", inboxDaily: "Günün özeti", inboxAlert: "Son dakika", inboxWeekly: "Haftanın özeti", inboxNews: "Haber", inboxNewLabel: "Okunmadı", inboxRemoved: "Liste temizlendi", inboxClear: "Listeyi temizle", prof: "İlgi alanları", profTitle: "Seni en çok ne ilgilendiriyor?", profLead: "Öne çıkanları ve alt sekmeleri buna göre sıralarız. Birden fazla seçebilirsin.", profNote: "Seçimin yalnızca bu cihazda saklanır, sunucuya gönderilmez. Ayarlar’dan istediğin zaman değiştirebilirsin.", profSave: "Devam", profSkip: "Atla", profSaved: "Akışın ilgi alanlarına göre sıralandı", profGeneralSaved: "Genel akışla devam ediyorsun", profStrip: "Haberleri ilgi alanına göre sırala", profStripBtn: "Seç", profStripHide: "Bu öneriyi gizle", profFor: "Kimin için özet?", profAll: "Haftanın tüm haberleri ({n})", profShown: "Bu ilgi alanına uyan {n} haber", profNames: {"general": "Genel", "dev": "Yazılım ve güvenlik", "ai": "Yapay zeka profesyoneli", "health": "Sağlık ve tıp", "biz": "İş ve düzenleme"}, profDesc: {"general": "Herkesin ilgisini çekecek en önemli gelişmeler", "dev": "Geliştirici araçları, kod modelleri, güvenlik açıkları ve saldırılar", "ai": "Araştırma, modeller, açık ağırlıklar ve teknik makaleler", "health": "Tıpta, sağlıkta ve biyolojide yapay zeka", "biz": "Şirket hamleleri, yatırımlar, yasalar ve düzenlemeler"}, settings: "Ayarlar", textSize: "Yazı boyutu", tsS: "Küçük", tsM: "Normal", tsL: "Büyük", tsXL: "Çok büyük", textSample: "Yazılar bu boyutta görünür.", pinchZoom: "Parmakla yakınlaştırma", pinchZoomHint: "Kapalıyken sayfa kaydırırken yanlışlıkla büyümez, uygulama gibi akıcı kalır. Yazıları büyütmek için yazı boyutunu kullanabilirsin.", settingsNote: "Ayarlar yalnızca bu cihazda saklanır.", privacy: "Gizlilik", pushAskTitle: "Anlık bildirim almak ister misin?", pushAskText: "Günde en fazla iki bildirim: Günün özeti ve gerçekten büyük bir gelişme olursa bir son dakika. Pazar günü haftanın özeti.", pushAskNote: "Bunu daha sonra Ayarlar’dan yönetebilirsin.", pushAskYes: "Evet, bildir", pushAskNo: "Şimdi değil", consentText: "İzin verirsen Google Analytics ile siteyi nasıl kullandığını ölçeriz; bunun için çerez kullanılır. Reddedersen yalnızca çerezsiz sayaç çalışır.", consentYes: "Kabul et", consentNo: "Reddet", consentMore: "Ayrıntılar", consentLabel: "Çerez tercihi", setAnalytics: "Google Analytics çerezleri", setAnalyticsHint: "Açıkken kullanım istatistiği Google’a gönderilir. İstediğin zaman kapatabilirsin.", setPush: "Bildirimler", setPushHint: "Günde en fazla iki bildirim, 09:00 ile 21:30 arasında, seçtiğin dilde gelir.", pushDenied: "Bildirim izni kapalı. Telefonun ayarlarından bu uygulamaya izin verebilirsin.", pushError: "Bildirim açılamadı. Biraz sonra yeniden dene.", pushOn: "Bildirimler açıldı.", pushOff: "Bildirimler kapatıldı.", pushInstall: "Bildirimler için siteyi ana ekrana ekleyip oradan açmalısın.", favs: "Favoriler", favsTitle: "Favorilerin", favsIntro: "Yıldızladığın haberler burada durur. Liste yalnızca bu cihazda, tarayıcında saklanır; bir hesaba bağlı değildir ve sunucuya gönderilmez.", favsEmptyTitle: "Henüz favorin yok", favsEmpty: "Bir haberdeki yıldız düğmesine dokun, haber buraya eklensin.", favsBrowse: "Haberlere göz at", favsNoJs: "Favoriler için tarayıcında JavaScript açık olmalı.", favsCount: "{n} haber", favAdd: "Favorilere ekle", favRemove: "Favorilerden çıkar", favAdded: "Favorilere eklendi", favRemoved: "Favorilerden çıkarıldı", favFirst: "Favorilere eklendi. Favoriler sekmesinden istediğin zaman ulaşabilirsin; bu liste yalnızca senin cihazında duruyor.", gotIt: "Tamam", prevSection: "Önceki bölüm", nextSection: "Sonraki bölüm", back10: "10 saniye geri", fwd10: "10 saniye ileri", sectionOf: "Bölüm {n}/{m}",
    readPause: 'Okumayı duraklat',
    readResume: 'Okumaya devam et',
    readStop: 'Okumayı bitir',
    speed: 'Okuma hızı',
    player: 'Sesli okuma kontrolleri',
    reading: 'Okunuyor',
    paused: 'Duraklatıldı',
    home: 'Ana sayfa',
    siteName: 'AI Haber', backBtn: 'Geri',
    install: 'Uygulama olarak indir', installShort: 'Uygulamayı indir', installLead: 'AI Haber’i ana ekrana ekle, uygulama gibi tam ekran aç.', installBtn: 'Yükle', dismiss: 'Kapat', close: 'Kapat', installIosTitle: 'iPhone ve iPad’e ekle', installIos1: 'Safari’nin alt çubuğundaki Paylaş düğmesine dokun (içinden yukarı ok çıkan kare). Görmüyorsan önce ••• düğmesine dokun.', installIos1Pad: 'Adres çubuğunun sağındaki Paylaş düğmesine dokun (içinden yukarı ok çıkan kare).', installPointer: 'Safari’nin Paylaş düğmesi', installIos2: 'Açılan listeyi aşağı kaydırıp “Ana Ekrana Ekle”yi seç.', installIos3: 'Sağ üstteki “Ekle”ye dokun.', installOtherTitle: 'Uygulama olarak ekle', installOther1: 'Tarayıcının menüsünü aç (⋮ ya da ≡).', installOther2: '“Uygulamayı yükle” ya da “Ana ekrana ekle”yi seç.', installDone: 'Uygulama yüklendi.',
    news: 'Haberler',
    tabs: 'Bölümler',
    devShort: 'Yazılımcı',
    ratingsShort: 'Sıralama',
    closePlayer: 'Oynatıcıyı kapat',
    breadcrumb: 'Sayfa yolu',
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
    reaction: 'Reactions',
    reactionNote: 'This is a roundup of reactions: it covers the official announcement and how developers and communities responded to it. The reactions belong to the people and organisations named; they are not this site\'s view.',
    srcPress: 'Press',
    srcCommunity: 'Community',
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
    disclaimer: 'An AI (Claude) wrote this in its own words from the sources above. Check them for exact details.',
    coverNote: 'Generated image',
    switchLang: 'Türkçe',
    primary: 'Primary source',
    rss: 'RSS',
    weekly: 'Week in review',
    glossary: 'Glossary',
    releases: 'Model releases', releasesShort: 'Models', weeklyShort: 'Weekly',
    more: 'More', editTabs: 'Edit tabs', tabsInBar: 'In the tab bar', tabsInMore: 'Under “More”', tabsHint: 'On a phone the first four tabs sit in the bottom bar; on a wide screen the top menu shows the first four or six. The rest are under “More”. Use the arrows to change the order.', tabsReset: 'Reset to default order', moveUp: '{x}: move up', moveDown: '{x}: move down', tabsMoved: '{x} is now number {n}', setGroupView: 'Display', setGroupPrivacy: 'Notifications and privacy', setGroupInfo: 'Info', done: 'Done', edit: 'Edit',
    orgs: 'Companies',
    orgsTitle: 'Companies and labs',
    orgsIntro: 'Tap a company or lab to see the news about it.',
    orgIntro: 'News about {name}.',
    storyCount: '{n} stories',
    storyOne: '1 story',
    orgNew: 'new stories in the last 48 hours',
    weeklyShort: 'Weekly',
    weekNo: 'Week {n}',
    weeklyRead: 'Read the review',
    weeklyListen: 'Listen to the review',
    weeklyArchive: 'All weeks',
    weeklyArchiveIntro: 'Every Sunday: the week’s important AI developments in short notes, with links to the full stories.',
    weeklyCount: '{n} stories',
    readMin: '{n} min read',
    weeklyAllNews: 'All stories from this week',
    weeklyThemes: 'Topics',
    prevWeek: 'Previous week',
    nextWeek: 'Next week',
    thisWeek: 'Latest', weeklyOut: 'The week in review is out', summaries: 'Summaries', today: 'Today', yesterday: 'Yesterday', thisWeekStrip: 'This week', lastWeek: 'Last week', dayStrip: 'Days', weekStrip: 'Weeks', newBadge: 'New', weeklyHide: 'Hide this week’s notice',
    weeklyEmpty: 'No weekly review has been published yet.',
    daily: 'Daily brief', dailyShort: 'Today', dailyListen: 'Listen to the brief', dailyRead: 'Read it',
    dailyArchive: 'All days', dailyArchiveIntro: 'Every evening: the day’s main AI stories in short notes. You can also listen to it.',
    dailyEmpty: 'No daily brief has been published yet.', prevDay: 'Previous day', nextDay: 'Next day',
    dailyVoiceTip: 'Read with your device’s voice.',
    readAloud: 'Read aloud', readAloudSettings: 'Voice settings', voice: 'Voice', voiceAuto: 'Automatic (best voice)', voiceTry: 'Play',
    voiceSample: 'Hello. The daily AI brief will be read in this voice.', voiceNone: 'No voice for this language was found on this device.',
    voiceNote: 'Voices come from your device and browser; this site never sends the text anywhere. Voices marked ☁ send the text to the browser maker’s service.',
    voiceGuideTitle: 'To get a more natural voice',
    voiceGuide: ['iPhone and iPad: Settings › Accessibility › Spoken Content › Voices › English. Download a voice marked “Enhanced” or “Premium”, then close and reopen the app.', 'Mac: System Settings › Accessibility › Spoken Content › System voice › Manage Voices.', 'Android: Settings › Text-to-speech output › Speech Services by Google › install voice data.', 'Windows: the Edge browser offers “Natural” voices on its own.', 'If a voice you downloaded is not in the list, your browser does not offer it to web pages.'],
    themes: { models: 'Models', developers: 'Developers and tools', safety: 'Safety and security', policy: 'Policy and regulation', research: 'Research and science', industry: 'Industry' },
    shareX: 'Share on X',
    shareLinkedIn: 'Share on LinkedIn',
    shareWhatsApp: 'Send via WhatsApp',
    shareTelegram: 'Send via Telegram',
    copyFail: 'Could not copy. Select the link below and copy it.',
    skip: 'Skip to content', loadingPage: 'Loading page',
    menu: 'Main menu',
    imageCredit: 'Image',
    imageSource: 'Source page',
    imageSpoken: 'Image',
    ratings: 'Ratings',
    ratingsSlug: 'ratings',
    pause: 'Pause auto-advance',
    play: 'Start auto-advance',
    dev: 'For developers',
    health: 'Health & medicine', healthShort: 'Health',
    healthIntro: 'AI in medicine, health care, drug discovery, disease tracking and biology research aimed at human health.',
    devIntro: 'Agentic coding tools, SDK and API changes, what new models mean for developers, and open-source developer tooling.',
    language: 'Language',
    inbox: "Notifications", inboxUnread: "Notifications, {n} unread", inboxIntro: "Notifications you receive stay here, including the ones you did not open. The list lives only on this device and is never sent to our server.", inboxEmptyTitle: "No notifications yet", inboxEmpty: "Once you turn on notifications in Settings, the ones you get are listed here. At most two a day: the Daily brief, and a breaking story when something truly big happens.", inboxMarkAll: "Mark all as read", inboxCount: "{n} unread", inboxAllRead: "All read", inboxNoJs: "The notification list needs JavaScript.", inboxDaily: "Daily brief", inboxAlert: "Breaking", inboxWeekly: "Week in review", inboxNews: "News", inboxNewLabel: "Unread", inboxRemoved: "List cleared", inboxClear: "Clear list", prof: "Interests", profTitle: "What interests you most?", profLead: "We put matching stories first in Featured and order the tabs to fit. You can pick more than one.", profNote: "Your choice stays on this device and is never sent to our server. You can change it any time in Settings.", profSave: "Continue", profSkip: "Skip", profSaved: "Your feed now follows your interests", profGeneralSaved: "You’re on the general feed", profStrip: "Order the news by your interests", profStripBtn: "Choose", profStripHide: "Hide this suggestion", profFor: "Summary for", profAll: "All stories of the week ({n})", profShown: "{n} stories match this interest", profNames: {"general": "General", "dev": "Software & security", "ai": "AI professional", "health": "Health & medicine", "biz": "Business & regulation"}, profDesc: {"general": "The biggest developments, for everyone", "dev": "Developer tools, coding models, vulnerabilities and attacks", "ai": "Research, models, open weights and technical papers", "health": "AI in medicine, health care and biology", "biz": "Company moves, investment, laws and regulation"}, settings: "Settings", textSize: "Text size", tsS: "Small", tsM: "Default", tsL: "Large", tsXL: "Extra large", textSample: "Text will look like this.", pinchZoom: "Pinch to zoom", pinchZoomHint: "When off, the page won’t zoom by accident while you scroll, so it stays smooth like an app. Use text size to make the text bigger.", settingsNote: "Settings are saved on this device only.", privacy: "Privacy", pushAskTitle: "Would you like notifications?", pushAskText: "At most two a day: the Daily brief, and a breaking story when something truly big happens. The week in review on Sundays.", pushAskNote: "You can change this later in Settings.", pushAskYes: "Yes, notify me", pushAskNo: "Not now", consentText: "With your permission we measure how the site is used with Google Analytics, which sets cookies. If you decline, only our cookieless counter runs.", consentYes: "Accept", consentNo: "Decline", consentMore: "Details", consentLabel: "Cookie choice", setAnalytics: "Google Analytics cookies", setAnalyticsHint: "When on, usage statistics are sent to Google. You can turn this off any time.", setPush: "Notifications", setPushHint: "At most two a day, between 9:00 and 21:30, in the language you chose.", pushDenied: "Notifications are blocked. You can allow them for this app in your phone’s settings.", pushError: "Notifications couldn’t be turned on. Please try again in a moment.", pushOn: "Notifications are on.", pushOff: "Notifications are off.", pushInstall: "To get notifications, add the site to your home screen and open it from there.", favs: "Favorites", favsTitle: "Your favorites", favsIntro: "Stories you star are kept here. The list lives only in this browser on this device; it isn’t tied to an account and is never sent to our server.", favsEmptyTitle: "No favorites yet", favsEmpty: "Tap the star on a story to add it here.", favsBrowse: "Browse the news", favsNoJs: "Favorites need JavaScript turned on in your browser.", favsCount: "{n} stories", favAdd: "Add to favorites", favRemove: "Remove from favorites", favAdded: "Added to favorites", favRemoved: "Removed from favorites", favFirst: "Added to favorites. You can find it any time under Favorites; this list stays only on your device.", gotIt: "OK", prevSection: "Previous section", nextSection: "Next section", back10: "Back 10 seconds", fwd10: "Forward 10 seconds", sectionOf: "Section {n}/{m}",
    readPause: 'Pause reading',
    readResume: 'Resume reading',
    readStop: 'Stop reading',
    speed: 'Reading speed',
    player: 'Read-aloud controls',
    reading: 'Reading',
    paused: 'Paused',
    home: 'Home',
    siteName: 'AI News', backBtn: 'Back',
    install: 'Install as an app', installShort: 'Install the app', installLead: 'Add AI News to your home screen and open it full screen like an app.', installBtn: 'Install', dismiss: 'Dismiss', close: 'Close', installIosTitle: 'Add to iPhone or iPad', installIos1: 'Tap the Share button in Safari’s bottom bar (a square with an arrow pointing up). If you don’t see it, tap ••• first.', installIos1Pad: 'Tap the Share button to the right of the address bar (a square with an arrow pointing up).', installPointer: 'Safari’s Share button', installIos2: 'Scroll down the list that opens and choose “Add to Home Screen”.', installIos3: 'Tap “Add” in the top right corner.', installOtherTitle: 'Add as an app', installOther1: 'Open your browser’s menu (⋮ or ≡).', installOther2: 'Choose “Install app” or “Add to Home screen”.', installDone: 'The app is installed.',
    news: 'News',
    tabs: 'Sections',
    devShort: 'Developers',
    ratingsShort: 'Ratings',
    closePlayer: 'Close player',
    breadcrumb: 'Breadcrumb',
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
    reaction: 'Reaktionen',
    reactionNote: 'Dies ist ein Überblick über Reaktionen: Er fasst die offizielle Ankündigung und die Reaktionen von Entwicklern und Communities darauf zusammen. Die Reaktionen stammen von den genannten Personen und Organisationen und sind nicht die Meinung dieser Seite.',
    srcPress: 'Presse',
    srcCommunity: 'Community',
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
    disclaimer: 'Eine KI (Claude) hat diesen Text aus den obigen Quellen in eigenen Worten verfasst. Genaue Angaben stehen in den Quellen.',
    coverNote: 'Automatisch erzeugtes Bild',
    switchLang: 'Sprache',
    primary: 'Primärquelle',
    rss: 'RSS',
    weekly: 'Wochenrückblick',
    glossary: 'Glossar',
    releases: 'Modellstarts', releasesShort: 'Modelle', weeklyShort: 'Woche',
    more: 'Mehr', editTabs: 'Tabs bearbeiten', tabsInBar: 'In der Leiste', tabsInMore: 'Unter „Mehr“', tabsHint: 'Auf dem Telefon stehen die ersten vier Tabs in der unteren Leiste, auf großen Bildschirmen zeigt das obere Menü die ersten vier oder sechs. Der Rest liegt unter „Mehr“. Mit den Pfeilen änderst du die Reihenfolge.', tabsReset: 'Standardreihenfolge', moveUp: '{x}: nach oben', moveDown: '{x}: nach unten', tabsMoved: '{x} ist jetzt an Stelle {n}', setGroupView: 'Darstellung', setGroupPrivacy: 'Mitteilungen und Datenschutz', setGroupInfo: 'Info', done: 'Fertig', edit: 'Bearbeiten',
    orgs: 'Firmen',
    orgsTitle: 'Firmen und Labore',
    orgsIntro: 'Tippe auf eine Firma oder ein Labor, um die Nachrichten dazu zu sehen.',
    orgIntro: 'Nachrichten zu {name}.',
    storyCount: '{n} Meldungen',
    storyOne: '1 Meldung',
    orgNew: 'neue Meldungen in den letzten 48 Stunden',
    weeklyShort: 'Woche',
    weekNo: 'KW {n}',
    weeklyRead: 'Rückblick lesen',
    weeklyListen: 'Rückblick anhören',
    weeklyArchive: 'Alle Wochen',
    weeklyArchiveIntro: 'Jeden Sonntag: die wichtigen KI-Entwicklungen der Woche in kurzen Notizen, mit Links zu den Artikeln.',
    weeklyCount: '{n} Artikel',
    readMin: '{n} Min. Lesezeit',
    weeklyAllNews: 'Alle Artikel dieser Woche',
    weeklyThemes: 'Themen',
    prevWeek: 'Vorherige Woche',
    nextWeek: 'Nächste Woche',
    thisWeek: 'Neueste', weeklyOut: 'Der Wochenrückblick ist da', summaries: 'Zusammenfassungen', today: 'Heute', yesterday: 'Gestern', thisWeekStrip: 'Diese Woche', lastWeek: 'Letzte Woche', dayStrip: 'Tage', weekStrip: 'Wochen', newBadge: 'Neu', weeklyHide: 'Hinweis für diese Woche ausblenden',
    weeklyEmpty: 'Es ist noch kein Wochenrückblick erschienen.',
    daily: 'Tagesüberblick', dailyShort: 'Heute', dailyListen: 'Überblick anhören', dailyRead: 'Lesen',
    dailyArchive: 'Alle Tage', dailyArchiveIntro: 'Jeden Abend: die wichtigsten KI-Meldungen des Tages in kurzen Notizen. Auch zum Anhören.',
    dailyEmpty: 'Es ist noch kein Tagesüberblick erschienen.', prevDay: 'Vorheriger Tag', nextDay: 'Nächster Tag',
    dailyVoiceTip: 'Gelesen mit der Stimme Ihres Geräts.',
    readAloud: 'Vorlesen', readAloudSettings: 'Stimmeinstellungen', voice: 'Stimme', voiceAuto: 'Automatisch (beste Stimme)', voiceTry: 'Anhören',
    voiceSample: 'Hallo. Der KI-Tagesüberblick wird mit dieser Stimme vorgelesen.', voiceNone: 'Auf diesem Gerät wurde keine Stimme für diese Sprache gefunden.',
    voiceNote: 'Die Stimmen kommen von Ihrem Gerät und Browser; diese Seite sendet den Text nirgendwohin. Mit ☁ markierte Stimmen senden ihn an den Dienst des Browserherstellers.',
    voiceGuideTitle: 'So erhalten Sie eine natürlichere Stimme',
    voiceGuide: ['iPhone und iPad: Einstellungen › Bedienungshilfen › Gesprochene Inhalte › Stimmen › Deutsch. Laden Sie eine Stimme mit „Erweitert“ oder „Premium“, dann die App schließen und neu öffnen.', 'Mac: Systemeinstellungen › Bedienungshilfen › Gesprochene Inhalte › Systemstimme › Stimmen verwalten.', 'Android: Einstellungen › Sprachausgabe › Sprachdienste von Google › Sprachdaten installieren.', 'Windows: Der Browser Edge bietet „natürliche“ Stimmen von sich aus an.', 'Fehlt eine geladene Stimme in der Liste, gibt Ihr Browser sie nicht an Webseiten weiter.'],
    themes: { models: 'Modelle', developers: 'Entwicklung und Werkzeuge', safety: 'Sicherheit', policy: 'Politik und Regulierung', research: 'Forschung und Wissenschaft', industry: 'Branche' },
    shareX: 'Auf X teilen',
    shareLinkedIn: 'Auf LinkedIn teilen',
    shareWhatsApp: 'Per WhatsApp senden',
    shareTelegram: 'Per Telegram senden',
    copyFail: 'Kopieren nicht möglich. Bitte den Link unten markieren und kopieren.',
    skip: 'Zum Inhalt springen', loadingPage: 'Seite wird geladen',
    menu: 'Hauptmenü',
    imageCredit: 'Bild',
    imageSource: 'Quellseite',
    imageSpoken: 'Bild',
    ratings: 'Ranglisten',
    ratingsSlug: 'rangliste',
    pause: 'Automatischen Wechsel anhalten',
    play: 'Automatischen Wechsel starten',
    dev: 'Für Entwickler',
    health: 'Gesundheit & Medizin', healthShort: 'Gesundheit',
    healthIntro: 'KI in Medizin und Gesundheitswesen, bei der Wirkstoffsuche, der Beobachtung von Krankheiten und in der Biologieforschung für die menschliche Gesundheit.',
    devIntro: 'Agentische Coding-Werkzeuge, Änderungen an SDKs und APIs, was neue Modelle für Entwickler bedeuten, und Open-Source-Werkzeuge für Entwickler.',
    language: 'Sprache',
    inbox: "Mitteilungen", inboxUnread: "Mitteilungen, {n} ungelesen", inboxIntro: "Empfangene Mitteilungen stehen hier, auch die, die du nicht geöffnet hast. Die Liste liegt nur auf diesem Gerät und wird nie an unseren Server geschickt.", inboxEmptyTitle: "Noch keine Mitteilungen", inboxEmpty: "Wenn du Mitteilungen in den Einstellungen einschaltest, erscheinen sie hier. Höchstens zwei am Tag: der Tagesüberblick und, wenn etwas wirklich Großes passiert, eine Eilmeldung.", inboxMarkAll: "Alle als gelesen markieren", inboxCount: "{n} ungelesen", inboxAllRead: "Alles gelesen", inboxNoJs: "Für die Mitteilungsliste ist JavaScript nötig.", inboxDaily: "Tagesüberblick", inboxAlert: "Eilmeldung", inboxWeekly: "Wochenrückblick", inboxNews: "Meldung", inboxNewLabel: "Ungelesen", inboxRemoved: "Liste geleert", inboxClear: "Liste leeren", prof: "Interessen", profTitle: "Was interessiert dich am meisten?", profLead: "Passende Meldungen stehen unter „Im Fokus“ vorn, und die Tabs werden passend sortiert. Du kannst mehrere wählen.", profNote: "Deine Auswahl bleibt auf diesem Gerät und wird nie an unseren Server gesendet. Du kannst sie jederzeit in den Einstellungen ändern.", profSave: "Weiter", profSkip: "Überspringen", profSaved: "Dein Feed folgt jetzt deinen Interessen", profGeneralSaved: "Du liest den allgemeinen Feed", profStrip: "Nachrichten nach deinen Interessen sortieren", profStripBtn: "Wählen", profStripHide: "Vorschlag ausblenden", profFor: "Zusammenfassung für", profAll: "Alle Meldungen der Woche ({n})", profShown: "{n} Meldungen passen zu diesem Interesse", profNames: {"general": "Allgemein", "dev": "Software & Sicherheit", "ai": "KI-Fachleute", "health": "Gesundheit & Medizin", "biz": "Wirtschaft & Regulierung"}, profDesc: {"general": "Die wichtigsten Entwicklungen für alle", "dev": "Entwicklerwerkzeuge, Code-Modelle, Sicherheitslücken und Angriffe", "ai": "Forschung, Modelle, offene Gewichte und Fachartikel", "health": "KI in Medizin, Gesundheitswesen und Biologie", "biz": "Firmen, Investitionen, Gesetze und Regulierung"}, settings: "Einstellungen", textSize: "Schriftgröße", tsS: "Klein", tsM: "Normal", tsL: "Groß", tsXL: "Sehr groß", textSample: "So groß erscheint der Text.", pinchZoom: "Mit zwei Fingern zoomen", pinchZoomHint: "Wenn aus, zoomt die Seite beim Scrollen nicht versehentlich und bleibt flüssig wie eine App. Für größeren Text die Schriftgröße nutzen.", settingsNote: "Einstellungen werden nur auf diesem Gerät gespeichert.", privacy: "Datenschutz", pushAskTitle: "Möchtest du Mitteilungen erhalten?", pushAskText: "Höchstens zwei am Tag: der Tagesüberblick und eine Eilmeldung, wenn etwas wirklich Großes passiert. Sonntags der Wochenrückblick.", pushAskNote: "Du kannst das später in den Einstellungen ändern.", pushAskYes: "Ja, gerne", pushAskNo: "Jetzt nicht", consentText: "Mit deiner Erlaubnis messen wir mit Google Analytics, wie die Seite genutzt wird; dafür werden Cookies gesetzt. Lehnst du ab, läuft nur unser cookiefreier Zähler.", consentYes: "Akzeptieren", consentNo: "Ablehnen", consentMore: "Details", consentLabel: "Cookie-Auswahl", setAnalytics: "Google-Analytics-Cookies", setAnalyticsHint: "Wenn an, gehen Nutzungsstatistiken an Google. Du kannst das jederzeit ausschalten.", setPush: "Mitteilungen", setPushHint: "Höchstens zwei am Tag, zwischen 9:00 und 21:30 Uhr, in der gewählten Sprache.", pushDenied: "Mitteilungen sind blockiert. Du kannst sie für diese App in den Einstellungen des Telefons erlauben.", pushError: "Mitteilungen ließen sich nicht einschalten. Bitte versuche es gleich noch einmal.", pushOn: "Mitteilungen sind an.", pushOff: "Mitteilungen sind aus.", pushInstall: "Für Mitteilungen füge die Seite zum Home-Bildschirm hinzu und öffne sie von dort.", favs: "Favoriten", favsTitle: "Deine Favoriten", favsIntro: "Hier stehen die Meldungen, die du mit einem Stern markierst. Die Liste liegt nur in diesem Browser auf diesem Gerät; sie hängt an keinem Konto und wird nie an unseren Server geschickt.", favsEmptyTitle: "Noch keine Favoriten", favsEmpty: "Tippe bei einer Meldung auf den Stern, um sie hier zu speichern.", favsBrowse: "Zu den Meldungen", favsNoJs: "Für Favoriten muss JavaScript im Browser aktiviert sein.", favsCount: "{n} Meldungen", favAdd: "Zu Favoriten hinzufügen", favRemove: "Aus Favoriten entfernen", favAdded: "Zu Favoriten hinzugefügt", favRemoved: "Aus Favoriten entfernt", favFirst: "Zu Favoriten hinzugefügt. Du findest sie jederzeit unter Favoriten; die Liste bleibt nur auf deinem Gerät.", gotIt: "OK", prevSection: "Vorheriger Abschnitt", nextSection: "Nächster Abschnitt", back10: "10 Sekunden zurück", fwd10: "10 Sekunden vor", sectionOf: "Abschnitt {n}/{m}",
    readPause: 'Vorlesen pausieren',
    readResume: 'Vorlesen fortsetzen',
    readStop: 'Vorlesen beenden',
    speed: 'Lesegeschwindigkeit',
    player: 'Steuerung für das Vorlesen',
    reading: 'Wird vorgelesen',
    paused: 'Pausiert',
    home: 'Startseite',
    siteName: 'KI-News', backBtn: 'Zurück',
    install: 'Als App installieren', installShort: 'App installieren', installLead: 'KI-News zum Startbildschirm hinzufügen und wie eine App im Vollbild öffnen.', installBtn: 'Installieren', dismiss: 'Ausblenden', close: 'Schließen', installIosTitle: 'Zu iPhone oder iPad hinzufügen', installIos1: 'Tippe in der unteren Leiste von Safari auf die Teilen-Taste (ein Quadrat mit Pfeil nach oben). Siehst du sie nicht, tippe zuerst auf •••.', installIos1Pad: 'Tippe rechts neben der Adressleiste auf die Teilen-Taste (ein Quadrat mit Pfeil nach oben).', installPointer: 'Teilen-Taste von Safari', installIos2: 'Scrolle in der Liste nach unten und wähle „Zum Home-Bildschirm“.', installIos3: 'Tippe oben rechts auf „Hinzufügen“.', installOtherTitle: 'Als App hinzufügen', installOther1: 'Öffne das Browsermenü (⋮ oder ≡).', installOther2: 'Wähle „App installieren“ oder „Zum Startbildschirm hinzufügen“.', installDone: 'Die App ist installiert.',
    news: 'Nachrichten',
    tabs: 'Bereiche',
    devShort: 'Entwickler',
    ratingsShort: 'Ranglisten',
    closePlayer: 'Player schließen',
    breadcrumb: 'Brotkrümelnavigation',
  },
};

export const ABOUT = {
  tr: `Bu site yapay zeka dünyasındaki gelişmeleri yalnızca resmi kaynaklardan derler: şirket blogları (Anthropic, OpenAI, Google DeepMind ve diğerleri), üniversite ve araştırma laboratuvarı siteleri, makaleler ve resmi dokümantasyon.

**Nasıl çalışır?** Her gün Claude resmi kaynakları okur, her haberi Türkçe, İngilizce ve Almanca olarak kendi cümleleriyle yazar ve kullandığı tüm kaynakları haberin altında listeler. Son dakika gelişmeleri resmi RSS akışlarından takip edilir.

**Telif hakkı.** Kaynaklardan metin ya da görsel kopyalanmaz. Haberler özgün özetlerdir; kapak görselleri bu site için otomatik üretilir. Asıl içerik her zaman kaynağın kendisidir.

**Tekrar yok.** Aynı resmi sayfa iki kez haber olmaz. Bir hikayede gerçek bir yeni gelişme olduğunda ayrı bir haber olarak eklenir ve önceki haberle birbirine bağlanır.

**Sesli okuma.** Hoparlör simgesi, cihazınızın tarayıcısındaki yerleşik sesle özeti okur; hiçbir ses verisi sunucuya gönderilmez.

**Gizlilik ve ölçüm.** Ziyaret sayılarını görmek için Cloudflare Web Analytics kullanıyoruz. Çerez kullanmaz, sizi siteler arasında izlemez ve kişisel veri toplamaz; yalnızca sayfa görüntüleme ve yükleme süresi gibi toplu sayılar tutar. Ayrıca kendi sunucumuzda günlük tekil cihaz sayısını tutuyoruz: IP adresi ve tarayıcı bilgisi her gün değişen rastgele bir anahtarla tek yönlü bir koda çevrilir, IP saklanmaz ve gün bitince bu kodlar da silinir, geriye yalnızca toplamlar kalır. Bu yüzden çerez onayı istemiyoruz. Reklam ya da başka bir izleme aracı yoktur.`,
  en: `This site collects developments in AI from official sources only: company blogs (Anthropic, OpenAI, Google DeepMind and others), university and research lab sites, papers and official documentation.

**How it works.** Every day Claude reads the official sources, writes each story in its own words in Turkish, English and German, and lists every source it used under the story. Breaking news is tracked through official RSS feeds.

**Copyright.** No text or images are copied from sources. Stories are original summaries, and cover images are generated for this site. The source itself is always the real content.

**No duplicates.** The same official page never becomes two stories. When a story has a real new development, it is added as a separate story and linked to the earlier one.

**Read aloud.** The speaker icon reads the summary with your browser's built-in voice; no audio data is sent to any server.

**Privacy and measurement.** We use Cloudflare Web Analytics to see visit counts. It sets no cookies, does not follow you across sites and collects no personal data; it keeps only totals such as page views and load times. We also count unique devices per day on our own server: the IP address and browser are turned into a one-way code with a random key that changes every day, the IP is never stored, and the codes are deleted when the day ends, leaving only totals. That is why there is no cookie prompt. There are no ads or other trackers.`,
  de: `Diese Website sammelt Entwicklungen aus der KI-Welt ausschließlich aus offiziellen Quellen: Unternehmensblogs (Anthropic, OpenAI, Google DeepMind und andere), Websites von Universitäten und Forschungslaboren, Fachartikel und offizielle Dokumentation.

**So funktioniert es.** Claude liest jeden Tag die offiziellen Quellen, schreibt jede Meldung in eigenen Worten auf Türkisch, Englisch und Deutsch und nennt unter jeder Meldung alle verwendeten Quellen. Eilmeldungen werden über offizielle RSS-Feeds verfolgt.

**Urheberrecht.** Aus den Quellen werden weder Texte noch Bilder kopiert. Die Meldungen sind eigene Zusammenfassungen, die Titelbilder werden für diese Website erzeugt. Maßgeblich ist immer die Quelle selbst.

**Keine Dubletten.** Dieselbe offizielle Seite wird nie zu zwei Meldungen. Gibt es in einer Geschichte eine echte neue Entwicklung, erscheint sie als eigene Meldung und wird mit der früheren verknüpft.

**Vorlesen.** Das Lautsprechersymbol liest die Zusammenfassung mit der eingebauten Stimme Ihres Browsers vor; es werden keine Audiodaten an einen Server gesendet.

**Datenschutz und Messung.** Wir nutzen Cloudflare Web Analytics, um Besuchszahlen zu sehen. Es setzt keine Cookies, verfolgt Sie nicht über Websites hinweg und erhebt keine personenbezogenen Daten; es speichert nur Gesamtwerte wie Seitenaufrufe und Ladezeiten. Außerdem zählen wir auf unserem eigenen Server eindeutige Geräte pro Tag: IP-Adresse und Browser werden mit einem täglich wechselnden Zufallsschlüssel in einen Einweg-Code umgewandelt, die IP wird nie gespeichert, und die Codes werden am Ende des Tages gelöscht, sodass nur Gesamtwerte bleiben. Deshalb gibt es keinen Cookie-Hinweis. Es gibt keine Werbung und keine anderen Tracker.`,
};

// Privacy page (/gizlilik, /privacy, /datenschutz): what the site stores and sends. Keep in sync with
// public/app.js (consent, push, localStorage keys) and src/stats.js.
export const PRIVACY = {
  tr: `Bu sayfa, sitenin hangi bilgileri sakladığını ve nereye gönderdiğini anlatır.

## Çerezsiz sayaç (her zaman açık)
Ziyaretleri saymak için kendi sayacımızı ve Cloudflare Web Analytics'i kullanırız. İkisi de çerez kullanmaz. Kendi sayacımız tekil cihazları yalnızca o günün sonuna kadar ayırt eder; bunun için kullanılan anahtar her gün silinir, IP adresi saklanmaz.

## Google Analytics
Kullanım istatistikleri için Google Analytics çerez yazar. Analitik çerezler için önceden izin gereken ülkelerde (Türkiye, Avrupa Birliği ve Avrupa Ekonomik Alanı, Birleşik Krallık, İsviçre) bir çerez bandı çıkar: "Kabul et" dersen yüklenir, reddedersen ya da seçim yapmazsan hiç yüklenmez. Diğer ülkelerde varsayılan olarak açıktır. Ülkeyi yalnızca o anki bağlantıdan Cloudflare belirler; saklanmaz. Reklam çerezleri hiçbir durumda açılmaz. Her yerde Ayarlar’dan kapatabilirsin; kapattığında Analytics çerezleri silinir.

## Bildirimler (yalnızca açarsan)
Ana ekrana eklenen uygulama ilk açıldığında bir kez bildirim isteyip istemediğin sorulur; sonra Ayarlar’dan yönetebilirsin. Bildirimleri açarsan, cihazına bildirim gönderebilmek için Firebase Cloud Messaging bir cihaz anahtarı üretir. Sunucumuzda yalnızca bu anahtar ve seçtiğin dil tutulur; adın, e-postan ya da IP adresin tutulmaz. Bildirimleri kapattığında anahtar silinir.

## Yalnızca cihazında duranlar
Favorilerin, gelen bildirimlerin listesi, okuduğun haberler, yazı boyutu, dinleme hızı çerez ve bildirim tercihin yalnızca tarayıcının yerel deposunda durur; sunucumuza gönderilmez. Tarayıcı verilerini sildiğinde bunlar da silinir.`,
  en: `This page explains what the site stores and where it sends it.

## Cookieless counter (always on)
We count visits with our own counter and Cloudflare Web Analytics. Neither sets cookies. Our counter tells devices apart only until the end of the day; the key it uses is deleted every day and IP addresses are not stored.

## Google Analytics
Google Analytics sets cookies for usage statistics. In countries where analytics cookies need consent first (Turkey, the EU and EEA, the UK, Switzerland) a cookie banner appears: it loads only if you choose "Accept", and never if you decline or make no choice. Elsewhere it is on by default. Cloudflare tells us the country from the current connection only; it is not stored. Advertising cookies are never turned on. Anywhere, you can turn it off in Settings, which deletes the Analytics cookies.

## Notifications (only if you turn them on)
The app added to your home screen asks once, when you first open it, whether you want notifications; after that you manage them in Settings. If you turn them on, Firebase Cloud Messaging creates a device key so we can send notifications to your device. Our server keeps only that key and the language you chose; no name, email or IP address. Turning notifications off deletes the key.

## Kept only on your device
Your favorites, the list of notifications you received, the stories you have read, text size, listening speed and your cookie and notification choices stay in your browser's local storage and are never sent to our server. Clearing your browser data removes them.`,
  de: `Diese Seite erklärt, was die Website speichert und wohin sie es sendet.

## Cookiefreier Zähler (immer an)
Besuche zählen wir mit einem eigenen Zähler und mit Cloudflare Web Analytics. Beide setzen keine Cookies. Unser Zähler unterscheidet Geräte nur bis zum Ende des Tages; der dafür genutzte Schlüssel wird täglich gelöscht, IP-Adressen werden nicht gespeichert.

## Google Analytics
Google Analytics setzt Cookies für Nutzungsstatistiken. In Ländern, in denen Analyse-Cookies vorher eine Einwilligung brauchen (Türkei, EU und EWR, Vereinigtes Königreich, Schweiz), erscheint ein Cookie-Hinweis: Geladen wird nur nach "Akzeptieren", nie nach Ablehnen oder ohne Wahl. In anderen Ländern ist es standardmäßig an. Das Land erkennt Cloudflare nur aus der aktuellen Verbindung; es wird nicht gespeichert. Werbe-Cookies werden in keinem Fall eingeschaltet. Überall kannst du es in den Einstellungen ausschalten; dabei werden die Analytics-Cookies gelöscht.

## Mitteilungen (nur wenn du sie einschaltest)
Die zum Home-Bildschirm hinzugefügte App fragt beim ersten Öffnen einmal, ob du Mitteilungen möchtest; danach steuerst du sie in den Einstellungen. Schaltest du sie ein, erzeugt Firebase Cloud Messaging einen Geräteschlüssel, damit wir dir Mitteilungen senden können. Unser Server speichert nur diesen Schlüssel und deine Sprache, keinen Namen, keine E-Mail-Adresse und keine IP-Adresse. Beim Ausschalten wird der Schlüssel gelöscht.

## Nur auf deinem Gerät
Favoriten, die Liste empfangener Mitteilungen, gelesene Meldungen, Schriftgröße, Vorlesetempo und deine Cookie- und Mitteilungs-Wahl liegen nur im lokalen Speicher deines Browsers und werden nie an unseren Server geschickt. Wenn du die Browserdaten löschst, sind sie weg.`,
};
