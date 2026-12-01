// The PDF a SAMPLE (demo) certificate or document downloads as. Sample rows never carry a file (migration 034 forbids it), so nothing
// that looks like a real certificate is ever stored or served: this one-page PDF is generated on request and says, in large letters
// across the page and in a banner at the top, "SAMPLE – NOT A VALID CERTIFICATE". Plain PDF 1.4 with the standard Helvetica fonts;
// no library. Pure: the same input gives the same bytes.

export type SamplePdf = { kind: "certificate" | "document"; title: string; name: string; issuer: string; date: string };
export const SAMPLE_WATERMARK = "SAMPLE – NOT A VALID CERTIFICATE";

// WinAnsiEncoding bytes for the few characters beyond ASCII that the texts may hold; anything else unknown becomes "?".
const WIN_ANSI: Record<string, number> = { "–": 0x96, "—": 0x97, "‘": 0x91, "’": 0x92, "“": 0x93, "”": 0x94, "•": 0x95, "·": 0xb7, "…": 0x85 };
function pdfText(s: string, max: number): string {
  const clipped = Array.from(s.replace(/[\r\n\t]+/g, " ").trim());
  const short = clipped.length > max ? [...clipped.slice(0, max - 1), "…"] : clipped;
  let out = "";
  for (const ch of short) {
    const code = ch.codePointAt(0) ?? 63;
    const byte = code >= 0x20 && code < 0x7f ? code : WIN_ANSI[ch] ?? (code >= 0xa0 && code <= 0xff ? code : 63);
    const c = String.fromCharCode(byte);
    out += c === "\\" || c === "(" || c === ")" ? "\\" + c : c;
  }
  return out;
}

const line = (font: "F1" | "F2", size: number, x: number, y: number, rgb: string, s: string, max = 70) =>
  `BT /${font} ${size} Tf ${rgb} rg 1 0 0 1 ${x} ${y} Tm (${pdfText(s, max)}) Tj ET`;

export function samplePdf(p: SamplePdf): Buffer {
  const heading = p.kind === "certificate" ? "Certificate" : "Sample document";
  const footer = p.kind === "certificate"
    ? "Sample data for a demonstration of the RoboValley Student Dashboard. This is not a certificate and proves nothing."
    : "Sample data for a demonstration of the RoboValley Student Dashboard. Made-up content, not a real document.";
  const content = [
    "q 0.80 0.84 0.88 RG 2 w 30 30 782 535 re S Q", // the frame
    // the watermark, diagonal and translucent, over the whole page
    "q /G1 gs BT /F2 40 Tf 0.75 0.10 0.10 rg 0.866 0.5 -0.5 0.866 95 85 Tm (" + pdfText(SAMPLE_WATERMARK, 60) + ") Tj ET Q",
    line("F2", 14, 60, 520, "0.75 0.10 0.10", SAMPLE_WATERMARK),
    line("F2", 34, 60, 440, "0.07 0.13 0.23", heading),
    line("F1", 22, 60, 398, "0.07 0.13 0.23", p.title, 60),
    line("F1", 16, 60, 352, "0.20 0.24 0.30", p.kind === "certificate" ? `Presented to ${p.name}` : `Prepared by ${p.name}`, 60),
    line("F1", 13, 60, 322, "0.30 0.34 0.40", `${p.issuer} · ${p.date}`, 80),
    line("F1", 10, 60, 60, "0.40 0.44 0.50", footer, 120),
  ].join("\n");

  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 842 595] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> /ExtGState << /G1 6 0 R >> >> /Contents 7 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>",
    "<< /Type /ExtGState /ca 0.18 /CA 0.18 >>",
    `<< /Length ${Buffer.byteLength(content, "latin1")} >>\nstream\n${content}\nendstream`,
    `<< /Title (${pdfText(SAMPLE_WATERMARK, 60)}) /Producer (RoboValley Student Dashboard) >>`,
  ];
  let body = "%PDF-1.4\n%\xe2\xe3\xcf\xd3\n";
  const offsets: number[] = [];
  objects.forEach((o, i) => {
    offsets.push(Buffer.byteLength(body, "latin1"));
    body += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = Buffer.byteLength(body, "latin1");
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const off of offsets) body += `${String(off).padStart(10, "0")} 00000 n \n`;
  body += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info ${objects.length} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(body, "latin1");
}
