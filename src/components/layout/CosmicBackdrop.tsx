import { useEffect, useState } from 'react';
import { useTheme } from '../../contexts/ThemeContext';
import { CUSTOM_WALLPAPER_STORAGE_KEY } from '../../styles/themeCatalog';
import type { ThemeId } from '../../types/models';

const THEME_WALLPAPERS: Record<ThemeId, string> = {
  'starlight-minimal': '/backgrounds/starlight-minimal.png',
  'galaxy-night': '/backgrounds/galaxy-night.png',
  'aurora-dream': '/backgrounds/aurora-dream.png',
  'nebula-pro': '/backgrounds/nebula-pro.png',
  'purple-horizon': '/backgrounds/purple-horizon.png',
  'cosmic-slate': '/backgrounds/cosmic-slate.png',
};

export function CosmicBackdrop() {
  const { theme } = useTheme();
  const [customWallpaper, setCustomWallpaper] = useState<string | null>(() => {
    try {
      return localStorage.getItem(CUSTOM_WALLPAPER_STORAGE_KEY);
    } catch {
      return null;
    }
  });

  useEffect(() => {
    const syncCustom = () => {
      try {
        setCustomWallpaper(localStorage.getItem(CUSTOM_WALLPAPER_STORAGE_KEY));
      } catch {
        setCustomWallpaper(null);
      }
    };
    window.addEventListener('studyvault-wallpaper-changed', syncCustom);
    window.addEventListener('storage', syncCustom);
    return () => {
      window.removeEventListener('studyvault-wallpaper-changed', syncCustom);
      window.removeEventListener('storage', syncCustom);
    };
  }, []);

  const src = customWallpaper || THEME_WALLPAPERS[theme];

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      style={{ background: 'var(--sv-bg-gradient)' }}
    >
      <img
        key={src}
        src={src}
        alt=""
        className="h-full w-full object-cover object-center transition-opacity duration-300"
      />
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse at center, transparent 35%, rgba(4, 6, 20, 0.42) 100%)',
        }}
      />
    </div>
  );
}
