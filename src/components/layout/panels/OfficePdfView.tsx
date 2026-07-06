'use client';

import { useEffect, useMemo, useState } from 'react';
import { SpinnerGap } from '@/components/ui/icon';
import { injectInlineHtmlCsp } from '@/lib/inline-html-csp';
import { useTranslation } from '@/hooks/useTranslation';

/** Office document + PDF preview (ported from the SafeClaw file panel).
 *
 * Routing:
 *  - `.pdf`                       → native browser viewer via `/api/files/raw`
 *  - `.docx` `.xlsx` `.pptx`      → `/api/files/office-preview` returns `{ html }`
 *                                   (mammoth / exceljs / OOXML — no LibreOffice)
 *  - `.doc` `.xls` `.ppt` (legacy) → `/api/files/convert-pdf` (LibreOffice → PDF)
 *
 * Binary files, so this view is rendered directly from PreviewPanel's dispatch
 * and never goes through the text `/api/files/preview` fetch.
 */

// office-preview renders these natively (mammoth / exceljs / OOXML parser) —
// no LibreOffice needed. Legacy binary formats fall back to convert-pdf.
const HTML_EXTS = new Set(['.docx', '.xlsx', '.pptx']);
const CONVERT_EXTS = new Set(['.ppt', '.doc', '.xls']);

function extOf(p: string): string {
  const i = p.lastIndexOf('.');
  return i === -1 ? '' : p.slice(i).toLowerCase();
}

export const OFFICE_PDF_EXTENSIONS = new Set([
  '.pdf', '.docx', '.xlsx', '.pptx', '.ppt', '.doc', '.xls',
]);

export function isOfficeOrPdf(filePath: string): boolean {
  return OFFICE_PDF_EXTENSIONS.has(extOf(filePath));
}

function withBase(url: string, baseDir?: string): string {
  return baseDir ? `${url}&baseDir=${encodeURIComponent(baseDir)}` : url;
}

export function OfficePdfView({ filePath, baseDir }: { filePath: string; baseDir?: string }) {
  const { t } = useTranslation();
  const ext = extOf(filePath);
  const [html, setHtml] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const mode: 'pdf-raw' | 'pdf-convert' | 'html' =
    ext === '.pdf' ? 'pdf-raw' : CONVERT_EXTS.has(ext) ? 'pdf-convert' : 'html';

  useEffect(() => {
    if (mode !== 'html' || !HTML_EXTS.has(ext)) return;
    let cancelled = false;
    // setState lives inside the async fn (not the effect body) so it doesn't
    // trip react-hooks/set-state-in-effect, matching PreviewPanel's pattern.
    const load = async () => {
      setLoading(true);
      setError('');
      setHtml(null);
      const url = withBase(`/api/files/office-preview?path=${encodeURIComponent(filePath)}`, baseDir);
      try {
        const res = await fetch(url, { cache: 'no-store' });
        const data = await res.json().catch(() => ({}));
        if (cancelled) return;
        if (res.ok && typeof data.html === 'string') setHtml(data.html);
        else setError(data.error || t('filePreview.binaryNotPreviewable'));
      } catch {
        if (!cancelled) setError(t('auth.networkError'));
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    return () => { cancelled = true; };
  }, [filePath, baseDir, mode, ext, t]);

  const pdfUrl = useMemo(() => {
    if (mode === 'pdf-raw') return `/api/files/raw?path=${encodeURIComponent(filePath)}`;
    if (mode === 'pdf-convert') {
      return withBase(`/api/files/convert-pdf?path=${encodeURIComponent(filePath)}`, baseDir);
    }
    return '';
  }, [mode, filePath, baseDir]);

  if (mode !== 'html') {
    return (
      <iframe
        src={pdfUrl}
        className="h-full w-full border-0"
        title={filePath}
      />
    );
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <SpinnerGap size={20} className="animate-spin text-muted-foreground" />
      </div>
    );
  }
  if (error) {
    return (
      <div className="px-4 py-8 text-center">
        <p className="text-sm text-destructive">{error}</p>
      </div>
    );
  }
  if (html != null) {
    return (
      <iframe
        srcDoc={injectInlineHtmlCsp(html, 'strict')}
        sandbox=""
        className="h-full w-full border-0"
        title={filePath}
      />
    );
  }
  return null;
}
