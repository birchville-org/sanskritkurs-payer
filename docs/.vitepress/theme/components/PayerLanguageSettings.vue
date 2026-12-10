<template>
  <div class="language-settings">
    <div class="settings-header">
      <h2>{{ t.title }}</h2>
      <p class="settings-hint">{{ t.hint }}</p>
    </div>

    <div class="settings-group curated-languages-group">
      <h3 class="locale-group-title">{{ t.curatedLanguages }}</h3>
      <div class="locale-grid">
        <label
          v-for="locale in curatedLocales"
          :key="locale"
          class="locale-item"
          :class="{
            'is-disabled': locale === currentLocale,
            'is-selected': selected.includes(locale),
            'unselected-item': !selected.includes(locale)
          }"
        >
          <input
            type="checkbox"
            :value="locale"
            v-model="selected"
            :disabled="locale === currentLocale"
            @change="save"
          />
          <span class="locale-name">
            {{ LOCALE_NAMES[locale] }}
          </span>
          <span class="locale-code">({{ locale }})</span>
          <span v-if="locale === currentLocale" class="locale-current">{{ t.currentBadge }}</span>
        </label>
      </div>
    </div>

    <div class="settings-group auto-languages-group" v-if="autoTranslatedLocales.length > 0">
      <h3 class="locale-group-title">{{ t.autoLanguages }}</h3>
      <div class="auto-translate-warning" role="note">
        <svg
          class="traffic-sign-icon"
          viewBox="0 0 36 32"
          width="36"
          height="32"
          aria-hidden="true"
        >
          <path
            d="M16.26 2.5a2 2 0 0 1 3.48 0l14 24.5A2 2 0 0 1 32 30H4a2 2 0 0 1-1.74-3Z"
            fill="#fffdf7"
            stroke="#c81e1e"
            stroke-width="3.2"
            stroke-linejoin="round"
          />
          <rect x="16.5" y="10" width="3" height="10" rx="1.2" fill="#111827" />
          <circle cx="18" cy="24" r="1.75" fill="#111827" />
        </svg>
        <div class="auto-warning-body">
          <div class="auto-warning-title">{{ t.autoWarningTitle }}</div>
          <p class="auto-warning-text">{{ t.autoWarningText }}</p>
        </div>
      </div>
      <div class="locale-grid">
        <label
          v-for="locale in autoTranslatedLocales"
          :key="locale"
          class="locale-item"
          :class="{
            'is-disabled': locale === currentLocale,
            'is-selected': selected.includes(locale),
            'unselected-item': !selected.includes(locale)
          }"
        >
          <input
            type="checkbox"
            :value="locale"
            v-model="selected"
            :disabled="locale === currentLocale"
            @change="save"
          />
          <span class="locale-name">
            {{ LOCALE_NAMES[locale] }}
          </span>
          <span class="locale-code">({{ locale }})</span>
          <span v-if="locale === currentLocale" class="locale-current">{{ t.currentBadge }}</span>
        </label>
      </div>
    </div>

    <!-- Contact note for additional hidden languages -->
    <div class="settings-contact-notice">
      <span class="contact-notice-icon">✉️</span>
      <span class="contact-notice-text">
        {{ t.contactPrefix }}
        <a href="mailto:webmaster@birchville.org" class="contact-email-link">webmaster@birchville.org</a>
        {{ t.contactSuffix }}
      </span>
    </div>


    <!-- Per-locale prefetch indicators -->
    <div v-if="Object.keys(localeStatus).length > 0" class="locale-status-list">
      <div 
        v-for="(status, locale) in localeStatus" 
        :key="locale" 
        class="locale-status"
        :class="'status-' + status"
      >
        <span v-if="status === 'downloading'">⏳</span>
        <span v-else-if="status === 'done'">✓</span>
        <span v-else-if="status === 'skipped'">ℹ</span>
        <span v-else-if="status === 'error'">⚠</span>
        <span>{{ LOCALE_NAMES[locale] }} ({{ locale }})</span>
      </div>
    </div>

    <!-- Progress feedback -->
    <div v-if="progressMessage" class="progress-message">
      {{ progressMessage }}
    </div>

    <div class="settings-group install-section">
      <h3 class="locale-group-title">{{ t.installSectionTitle }}</h3>
      
      <div class="install-card">
        <!-- State 1: Installierbar -->
        <template v-if="installAvailable">
          <div class="install-card-header">
            <span class="install-card-icon">📱</span>
            <div>
              <div class="install-card-title">{{ t.installBtn }}</div>
              <p class="install-card-hint">{{ t.installHint }}</p>
            </div>
          </div>
          <button
            @click="installApp"
            :disabled="installing"
            class="install-btn"
          >
            {{ installing ? t.installing : t.installBtn }}
          </button>
        </template>

        <!-- State 2: Bereits installiert -->
        <template v-else-if="alreadyInstalled">
          <div class="install-card-header">
            <span class="install-card-icon">✓</span>
            <div>
              <div class="install-status installed">{{ t.installedStatus }}</div>
              <p class="install-card-hint">{{ t.installedHint }}</p>
            </div>
          </div>
        </template>

        <!-- State 3: Nicht installierbar / Web-Betrieb -->
        <template v-else>
          <div class="install-card-header">
            <span class="install-card-icon">ℹ</span>
            <div>
              <div class="install-status unavailable">{{ t.unavailableStatus }}</div>
              <p class="install-card-hint">{{ t.unavailableHint }}</p>
            </div>
          </div>
        </template>
      </div>
    </div>

    <!-- Install progress overlay (scoped to Settings page) -->
    <Teleport to="body">
      <div v-if="showInstallOverlay" class="pwa-progress-overlay">
        <div class="pwa-progress-container">
          <div class="pwa-progress-title">{{ t.preparingApp }}</div>
          <div class="pwa-progress-subtitle">{{ installOverlayLocale || '—' }}</div>
          <div class="pwa-progress-bar">
            <div
              class="pwa-progress-fill"
              :style="{ width: installProgressPct + '%' }"
            ></div>
          </div>
          <div class="pwa-progress-info">
            <span>{{ installProgressPct }}%</span>
            <span>{{ installProgressDetail }}</span>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<script setup>
import { ref, onMounted, onUnmounted, computed } from 'vue'
import { withBase } from 'vitepress'
import { ALL_LOCALES, getActiveLocales, setActiveLocales } from '../lang-settings.js'
import {
  subscribe as subscribeInstall,
  getDeferredPrompt,
  clearDeferredPrompt,
  isPromptAvailable
} from '../install-state.js'

const selected = ref([])
const currentLocale = ref('de')
const saving = ref(false)
const progressMessage = ref('')

