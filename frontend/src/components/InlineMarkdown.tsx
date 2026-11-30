import React from 'react';
import { Navigation, Play } from 'lucide-react';
import { resolveTikTokHashtag } from '@/lib/tiktok';

// Display-only links: reject executable schemes, control characters and protocol-relative URLs.
function linkTarget(raw: string): string | null {
  let url = raw.trim();
  if (!url) return null;
  // If external URL has unencoded spaces, heal them
  if (/^https?:\/\//i.test(url) && /\s/.test(url)) {
    url = url.replace(/\s+/g, '%20');
  }
  if (/[\u0000-\u0020\u007f\\]/.test(url)) return null;
  if (url.startsWith('/') && !url.startsWith('//')) return url;
  try {
    return ['https:', 'http:', 'tel:', 'mailto:'].includes(new URL(url).protocol) ? url : null;
  } catch { return null; }
}

function cleanLinkLabel(label: string): string {
  // Strip redundant leading emoji icons if we render custom SVG Lucide icons
  return label.replace(/^[📍▶🗺️📌\s]+/, '').trim() || label;
}

type MarkdownLinkMatch =
  | { matched: true; label: string; url: string; end: number }
  | { matched: false; nextScan: number };

/**
 * Linear-time O(N) balanced-parenthesis markdown link matcher.
 * Prevents catastrophic regex backtracking (ReDoS) on streaming/unclosed links.
 */
function matchBalancedMarkdownLink(text: string, openBracketIdx: number): MarkdownLinkMatch {
  const closeBracket = text.indexOf(']', openBracketIdx + 1);
  if (closeBracket === -1) {
    return { matched: false, nextScan: text.length };
  }

  const nextOpen = text.indexOf('[', openBracketIdx + 1);
  if (nextOpen !== -1 && nextOpen < closeBracket) {
    return { matched: false, nextScan: nextOpen };
  }

  if (closeBracket === openBracketIdx + 1 || text[closeBracket + 1] !== '(') {
    return { matched: false, nextScan: closeBracket + 1 };
  }

  const label = text.slice(openBracketIdx + 1, closeBracket);
  if (/[\r\n]/.test(label)) {
    return { matched: false, nextScan: closeBracket + 1 };
  }

  let depth = 1;
  let firstNestedOpen = -1;
  let j = closeBracket + 2;

  while (j < text.length) {
    const ch = text[j];
    if (ch === '\n' || ch === '\r') {
      return { matched: false, nextScan: firstNestedOpen !== -1 ? firstNestedOpen : j + 1 };
    }
    if (ch === '[' && firstNestedOpen === -1) {
      firstNestedOpen = j;
    } else if (ch === '(') {
      depth++;
    } else if (ch === ')') {
      depth--;
      if (depth === 0) {
        return {
          matched: true,
          label,
          url: text.slice(closeBracket + 2, j),
          end: j + 1,
        };
      }
    }
    j++;
  }

  return { matched: false, nextScan: firstNestedOpen !== -1 ? firstNestedOpen : text.length };
}

function scanMarkdownLinks(
  text: string,
  onText: (chunk: string) => void,
  onLink: (label: string, url: string, raw: string) => void
) {
  let cursor = 0;
  while (cursor < text.length) {
    const openIdx = text.indexOf('[', cursor);
    if (openIdx === -1) {
      if (cursor < text.length) onText(text.slice(cursor));
      break;
    }

    const res = matchBalancedMarkdownLink(text, openIdx);
    if (!res.matched) {
      if (res.nextScan > cursor) onText(text.slice(cursor, res.nextScan));
      cursor = res.nextScan;
      continue;
    }

    if (openIdx > cursor) onText(text.slice(cursor, openIdx));
    onLink(res.label, res.url, text.slice(openIdx, res.end));
    cursor = res.end;
  }
}

