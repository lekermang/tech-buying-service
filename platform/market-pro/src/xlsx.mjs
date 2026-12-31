import zlib from "node:zlib";
import { parseCsv, parseSpreadsheetXml } from "./parser.mjs";

function inflate(buf, method) {
  if (method === 0) return buf;
  if (method === 8) return zlib.inflateRawSync(buf);
  throw new Error("unsupported_zip_method");
}

export function unzipEntries(buffer) {
  const buf = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
  const entries = {};
  let offset = 0;
  while (offset + 30 <= buf.length) {
    if (buf.readUInt32LE(offset) !== 0x04034b50) break;
    const method = buf.readUInt16LE(offset + 8);
    const compSize = buf.readUInt32LE(offset + 18);
    const nameLen = buf.readUInt16LE(offset + 26);
    const extraLen = buf.readUInt16LE(offset + 28);
    const name = buf.slice(offset + 30, offset + 30 + nameLen).toString("utf8");
    const start = offset + 30 + nameLen + extraLen;
    const data = buf.slice(start, start + compSize);
    entries[name] = inflate(data, method).toString("utf8");
    offset = start + compSize;
  }
  return entries;
}

function sharedStrings(xml) {
  if (!xml) return [];
  return [...xml.matchAll(/<si[\s\S]*?<\/si>/g)].map((block) =>
    [...block[0].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((m) => m[1]).join(""),
  );
}

function sheetToCsv(xml, strings) {
  const rows = [];
  for (const row of xml.matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)) {
    const cells = [];
    for (const cell of row[1].matchAll(/<c([^>]*)>([\s\S]*?)<\/c>/g)) {
      const attrs = cell[1];
      const body = cell[2];
      const raw = (body.match(/<v>([\s\S]*?)<\/v>/) || [])[1] || "";
      const inline = (body.match(/<t[^>]*>([\s\S]*?)<\/t>/) || [])[1] || "";
      if (/t="s"/.test(attrs)) cells.push(strings[Number(raw)] || "");
      else cells.push(inline || raw);
    }
    if (cells.some(Boolean)) rows.push(cells.join(","));
  }
  return rows.join("\n");
}

export function parseXlsx(buffer) {
  const entries = unzipEntries(buffer);
  const sheet = entries["xl/worksheets/sheet1.xml"] || entries["xl/worksheets/sheet.xml"];
  if (!sheet) {
    const xml = Object.values(entries).find((text) => text.includes("<worksheet") || text.includes("<row"));
    if (!xml) return [];
    return parseSpreadsheetXml(xml);
  }
  const csv = sheetToCsv(sheet, sharedStrings(entries["xl/sharedStrings.xml"]));
  return parseCsv(csv);
}