// Install-button state (reactive subscription to install-state.js)
const installAvailable = ref(false)
const alreadyInstalled = ref(false)
const installing = ref(false)
const showInstallOverlay = ref(false)
const installProgressPct = ref(0)
const installProgressDetail = ref('')
const installOverlayLocale = ref('')
let unsubscribeInstall = null

import { LOCALE_NAMES } from '../../languages.mjs'

const CURATED_LOCALES = ['de', 'en']
const curatedLocales = computed(() => ALL_LOCALES.filter(l => CURATED_LOCALES.includes(l)))
const autoTranslatedLocales = computed(() => ALL_LOCALES.filter(l => !CURATED_LOCALES.includes(l)))

// Localized UI strings for all 18 active locales. Settings page always renders in
// the currently selected locale — never bilingual.
const LOCALE_TEXTS = {
  de: {
    curatedLanguages: 'Kuratierte Sprachen (Original & geprüft)',
    autoLanguages: 'Automatisch übersetzte Sprachen (nicht kuratiert)',
    autoWarningTitle: 'Hinweis: Nicht-kuratierte automatische Übersetzungen',
    autoWarningText: 'Die folgenden Sprachversionen wurden automatisch übersetzt und sind nicht redaktionell kuratiert. Für verbindliche grammatikalische Inhalte und Zitate nutzen Sie bitte die deutsche Originalfassung (DE) oder die kuratierte englische Version (EN).',
    installSectionTitle: 'Offline-App & Installation',
    title: 'Einstellungen',
    hint: 'Wählen Sie die Sprachen aus, die Sie vollständig für die Offline-Nutzung herunterladen möchten. Ihre Auswahl wird sofort automatisch gespeichert.',
    currentBadge: 'aktuell',
    installing: 'App wird installiert…',
    installBtn: '📱 Web App installieren',
    installHint: 'Für vollständigen Offline-Betrieb auf Desktop oder Smartphone.',
    installedStatus: 'Web App ist installiert',
    installedHint: 'Die App läuft als eigenständige Anwendung.',
    unavailableStatus: 'Installation nicht verfügbar',
    unavailableHint: 'Für PWA-Installation: HTTPS-Verbindung und moderner Browser (Chrome, Edge, Safari 16.4+) erforderlich (oder App ist bereits installiert).',
    preparingApp: 'App wird vorbereitet…',
    contactPrefix: 'Für weitere Sprachen bitte',
    contactSuffix: 'kontaktieren.',
  },
  en: {
    curatedLanguages: 'Curated Languages (Original & Reviewed)',
    autoLanguages: 'Automatically Translated Languages (Non-Curated)',
    autoWarningTitle: 'Notice: Non-Curated Automatic Translations',
    autoWarningText: 'The following language versions were translated automatically and are not editorially curated. For authoritative grammatical content and citations, please refer to the German original (DE) or the curated English version (EN).',
    installSectionTitle: 'Offline App & Installation',
    title: 'Settings',
    hint: 'Select the languages you want to fully download for offline use. Your selection is saved automatically.',
    currentBadge: 'current',
    installing: 'Installing app…',
    installBtn: '📱 Install Web App',
    installHint: 'For full offline use on desktop or mobile.',
    installedStatus: 'Web App is installed',
    installedHint: 'The app is running as a standalone application.',
    unavailableStatus: 'Installation not available',
    unavailableHint: 'For PWA installation: HTTPS connection and a modern browser (Chrome, Edge, Safari 16.4+) required (or app is already installed).',
    preparingApp: 'Preparing app…',
    contactPrefix: 'For further languages, please contact',
    contactSuffix: '.',
  },
  it: {
    curatedLanguages: 'Lingue curate (originale e revisionata)',
    autoLanguages: 'Lingue tradotte automaticamente (non curate)',
    autoWarningTitle: 'Avviso: traduzioni automatiche non curate',
    autoWarningText: 'Le seguenti versioni linguistiche sono state tradotte automaticamente e non sono curate editorialmente. Per contenuti grammaticali e citazioni autorevoli, fare riferimento all’originale tedesco (DE) o alla versione inglese curata (EN).',
    title: 'Impostazioni',
    hint: 'Seleziona le lingue da visualizzare nella navigazione e rendere disponibili offline.',
    currentBadge: 'attuale',
    installing: 'Installazione app…',
    installBtn: '📱 Installa Web App',
    installHint: 'Per un utilizzo offline completo su desktop o smartphone.',
    installedStatus: 'La Web App è installata',
    installedHint: 'L’app viene eseguita come applicazione standalone.',
    unavailableStatus: 'Installazione non disponibile',
    unavailableHint: 'Per installare la PWA: connessione HTTPS e browser moderno (Chrome, Edge, Safari 16.4+) necessari.',
    preparingApp: 'Preparazione app…',
  },
  ru: {
    curatedLanguages: 'Курируемые языки (оригинал и проверенная версия)',
    autoLanguages: 'Языки с автоматическим переводом (без редакторской проверки)',
    autoWarningTitle: 'Примечание: непроверенные автоматические переводы',
    autoWarningText: 'Следующие языковые версии переведены автоматически и не проходят редакторскую проверку. Для точных грамматических сведений и цитат обращайтесь к немецкому оригиналу (DE) или проверенной английской версии (EN).',
    title: 'Настройки',
    hint: 'Выберите языки для отображения в навигации и использования в офлайн-режиме.',
    currentBadge: 'текущий',
    installing: 'Установка приложения…',
    installBtn: '📱 Установить Web App',
    installHint: 'Для полнофункциональной работы без интернета на настольном компьютере или смартфоне.',
    installedStatus: 'Web App установлено',
    installedHint: 'Приложение работает как автономное приложение.',
    unavailableStatus: 'Установка недоступна',
    unavailableHint: 'Для установки PWA: HTTPS-соединение и современный браузер (Chrome, Edge, Safari 16.4+) обязательны.',
    preparingApp: 'Подготовка приложения…',
  },
  uk: {
    curatedLanguages: 'Куровані мови (оригінал і перевірена версія)',
    autoLanguages: 'Автоматично перекладені мови (некуровані)',
    autoWarningTitle: 'Примітка: некуровані автоматичні переклади',
    autoWarningText: 'Наступні мовні версії перекладено автоматично без редакційної перевірки. Для точних граматичних матеріалів і цитат звертайтеся до німецького оригіналу (DE) або курованої англійської версії (EN).',
    title: 'Налаштування',
    hint: 'Виберіть мови, які мають відображатися у навігації та бути доступними офлайн.',
    currentBadge: 'поточна',
    installing: 'Встановлення додатку…',
    installBtn: '📱 Встановити Web App',
    installHint: 'Для повноцінного офлайн-використання на настільному комп’ютері або смартфоні.',
    installedStatus: 'Web App встановлено',
    installedHint: 'Додаток працює як самостійний застосунок.',
    unavailableStatus: 'Встановлення недоступне',
    unavailableHint: 'Для встановлення PWA: HTTPS-з’єднання та сучасний браузер (Chrome, Edge, Safari 16.4+) обов’язкові.',
    preparingApp: 'Підготовка додатку…',
  },
  hi: {
    curatedLanguages: 'संपादित भाषाएँ (मूल एवं समीक्षित)',
    autoLanguages: 'स्वचालित रूप से अनूदित भाषाएँ (असमीक्षित)',
    autoWarningTitle: 'सूचना: असमीक्षित स्वचालित अनुवाद',
    autoWarningText: 'निम्नलिखित भाषा संस्करण स्वचालित रूप से अनूदित हैं और संपादकीय रूप से समीक्षित नहीं हैं। प्रामाणिक व्याकरणिक सामग्री और उद्धरणों के लिए कृपया जर्मन मूल (DE) या समीक्षित अंग्रेज़ी संस्करण (EN) देखें।',
    title: 'सेटिंग्स',
    hint: 'उन भाषाओं का चयन करें जो नेविगेशन में दिखें और ऑफ़लाइन उपलब्ध हों।',
    currentBadge: 'वर्तमान',
    installing: 'ऐप इंस्टॉल हो रहा है…',
    installBtn: '📱 वेब ऐप इंस्टॉल करें',
    installHint: 'डेस्कटॉप या स्मार्टफोन पर पूर्ण ऑफ़लाइन उपयोग के लिए।',
    installedStatus: 'वेब ऐप इंस्टॉल है',
    installedHint: 'ऐप स्टैंडअलोन एप्लिकेशन के रूप में चल रहा है।',
    unavailableStatus: 'इंस्टॉलेशन उपलब्ध नहीं',
    unavailableHint: 'PWA इंस्टॉलेशन के लिए: HTTPS कनेक्शन और आधुनिक ब्राउज़र (Chrome, Edge, Safari 16.4+) आवश्यक।',
    preparingApp: 'ऐप तैयार हो रहा है…',
  },
  fr: {
    curatedLanguages: 'Langues validées (originale et révisée)',
    autoLanguages: 'Langues traduites automatiquement (non révisées)',
    autoWarningTitle: 'Avertissement : traductions automatiques non révisées',
    autoWarningText: 'Les versions linguistiques suivantes ont été traduites automatiquement et ne font pas l’objet d’une révision éditoriale. Pour les contenus grammaticaux et citations de référence, veuillez consulter l’original allemand (DE) ou la version anglaise révisée (EN).',
    title: 'Paramètres',
    hint: 'Sélectionnez les langues à afficher dans la navigation et à rendre disponibles hors ligne.',
    currentBadge: 'actuelle',
    installing: 'Installation de l’app…',
    installBtn: '📱 Installer la Web App',
    installHint: 'Pour une utilisation hors ligne complète sur ordinateur ou smartphone.',
    installedStatus: 'La Web App est installée',
    installedHint: 'L’application s’exécute comme application autonome.',
    unavailableStatus: 'Installation non disponible',
    unavailableHint: 'Pour installer une PWA : connexion HTTPS et navigateur moderne (Chrome, Edge, Safari 16.4+) requis.',
    preparingApp: 'Préparation de l’app…',
  },
  es: {
    curatedLanguages: 'Idiomas curados (original y revisado)',
    autoLanguages: 'Idiomas traducidos automáticamente (no curados)',
    autoWarningTitle: 'Aviso: traducciones automáticas no curadas',
    autoWarningText: 'Las siguientes versiones lingüísticas se tradujeron automáticamente y no cuentan con revisión editorial. Para contenido gramatical y citas fidedignas, consulte el original alemán (DE) o la versión curada en inglés (EN).',
    title: 'Configuración',
    hint: 'Seleccione los idiomas que desea mostrar en la navegación y tener disponibles sin conexión.',
    currentBadge: 'actual',
    installing: 'Instalando la app…',
    installBtn: '📱 Instalar Web App',
    installHint: 'Para uso sin conexión completo en escritorio o móvil.',
    installedStatus: 'La Web App está instalada',
    installedHint: 'La app se ejecuta como una aplicación independiente.',
    unavailableStatus: 'Instalación no disponible',
    unavailableHint: 'Para instalar la PWA: conexión HTTPS y navegador moderno (Chrome, Edge, Safari 16.4+) requeridos.',
    preparingApp: 'Preparando la app…',
  },
  ta: {
    curatedLanguages: 'தொகுக்கப்பட்ட மொழிகள் (மூலம் மற்றும் சரிபார்க்கப்பட்டது)',
    autoLanguages: 'தானியங்கி மொழிபெயர்ப்பு மொழிகள் (சரிபார்க்கப்படாதவை)',
    autoWarningTitle: 'அறிவிப்பு: சரிபார்க்கப்படாத தானியங்கி மொழிபெயர்ப்புகள்',
    autoWarningText: 'பின்வரும் மொழி பதிப்புகள் தானியங்கியாக மொழிபெயர்க்கப்பட்டவை மற்றும் ஆசிரியர் குழுவால் சரிபார்க்கப்படவில்லை. நம்பகமான இலக்கண உள்ளடக்கத்திற்கும் மேற்கோள்களுக்கும் ஜெர்மன் மூலப் பதிப்பு (DE) அல்லது சரிபார்க்கப்பட்ட ஆங்கிலப் பதிப்பைப் (EN) பார்க்கவும்.',
    title: 'அமைப்புகள்',
    hint: 'வழிசெலுத்தலில் தெரியும் மற்றும் ஆஃப்லைனில் கிடைக்கும் மொழிகளைத் தேர்ந்தெடுக்கவும்.',
    currentBadge: 'தற்போதைய',
    installing: 'ஆப் நிறுவப்படுகிறது…',
    installBtn: '📱 வெப் ஆப் நிறுவு',
    installHint: 'டெஸ்க்டாப் அல்லது ஸ்மார்ட்போனில் முழு ஆஃப்லைன் பயன்பாட்டிற்கு.',
    installedStatus: 'வெப் ஆப் நிறுவப்பட்டுள்ளது',
    installedHint: 'ஆப் தனித்த அப்ளிகேஷனாக இயங்குகிறது.',
    unavailableStatus: 'நிறுவல் கிடைக்கவில்லை',
    unavailableHint: 'PWA நிறுவலுக்கு: HTTPS இணைப்பு மற்றும் நவீன உலாவி (Chrome, Edge, Safari 16.4+) தேவை.',
    preparingApp: 'ஆப் தயாராகிறது…',
  },
  rm: {
    curatedLanguages: 'Linguas curadas (original & examinà)',
    autoLanguages: 'Linguas translatadas automaticamain (betg curadas)',
    autoWarningTitle: 'Avis: translaziuns automaticas betg curadas',
    autoWarningText: 'Las suandantas versiuns linguisticas èn vegnidas translatadas automaticamain e n’èn betg curadas redacziunalmain. Per cuntegns gramaticals e citats liants utilisai per plaschair la versiun originala tudestga (DE) u la versiun englaisa curada (EN).',
    title: 'Parameters',
    hint: 'Tscherna las linguas che duain esser visiblas en la navigaziun e disponiblas offline.',
    currentBadge: 'actuala',
    installing: 'Installar l’app…',
    installBtn: '📱 Installar la Web App',
    installHint: 'Per diever offline cumplein sin desktop u smartphone.',
    installedStatus: 'La Web App è installada',
    installedHint: 'L’app funcziuna sco applicaziun autonoma.',
    unavailableStatus: 'Installaziun betg disponibla',
    unavailableHint: 'Per installaziun PWA: connex HTTPS e navigatur modern (Chrome, Edge, Safari 16.4+) necessaris.',
    preparingApp: 'Preparar l’app…',
  },
  id: {
    curatedLanguages: 'Bahasa Terkurasi (Asli & Ditinjau)',
    autoLanguages: 'Bahasa Terjemahan Otomatis (Tidak Terkurasi)',
    autoWarningTitle: 'Peringatan: Terjemahan Otomatis Tidak Terkurasi',
    autoWarningText: 'Versi bahasa berikut diterjemahkan secara otomatis dan tidak dikurasi secara editorial. Untuk materi tata bahasa dan kutipan yang akurat, harap rujuk versi asli Jerman (DE) atau versi Inggris terkurasi (EN).',
    title: 'Pengaturan',
    hint: 'Pilih bahasa yang akan ditampilkan dalam navigasi dan tersedia offline.',
    currentBadge: 'saat ini',
    installing: 'Menginstal aplikasi…',
    installBtn: '📱 Instal Aplikasi Web',
    installHint: 'Untuk penggunaan offline penuh di desktop atau smartphone.',
    installedStatus: 'Aplikasi Web terinstal',
    installedHint: 'Aplikasi berjalan sebagai aplikasi mandiri.',
    unavailableStatus: 'Instalasi tidak tersedia',
    unavailableHint: 'Untuk instalasi PWA: diperlukan HTTPS dan browser modern.',
    preparingApp: 'Menyiapkan aplikasi…',
  },
  he: {
    curatedLanguages: 'שפות ערוכות (מקור וגרסה מבוקרת)',
    autoLanguages: 'שפות בתרגום אוטומטי (לא ערוכות)',
    autoWarningTitle: 'הערה: תרגומים אוטומטיים לא מבוקרים',
    autoWarningText: 'גרסאות השפה הבאות תורגמו באופן אוטומטי ואינן ערוכות מערכתית. לתוכן דקדוקי ולציטוטים מוסמכים, אנא הסתמכו על המקור הגרמני (DE) או על הגרסה האנגלית הערוכה (EN).',
    title: 'הגדרות',
    hint: 'בחר את השפות שיוצגו בניווט ושיהיו זמינות במצב לא מקוון.',
    currentBadge: 'נוכחי',
    installing: 'מתקין אפליקציה...',
    installBtn: '📱 התקן אפליקציית רשת',
    installHint: 'לשימוש מלא במצב לא מקוון במחשב או בסמארטפון.',
    installedStatus: 'אפליקציית רשת מותקנת',
    installedHint: 'האפליקציה פועלת כיישום עצמאי.',
    unavailableStatus: 'התקנה אינה זמינה',
    unavailableHint: 'להתקנת PWA: נדרש חיבור HTTPS ודפדפן מודרני.',
    preparingApp: 'מכין אפליקציה...',
  },
  te: {
    curatedLanguages: 'సమీక్షించబడిన భాషలు (మూలం & పరిశీలించబడినవి)',
    autoLanguages: 'స్వయంచాలకంగా అనువదించబడిన భాషలు (సమీక్షించబడనివి)',
    autoWarningTitle: 'గమనిక: సమీక్షించబడని స్వయంచాలక అనువాదాలు',
    autoWarningText: 'ఈ క్రింది భాషా వెర్షన్‌లు స్వయంచాలకంగా అనువదించబడ్డాయి మరియు సంపాదకీయంగా సమీక్షించబడలేదు. ప్రామాణిక వ్యాకరణ విషయాలు మరియు ఉల్లేఖనాల కోసం దయచేసి జర్మన్ మూల పాఠ్యం (DE) లేదా సమీక్షించబడిన ఆంగ్ల వెర్షన్ (EN) చూడండి.',
    title: 'సెట్టింగ్‌లు',
    hint: 'నావిగేషన్‌లో చూపించడానికి మరియు ఆఫ్‌లైన్‌లో అందుబాటులో ఉంచడానికి భాషలను ఎంచుకోండి.',
    currentBadge: 'ప్రస్తుత',
    installing: 'యాప్ ఇన్‌స్టాల్ అవుతోంది…',
    installBtn: '📱 వెబ్ యాప్‌ను ఇన్‌స్టాల్ చేయండి',
    installHint: 'డెస్క్‌టాప్ లేదా స్మార్ట్‌ఫోన్‌లో పూర్తి ఆఫ్‌లైన్ ఉపయోగం కోసం.',
    installedStatus: 'వెబ్ యాప్ ఇన్‌స్టాల్ చేయబడింది',
    installedHint: 'యాప్ స్వతంత్ర అనువర్తనంగా నడుస్తోంది.',
    unavailableStatus: 'ఇన్‌స్టాలేషన్ అందుబాటులో లేదు',
    unavailableHint: 'PWA ఇన్‌స్టాలేషన్ కోసం: HTTPS కనెక్షన్ మరియు ఆధునిక బ్రౌజర్ (Chrome, Edge, Safari 16.4+) అవసరం.',
    preparingApp: 'యాప్ సిద్ధమవుతోంది…',
  },
  cs: {
    curatedLanguages: 'Kurované jazyky (originál a revidovaná verze)',
    autoLanguages: 'Automaticky přeložené jazyky (nekurované)',
    autoWarningTitle: 'Upozornění: nekurované automatické překlady',
    autoWarningText: 'Následující jazykové verze byly přeloženy automaticky a nejsou redakčně kurovány. Pro závazný gramatický obsah a citace prosím použijte německý originál (DE) nebo kurovanou anglickou verzi (EN).',
    title: 'Nastavení',
    hint: 'Vyberte jazyky, které se mají zobrazovat v navigaci a být dostupné offline.',
    currentBadge: 'aktuální',
    installing: 'Aplikace se instaluje…',
    installBtn: '📱 Instalovat webovou aplikaci',
    installHint: 'Pro plné offline použití na počítači nebo chytrém telefonu.',
    installedStatus: 'Webová aplikace je nainstalována',
    installedHint: 'Aplikace běží jako samostatná aplikace.',
    unavailableStatus: 'Instalace není k dispozici',
    unavailableHint: 'Pro instalaci PWA: Vyžadováno připojení HTTPS a moderní prohlížeč.',
    preparingApp: 'Připravuje se aplikace…',
  },
  el: {
    curatedLanguages: 'Επιμελημένες γλώσσες (πρωτότυπο & ελεγμένο)',
    autoLanguages: 'Αυτόματα μεταφρασμένες γλώσσες (μη επιμελημένες)',
    autoWarningTitle: 'Επισήμανση: μη επιμελημένες αυτόματες μεταφράσεις',
    autoWarningText: 'Οι παρακάτω γλωσσικές εκδόσεις μεταφράστηκαν αυτόματα και δεν έχουν επιμεληθεί εκδοτικά. Για έγκυρο γραμματικό περιεχόμενο και παραπομπές, ανατρέξτε στο γερμανικό πρωτότυπο (DE) ή στην επιμελημένη αγγλική έκδοση (EN).',
    installSectionTitle: 'Εφαρμογή εκτός σύνδεσης & εγκατάσταση',
    title: 'Ρυθμίσεις',
    hint: 'Επιλέξτε τις γλώσσες που θέλετε να κατεβάσετε πλήρως για χρήση εκτός σύνδεσης. Η επιλογή σας αποθηκεύεται αυτόματα.',
    currentBadge: 'τρέχουσα',
    installing: 'Εγκατάσταση εφαρμογής…',
    installBtn: '📱 Εγκατάσταση Web App',
    installHint: 'Για πλήρη χρήση εκτός σύνδεσης σε υπολογιστή ή smartphone.',
    installedStatus: 'Το Web App είναι εγκατεστημένο',
    installedHint: 'Η εφαρμογή εκτελείται ως αυτόνομη εφαρμογή.',
    unavailableStatus: 'Η εγκατάσταση δεν είναι διαθέσιμη',
    unavailableHint: 'Για εγκατάσταση PWA: απαιτείται σύνδεση HTTPS και σύγχρονο πρόγραμμα περιήγησης (Chrome, Edge, Safari 16.4+).',
    preparingApp: 'Προετοιμασία εφαρμογής…',
    contactPrefix: 'Για επιπλέον γλώσσες, επικοινωνήστε με',
    contactSuffix: '.',
  },
  ar: {
    curatedLanguages: 'اللغات المحرَّرة (الأصل والمراجعة)',
    autoLanguages: 'اللغات المترجمة آلياً (غير مراجعة)',
    autoWarningTitle: 'تنبيه: ترجمات آلية غير مراجعة',
    autoWarningText: 'تمت ترجمة النسخ اللغوية التالية آلياً ولم تخضع لمراجعة تحريرية. للاطلاع على المحتوى النحوي والاقتباسات المعتمدة، يرجى الرجوع إلى الأصل الألماني (DE) أو النسخة الإنجليزية المراجعة (EN).',
    installSectionTitle: 'تطبيق دون اتصال والتثبيت',
    title: 'الإعدادات',
    hint: 'اختر اللغات التي تريد تنزيلها بالكامل للاستخدام دون اتصال بالإنترنت. يتم حفظ اختيارك تلقائياً.',
    currentBadge: 'الحالية',
    installing: 'جارٍ تثبيت التطبيق…',
    installBtn: '📱 تثبيت تطبيق الويب',
    installHint: 'للاستخدام الكامل دون اتصال على الحاسوب أو الهاتف الذكي.',
    installedStatus: 'تطبيق الويب مثبت',
    installedHint: 'يعمل التطبيق كتطبيق مستقل.',
    unavailableStatus: 'التثبيت غير متاح',
    unavailableHint: 'لتثبيت PWA: يلزم اتصال HTTPS ومتصفح حديث (Chrome, Edge, Safari 16.4+).',
    preparingApp: 'جارٍ تجهيز التطبيق…',
    contactPrefix: 'لمزيد من اللغات، يرجى التواصل عبر',
    contactSuffix: '.',
  },
  'zh-CN': {
    curatedLanguages: '校订语言（德语原版与校订版）',
    autoLanguages: '自动翻译语言（未校订）',
    autoWarningTitle: '提示：未经人工校订的自动翻译',
    autoWarningText: '以下语言版本由机器自动翻译生成，未经编辑校订。如需权威语法内容与引文，请参阅德语原版（DE）或经过校订的英语版本（EN）。',
    installSectionTitle: '离线应用与安装',
    title: '设置',
    hint: '选择要完整下载以供离线使用的语言。您的选择会自动保存。',
    currentBadge: '当前',
    installing: '正在安装应用…',
    installBtn: '📱 安装 Web 应用',
    installHint: '适用于在桌面或手机上完全离线使用。',
    installedStatus: 'Web 应用已安装',
    installedHint: '应用正在作为独立应用程序运行。',
    unavailableStatus: '无法安装',
    unavailableHint: '安装 PWA 需要 HTTPS 连接和现代浏览器（Chrome、Edge、Safari 16.4+）。',
    preparingApp: '正在准备应用…',
    contactPrefix: '如需其他语言，请联系',
    contactSuffix: '。',
  },
  zh: {
    curatedLanguages: '校訂語言（德語原版與校訂版）',
    autoLanguages: '自動翻譯語言（未校訂）',
    autoWarningTitle: '提示：未經人工校訂的自動翻譯',
    autoWarningText: '以下語言版本由機器自動翻譯產生，未經編輯校訂。如需權威語法內容與引文，請參閱德語原版（DE）或經過校訂的英語版本（EN）。',
    installSectionTitle: '離線應用與安裝',
    title: '設定',
    hint: '選擇要完整下載以供離線使用的語言。您的選擇會自動儲存。',
    currentBadge: '目前',
    installing: '正在安裝應用…',
    installBtn: '📱 安裝 Web 應用',
    installHint: '適用於在桌面或手機上完全離線使用。',
    installedStatus: 'Web 應用已安裝',
    installedHint: '應用正在作為獨立應用程式運行。',
    unavailableStatus: '無法安裝',
    unavailableHint: '安裝 PWA 需要 HTTPS 連線與現代瀏覽器（Chrome、Edge、Safari 16.4+）。',
    preparingApp: '正在準備應用…',
    contactPrefix: '如需其他語言，請聯繫',
    contactSuffix: '。',
  },
}

