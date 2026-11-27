import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { COSMIC_THEMES, THEME_MAP } from '../styles/themeCatalog';
import type { AccentVariant, ThemeId } from '../types/models';

const THEME_STORAGE_KEY = 'studyvault_theme';
const ACCENT_STORAGE_KEY = 'studyvault_accent';
const MOTION_STORAGE_KEY = 'studyvault_reduced_motion';
const MOTIVATION_STORAGE_KEY = 'studyvault_show_motivation';
const QUOTE_STORAGE_KEY = 'studyvault_show_quote';

interface ThemeContextValue {
  theme: ThemeId;
  accentVariant: AccentVariant;
  reducedMotion: boolean;
  showMotivationCard: boolean;
  showQuoteStrip: boolean;
  setTheme: (theme: ThemeId) => void;
  setAccentVariant: (accent: AccentVariant) => void;
  setReducedMotion: (value: boolean) => void;
  setShowMotivationCard: (value: boolean) => void;
  setShowQuoteStrip: (value: boolean) => void;
  cycleTheme: () => void;
  applyPreferencesFromProfile: (prefs: {
    theme?: ThemeId;
    accentVariant?: AccentVariant;
    reducedMotion?: boolean;
    showMotivationCard?: boolean;
    showQuoteStrip?: boolean;
  }) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function isValidTheme(value: string | null): value is ThemeId {
  return Boolean(value && value in THEME_MAP);
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<ThemeId>(() => {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      return isValidTheme(saved) ? saved : 'starlight-minimal';
    } catch {
      return 'starlight-minimal';
    }
  });

  const [accentVariant, setAccentState] = useState<AccentVariant>(() => {
    try {
      return (localStorage.getItem(ACCENT_STORAGE_KEY) as AccentVariant) || 'violet';
    } catch {
      return 'violet';
    }
  });

  const [reducedMotion, setReducedMotionState] = useState<boolean>(() => {
    try {
      return localStorage.getItem(MOTION_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });

  const [showMotivationCard, setShowMotivationState] = useState<boolean>(() => {
    try {
      const val = localStorage.getItem(MOTIVATION_STORAGE_KEY);
      return val === null ? true : val === 'true';
    } catch {
      return true;
    }
  });

  const [showQuoteStrip, setShowQuoteState] = useState<boolean>(() => {
    try {
      const val = localStorage.getItem(QUOTE_STORAGE_KEY);
      return val === null ? true : val === 'true';
    } catch {
      return true;
    }
  });

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    const metaThemeColor = document.querySelector('meta[name="theme-color"]');
    if (metaThemeColor) {
      metaThemeColor.setAttribute('content', THEME_MAP[theme].themeColor);
    }
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore private mode errors
    }
  }, [theme]);

  useEffect(() => {
    document.documentElement.setAttribute('data-accent', accentVariant);
    try {
      localStorage.setItem(ACCENT_STORAGE_KEY, accentVariant);
    } catch {
      // Ignore
    }
  }, [accentVariant]);

  useEffect(() => {
    if (reducedMotion) {
      document.documentElement.setAttribute('data-reduced-motion', 'true');
    } else {
      document.documentElement.removeAttribute('data-reduced-motion');
    }
    try {
      localStorage.setItem(MOTION_STORAGE_KEY, String(reducedMotion));
    } catch {
      // Ignore
    }
  }, [reducedMotion]);

  const setTheme = useCallback((next: ThemeId) => setThemeState(next), []);
  const setAccentVariant = useCallback((next: AccentVariant) => setAccentState(next), []);
  const setReducedMotion = useCallback((next: boolean) => setReducedMotionState(next), []);

  const setShowMotivationCard = useCallback((next: boolean) => {
    setShowMotivationState(next);
    try {
      localStorage.setItem(MOTIVATION_STORAGE_KEY, String(next));
    } catch {
      // Ignore
    }
  }, []);

  const setShowQuoteStrip = useCallback((next: boolean) => {
    setShowQuoteState(next);
    try {
      localStorage.setItem(QUOTE_STORAGE_KEY, String(next));
    } catch {
      // Ignore
    }
  }, []);

  const cycleTheme = useCallback(() => {
    setThemeState((curr) => {
      const idx = COSMIC_THEMES.findIndex((t) => t.id === curr);
      return COSMIC_THEMES[(idx + 1) % COSMIC_THEMES.length].id;
    });
  }, []);

  const applyPreferencesFromProfile = useCallback(
    (prefs: {
      theme?: ThemeId;
      accentVariant?: AccentVariant;
      reducedMotion?: boolean;
      showMotivationCard?: boolean;
      showQuoteStrip?: boolean;
    }) => {
      if (prefs.theme && isValidTheme(prefs.theme)) setThemeState(prefs.theme);
      if (prefs.accentVariant) setAccentState(prefs.accentVariant);
      if (typeof prefs.reducedMotion === 'boolean') setReducedMotionState(prefs.reducedMotion);
      if (typeof prefs.showMotivationCard === 'boolean') {
        setShowMotivationCard(prefs.showMotivationCard);
      }
      if (typeof prefs.showQuoteStrip === 'boolean') {
        setShowQuoteStrip(prefs.showQuoteStrip);
      }
    },
    [setShowMotivationCard, setShowQuoteStrip],
  );

  return (
    <ThemeContext.Provider
      value={{
        theme,
        accentVariant,
        reducedMotion,
        showMotivationCard,
        showQuoteStrip,
        setTheme,
        setAccentVariant,
        setReducedMotion,
        setShowMotivationCard,
        setShowQuoteStrip,
        cycleTheme,
        applyPreferencesFromProfile,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used within ThemeProvider');
  return ctx;
}
