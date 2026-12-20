/**
 * Low-level CSV text parser. Input is raw CSV text or one line; output is
 * string cells. No money, dates, database, or DOM rules live here.
 */

export interface ParsedCsv {
  headers: string[];
  rows: string[][];
}

/**
 * Split one CSV record while respecting quoted commas, escaped quotes, and
 * newlines inside quotes. Returns an empty cell for a missing trailing value.
 */
export function parseCsvLine(line: string): string[] {
  const values: string[] = [];
  let value: string = '';
  let inQuotes: boolean = false;

  for (let i = 0; i < line.length; i += 1) {
    const char: string = line[i];

    if (inQuotes) {
      if (char === '"' && line[i + 1] === '"') {
        value += '"';
        i += 1;
      } else if (char === '"') {
        inQuotes = false;
      } else {
        value += char;
      }
      continue;
    }

    if (char === '"') {
      inQuotes = true;
    } else if (char === ',') {
      values.push(value.trim());
      value = '';
    } else {
      value += char;
    }
  }

  values.push(value.trim());
  return values;
}

/**
 * Split CSV text into records. Quoted fields may span lines; blank physical
 * lines are ignored. The caller decides which record is the header row.
 */
export function parseCsv(text: string): ParsedCsv {
  const records: string[][] = [];
  let record: string[] = [];
  let value: string = '';
  let inQuotes: boolean = false;
  let hasContent: boolean = false;

  const endValue = (): void => {
    record.push(value.trim());
    value = '';
  };

  const endRecord = (): void => {
    if (!hasContent && record.length === 0 && value.trim() === '') return;
    endValue();
    if (record.some((field: string): boolean => field.length > 0)) {
      records.push(record);
    }
    record = [];
    hasContent = false;
  };

  for (let i = 0; i < text.length; i += 1) {
    const char: string = text[i];

    if (inQuotes) {
      hasContent = true;
      if (char === '"' && text[i + 1] === '"') {
        value += '"';
        i += 1;
      } else if (char === '"') {
        inQuotes = false;
      } else {
        value += char;
      }
      continue;
    }

    if (char === '"') {
      hasContent = true;
      inQuotes = true;
    } else if (char === ',') {
      hasContent = true;
      endValue();
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[i + 1] === '\n') i += 1;
      endRecord();
    } else {
      hasContent = true;
      value += char;
    }
  }

  endRecord();
  return {
    headers: records[0] ?? [],
    rows: records.slice(1),
  };
}