// Computed helper — returns localized strings for the current locale, using English
// as base fallback for non-German locales so German never leaks into other languages.
const t = computed(() => {
  const loc = currentLocale.value
  if (loc === 'de') return LOCALE_TEXTS.de
  return {
    ...LOCALE_TEXTS.en,
    ...(LOCALE_TEXTS[loc] || {}),
  }
})

// Estimated size per language (~23 MB based on Phase 19 findings)
// Used ONLY for automatic quota monitoring — never shown to user.
const ESTIMATED_MB_PER_LOCALE = 23

// Per-locale prefetch status: { [locale]: 'idle' | 'downloading' | 'done' | 'error' }
const localeStatus = ref({})

/**
 * Trigger service-worker prefetch for a single locale by:
 * 1. Fetching /manifest-{locale}.json (URL list generated by build script)
 * 2. Sending PREFETCH_LOCALE message to SW with the URL list
 * 3. Waiting for PREFETCH_COMPLETE reply
 *
 * Returns { cached, failed, total } on success, null on error.
 */
async function prefetchLocale(locale) {
  try {
    const manifestUrl = withBase(`/manifest-${locale}.json`)
    const resp = await fetch(manifestUrl, { credentials: 'same-origin' })
    if (!resp.ok) {
      console.warn(`[Settings] manifest-${locale}.json not found: ${resp.status}`)
      return null
    }
    const manifest = await resp.json()
    const urls = manifest.urls || []
    
    if (!navigator.serviceWorker?.controller) {
      console.warn('[Settings] No active service worker controller')
      return null
    }
    
    return new Promise((resolve) => {
      const handler = (event) => {
        const data = event.data
        if (!data) return
        if (data.type === 'PREFETCH_COMPLETE' && data.locale === locale) {
          navigator.serviceWorker.removeEventListener('message', handler)
          resolve({ cached: data.cached, failed: data.failed, total: data.total })
        } else if (data.type === 'PREFETCH_ERROR' && data.locale === locale) {
          navigator.serviceWorker.removeEventListener('message', handler)
          resolve(null)
        }
      }
      navigator.serviceWorker.addEventListener('message', handler)
      
      navigator.serviceWorker.controller.postMessage({
        type: 'PREFETCH_LOCALE',
        locale,
        urls
      })
      
      setTimeout(() => {
        navigator.serviceWorker.removeEventListener('message', handler)
        resolve(null)
      }, 120000)
    })
  } catch (err) {
    console.error(`[Settings] prefetchLocale(${locale}) failed:`, err)
    return null
  }
}

