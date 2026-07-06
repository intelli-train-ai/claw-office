import type { Metadata } from "next";
// Vendored Geist fonts (npm `geist` package) instead of next/font/google so the
// production/Docker build never depends on reaching Google Fonts at build time
// (offline / mirror / air-gapped builds). Exposes the same --font-geist-sans /
// --font-geist-mono CSS variables globals.css already references.
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import "./globals.css";
import { ThemeProvider } from "@/components/layout/ThemeProvider";
import { ThemeFamilyProvider } from "@/components/layout/ThemeFamilyProvider";
import { I18nProvider } from "@/components/layout/I18nProvider";
import { IconProvider } from "@/components/layout/IconProvider";
import { AppShell } from "@/components/layout/AppShell";
import { TokenGate } from "@/components/auth/TokenGate";
import { getAllThemeFamilies, getThemeFamilyMetas } from "@/lib/theme/loader";
import { renderThemeFamilyCSS } from "@/lib/theme/render-css";
import { getSetting } from "@/lib/db";

export const metadata: Metadata = {
  title: "CodePilot",
  description: "A multi-model AI agent desktop client",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const families = getAllThemeFamilies();
  const familiesMeta = getThemeFamilyMetas();
  const themeFamilyCSS = renderThemeFamilyCSS(families);
  const validIds = families.map((f) => f.id);

  // Read theme preferences from DB (persisted across sessions).
  // Wrapped in try-catch because during `next build`, multiple worker processes
  // prerender pages concurrently through this layout, all hitting getDb().
  // SQLite cannot handle parallel writes from separate processes ("database is locked").
  let dbThemeMode: string | undefined;
  let dbThemeFamily: string | undefined;
  let dbLocale: string | undefined;
  try {
    dbThemeMode = getSetting('theme_mode') || undefined;
    dbThemeFamily = getSetting('theme_family') || undefined;
    // SSR-resolve the locale so I18nProvider starts in the right language before
    // any client fetch — needed because /api/settings/app is gated behind the
    // access-token middleware and would 401 before unlock (web/Docker deploys).
    dbLocale = getSetting('locale') || undefined;
  } catch {
    // Build-time or DB unavailable — fall back to localStorage-only theme
  }
  const initialLocale = dbLocale === 'zh' || dbLocale === 'en' ? dbLocale : undefined;

  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* Anti-FOUC: stamp `data-platform` + `data-shell` +
            `data-platform-style` on <html> before hydration so
            platform-scoped CSS (the `--platform-*` token layer) lands
            on first paint.
            Round 17 (2026-05-23) — Codex P1 fix: separated OS
            detection from shell detection. The previous script set
            `data-platform="darwin"` for *any* macOS UA (Playwright,
            plain Safari, CDP smoke), which then activated Electron-
            only treatments (body transparency, traffic-light safe
            area). Now:
              - data-platform = darwin|win32|linux|web  → OS
              - data-shell    = electron|web            → host shell
            macOS-material CSS now scopes on both:
              html[data-platform="darwin"][data-shell="electron"]
                  [data-platform-style="auto"]
            so a regular browser staying on macOS still gets the
            standard product look. */}
        <script dangerouslySetInnerHTML={{ __html: `(function(){try{var ua=navigator.userAgent||'';var uaIsElectron=/Electron\\//.test(ua);var api=window.electronAPI&&window.electronAPI.versions&&window.electronAPI.versions.platform;var isElectron=!!api||uaIsElectron;var p='web';if(api)p=api;else if(/Mac/i.test(ua))p='darwin';else if(/Win/i.test(ua))p='win32';else if(/Linux/i.test(ua))p='linux';document.documentElement.setAttribute('data-platform',p);document.documentElement.setAttribute('data-shell',isElectron?'electron':'web');if(!document.documentElement.hasAttribute('data-platform-style')){document.documentElement.setAttribute('data-platform-style','auto')}}catch(e){}})();` }} />
        {/* Anti-FOUC: set data-theme-family from localStorage → DB fallback, validate against known IDs */}
        <script dangerouslySetInnerHTML={{ __html: `(function(){try{var v=${JSON.stringify(validIds)};var db=${JSON.stringify(dbThemeFamily || null)};var f=localStorage.getItem('codepilot_theme_family')||db||'default';if(v.indexOf(f)<0)f='default';document.documentElement.setAttribute('data-theme-family',f);if(!localStorage.getItem('codepilot_theme_family')&&f!=='default'){localStorage.setItem('codepilot_theme_family',f)}}catch(e){}})();` }} />
        {/* Sync DB theme mode to next-themes localStorage if not yet set */}
        {dbThemeMode && (
          <script dangerouslySetInnerHTML={{ __html: `(function(){try{if(!localStorage.getItem('theme')){localStorage.setItem('theme',${JSON.stringify(dbThemeMode)})}}catch(e){}})();` }} />
        )}
        <style id="theme-family-vars" dangerouslySetInnerHTML={{ __html: themeFamilyCSS }} />
      </head>
      <body
        className={`${GeistSans.variable} ${GeistMono.variable} antialiased`}
      >
        <ThemeProvider>
          <ThemeFamilyProvider families={familiesMeta}>
            <I18nProvider initialLocale={initialLocale}>
              <IconProvider>
                <TokenGate>
                  <AppShell>{children}</AppShell>
                </TokenGate>
              </IconProvider>
            </I18nProvider>
          </ThemeFamilyProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