/** Heals unencoded parentheses inside balanced HTTP/internal markdown link URLs in O(N) time. */
export function healMarkdownLinkParens(text: string): string {
  if (!text || !text.includes('](')) return text;

  let out = '';
  scanMarkdownLinks(
    text,
    (chunk) => { out += chunk; },
    (label, rawUrl, raw) => {
      const trimmedUrl = rawUrl.trim();
      if (/^(?:https?:\/\/|\/)/i.test(trimmedUrl) && (trimmedUrl.includes('(') || trimmedUrl.includes(')'))) {
        out += `[${label}](${trimmedUrl.replace(/\(/g, '%28').replace(/\)/g, '%29')})`;
      } else {
        out += raw;
      }
    }
  );
  return out;
}

function renderEmphasisSegment(text: string, keyPrefix: string): React.ReactNode[] {
  if (!text) return [];
  return text.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g).map((part, index) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return <strong key={`${keyPrefix}-b-${index}`} className="font-bold text-[var(--ink)]">{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return <em key={`${keyPrefix}-i-${index}`}>{part.slice(1, -1)}</em>;
    }
    return <React.Fragment key={`${keyPrefix}-t-${index}`}>{part}</React.Fragment>;
  });
}

function renderMarkdownLinkNode(label: string, rawUrl: string, key: string): React.ReactNode {
  let href = linkTarget(rawUrl);
  if (!href) return <span key={key}>{label}</span>;
  const external = /^https?:/i.test(href);

  const isMaps = /maps\.google\.|google\.com\/maps|goo\.gl\//i.test(href);
  const isTikTok = /tiktok\.com/i.test(href);

  if (isTikTok && href.includes('/search')) {
    try {
      const parsed = new URL(href);
      const q = parsed.searchParams.get('q') || label;
      const tag = resolveTikTokHashtag(q);
      href = `https://www.tiktok.com/tag/${tag}`;
    } catch {
      href = 'https://www.tiktok.com/tag/dulichtriton';
    }
  }

  if (isMaps) {
    return (
      <a
        key={key}
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`Chỉ đường Google Maps: ${cleanLinkLabel(label)}`}
        className="inline-flex items-center gap-1.5 px-3 py-1 my-0.5 mx-0.5 rounded-full text-xs font-bold transition-all shadow-2xs active:scale-95 bg-emerald-50 text-emerald-800 border border-emerald-200/90 hover:bg-emerald-100 hover:border-emerald-300 align-middle font-display"
      >
        <Navigation className="w-3.5 h-3.5 text-emerald-700 shrink-0 stroke-[2.25]" />
        <span className="truncate max-w-[220px]">{cleanLinkLabel(label)}</span>
      </a>
    );
  }

  if (isTikTok) {
    return (
      <a
        key={key}
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`Xem video TikTok: ${cleanLinkLabel(label)}`}
        className="inline-flex items-center gap-1.5 px-3 py-1 my-0.5 mx-0.5 rounded-full text-xs font-bold transition-all shadow-2xs active:scale-95 bg-rose-50 text-rose-700 border border-rose-200/90 hover:bg-rose-100 hover:border-rose-300 align-middle font-display"
      >
        <Play className="w-3.5 h-3.5 text-rose-600 fill-rose-600 shrink-0" />
        <span className="truncate max-w-[220px]">{cleanLinkLabel(label)}</span>
      </a>
    );
  }

  return (
    <a
      key={key}
      href={href}
      target={external ? '_blank' : undefined}
      rel={external ? 'noopener noreferrer' : undefined}
      className="break-words font-semibold text-[var(--jade-deep)] underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--jade)]"
    >
      {label}
    </a>
  );
}

export function renderInlineMarkdown(text: string): React.ReactNode[] {
  if (!text) return [];
  if (!text.includes('](')) {
    return renderEmphasisSegment(text, 'seg-0');
  }

  const nodes: React.ReactNode[] = [];
  let segIndex = 0;
  scanMarkdownLinks(
    text,
    (chunk) => { nodes.push(...renderEmphasisSegment(chunk, `seg-${segIndex++}`)); },
    (label, url) => { nodes.push(renderMarkdownLinkNode(label, url, `link-${segIndex++}`)); }
  );
  return nodes;
}