// Localized messages for save() flow — keyed by currentLocale
const SAVE_MSG = {
  de: {
    saving: '⏳ Speichere Einstellungen...',
    offlineUnavailable: ' — Offline-Caching nicht verfügbar (kein Service Worker).',
    downloading: (done, total) => `⏳ Neue Sprachen werden heruntergeladen (${done}/${total})...`,
    cached: (name, cached, total, done, tot) => `✓ ${name}: ${cached}/${total} Seiten gecacht (${done}/${tot})`,
    failed: (name, done, tot) => `⚠ ${name}: Download fehlgeschlagen (${done}/${tot})`,
    summaryAdded: (n) => `+${n} Sprache(n) hinzugefügt`,
    summaryRemoved: (n) => `-${n} Sprache(n) entfernt`,
    summaryUnchanged: 'keine Änderungen',
    summarySaved: (parts) => `✓ ${parts}`,
    summaryNoCache: (parts) => `ℹ ${parts} — offline-Caching benötigt production deployment`,
    error: (msg) => `⚠ Fehler beim Speichern: ${msg}`,
    timeout: '⚠ Speichern abgebrochen (Timeout). Bitte Seite neu laden.',
  },
  en: {
    saving: '⏳ Saving settings...',
    offlineUnavailable: ' — Offline caching unavailable (no Service Worker).',
    downloading: (done, total) => `⏳ Downloading new languages (${done}/${total})...`,
    cached: (name, cached, total, done, tot) => `✓ ${name}: ${cached}/${total} pages cached (${done}/${tot})`,
    failed: (name, done, tot) => `⚠ ${name}: Download failed (${done}/${tot})`,
    summaryAdded: (n) => `+${n} language(s) added`,
    summaryRemoved: (n) => `-${n} language(s) removed`,
    summaryUnchanged: 'no changes',
    summarySaved: (parts) => `✓ ${parts}`,
    summaryNoCache: (parts) => `ℹ ${parts} — offline caching requires production deployment`,
    error: (msg) => `⚠ Save error: ${msg}`,
    timeout: '⚠ Save aborted (timeout). Please reload the page.',
  },
  // For the remaining locales we keep English as fallback —
  // the save feedback is transient and settings UI labels are localized.
}

