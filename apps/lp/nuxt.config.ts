export default defineNuxtConfig({
  icon: {
    customCollections: [{ prefix: 'custom', dir: './app/assets/icons' }],
  },

  routeRules: {
    '/': { prerender: true },
    '/schema.json': { prerender: true },
    '/docs': { redirect: { statusCode: 301, to: '/docs/getting-started' } },
    '/docs/core-features': { redirect: { statusCode: 301, to: '/docs/core-features/environments' } },
    '/docs/integrations': { redirect: { statusCode: 301, to: '/docs/integrations/github' } },
    '/docs/self-hosting': { redirect: { statusCode: 301, to: '/docs/self-hosting/vercel' } },
    '/docs/core-features/tokens': { redirect: { statusCode: 301, to: '/docs/core-features/api-keys' } },
  },

  modules: [
    '@nuxt/ui',
    '@nuxtjs/seo',
    '@nuxt/content',
    '@nuxt/scripts',
    'nuxt-llms',
  ],

  content: {
    preview: {
      api: 'https://api.nuxt.studio',
    }
  },

  runtimeConfig: {
    public: {
      payloadId: process.env.NUXT_PUBLIC_PAYLOAD_ID,
    }
  },

  llms: {
    domain: 'https://shelve.cloud',
    title: 'Shelve',
    description: 'Shelve is an all-in-one development workspace that revolutionizes how developers manage environments and collaborate on projects',
    full: {
      title: 'The full Shelve Landing-Page documentation, blog content for llms',
      description: 'The complete Shelve documentation and blog posts written in Markdown (MDC syntax).'
    },
    sections: [
      {
        title: 'Documentation',
        description: 'Technical documentation and guides',
        contentCollection: 'docs',
        contentFilters: [{ field: 'extension', operator: '=', value: 'md' }]
      },
      {
        title: 'Agent Skills',
        description: 'Installable AI agent skills (Agent Skills Discovery RFC)',
        links: [
          {
            title: 'Skills catalog',
            description: 'JSON index of all published skills',
            href: '/.well-known/skills/index.json',
          },
          {
            title: 'Install all skills',
            description: 'Run: npx skills add https://shelve.cloud',
            href: 'https://shelve.cloud/.well-known/skills/index.json',
          },
          {
            title: 'Shelve agent skill',
            description: 'CLI, platform, sync policies, tokens, and agent workflows',
            href: '/.well-known/skills/shelve/SKILL.md',
          },
          {
            title: 'CLI agents & automation',
            description: 'Global flags, JSON output, CI patterns',
            href: '/docs/cli/agents-automation',
          },
          {
            title: 'CLI troubleshooting',
            description: 'Error codes, exit codes, common fixes',
            href: '/docs/cli/troubleshooting',
          },
        ],
      },
      {
        title: 'Blog',
        description: 'Latest posts and insights',
        contentCollection: 'blog',
        contentFilters: [{ field: 'extension', operator: '=', value: 'md' }]
      }
    ],
  },

  mdc: {
    highlight: {
      theme: {
        dark: 'github-dark',
        default: 'github-dark',
        light: 'github-light',
      }
    },
  },

  nitro: {
    prerender: {
      crawlLinks: true,
      autoSubfolderIndex: false
    }
  },

  experimental: {
    viewTransition: true,
  },

  $development: {
    site: {
      url: 'http://localhost:3000'
    }
  },

  mcp: {
    name: 'Shelve documentation',
  },

  site: {
    url: 'https://shelve.cloud',
    defaultLocale: 'en',
    indexable: true,
  },

  // Docus and nuxt-llms already serve llms.txt and the Markdown pages.
  aiReady: false,
  skewProtection: false,

  css: ['~/assets/css/index.css'],

  extends: ['docus', '../base'],
})
