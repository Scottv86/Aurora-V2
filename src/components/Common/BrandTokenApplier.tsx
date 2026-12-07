import React, { useEffect } from 'react';
import { useBrandKits } from '../../hooks/useBrandKits';

/**
 * Injects CSS custom properties from the active Brand Kit into document.documentElement,
 * cascading design tokens (primary, secondary, accent colors, radii, and fonts) across the entire platform.
 */
export const BrandTokenApplier: React.FC = () => {
  const { defaultBrandKit, resolveBrandTokens } = useBrandKits();

  useEffect(() => {
    const tokens = resolveBrandTokens(defaultBrandKit);
    const root = document.documentElement;

    if (tokens.primaryColor) root.style.setProperty('--brand-primary', tokens.primaryColor);
    if (tokens.secondaryColor) root.style.setProperty('--brand-secondary', tokens.secondaryColor);
    if (tokens.accentColor) root.style.setProperty('--brand-accent', tokens.accentColor);
    if (tokens.borderRadius) root.style.setProperty('--brand-radius', tokens.borderRadius);
    if (tokens.headingFont) root.style.setProperty('--brand-font-heading', tokens.headingFont);
    if (tokens.bodyFont) root.style.setProperty('--brand-font-body', tokens.bodyFont);

    // Emit granular surface, semantic, dark-mode, and type-scale CSS custom properties
    const c = defaultBrandKit?.colors;
    if (c) {
      if (c.background) root.style.setProperty('--brand-bg', c.background);
      if (c.surface) root.style.setProperty('--brand-surface', c.surface);
      if (c.text) root.style.setProperty('--brand-text', c.text);
      if (c.muted) root.style.setProperty('--brand-muted', c.muted);
      if (c.border) root.style.setProperty('--brand-border', c.border);
      if (c.success) root.style.setProperty('--brand-success', c.success);
      if (c.warning) root.style.setProperty('--brand-warning', c.warning);
      if (c.danger) root.style.setProperty('--brand-danger', c.danger);
      if (c.info) root.style.setProperty('--brand-info', c.info);
      if (c.dark) {
        if (c.dark.primary) root.style.setProperty('--brand-dark-primary', c.dark.primary);
        if (c.dark.background) root.style.setProperty('--brand-dark-bg', c.dark.background);
        if (c.dark.surface) root.style.setProperty('--brand-dark-surface', c.dark.surface);
        if (c.dark.text) root.style.setProperty('--brand-dark-text', c.dark.text);
        if (c.dark.muted) root.style.setProperty('--brand-dark-muted', c.dark.muted);
        if (c.dark.border) root.style.setProperty('--brand-dark-border', c.dark.border);
      }
    }

    const scale = defaultBrandKit?.typography?.scale;
    if (scale) {
      (['h1', 'h2', 'h3', 'body', 'label'] as const).forEach((role) => {
        const r = scale[role];
        if (!r) return;
        if (r.size) root.style.setProperty(`--brand-${role}-size`, r.size);
        if (r.weight) root.style.setProperty(`--brand-${role}-weight`, String(r.weight));
        if (r.lineHeight) root.style.setProperty(`--brand-${role}-leading`, r.lineHeight);
      });
    }

    if (tokens.chartPalette && Array.isArray(tokens.chartPalette)) {
      tokens.chartPalette.forEach((color, i) => {
        root.style.setProperty(`--brand-chart-${i + 1}`, color);
      });
    }

    // Dynamic Google Fonts stylesheet link
    if (tokens.headingFont || tokens.bodyFont) {
      const fontsToLoad = Array.from(new Set([tokens.headingFont, tokens.bodyFont].filter(Boolean)));
      const fontQuery = fontsToLoad.map(f => `family=${encodeURIComponent(f)}:wght@400;500;600;700`).join('&');
      let linkEl = document.getElementById('aurora-brand-fonts') as HTMLLinkElement | null;
      if (!linkEl) {
        linkEl = document.createElement('link');
        linkEl.id = 'aurora-brand-fonts';
        linkEl.rel = 'stylesheet';
        document.head.appendChild(linkEl);
      }
      linkEl.href = `https://fonts.googleapis.com/css2?${fontQuery}&display=swap`;
    }
  }, [defaultBrandKit, resolveBrandTokens]);

  return null;
};
