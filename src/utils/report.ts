/** PDF export (English, because the built-in PDF fonts cannot draw Devanagari). */
export interface ReportSection { heading: string; lines: string[] }
export interface ReportProvenance {
  source: string;
  station?: string;
  measuredAt: string;
  retrievedAt: string;
  standard?: string;
}

const clean = (s: string) =>
  s.replace(/[₀-₉]/g, (d) => String(d.charCodeAt(0) - 0x2080)).replace(/[→]/g, '->').replace(/[−]/g, '-').replace(/[✓•]/g, '-').replace(/[^\x20-\x7E -ÿ–—‘’“”]/g, '');

export async function downloadReport(
  title: string,
  subtitle: string[],
  sections: ReportSection[],
  filename: string,
  provenance?: ReportProvenance,
) {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  let y = 18;
  const write = (text: string, size: number, bold = false, gap = 1.5) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal').setFontSize(size);
    for (const line of doc.splitTextToSize(clean(text), 178) as string[]) {
      if (y > 282) { doc.addPage(); y = 18; }
      doc.text(line, 16, y);
      y += size * 0.45;
    }
    y += gap;
  };
  write(title, 18, true, 3);
  if (provenance) {
    write(
      `Source: ${provenance.source}${provenance.station ? ` | Station: ${provenance.station}` : ''}${provenance.standard ? ` | Standard: ${provenance.standard}` : ''}`,
      9,
      true,
    );
    write(`Measured / Valid at: ${provenance.measuredAt} | Retrieved at: ${provenance.retrievedAt}`, 9, false, 2);
  }
  subtitle.forEach((s) => write(s, 10));
  for (const s of sections) {
    y += 3;
    write(s.heading, 13, true, 2);
    s.lines.forEach((l) => write(l, 10));
  }
  y += 4;
  write('General environmental guidance, not medical advice. No action fully prevents exposure.', 9);
  doc.save(filename);
}