function msg(key, ...args) {
  const fallback = currentLocale.value === 'de' ? SAVE_MSG.de : SAVE_MSG.en
  const loc = SAVE_MSG[currentLocale.value] || fallback
  const fn = loc[key] ?? fallback[key]
  return typeof fn === 'function' ? fn(...args) : fn
}

async function save() {
  
  // Defensive: ensure UI always unlocks, even if something throws unexpectedly
  const hardUnlockTimeout = setTimeout(() => {
    console.warn('[Settings] save() unlock timeout — forcing UI unlock')
    saving.value = false
    if (progressMessage.value?.startsWith('⏳')) {
      progressMessage.value = msg('timeout')
    }
  }, 10000)
  
  try {
    saving.value = true
    
    const oldLocales = getActiveLocales()
    const newLocales = selected.value
    const addedLocales = newLocales.filter(l => !oldLocales.includes(l))
    const removedLocales = oldLocales.filter(l => !newLocales.includes(l))
    
    progressMessage.value = msg('saving')
    
    try {
      setActiveLocales(newLocales)
    } catch (err) {
      console.error('[Settings] setActiveLocales threw:', err)
    }
    
    const hasSW = !!navigator.serviceWorker?.controller
    
    if (addedLocales.length > 0) {
      if (!hasSW) {
        progressMessage.value = `ℹ ${msg('summarySaved', currentLocale.value === 'de' ? 'gespeichert' : 'saved')}${msg('offlineUnavailable')}`
        for (const locale of addedLocales) {
          localeStatus.value = { ...localeStatus.value, [locale]: 'skipped' }
        }
      } else {
        progressMessage.value = msg('downloading', 0, addedLocales.length)
        
        for (let i = 0; i < addedLocales.length; i++) {
          const locale = addedLocales[i]
          localeStatus.value = { ...localeStatus.value, [locale]: 'downloading' }
          
          const result = await prefetchLocale(locale)
          
          localeStatus.value = { ...localeStatus.value, [locale]: result ? 'done' : 'error' }
          
          const doneCount = i + 1
          progressMessage.value = result
            ? msg('cached', LOCALE_NAMES[locale], result.cached, result.total, doneCount, addedLocales.length)
            : msg('failed', LOCALE_NAMES[locale], doneCount, addedLocales.length)
        }
      }
    }
    
    if (removedLocales.length > 0) {
      console.log(`[Settings] Removed locales (SW auto-evicts):`, removedLocales)
    }
    
    const summaryParts = []
    if (addedLocales.length > 0) summaryParts.push(msg('summaryAdded', addedLocales.length))
    if (removedLocales.length > 0) summaryParts.push(msg('summaryRemoved', removedLocales.length))
    if (summaryParts.length === 0) summaryParts.push(msg('summaryUnchanged'))
    
    if (!hasSW) {
      progressMessage.value = msg('summaryNoCache', summaryParts.join(', '))
    } else {
      progressMessage.value = msg('summarySaved', summaryParts.join(', '))
    }
  } catch (err) {
    console.error('[Settings] save() failed:', err)
    progressMessage.value = msg('error', err.message || err)
  } finally {
    clearTimeout(hardUnlockTimeout)
    saving.value = false
    
    setTimeout(() => {
      localeStatus.value = {}
      progressMessage.value = ''
    }, 5000)
  }
}

