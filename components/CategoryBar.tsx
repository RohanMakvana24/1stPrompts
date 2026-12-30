'use client';

import { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'motion/react';
import {
  Building2,
  Check,
  ChevronDown,
  Clock,
  Flame,
  Gem,
  Home,
  LayoutGrid,
  Scissors,
  Shirt,
  Smartphone,
  Star,
  Utensils,
} from 'lucide-react';
import type { Category } from '@/lib/types';

interface CategoryBarProps {
  categories: Category[];
  activeCategory: string;
  onSelectCategory: (slug: string) => void;
  onOpenDocs?: () => void;
}

const ICON_MAP: Record<Category['icon'], React.ElementType> = {
  home: Home,
  shirt: Shirt,
  scissors: Scissors,
  utensils: Utensils,
  smartphone: Smartphone,
  gem: Gem,
  building: Building2,
  flame: Flame,
  clock: Clock,
  star: Star,
  grid: LayoutGrid,
};

const ICON_COLOR_MAP: Record<Category['icon'], string> = {
  home: 'text-[#52525B]',
  shirt: 'text-[#0D9488]',
  scissors: 'text-[#BE185D]',
  utensils: 'text-[#D97706]',
  smartphone: 'text-[#2563EB]',
  gem: 'text-[#B45309]',
  building: 'text-[#15803D]',
  flame: 'text-[#EA580C]',
  clock: 'text-[#64748B]',
  star: 'text-[#CA8A04]',
  grid: 'text-[#71717A]',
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
