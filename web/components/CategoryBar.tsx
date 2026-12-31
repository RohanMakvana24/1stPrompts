'use client';

import { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'motion/react';
import {
  Anchor,
  Baby,
  Bed,
  Bike,
  Book,
  Briefcase,
  Building2,
  Calculator,
  Camera,
  Car,
  Check,
  ChevronDown,
  Clock,
  Coffee,
  Croissant,
  Dumbbell,
  Film,
  Flame,
  Flower2,
  Folder,
  Gamepad2,
  Gem,
  Gift,
  Globe,
  GraduationCap,
  Hammer,
  Heart,
  Home,
  Key,
  Layers,
  Laptop,
  LayoutGrid,
  Leaf,
  Luggage,
  MapPin,
  Megaphone,
  Mountain,
  Music,
  Palette,
  PawPrint,
  PartyPopper,
  Pill,
  Plane,
  Rocket,
  Ruler,
  Scissors,
  Share2,
  Shield,
  Shirt,
  Smartphone,
  Sparkles,
  Star,
  Stethoscope,
  Store,
  Tag,
  Ticket,
  Utensils,
  UtensilsCrossed,
  Wallet,
  Watch,
  Waves,
  Wrench,
  Zap,
} from 'lucide-react';
import type { Category } from '@/lib/types';

interface CategoryBarProps {
  categories: Category[];
  activeCategory: string;
  onSelectCategory: (slug: string) => void;
  onOpenDocs?: () => void;
}

/**
 * Full coverage of the `Category['icon']` union so `ICON_MAP[cat.icon]`
 * is always defined — keep in sync with `api/config/catalog.php`.
 */
export const ICON_MAP: Record<Category['icon'], React.ElementType> = {
  home: Home,
  shirt: Shirt,
  scissors: Scissors,
  utensils: Utensils,
  'utensils-crossed': UtensilsCrossed,
  smartphone: Smartphone,
  gem: Gem,
  building: Building2,
  'building-2': Building2,
  flame: Flame,
  clock: Clock,
  star: Star,
  grid: LayoutGrid,
  store: Store,
  briefcase: Briefcase,
  'party-popper': PartyPopper,
  plane: Plane,
  megaphone: Megaphone,
  sparkles: Sparkles,
  'graduation-cap': GraduationCap,
  stethoscope: Stethoscope,
  dumbbell: Dumbbell,
  croissant: Croissant,
  luggage: Luggage,
  'share-2': Share2,
  leaf: Leaf,
  heart: Heart,
  music: Music,
  camera: Camera,
  gift: Gift,
  book: Book,
  car: Car,
  bike: Bike,
  palette: Palette,
  film: Film,
  coffee: Coffee,
  globe: Globe,
  zap: Zap,
  shield: Shield,
  rocket: Rocket,
  tag: Tag,
  folder: Folder,
  layers: Layers,
  'map-pin': MapPin,
  wallet: Wallet,
  bed: Bed,
  pill: Pill,
  baby: Baby,
  'paw-print': PawPrint,
  mountain: Mountain,
  waves: Waves,
  anchor: Anchor,
  ticket: Ticket,
  wrench: Wrench,
  hammer: Hammer,
  key: Key,
  calculator: Calculator,
  ruler: Ruler,
  'gamepad-2': Gamepad2,
  'flower-2': Flower2,
  watch: Watch,
  laptop: Laptop,
};

const ICON_COLOR_MAP: Record<Category['icon'], string> = {
  home: 'text-[#52525B]',
  shirt: 'text-[#0D9488]',
  scissors: 'text-[#BE185D]',
  utensils: 'text-[#D97706]',
  'utensils-crossed': 'text-[#D97706]',
  smartphone: 'text-[#2563EB]',
  gem: 'text-[#B45309]',
  building: 'text-[#15803D]',
  'building-2': 'text-[#15803D]',
  flame: 'text-[#EA580C]',
  clock: 'text-[#64748B]',
  star: 'text-[#CA8A04]',
  grid: 'text-[#71717A]',
  store: 'text-[#0D9488]',
  briefcase: 'text-[#475569]',
  'party-popper': 'text-[#DB2777]',
  plane: 'text-[#0284C7]',
  megaphone: 'text-[#DC2626]',
  sparkles: 'text-[#7C3AED]',
  'graduation-cap': 'text-[#1D4ED8]',
  stethoscope: 'text-[#0F766E]',
  dumbbell: 'text-[#C2410C]',
  croissant: 'text-[#B45309]',
  luggage: 'text-[#0369A1]',
  'share-2': 'text-[#2563EB]',
  leaf: 'text-[#16A34A]',
  heart: 'text-[#E11D48]',
  music: 'text-[#9333EA]',
  camera: 'text-[#334155]',
  gift: 'text-[#DB2777]',
  book: 'text-[#7C3AED]',
  car: 'text-[#0F766E]',
  bike: 'text-[#16A34A]',
  palette: 'text-[#DB2777]',
  film: 'text-[#1F2937]',
  coffee: 'text-[#92400E]',
  globe: 'text-[#0284C7]',
  zap: 'text-[#CA8A04]',
  shield: 'text-[#1D4ED8]',
  rocket: 'text-[#DC2626]',
  tag: 'text-[#D97706]',
  folder: 'text-[#475569]',
  layers: 'text-[#475569]',
  'map-pin': 'text-[#DC2626]',
  wallet: 'text-[#15803D]',
  bed: 'text-[#0D9488]',
  pill: 'text-[#0F766E]',
  baby: 'text-[#DB2777]',
  'paw-print': 'text-[#B45309]',
  mountain: 'text-[#16A34A]',
  waves: 'text-[#0284C7]',
  anchor: 'text-[#334155]',
  ticket: 'text-[#7C3AED]',
  wrench: 'text-[#475569]',
  hammer: 'text-[#B45309]',
  key: 'text-[#CA8A04]',
  calculator: 'text-[#2563EB]',
  ruler: 'text-[#0D9488]',
  'gamepad-2': 'text-[#9333EA]',
  'flower-2': 'text-[#DB2777]',
  watch: 'text-[#64748B]',
  laptop: 'text-[#2563EB]',
};

export default function CategoryBar({
  categories,
  activeCategory,
  onSelectCategory,
}: CategoryBarProps) {
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const currentLabel =
    activeCategory === 'all'
      ? 'All Categories'
      : categories.find((c) => c.slug === activeCategory)?.name ?? 'All Categories';

  return (
    <div id="category-bar" className="w-full border-b border-[#E4E4E7] bg-white">
      <div className="mx-auto flex max-w-[1440px] items-center gap-3 px-4 py-2.5 sm:px-6">
        {/* Left Dropdown */}
        <div className="relative shrink-0" ref={dropdownRef}>
          <button
            type="button"
            onClick={() => setDropdownOpen((prev) => !prev)}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E4E4E7] bg-white px-3 text-[12.5px] font-medium text-[#09090B] transition-colors hover:bg-[#F4F4F5] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0038FF]"
            aria-expanded={dropdownOpen}
            aria-haspopup="listbox"
          >
            <span>{currentLabel}</span>
            <ChevronDown
              className={`h-3.5 w-3.5 text-[#71717A] transition-transform duration-150 ${
                dropdownOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          <AnimatePresence>
            {dropdownOpen && (
              <motion.div
                initial={{ opacity: 0, y: 6, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 4, scale: 0.98 }}
                transition={{ duration: 0.14 }}
                role="listbox"
                className="absolute left-0 z-30 mt-2 w-60 rounded-xl border border-[#E4E4E7] bg-white p-1.5 shadow-[0_12px_32px_-8px_rgba(9,9,11,0.12)]"
              >
                {categories.map((cat) => {
                  const Icon = ICON_MAP[cat.icon];
                  const selected = activeCategory === cat.slug;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      onClick={() => {
                        onSelectCategory(cat.slug);
                        setDropdownOpen(false);
                      }}
                      className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-[13px] transition-colors ${
                        selected
                          ? 'bg-[#EEF2FF] font-semibold text-[#0038FF]'
                          : 'text-[#09090B] hover:bg-[#F4F4F5]'
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <Icon
                          className={`h-3.5 w-3.5 ${
                            selected ? 'text-[#0038FF]' : ICON_COLOR_MAP[cat.icon]
                          }`}
                        />
                        <span>{cat.name}</span>
                      </span>
                      <span className="flex items-center gap-1.5">
                        <span className="font-mono text-[11px] tabular-nums text-[#71717A]">
                          {cat.prompt_count}
                        </span>
                        {selected && <Check className="h-3.5 w-3.5 text-[#0038FF]" />}
                      </span>
                    </button>
                  );
                })}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <span className="h-5 w-px shrink-0 bg-[#E4E4E7]" aria-hidden="true" />

        {/* Horizontal scrollable category links */}
        <nav
          aria-label="Prompt categories"
          className="no-scrollbar flex min-w-0 flex-1 items-center gap-1 overflow-x-auto"
        >
          {categories.map((cat) => {
            const Icon = ICON_MAP[cat.icon];
            const isActive = activeCategory === cat.slug;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => onSelectCategory(cat.slug)}
                className={`inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-[12.5px] font-medium transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0038FF] ${
                  isActive
                    ? 'bg-[#EEF2FF] text-[#0038FF]'
                    : 'text-[#52525B] hover:bg-[#F4F4F5] hover:text-[#09090B]'
                }`}
              >
                <Icon
                  className={`h-3.5 w-3.5 ${
                    isActive ? 'text-[#0038FF]' : ICON_COLOR_MAP[cat.icon]
                  }`}
                />
                <span>{cat.name}</span>
              </button>
            );
          })}

          <Link
            href="/explore"
            className="inline-flex h-8 shrink-0 items-center whitespace-nowrap rounded-lg px-2.5 text-[12.5px] font-medium text-[#52525B] transition-colors hover:bg-[#F4F4F5] hover:text-[#09090B]"
          >
            More
          </Link>
        </nav>
      </div>
    </div>
  );
}
