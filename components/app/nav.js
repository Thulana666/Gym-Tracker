import {
  LayoutDashboard,
  Dumbbell,
  CalendarRange,
  Library,
  TrendingUp,
  Ruler,
  UtensilsCrossed,
  HeartPulse,
  BedDouble,
  Trophy,
  Settings,
  CalendarDays,
  MessagesSquare,
} from 'lucide-react';

export const NAV = [
  { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/workout', label: 'Workout', icon: Dumbbell },
  { href: '/program', label: 'My Program', icon: CalendarRange },
  { href: '/exercises', label: 'Exercise Library', icon: Library },
  { href: '/history', label: 'Calendar', icon: CalendarDays },
  { href: '/progress', label: 'Progress', icon: TrendingUp },
  { href: '/coach', label: '666 AI Coach', icon: MessagesSquare },
  { href: '/body', label: 'Body Analytics', icon: Ruler },
  { href: '/nutrition', label: 'Nutrition', icon: UtensilsCrossed },
  { href: '/cardio', label: 'Cardio', icon: HeartPulse },
  { href: '/recovery', label: 'Recovery', icon: BedDouble },
  { href: '/achievements', label: 'Achievements', icon: Trophy },
  { href: '/settings', label: 'Settings', icon: Settings },
];

export const MOBILE_NAV = ['/dashboard', '/workout', '/progress', '/nutrition'];

export const isActive = (pathname, href) => pathname === href || pathname.startsWith(href + '/');
