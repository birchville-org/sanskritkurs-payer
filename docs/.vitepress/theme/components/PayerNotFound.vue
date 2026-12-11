<script setup>
import { computed } from 'vue'
import { useRoute, withBase } from 'vitepress'
import { ARCHIVED_LOCALES, LOCALE_NAMES } from '../../languages.mjs'

const route = useRoute()

const pathInfo = computed(() => {
  const base = (import.meta.env.BASE_URL || '/').replace(/\/$/, '')
  const rawPath = route.path || (typeof window !== 'undefined' ? window.location.pathname : '/')
  const cleanPath = base && rawPath.startsWith(base) ? (rawPath.slice(base.length) || '/') : rawPath
  const parts = cleanPath.split('/').filter(Boolean)
  const firstSeg = parts[0] || ''
  const restPath = parts.slice(1).join('/')
  return { cleanPath, firstSeg, restPath }
})

const archivedLocale = computed(() => {
  const seg = pathInfo.value.firstSeg
  return ARCHIVED_LOCALES.includes(seg) ? seg : null
})

const archivedLanguageName = computed(() => {
  const loc = archivedLocale.value
  return loc ? (LOCALE_NAMES[loc] || loc) : ''
})

const deEquivalentHref = computed(() => {
  const rest = pathInfo.value.restPath
  return withBase(rest ? `/${rest}` : '/')
})

const enEquivalentHref = computed(() => {
  const rest = pathInfo.value.restPath
  return withBase(rest ? `/en/${rest}` : '/en/')
})

const goHome = (e) => {
  e.preventDefault()
  window.location.href = withBase('/')
}

const texts = computed(() => {
  if (pathInfo.value.firstSeg === 'en') {
    return {
      title: 'PAGE NOT FOUND',
      quote: "But if you don't change your direction, and if you keep looking, you may end up where you are heading.",
      linkText: 'Take me home'
    }
  }
  return {
    title: 'SEITE NICHT GEFUNDEN',
    quote: 'Wenn Sie Ihre Richtung nicht ändern und weiter suchen, landen Sie möglicherweise dort, wo Sie hinwollen.',
    linkText: 'Zur Startseite'
  }
})
</script>

<template>
  <div class="NotFound">
    <template v-if="archivedLocale">
      <div class="archived-notice-card" role="note">
        <svg
          class="traffic-sign-icon"
          viewBox="0 0 36 32"
          width="42"
          height="38"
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

        <h1 class="archived-title">
          {{ archivedLanguageName }} ({{ archivedLocale }})
        </h1>

        <p class="archived-text">
          Diese Sprachfassung liegt als automatische Übersetzung im Archiv vor, wird jedoch nicht öffentlich publiziert,
          da sie noch nicht von Fachleuten mit entsprechender Muttersprache betreut wird.
        </p>
        <p class="archived-text archived-text-en">
          This language edition is stored as an automatic translation in the archive and is not published publicly
          because it is not yet curated by native-speaker Sanskrit specialists.
        </p>

        <div class="archived-actions">
          <a class="link primary-link" :href="deEquivalentHref">
            Deutsch (Original)
          </a>
          <a class="link" :href="enEquivalentHref">
            English (Curated)
          </a>
        </div>

        <p class="archived-contact" lang="en">
          Interested in curating this language edition as a native-speaker Sanskrit specialist? Please contact
          <a href="mailto:webmaster@birchville.cc" class="contact-link">webmaster@birchville.cc</a>.
        </p>
      </div>
    </template>

    <template v-else>
      <p class="code">404</p>
      <h1 class="title">{{ texts.title }}</h1>
      <div class="divider" />
      <blockquote class="quote">
        {{ texts.quote }}
      </blockquote>

      <div class="action">
        <a class="link" :href="withBase('/')" @click="goHome">
          {{ texts.linkText }}
        </a>
      </div>
    </template>
  </div>
</template>

<style scoped>
.NotFound {
  padding: 64px 24px 96px;
  text-align: center;
  font-family: var(--vp-font-family);
}
@media (min-width: 768px) {
  .NotFound {
    padding: 96px 32px 128px;
  }
}
.code {
  line-height: 64px;
  font-size: 64px;
  font-weight: 600;
  color: var(--vp-c-brand-1);
}
.title {
  padding-top: 12px;
  letter-spacing: 2px;
  line-height: 20px;
  font-size: 20px;
  font-weight: 700;
  color: var(--vp-c-text-1);
}
.divider {
  margin: 24px auto 18px;
  width: 64px;
  height: 1px;
  background-color: var(--vp-c-divider);
}
.quote {
  margin: 0 auto;
  max-width: 256px;
  font-size: 14px;
  font-weight: 500;
  color: var(--vp-c-text-2);
  border-left: none;
  padding: 0;
  font-style: italic;
}
.action {
  padding-top: 20px;
}
.link {
  display: inline-block;
  border: 1px solid var(--vp-c-brand-1);
  border-radius: 16px;
  padding: 5px 18px;
  font-size: 14px;
  font-weight: 500;
  color: var(--vp-c-brand-1);
  transition: border-color 0.25s, color 0.25s, background-color 0.25s;
  text-decoration: none;
}
.link:hover {
  border-color: var(--vp-c-brand-2);
  color: var(--vp-c-brand-2);
}
.primary-link {
  background-color: var(--vp-c-brand-1);
  color: var(--vp-c-white, #fff);
}
.primary-link:hover {
  background-color: var(--vp-c-brand-2);
  color: var(--vp-c-white, #fff);
}

.archived-notice-card {
  max-width: 560px;
  margin: 0 auto;
  padding: 32px 24px;
  border-radius: 8px;
  background: var(--vp-c-bg-soft);
  border: 1px solid var(--vp-c-divider);
  border-top: 4px solid #c81e1e;
}
.traffic-sign-icon {
  margin: 0 auto 12px;
  display: block;
}
.archived-title {
  margin: 0 0 14px;
  font-size: 1.35rem;
  font-weight: 700;
  color: var(--vp-c-text-1);
}
.archived-text {
  margin: 0 0 10px;
  font-size: 0.95rem;
  line-height: 1.6;
  color: var(--vp-c-text-1);
}
.archived-text-en {
  color: var(--vp-c-text-2);
}
.archived-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 12px;
  margin-top: 20px;
}
.archived-contact {
  margin: 20px 0 0;
  font-size: 0.875rem;
  color: var(--vp-c-text-2);
}
.contact-link {
  color: var(--vp-c-brand-1);
  text-decoration: underline;
  text-underline-offset: 3px;
}
</style>
