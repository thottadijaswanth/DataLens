export const ACCEPTED_EXTENSIONS = ['.csv', '.xlsx', '.xls'] as const;

export const FILE_INPUT_ACCEPT = [
  '.csv',
  '.xlsx',
  '.xls',
  'text/csv',
  'text/comma-separated-values',
  'application/csv',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/octet-stream',
  'text/plain',
].join(',');

const MIME_TO_FALLBACK_EXT: Record<string, string> = {
  'text/csv': '.csv',
  'text/comma-separated-values': '.csv',
  'application/csv': '.csv',
  'application/x-csv': '.csv',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': '.xlsx',
  'application/vnd.ms-excel': '.xls',
};

/**
 * Resolve an effective filename for upload. If an Android content provider supplies
 * a display name without an extension but reports an explicit CSV/Excel MIME type,
 * append the matching extension cleanly; otherwise preserve the trimmed filename.
 */
export function resolveUploadFilename(file: File): string {
  const trimmed = file.name.trim() || 'dataset';
  const lower = trimmed.toLowerCase();
  if (ACCEPTED_EXTENSIONS.some((ext) => lower.endsWith(ext))) {
    return trimmed;
  }

  const hasAnyExtension = /\.[a-z0-9]{1,8}$/i.test(lower);
  if (!hasAnyExtension) {
    const mime = (file.type || '').toLowerCase().split(';')[0].trim();
    const fallbackExt = MIME_TO_FALLBACK_EXT[mime];
    if (fallbackExt) {
      return `${trimmed}${fallbackExt}`;
    }
  }

  return trimmed;
}

/**
 * Validate a user-selected dataset file using extension-first checks so Android
 * browsers reporting non-standard CSV MIME types (e.g. text/plain,
 * application/octet-stream, application/vnd.ms-excel, or empty string) succeed,
 * while unsupported formats like .txt or .json are still rejected.
 */
export function validateDatasetFile(file: File, maxUploadSizeMb: number): string | null {
  const resolvedName = resolveUploadFilename(file);
  const lowerName = resolvedName.toLowerCase();
  const hasValidExt = ACCEPTED_EXTENSIONS.some((ext) => lowerName.endsWith(ext));

  if (!hasValidExt) {
    return `Unsupported file format for "${file.name}". Please select a CSV, XLSX, or XLS file.`;
  }

  if (file.size === 0) {
    return `"${file.name}" is empty (0 bytes) and cannot be analyzed.`;
  }

  const maxBytes = maxUploadSizeMb * 1024 * 1024;
  if (file.size > maxBytes) {
    const actualMb = (file.size / (1024 * 1024)).toFixed(1);
    return `File size (${actualMb} MB) exceeds the configured ${maxUploadSizeMb} MB limit. DataLens never silently truncates datasets.`;
  }

  return null;
}
