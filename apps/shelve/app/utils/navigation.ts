import type { Navigation } from '@types'

type Where = 'team' | 'user' | 'admin';


export function getNavigation(where: Where, teamSlug?: string): Navigation[] {
  switch (where) {
    case 'team':
      return [
        {
          name: 'Projects',
          to: `/${teamSlug}`,
          icon: 'lucide:layout-grid',
          title: 'Projects',
        },
        {
          name: 'Team',
          to: `/${teamSlug}/team`,
          icon: 'lucide:users',
          title: 'Team',
        },
        {
          name: 'Environments',
          to: `/${teamSlug}/environments`,
          icon: 'lucide:layers',
          title: 'Environments',
        },
      ]
    case 'user':
      return [
        {
          name: 'Profile',
          to: '/user/profile',
          icon: 'lucide:user',
          title: 'Profile',
        },
        {
          name: 'My secrets',
          to: '/user/secrets',
          icon: 'lucide:lock-keyhole',
          title: 'My secrets',
        },
        {
          name: 'API keys',
          to: '/user/api-keys',
          icon: 'lucide:key-round',
          title: 'API keys',
        },
        {
          name: 'Integrations',
          to: '/user/integrations',
          icon: 'lucide:blocks',
          title: 'Integrations',
        },
        {
          name: 'Settings',
          to: '/user/settings',
          icon: 'lucide:settings',
          title: 'Settings',
        },
      ]
    case 'admin':
      return [
        {
          name: 'Dashboard',
          to: '/admin',
          icon: 'lucide:shield-check',
          title: 'Dashboard',
        },
        {
          name: 'Emails',
          to: '/admin/emails',
          icon: 'lucide:mail',
          title: 'Emails',
        },
      ]
    default:
      return []
  }
}