onMounted(() => {
  selected.value = getActiveLocales()
  
  const base = (import.meta.env.BASE_URL || '/').replace(/\/$/, '')
  const rawPath = window.location.pathname
  const path = (base && rawPath.startsWith(base)) ? rawPath.slice(base.length) : rawPath
  const firstSeg = path.split('/').filter(Boolean)[0] || ''
  currentLocale.value = ALL_LOCALES.includes(firstSeg) ? firstSeg : 'de'
  if (!selected.value.includes(currentLocale.value)) {
    selected.value = [currentLocale.value, ...selected.value]
  }

  unsubscribeInstall = subscribeInstall((state) => {
    installAvailable.value = state.available
    alreadyInstalled.value = state.installed
  })
})

onUnmounted(() => {
  if (unsubscribeInstall) unsubscribeInstall()
})

async function installApp() {
  const prompt = getDeferredPrompt()
  if (!prompt) return
  
  installing.value = true
  showInstallOverlay.value = true
  installProgressPct.value = 0
  installProgressDetail.value = t.value.preparingApp
  installOverlayLocale.value = ''
  
  const swHandler = (event) => {
    const d = event.data
    if (!d) return
    if (d.type === 'PREFETCH_BATCH_PROGRESS') {
      const ratio = d.cumulativeTotal > 0 ? d.cumulativeCached / d.cumulativeTotal : 0
      installProgressPct.value = Math.round(ratio * 100)
      installProgressDetail.value = `${d.cumulativeCached} / ${d.cumulativeTotal}`
      installOverlayLocale.value = d.locale ? d.locale.toUpperCase() : ''
    } else if (d.type === 'PREFETCH_BATCH_COMPLETE') {
      installProgressPct.value = 100
      installProgressDetail.value = `${d.totalCached} / ${d.total}`
      installOverlayLocale.value = '✓'
      navigator.serviceWorker?.removeEventListener('message', swHandler)
    } else if (d.type === 'PREFETCH_BATCH_ERROR') {
      installProgressDetail.value = `⚠ ${d.error}`
      navigator.serviceWorker?.removeEventListener('message', swHandler)
    }
  }
  
  if (navigator.serviceWorker?.controller) {
    navigator.serviceWorker.addEventListener('message', swHandler)
  }
  
  const activeLocales = getActiveLocales()
  const localePayload = []
  for (const locale of activeLocales) {
    try {
      const manifestUrl = withBase(`/manifest-${locale}.json`)
      const resp = await fetch(manifestUrl, { credentials: 'same-origin' })
      if (resp.ok) {
        const manifest = await resp.json()
        if (Array.isArray(manifest.urls) && manifest.urls.length > 0) {
          localePayload.push({ locale, urls: manifest.urls })
        }
      }
    } catch (err) {
      console.warn(`[Install] manifest-${locale}.json fetch failed:`, err.message)
    }
  }
  
  if (navigator.serviceWorker?.controller && localePayload.length > 0) {
    navigator.serviceWorker.controller.postMessage({
      type: 'PREFETCH_BATCH',
      locales: localePayload,
      parallel: 6
    })
  }
  
  try {
    prompt.prompt()
    await prompt.userChoice
  } catch (err) {
    console.warn('[Install] prompt failed:', err)
  }
  clearDeferredPrompt()
  
  setTimeout(() => {
    showInstallOverlay.value = false
    installing.value = false
    if (navigator.serviceWorker) {
      navigator.serviceWorker.removeEventListener('message', swHandler)
    }
  }, 2000)
}
</script>

