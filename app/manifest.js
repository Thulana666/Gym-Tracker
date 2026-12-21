export default function manifest() {
  return {
    id: '/',
    name: '666 Fitness',
    short_name: '666 Fitness',
    description: 'Bodybuilding performance system: workout logging, progressive overload, physique and nutrition tracking.',
    start_url: '/dashboard',
    scope: '/',
    display: 'standalone',
    orientation: 'any',
    background_color: '#080808',
    theme_color: '#080808',
    categories: ['health', 'fitness', 'sports'],
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    shortcuts: [
      { name: 'Start workout', short_name: 'Workout', url: '/workout', icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }] },
      { name: 'Log food', short_name: 'Nutrition', url: '/nutrition', icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }] },
      { name: 'Recovery check-in', short_name: 'Recovery', url: '/recovery', icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }] },
    ],
  };
}
