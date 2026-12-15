import { marked } from 'marked'

/**
 * Renders the context field as inline markdown by default, grouping consecutive
 * lines that start with `>` into a blockquote. Nested `> >` lines recurse into
 * nested blockquotes.
 */
export function renderContext(text: string): string {
  return renderLines(text.split('\n'))
}

function renderLines(lines: string[]): string {
  const out: string[] = []
  let inline: string[] = []
  let quote: string[] = []
  const flushInline = () => {
    if (inline.length) { out.push(inline.map((l) => marked.parseInline(l)).join('<br>')); inline = [] }
  }
  const flushQuote = () => {
    if (quote.length) { out.push(`<blockquote>${renderLines(quote)}</blockquote>`); quote = [] }
  }
  for (const line of lines) {
    const m = /^\s*>\s?(.*)$/.exec(line)
    if (m) { flushInline(); quote.push(m[1]) }
    else { flushQuote(); inline.push(line) }
  }
  flushInline()
  flushQuote()
  return out.join('')
}

export interface PoemTextSegment {
  text: string
  italic: boolean
}

const WORD_CHAR = /[\p{L}\p{N}_]/u

/**
 * Splits poem text into plain and italic segments. `_text_` and `__text__`
 * both mean italics. A pair must sit on one line, hug its text (no space
 * inside either marker), and not fall inside a word, so names like
 * `snake_case_name` and stray underscores stay literal.
 */
export function parsePoemText(text: string): PoemTextSegment[] {
  const segments: PoemTextSegment[] = []
  let plain = ''
  const flushPlain = () => {
    if (plain) { segments.push({ text: plain, italic: false }); plain = '' }
  }

  let i = 0
  while (i < text.length) {
    if (text[i] !== '_') { plain += text[i]; i++; continue }

    const marker = text.startsWith('__', i) ? '__' : '_'
    const start = i + marker.length
    const before = i > 0 ? text[i - 1] : ''
    const first = text[start] ?? ''
    const lineEnd = text.indexOf('\n', start)
    const limit = lineEnd === -1 ? text.length : lineEnd
    const close = first && !/\s|_/.test(first) && !WORD_CHAR.test(before)
      ? text.indexOf(marker, start)
      : -1
    const content = close === -1 ? '' : text.slice(start, close)
    const after = close === -1 ? '' : (text[close + marker.length] ?? '')

    if (
      close > start && close < limit &&
      !content.includes('_') && !/\s$/.test(content) &&
      !WORD_CHAR.test(after)
    ) {
      flushPlain()
      segments.push({ text: content, italic: true })
      i = close + marker.length
    } else {
      plain += marker
      i += marker.length
    }
  }
  flushPlain()
  return segments
}

/** Poem text with italic markers removed, for titles and plain-text uses. */
export function poemPlainText(text: string): string {
  return parsePoemText(text).map((s) => s.text).join('')
}

export function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}

/** Poem body as HTML: everything escaped, italic segments wrapped in <em>. */
export function renderPoemBody(text: string): string {
  return parsePoemText(text)
    .map((s) => (s.italic ? `<em>${escapeHtml(s.text)}</em>` : escapeHtml(s.text)))
    .join('')
}

/** Returns the first non-empty line of a poem's body, markers removed. */
export function firstLine(body: string | undefined): string {
  const line = body?.split('\n').find((l) => l.trim())
  return line ? poemPlainText(line).trim() : 'Untitled'
}

/** Formats a Sanity date string (YYYY-MM-DD) without timezone shift. */
export function fmtDate(d: string): string {
  return new Date(`${d}T00:00:00`).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  })
}

/** Publication label: full date if known, else year, else "n.d.". */
export function pubLabel(poem: { datePublished?: string; yearPublished?: number }): string {
  if (poem.datePublished) return fmtDate(poem.datePublished)
  if (poem.yearPublished) return String(poem.yearPublished)
  return 'n.d.'
}
