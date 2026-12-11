/**
 * A table as CSV for Excel (the client's QA 06.05): UTF-8 with a byte-order mark (Excel then reads
 * Hebrew), CRLF line ends, quoted cells. A cell that a spreadsheet would run as a formula (starting
 * with = + - @ or a tab) is prefixed with an apostrophe (CSV injection).
 */
export function toCsv(headers: string[], rows: Array<Array<string | number | null | undefined>>): Buffer {
  const cell = (value: string | number | null | undefined) => {
    if (value === null || value === undefined) return '';
    let text = String(value);
    if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
    return /[",\r\n]/.test(text) || text !== text.trim() ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const lines = [headers, ...rows].map((row) => row.map(cell).join(','));
  return Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from(lines.join('\r\n') + '\r\n', 'utf8')]);
}
