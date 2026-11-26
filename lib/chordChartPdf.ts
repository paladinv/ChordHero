export type PdfChordCard = { name: string; detail?: string; tones?: string; frets: readonly number[]; baseFret?: number };

const ascii = (value: unknown, max = 180) => String(value ?? "").normalize("NFKD").replace(/[^\x20-\x7e]/g, "?").slice(0, max).replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
const textAt = (x: number, y: number, value: string, size = 10) => `BT /F1 ${size} Tf 1 0 0 1 ${x} ${y} Tm (${ascii(value)}) Tj ET\n`;

function cardDrawing(card: PdfChordCard, x: number, bottom: number, width: number, height: number) {
  const top = bottom + height;
  let output = `0.6 w ${x} ${bottom} ${width} ${height} re S\n`;
  output += textAt(x + 12, top - 22, card.name, 15);
  output += textAt(x + 12, top - 38, card.detail ?? "", 9);
  const stringCount = Math.max(4, Math.min(7, card.frets.length));
  const gridLeft = x + 25, gridRight = x + width - 25, gridTop = top - 70, gridBottom = top - 164;
  const base = Math.max(1, Math.min(24, Math.round(card.baseFret ?? Math.max(1, ...card.frets.filter((fret) => fret > 0)) - 3)));
  for (let fret = 0; fret <= 4; fret += 1) {
    const y = gridTop - (gridTop - gridBottom) * fret / 4;
    output += `0.4 w ${gridLeft} ${y.toFixed(2)} m ${gridRight} ${y.toFixed(2)} l S\n`;
  }
  for (let string = 0; string < stringCount; string += 1) {
    const xString = gridLeft + (gridRight - gridLeft) * string / Math.max(1, stringCount - 1);
    output += `0.35 w ${xString.toFixed(2)} ${gridBottom} m ${xString.toFixed(2)} ${gridTop} l S\n`;
    const fret = Number(card.frets[string] ?? -1);
    if (fret <= 0) output += textAt(xString - 3, gridTop + 8, fret < 0 ? "x" : "o", 9);
    else {
      const row = Math.max(0.5, Math.min(3.5, fret - base + 0.5));
      const y = gridTop - (gridTop - gridBottom) * row / 4;
      output += `0 g ${xString - 3} ${y - 3} 6 6 re f 0 G\n`;
    }
  }
  if (base > 1) output += textAt(x + 5, gridTop - 12, String(base), 8);
  output += textAt(x + 12, top - 186, `Frets: ${card.frets.map((fret) => fret < 0 ? "x" : fret).join(" ")}`, 9);
  output += textAt(x + 12, top - 201, `Tones: ${card.tones ?? "not listed"}`, 9);
  return output;
}

/** Create a small, dependency-free vector PDF for explicit chart export. */
export function buildChordChartPdf(input: { title: string; subtitle?: string; cards: readonly PdfChordCard[]; paperSize?: "letter" | "a4"; columns?: 2 | 3; margin?: "narrow" | "normal" | "wide"; compact?: boolean }) {
  const cards = input.cards.slice(0, 80);
  const pageWidth = input.paperSize === "a4" ? 595 : 612;
  const pageHeight = input.paperSize === "a4" ? 842 : 792;
  const margin = input.margin === "narrow" ? 24 : input.margin === "wide" ? 54 : 36;
  const columns = input.columns === 3 ? 3 : 2;
  const rows = input.compact ? 3 : 2;
  const cardsPerPage = columns * rows;
  const pages = Math.max(1, Math.ceil(cards.length / cardsPerPage));
  const objects: string[] = [];
  objects[1] = "<< /Type /Catalog /Pages 2 0 R >>";
  const pageRefs = Array.from({ length: pages }, (_, index) => `${4 + index * 2} 0 R`).join(" ");
  objects[2] = `<< /Type /Pages /Kids [${pageRefs}] /Count ${pages} >>`;
  objects[3] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>";
  for (let pageIndex = 0; pageIndex < pages; pageIndex += 1) {
    const pageId = 4 + pageIndex * 2;
    const contentId = pageId + 1;
    let content = textAt(margin, pageHeight - margin, input.title, 18);
    content += textAt(margin, pageHeight - margin - 16, input.subtitle ?? "Chord chart", 9);
    content += textAt(pageWidth - margin - 30, pageHeight - margin, `${pageIndex + 1}/${pages}`, 9);
    const pageCards = cards.slice(pageIndex * cardsPerPage, pageIndex * cardsPerPage + cardsPerPage);
    const cardGapX = 10, cardGapY = 10;
    const usableWidth = pageWidth - margin * 2 - cardGapX * (columns - 1);
    const cardWidth = usableWidth / columns;
    const cardAreaTop = pageHeight - margin - 38;
    const usableHeight = cardAreaTop - margin - cardGapY * (rows - 1);
    const cardHeight = usableHeight / rows;
    pageCards.forEach((card, index) => {
      const column = index % columns;
      const row = Math.floor(index / columns);
      const x = margin + column * (cardWidth + cardGapX);
      const bottom = margin + (rows - 1 - row) * (cardHeight + cardGapY);
      content += cardDrawing(card, x, bottom, cardWidth, cardHeight);
    });
    const length = new TextEncoder().encode(content).length;
    objects[pageId] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /Font << /F1 3 0 R >> >> /Contents ${contentId} 0 R >>`;
    objects[contentId] = `<< /Length ${length} >>\nstream\n${content}endstream`;
  }
  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [0];
  for (let id = 1; id < objects.length; id += 1) {
    offsets[id] = pdf.length;
    pdf += `${id} 0 obj\n${objects[id]}\nendobj\n`;
  }
  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objects.length}\n0000000000 65535 f \n`;
  for (let id = 1; id < objects.length; id += 1) pdf += `${String(offsets[id]).padStart(10, "0")} 00000 n \n`;
  pdf += `trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return new TextEncoder().encode(pdf);
}