<style scoped>
.language-settings {
  max-width: 640px;
  margin: 2rem auto;
  padding: 2rem;
  background: var(--vp-c-bg-soft);
  border-radius: 8px;
  font-family: var(--vp-font-family-base);
}

.settings-header h2 {
  margin-top: 0;
  color: var(--vp-c-text-1);
  font-weight: 600;
}

.settings-hint {
  color: var(--vp-c-text-2);
  line-height: 1.6;
  margin-bottom: 1.5rem;
}

.locale-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
  gap: 0.5rem;
  margin: 1.5rem 0;
}

.locale-item {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem 0.75rem;
  cursor: pointer;
  border-radius: 4px;
  transition: background 200ms;
  user-select: none;
}

.locale-item.is-selected {
  background: var(--vp-c-bg);
}

.locale-item:hover:not(.is-disabled) {
  background: var(--vp-c-bg);
}

.locale-item.is-disabled {
  cursor: not-allowed;
  opacity: 0.7;
}

.locale-item input[type="checkbox"] {
  width: 18px;
  height: 18px;
  cursor: pointer;
  accent-color: var(--vp-c-brand);
}

.locale-item.is-disabled input[type="checkbox"] {
  cursor: not-allowed;
}

.locale-name {
  font-weight: 500;
  color: var(--vp-c-text-1);
  flex: 1;
}

