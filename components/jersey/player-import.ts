import { JERSEY_SIZES, type JerseyPlayer, type JerseySizeOption } from "@/lib/custom-jersey";

/**
 * Reads a player list pasted from Excel / Google Sheets (tab separated) or a
 * CSV file: one player per line, columns NAME, NUMBER, SIZE in any order when
 * there is a header row, otherwise in that order. Missing size = M.
 */

const NAME_PATTERN = /^[A-Z .'-]*$/;
const SIZE_ALIASES: Record<string, JerseySizeOption> = { "2XL": "XXL", XXXL: "XXL", "3XL": "XXL" };

export type ImportResult = { players: JerseyPlayer[]; skipped: { line: number; text: string; reason: string }[] };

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

function parseSize(value: string): JerseySizeOption | null {
  const size = value.toUpperCase().replace(/\s/g, "");
  if (!size) return "M";
  if ((JERSEY_SIZES as readonly string[]).includes(size)) return size as JerseySizeOption;
  return SIZE_ALIASES[size] ?? null;
}

export function parsePlayerList(text: string): ImportResult {
  const lines = text.replace(/^﻿/, "").split(/\r?\n/);
  const players: JerseyPlayer[] = [];
  const skipped: ImportResult["skipped"] = [];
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
    const name = cell(columns.name).toUpperCase().replace(/\s+/g, " ");
    const number = cell(columns.number).replace(/^#/, "");
    const size = parseSize(cell(columns.size));
    const reason =
      !NAME_PATTERN.test(name) ? "name can use letters, spaces, . ' - only"
      : name.length > 15 ? "name is longer than 15 letters"
      : !/^\d{0,2}$/.test(number) ? "number must be 0–99"
      : !size ? `unknown size "${cell(columns.size)}"`
      : !name && !number ? "no name or number"
      : null;
    if (reason) skipped.push({ line: index + 1, text: line.trim(), reason });
    else players.push({ name, number, size: size! });
  });

  return { players, skipped };
}
