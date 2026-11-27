import type { AccentMeta, AccentVariant, ThemeId, ThemeMeta } from '../types/models';

export const COSMIC_THEMES: ThemeMeta[] = [
  {
    id: 'starlight-minimal',
    name: 'Starlight Minimal',
    tagline: 'Clean cosmic glass, minimal feel',
    badgeType: 'gold-star',
    themeColor: '#1e1b4b',
    previewBg: 'linear-gradient(145deg, #12153d 0%, #2a2460 55%, #463a84 100%)',
    previewGlass: 'rgba(236, 241, 255, 0.85)',
    previewAccent: '#6366f1',
    isDefault: true,
  },
  {
    id: 'galaxy-night',
    name: 'Galaxy Night',
    tagline: 'Deep space vibes with purple elegance',
    badgeType: 'star',
    themeColor: '#0b102c',
    previewBg: 'linear-gradient(145deg, #070a1c 0%, #16184a 60%, #1d2c68 100%)',
    previewGlass: 'rgba(24, 30, 78, 0.72)',
    previewAccent: '#7c3aed',
  },
  {
    id: 'aurora-dream',
    name: 'Aurora Dream',
    tagline: 'Soft gradients, dreamy cosmic glow',
    badgeType: 'sparkle',
    themeColor: '#25215c',
    previewBg: 'linear-gradient(145deg, #1b2259 0%, #4b3886 52%, #7f4e9e 100%)',
    previewGlass: 'rgba(84, 72, 152, 0.62)',
    previewAccent: '#38bdf8',
  },
  {
    id: 'nebula-pro',
    name: 'Nebula Pro',
    tagline: 'Bold neon glass with vibrant colors',
    badgeType: 'planet',
    themeColor: '#07091f',
    previewBg: 'linear-gradient(145deg, #050717 0%, #12143d 55%, #0c264a 100%)',
    previewGlass: 'rgba(13, 17, 46, 0.78)',
    previewAccent: '#8b5cf6',
  },
  {
    id: 'purple-horizon',
    name: 'Purple Horizon',
    tagline: 'Elegant purple gradient, premium look',
    badgeType: 'gem',
    themeColor: '#190d3b',
    previewBg: 'linear-gradient(145deg, #100826 0%, #2b1359 55%, #461b7a 100%)',
    previewGlass: 'rgba(38, 22, 86, 0.72)',
    previewAccent: '#9333ea',
  },
  {
    id: 'cosmic-slate',
    name: 'Cosmic Slate',
    tagline: 'Dark glass with subtle galaxies',
    badgeType: 'swirl',
    themeColor: '#0c1324',
    previewBg: 'linear-gradient(145deg, #060913 0%, #0f172a 55%, #162447 100%)',
    previewGlass: 'rgba(20, 29, 54, 0.78)',
    previewAccent: '#4f46e5',
  },
];

export const THEME_MAP: Record<ThemeId, ThemeMeta> = COSMIC_THEMES.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<ThemeId, ThemeMeta>,
);

export const ACCENT_VARIANTS: AccentMeta[] = [
  {
    id: 'violet',
    label: 'Violet',
    hex: '#8b5cf6',
    softBg: 'rgba(139, 92, 246, 0.18)',
    border: 'rgba(139, 92, 246, 0.45)',
    glow: 'rgba(139, 92, 246, 0.42)',
    text: '#a78bfa',
  },
  {
    id: 'blue',
    label: 'Electric Blue',
    hex: '#3b82f6',
    softBg: 'rgba(59, 130, 246, 0.18)',
    border: 'rgba(59, 130, 246, 0.45)',
    glow: 'rgba(59, 130, 246, 0.42)',
    text: '#60a5fa',
  },
  {
    id: 'pink',
    label: 'Magenta',
    hex: '#ec4899',
    softBg: 'rgba(236, 72, 153, 0.18)',
    border: 'rgba(236, 72, 153, 0.45)',
    glow: 'rgba(236, 72, 153, 0.42)',
    text: '#f472b6',
  },
  {
    id: 'cyan',
    label: 'Sky Cyan',
    hex: '#06b6d4',
    softBg: 'rgba(6, 182, 212, 0.18)',
    border: 'rgba(6, 182, 212, 0.45)',
    glow: 'rgba(6, 182, 212, 0.42)',
    text: '#22d3ee',
  },
  {
    id: 'emerald',
    label: 'Emerald',
    hex: '#10b981',
    softBg: 'rgba(16, 185, 129, 0.18)',
    border: 'rgba(16, 185, 129, 0.45)',
    glow: 'rgba(16, 185, 129, 0.42)',
    text: '#34d399',
  },
  {
    id: 'amber',
    label: 'Warm Amber',
    hex: '#f59e0b',
    softBg: 'rgba(245, 158, 11, 0.18)',
    border: 'rgba(245, 158, 11, 0.45)',
    glow: 'rgba(245, 158, 11, 0.42)',
    text: '#fbbf24',
  },
];

export const ACCENT_MAP: Record<AccentVariant, AccentMeta> = ACCENT_VARIANTS.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<AccentVariant, AccentMeta>,
);

export const DEFAULT_TAG_NAMES = [
  'Important',
  'Assignment',
  'Lab',
  'Exam Preparation',
  'Revision',
  'Reference',
] as const;

export const CUSTOM_WALLPAPER_STORAGE_KEY = 'studyvault_custom_wallpaper';

export const STUDY_QUOTES = [
  'Small steps lead to big results.',
  'Organized notes today save hours before exams.',
  'Consistency beats cramming every single semester.',
  'Capture it now, find it in seconds when you need it.',
] as const;
