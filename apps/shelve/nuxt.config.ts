import vue from '@vitejs/plugin-vue'
import { createResolver } from 'nuxt/kit'

const { resolve } = createResolver(import.meta.url)

export default defineNuxtConfig({
  extends: '../base',

  compatibilityDate: '2025-01-24',

  hub: {
    db: 'postgresql',
  },

  ssr: false,

  experimental: {
    // The browser neither paints nor takes clicks until the next page has its data.
    viewTransition: false,
    // `useListFetch` shows a tab's last rows while they refresh, instead of an empty table.
    purgeCachedData: false,
  },

  routeRules: {
    // No page of the app may be shown inside another site's frame, and browsers must not guess a response's type.
    '/**': { headers: { 'Content-Security-Policy': 'frame-ancestors \'none\'', 'X-Frame-Options': 'DENY', 'X-Content-Type-Options': 'nosniff' } },
    // The CLI, docs and old bookmarks link to the page's previous path.
    '/user/tokens': { redirect: { to: '/user/api-keys', statusCode: 301 } },
  },

  nitro: {
    experimental: {
      openAPI: true
    },
    rollupConfig: {
      // @ts-expect-error - this is not typed
      plugins: [vue()]
    },
    imports: {
      dirs: ['./server/services']
    }
  },

  css: ['~/assets/css/index.css'],

  fonts: {
    // The variable files. By default only 400 to 700 are served, as fixed weights.
    families: [
      { name: 'Geist', weights: ['100 900'] },
      { name: 'Geist Mono', weights: ['100 900'] },
    ],
  },

  icon: {
    customCollections: [{ prefix: 'custom', dir: './app/assets/icons' }],
  },

  runtimeConfig: {
    public: {
      // Origin used in links sent outside the app (emails, CLI login). Required outside Vercel.
      appUrl: '',
    },
    private: {
      // Audit log entries older than this many days are deleted; 0 keeps every entry.
      auditRetentionDays: 30,
      resendApiKey: '',
      resendWebhookSecret: '',
      encryptionKey: '',
      adminEmails: '',
      senderEmail: '',
      // Receives the username and email of each new user; empty sends nothing.
      signupNotificationEmail: '',
      allowedOrigins: '',
      // Proxies in front of Shelve that append to X-Forwarded-For; 0 uses the connection's address. Vercel counts as 1.
      trustProxy: 0,
      github: {
        privateKey: '',
      }
    },
    oauth: {
      google: {
        clientId: '',
        clientSecret: '',
      },
      github: {
        clientId: '',
        clientSecret: '',
      },
    }
  },

  $development: {
    runtimeConfig: {
      public: {
        github: {
          appName: 'shelve-local',
        },
      },
    },
  },

  $production: {
    hub: {
      // One store for every instance (Vercel Runtime Cache on Vercel), so `clearCache` reaches all of them.
      // The tag lets `useStorage('cache').clear()` expire every entry, as that driver can't list keys.
      cache: {
        tags: ['shelve-app'],
      },
    },
    runtimeConfig: {
      public: {
        github: {
          appName: 'shelve-cloud',
        },
      },
    },
  },

  image: {
    format: ['webp', 'jpeg', 'jpg', 'png', 'svg']
  },

  modules: ['@nuxt/ui', '@nuxthub/core', 'botid/nuxt'],

  $test: {
    modules: ['@nuxthub/core'],
    hub: {
      db: {
        dialect: 'postgresql',
        driver: 'pglite',
      },
    },
    // Test-only server code: a route that signs in a seeded user, a plugin that applies migrations at
    // boot and one that stands in for the agent platforms' signing keys. Other builds never include them.
    serverHandlers: [{ route: '/api/_test/seed', method: 'post', handler: resolve('./test/e2e/server/seed.post.ts') }],
    nitro: {
      plugins: [resolve('./test/e2e/server/test-migrations.ts'), resolve('./test/e2e/server/agent-keys.ts')],
    },
  },
})
