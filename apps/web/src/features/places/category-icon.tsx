import {
  Castle,
  Coffee,
  Footprints,
  Landmark,
  Library,
  type LucideIcon,
  MapPin,
  ShoppingBag,
  ShoppingBasket,
  Sparkles,
  Store,
  Tag,
  Trees,
  Umbrella,
  UtensilsCrossed,
  Wine,
} from 'lucide-react';

const icons: Record<string, LucideIcon> = {
  landmark: Landmark,
  library: Library,
  castle: Castle,
  utensils: UtensilsCrossed,
  coffee: Coffee,
  wine: Wine,
  'shopping-bag': ShoppingBag,
  tag: Tag,
  store: Store,
  'shopping-basket': ShoppingBasket,
  trees: Trees,
  umbrella: Umbrella,
  sparkles: Sparkles,
  footprints: Footprints,
  'map-pin': MapPin,
};

export function CategoryIcon({
  icon,
  color,
  size = 'md',
}: {
  icon: string;
  color: string;
  size?: 'sm' | 'md';
}) {
  const Icon = icons[icon] ?? MapPin;
  return (
    <span
      className={
        size === 'sm'
          ? 'grid size-7 shrink-0 place-items-center rounded-full'
          : 'grid size-10 shrink-0 place-items-center rounded-full'
      }
      style={{ backgroundColor: `${color}1F`, color }}
      aria-hidden
    >
      <Icon className={size === 'sm' ? 'size-3.5' : 'size-[18px]'} />
    </span>
  );
}
