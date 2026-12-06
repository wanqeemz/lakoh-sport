// IMPORT SENARAI PEMAIN: baca teks yang ditampal (Excel/WhatsApp) menjadi nama, nombor dan saiz.
import { JERSEY_SIZES, type JerseyPlayer, type JerseySizeOption } from "@/lib/custom-jersey";

/**
 * Reads a player list pasted from Excel / Google Sheets (tab separated) or a
 * CSV file: one player per line, columns NAME, NUMBER, SIZE in any order when
 * there is a header row, otherwise in that order. Missing size = M.
 *
 * Nothing is dropped or changed silently: every line becomes a row the
 * customer reviews, and rows with problems say what to fix.
 */

const NAME_PATTERN = /^[A-Z .'-]*$/;
/** Other spellings of the sizes we make (never a different size). */
const SIZE_ALIASES: Record<string, JerseySizeOption> = {
  "2XL": "XXL",
  XXS: "XS",
  SMALL: "S",
  MEDIUM: "M",
  LARGE: "L",
  XLARGE: "XL",
  EXTRALARGE: "XL",
};

export type ImportRow = {
  key: string;
  /** Line number in the pasted text / file. */
  line: number;
  name: string;
  number: string;
  /** The size as typed, and the matching size (null when we don't make it). */
  sizeText: string;
  size: JerseySizeOption | null;
};

function splitRow(line: string): string[] {
  const separator = line.includes("\t") ? "\t" : line.includes(";") && !line.includes(",") ? ";" : ",";
  // Simple CSV quoting: "SMITH, JR" stays one cell.
  const cells: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (quoted && line[i + 1] === '"') {
        cell += '"';
        i++;
      } else quoted = !quoted;
    } else if (ch === separator && !quoted) {
      cells.push(cell);
      cell = "";
    } else cell += ch;
  }
  cells.push(cell);
  return cells.map((value) => value.trim());
}

function headerColumns(cells: string[]) {
  const find = (...names: string[]) => cells.findIndex((cell) => names.includes(cell.toLowerCase().replace(/[^a-z]/g, "")));
  const name = find("name", "nama", "player", "pemain");
  const number = find("number", "no", "num", "nombor", "nomborjersi");
  const size = find("size", "saiz");
  return name >= 0 || number >= 0 || size >= 0 ? { name, number, size } : null;
}

// Tukar teks saiz (contoh 'm', 'Medium') kepada kod saiz.
export function parseSize(value: string): JerseySizeOption | null {
  const size = value.toUpperCase().replace(/[\s-]/g, "");
  if (!size) return "M";
  if ((JERSEY_SIZES as readonly string[]).includes(size)) return size as JerseySizeOption;
  // Children by age: "8", "K8", "KIDS 8", "8YRS", "8 tahun"; odd ages go up to the next size.
  const age = /^(?:K|KID|KIDS|AGE|BUDAK)?(d{1,2})(?:Y|YR|YRS|YEAR|YEARS|T|TAHUN)?$/.exec(size);
  if (age) {
    const years = Number(age[1]);
    if (years >= 2 && years <= 14) return `${Math.max(4, years + (years % 2))}Y` as JerseySizeOption;
  }
  return SIZE_ALIASES[size] ?? null;
}

/** Every non-empty line of the list as a row (the header row, if any, is left out). */
// Pecahkan teks kepada baris pemain.
export function parsePlayerRows(text: string): ImportRow[] {
  const lines = text.replace(/^﻿/, "").split(/\r?\n/);
  const rows: ImportRow[] = [];
  let columns = { name: 0, number: 1, size: 2 };
  let first = true;

  lines.forEach((line, index) => {
    if (!line.trim()) return;
    const cells = splitRow(line);
    if (first) {
      first = false;
      const header = headerColumns(cells);
      if (header) {
        columns = header;
        return;
      }
    }
    const cell = (i: number) => (i >= 0 ? cells[i] ?? "" : "");
    const sizeText = cell(columns.size);
    rows.push({
      key: `${index}-${Math.random().toString(36).slice(2, 7)}`,
      line: index + 1,
      name: cell(columns.name).toUpperCase().replace(/\s+/g, " "),
      number: cell(columns.number).replace(/^#/, ""),
      sizeText,
      size: parseSize(sizeText),
    });
  });

  return rows;
}

/** What is wrong with a row (empty = ready). Names and numbers are only checked when they are printed. */
// Senarai masalah dalam satu baris (contoh: saiz tidak sah).
export function rowProblems(row: ImportRow, withNames: boolean): string[] {
  const problems: string[] = [];
  if (withNames) {
    if (!NAME_PATTERN.test(row.name)) problems.push("Name: letters, spaces and . ' - only");
    else if (row.name.length > 15) problems.push(`Name is ${row.name.length} letters (max 15)`);
    if (!/^\d*$/.test(row.number)) problems.push("Number: digits only");
    else if (row.number.length > 2) problems.push(`Number "${row.number}" has ${row.number.length} digits (max 2, 0–99)`);
  }
  if (!row.size) problems.push(`Size "${row.sizeText}" is not available (${JERSEY_SIZES.join(", ")})`);
  return problems;
}

/** Numbers used by more than one row (allowed, but usually a typo). */
// Cari nombor jersi yang berulang.
export function duplicateNumbers(rows: ImportRow[]): Set<string> {
  const seen = new Set<string>();
  const twice = new Set<string>();
  for (const row of rows) {
    if (!row.number) continue;
    const key = String(Number(row.number));
    if (seen.has(key)) twice.add(key);
    seen.add(key);
  }
  return twice;
}

export function rowToPlayer(row: ImportRow, withNames: boolean): JerseyPlayer {
  return withNames
    ? { name: row.name.trim(), number: row.number, size: row.size ?? "M" }
    : { name: "", number: "", size: row.size ?? "M" };
}
