import {
  Car,
  Home,
  ShoppingCart,
  Sparkles,
  Tag,
  Wifi,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { useTheme } from '../contexts/ThemeContext';
import { hexWithAlpha } from '../lib/format';

const CATEGORY_ICON_MAP: Record<string, LucideIcon> = {
  'shopping-cart': ShoppingCart,
  home: Home,
  zap: Zap,
  wifi: Wifi,
  car: Car,
  sparkles: Sparkles,
  tag: Tag,
};

export function getCategoryIcon(iconName: string): LucideIcon {
  return CATEGORY_ICON_MAP[iconName] ?? Tag;
}

interface IconBadgeProps {
  icon: LucideIcon;
  color: string;
  size?: 'sm' | 'md' | 'lg';
}

export function IconBadge({ icon: Icon, color, size = 'md' }: IconBadgeProps) {
  const { isDark } = useTheme();

  const boxClass =
    size === 'sm' ? 'w-8 h-8 rounded-lg' : size === 'lg' ? 'w-11 h-11 rounded-xl' : 'w-9 h-9 rounded-xl';
  const iconSize = size === 'sm' ? 16 : size === 'lg' ? 22 : 18;

  return (
    <div
      className={`${boxClass} flex items-center justify-center shrink-0 border`}
      style={{
        backgroundColor: hexWithAlpha(color, isDark ? 0.15 : 0.1),
        borderColor: hexWithAlpha(color, isDark ? 0.25 : 0.18),
        color,
      }}
    >
      <Icon size={iconSize} strokeWidth={1.75} />
    </div>
  );
}