.locale-code {
  color: var(--vp-c-text-2);
  font-size: 0.875em;
  font-family: var(--vp-font-family-mono);
}

.locale-current {
  margin-left: auto;
  font-size: 0.75em;
  padding: 2px 6px;
  background: var(--vp-c-brand);
  color: white;
  border-radius: 2px;
  font-weight: 600;
  text-transform: uppercase;
}

.settings-actions {
  margin: 1.5rem 0;
  display: flex;
  align-items: center;
  gap: 1rem;
}

.save-btn {
  background: var(--vp-c-brand);
  color: white;
  border: none;
  padding: 10px 24px;
  border-radius: 4px;
  cursor: pointer;
  font-family: 'Inter', sans-serif;
  font-weight: 500;
  font-size: 0.9375rem;
  transition: opacity 200ms, transform 200ms;
}

.save-btn:hover:not(:disabled) {
  opacity: 0.9;
  transform: translateY(-1px);
}

.save-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.validation-error {
  color: var(--vp-c-danger-1);
  font-size: 0.875rem;
}

.progress-message {
  margin-top: 1rem;
  padding: 0.75rem 1rem;
  background: var(--vp-c-bg);
  border-radius: 4px;
  font-size: 0.9375rem;
  border-left: 3px solid var(--vp-c-brand);
}

.locale-status-list {
  margin-top: 1rem;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.locale-status {
  font-size: 0.9375rem;
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.locale-status.status-downloading {
  color: var(--vp-c-warning-1, #b48300);
}

.locale-status.status-done {
  color: var(--vp-c-success-1, #0f8a3a);
}

.locale-status.status-skipped {
  color: var(--vp-c-text-2, #6b7280);
}

.locale-status.status-error {
  color: var(--vp-c-danger-1, #b40000);
}

.settings-contact-notice {
  margin-top: 1.5rem;
  padding: 0.875rem 1.125rem;
  background: var(--vp-c-bg-soft, #f1eee7);
  border: 1px solid var(--vp-c-divider, #d8d2c6);
  border-radius: 6px;
  display: flex;
  align-items: center;
  gap: 0.75rem;
  font-size: 0.9375rem;
  color: var(--vp-c-text-2, #1e2d37);
  line-height: 1.5;
}

.dark .settings-contact-notice {
  background: var(--vp-c-bg-soft, #0f1e35);
  border-color: var(--vp-c-divider, #334155);
  color: var(--vp-c-text-2, #c4bba5);
}

.contact-notice-icon {
  font-size: 1.15rem;
  flex-shrink: 0;
}

.contact-email-link {
  color: var(--vp-c-brand, #b45309);
  font-weight: 500;
  text-decoration: underline;
  text-underline-offset: 3px;
}

/* Install section styling */
.install-section {
  margin-top: 2rem;
}

.install-card {
  padding: 1.25rem 1.5rem;
  background: var(--vp-c-bg-soft, #f6f6f7);
  border: 1px solid var(--vp-c-divider, #e2e8f0);
  border-radius: 8px;
  display: flex;
  flex-direction: column;
  gap: 1rem;
  transition: border-color 200ms, background 200ms;
}

.dark .install-card {
  background: var(--vp-c-bg-soft, #1e1e20);
  border-color: var(--vp-c-divider, #2e2e32);
}

.install-card-header {
  display: flex;
  align-items: flex-start;
  gap: 0.875rem;
}

.install-card-icon {
  font-size: 1.35rem;
  line-height: 1.2;
}

.install-card-title {
  font-weight: 600;
  font-size: 1rem;
  color: var(--vp-c-text-1);
}

.install-card-hint {
  margin: 0.25rem 0 0 0;
  color: var(--vp-c-text-2);
  font-size: 0.8438rem;
  line-height: 1.5;
}

.install-status {
  margin: 0;
  font-size: 0.9375rem;
  font-weight: 600;
}

.install-status.installed {
  color: #10b981;
}

.dark .install-status.installed {
  color: #34d399;
}

.install-status.unavailable {
  color: var(--vp-c-text-2, #6b7280);
}

.install-btn {
  align-self: flex-start;
  margin-top: 0.25rem;
  padding: 0.5rem 1.25rem;
  font-size: 0.9063rem;
  font-weight: 500;
  color: #fff;
  background: var(--vp-c-brand, #03192e);
  border: none;
  border-radius: 6px;
  cursor: pointer;
  transition: opacity 200ms, transform 200ms;
}

.install-btn:hover:not(:disabled) {
  opacity: 0.9;
  transform: translateY(-1px);
}

.install-btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.dark .install-btn {
  background: #1e3a5c;
}

.dark .install-btn:hover:not(:disabled) {
  background: #2a4a6c;
}

.locale-group-title {
  font-size: 1.1rem;
  font-weight: 600;
  margin-top: 1.5rem;
  margin-bottom: 0.5rem;
  color: var(--vp-c-text-1);
}

.curated-languages-group .locale-group-title {
  margin-top: 0.75rem;
}

.auto-languages-group {
  border-top: 1px solid var(--vp-c-divider, #d8d2c6);
  margin-top: 1.75rem;
  padding-top: 1.25rem;
}

.auto-languages-group .locale-group-title {
  margin-top: 0;
}

.auto-translate-warning {
  display: flex;
  align-items: flex-start;
  gap: 0.875rem;
  padding: 0.875rem 1rem;
  margin: 0.75rem 0 1rem;
  border-radius: 6px;
  background: rgba(180, 83, 9, 0.08);
  border: 1px solid rgba(180, 83, 9, 0.35);
  border-left: 4px solid #c81e1e;
}

.dark .auto-translate-warning {
  background: rgba(234, 179, 8, 0.1);
  border-color: rgba(234, 179, 8, 0.35);
  border-left-color: #ef4444;
}

.traffic-sign-icon {
  flex-shrink: 0;
  margin-top: 2px;
}

.auto-warning-body {
  flex: 1;
  min-width: 0;
}

.auto-warning-title {
  font-weight: 600;
  font-size: 0.9375rem;
  color: var(--vp-c-text-1);
  margin-bottom: 0.25rem;
}

.auto-warning-text {
  margin: 0;
  font-size: 0.875rem;
  line-height: 1.5;
  color: var(--vp-c-text-2);
}

.quality-warning {
  color: #eab308;
  font-size: 0.9em;
  margin-right: 4px;
  cursor: help;
}
</style>
