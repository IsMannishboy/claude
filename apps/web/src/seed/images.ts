import sharp from 'sharp'

const escapeXml = (s: string) =>
  s.replace(
    /[<>&'"]/g,
    (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' })[c]!,
  )

/** Split a title into up to 3 lines of ~18 chars for the picture. */
function wrap(text: string, width = 18): string[] {
  const lines: string[] = []
  let line = ''
  for (const word of text.split(/\s+/)) {
    if ((line + ' ' + word).trim().length > width && line) {
      lines.push(line)
      line = word
    } else line = (line + ' ' + word).trim()
  }
  if (line) lines.push(line)
  return lines.length > 3
    ? [
        ...lines.slice(0, 2),
        lines
          .slice(2)
          .join(' ')
          .slice(0, width - 1) + '…',
      ]
    : lines
}

/**
 * A 1200x1200 JPEG placeholder: gradient in the category's hue + product title.
 * Large enough for Payload to generate both "card" (600) and "large" (1200) sizes.
 */
export async function productImage(title: string, hue: number, variant = 0): Promise<Buffer> {
  const h1 = (hue + variant * 35) % 360
  const h2 = (h1 + 40) % 360
  const lines = wrap(title)
  const text = lines
    .map(
      (l, i) =>
        `<text x="600" y="${600 + (i - (lines.length - 1) / 2) * 90}" text-anchor="middle" dominant-baseline="middle"
          font-family="DejaVu Sans, Arial, sans-serif" font-size="72" font-weight="700" fill="white">${escapeXml(l)}</text>`,
    )
    .join('')
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1200">
    <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="hsl(${h1},65%,55%)"/><stop offset="1" stop-color="hsl(${h2},70%,35%)"/>
    </linearGradient></defs>
    <rect width="1200" height="1200" fill="url(#g)"/>
    <circle cx="${200 + variant * 250}" cy="220" r="140" fill="white" fill-opacity="0.12"/>
    <rect x="80" y="420" width="1040" height="360" rx="40" fill="black" fill-opacity="0.18"/>
    ${text}
    ${variant ? `<text x="1120" y="1140" text-anchor="end" font-family="DejaVu Sans, Arial" font-size="48" fill="white" fill-opacity="0.8">фото ${variant + 1}</text>` : ''}
  </svg>`
  return sharp(Buffer.from(svg)).jpeg({ quality: 82, mozjpeg: true }).toBuffer()
}
