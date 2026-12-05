import type { ExportFormat, ReportSummaryResponse } from '../types/reports';
import type {
  MLTrainRequest,
  MLTrainResponse,
  StatisticsRequest,
  StatisticsResponse,
} from '../types/advanced';
import type {
  ChartRequest,
  InsightsResponse,
  VisualizationResponse,
} from '../types/analytics';
import type {
  CleaningApplyResponse,
  CleaningHistoryResponse,
  CleaningPreviewResponse,
  CleaningRequest,
  OutlierMethod,
  QualityAnalysisResponse,
} from '../types/cleaning';
import type {
  DatasetDetailResponse,
  DatasetListResponse,
  DatasetPreview,
} from '../types/dataset';
import type { HealthResponse } from '../types/health';

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? '';

async function parseErrorMessage(response: Response, fallback: string): Promise<string> {
  try {
    const data = (await response.json()) as { detail?: string };
    if (data.detail) {
      return data.detail;
    }
  } catch {
    // Ignore non-JSON error body
  }
  return `${fallback} (HTTP ${response.status})`;
}

export async function fetchHealth(signal?: AbortSignal): Promise<HealthResponse> {
  const response = await fetch(`${API_BASE_URL}/api/health`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal,
  });

  if (!response.ok) {
    throw new Error(`Health check failed with status ${response.status}`);
  }

  return (await response.json()) as HealthResponse;
}

export async function fetchDatasets(signal?: AbortSignal): Promise<DatasetListResponse> {
  const response = await fetch(`${API_BASE_URL}/api/datasets`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal,
  });

  if (!response.ok) {
    throw new Error(await parseErrorMessage(response, 'Failed to load datasets'));
  }

  return (await response.json()) as DatasetListResponse;
}

export async function fetchDatasetDetail(
  datasetId: string,
  page = 1,
  pageSize = 25,
  signal?: AbortSignal
): Promise<DatasetDetailResponse> {
  const params = new URLSearchParams({
    page: String(page),
    page_size: String(pageSize),
  });
  const response = await fetch(`${API_BASE_URL}/api/datasets/${datasetId}?${params}`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal,
  });

  if (!response.ok) {
    throw new Error(await parseErrorMessage(response, 'Failed to load dataset profile'));
  }

  return (await response.json()) as DatasetDetailResponse;
}

export async function fetchDatasetPreview(
  datasetId: string,
  page: number,
  pageSize: number,
  signal?: AbortSignal
): Promise<DatasetPreview> {
  const params = new URLSearchParams({
    page: String(page),
    page_size: String(pageSize),
  });
  const response = await fetch(`${API_BASE_URL}/api/datasets/${datasetId}/preview?${params}`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal,
  });

  if (!response.ok) {
    throw new Error(await parseErrorMessage(response, 'Failed to load dataset preview'));
  }

  return (await response.json()) as DatasetPreview;
}

export async function selectDatasetSheet(
  datasetId: string,
  sheetName: string,
  hasHeader: boolean
): Promise<DatasetDetailResponse> {
  const response = await fetch(`${API_BASE_URL}/api/datasets/${datasetId}/select-sheet`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({ sheet_name: sheetName, has_header: hasHeader }),
  });

  if (!response.ok) {
    throw new Error(await parseErrorMessage(response, 'Failed to switch Excel sheet'));
  }

  return (await response.json()) as DatasetDetailResponse;
}

export async function deleteDataset(datasetId: string): Promise<void> {
  const response = await fetch(`${API_BASE_URL}/api/datasets/${datasetId}`, {
    method: 'DELETE',
    headers: { Accept: 'application/json' },
  });

  if (!response.ok) {
    throw new Error(await parseErrorMessage(response, 'Failed to delete dataset'));
  }
}

export async function fetchQualityAnalysis(
  datasetId: string,
  outlierMethod: OutlierMethod = 'iqr',
  zThreshold = 3.0,
  signal?: AbortSignal
): Promise<QualityAnalysisResponse> {
  const params = new URLSearchParams({
    outlier_method: outlierMethod,
    z_threshold: String(zThreshold),
  });
  const response = await fetch(`${API_BASE_URL}/api/datasets/${datasetId}/quality?${params}`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal,
  });

  if (!response.ok) {
    throw new Error(await parseErrorMessage(response, 'Failed to analyze data quality'));
  }

  return (await response.json()) as QualityAnalysisResponse;
}

export async function fetchCleaningHistory(
  datasetId: string,
  outlierMethod: OutlierMethod = 'iqr',
  zThreshold = 3.0,
  signal?: AbortSignal
): Promise<CleaningHistoryResponse> {
  const params = new URLSearchParams({
    outlier_method: outlierMethod,
    z_threshold: String(zThreshold),
  });
  const response = await fetch(
    `${API_BASE_URL}/api/datasets/${datasetId}/cleaning-history?${params}`,
    {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal,
    }
  );

  if (!response.ok) {
    throw new Error(await parseErrorMessage(response, 'Failed to load cleaning history'));
  }

  return (await response.json()) as CleaningHistoryResponse;
}

export async function previewCleaningOperation(
  datasetId: string,
  payload: CleaningRequest,
  outlierMethod: OutlierMethod = 'iqr',
  zThreshold = 3.0
): Promise<CleaningPreviewResponse> {
  const params = new URLSearchParams({
    outlier_method: outlierMethod,
    z_threshold: String(zThreshold),
  });
  const response = await fetch(
    `${API_BASE_URL}/api/datasets/${datasetId}/clean/preview?${params}`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(payload),
    }
  );

  if (!response.ok) {
    throw new Error(await parseErrorMessage(response, 'Failed to preview cleaning operation'));
  }

  return (await response.json()) as CleaningPreviewResponse;
}

export async function applyCleaningOperation(
  datasetId: string,
  payload: CleaningRequest,
  outlierMethod: OutlierMethod = 'iqr',
  zThreshold = 3.0
): Promise<CleaningApplyResponse> {
  const params = new URLSearchParams({
    outlier_method: outlierMethod,
    z_threshold: String(zThreshold),
  });
  const response = await fetch(`${API_BASE_URL}/api/datasets/${datasetId}/clean?${params}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    throw new Error(await parseErrorMessage(response, 'Failed to apply cleaning operation'));
  }

  return (await response.json()) as CleaningApplyResponse;
}

export async function undoCleaningStep(
  datasetId: string,
  outlierMethod: OutlierMethod = 'iqr',
  zThreshold = 3.0
): Promise<CleaningApplyResponse> {
  const params = new URLSearchParams({
    outlier_method: outlierMethod,
    z_threshold: String(zThreshold),
  });
  const response = await fetch(`${API_BASE_URL}/api/datasets/${datasetId}/clean/undo?${params}`, {
    method: 'POST',
    headers: { Accept: 'application/json' },
  });

  if (!response.ok) {
    throw new Error(await parseErrorMessage(response, 'Failed to undo cleaning step'));
  }

  return (await response.json()) as CleaningApplyResponse;
}

export async function redoCleaningStep(
  datasetId: string,
  outlierMethod: OutlierMethod = 'iqr',
  zThreshold = 3.0
): Promise<CleaningApplyResponse> {
  const params = new URLSearchParams({
    outlier_method: outlierMethod,
    z_threshold: String(zThreshold),
  });
  const response = await fetch(`${API_BASE_URL}/api/datasets/${datasetId}/clean/redo?${params}`, {
    method: 'POST',
    headers: { Accept: 'application/json' },
  });

  if (!response.ok) {
    throw new Error(await parseErrorMessage(response, 'Failed to redo cleaning step'));
  }

  return (await response.json()) as CleaningApplyResponse;
}

export async function resetCleaningDataset(
  datasetId: string,
  outlierMethod: OutlierMethod = 'iqr',
  zThreshold = 3.0
): Promise<CleaningApplyResponse> {
  const params = new URLSearchParams({
    outlier_method: outlierMethod,
    z_threshold: String(zThreshold),
  });
  const response = await fetch(`${API_BASE_URL}/api/datasets/${datasetId}/clean/reset?${params}`, {
    method: 'POST',
    headers: { Accept: 'application/json' },
  });

  if (!response.ok) {
    throw new Error(await parseErrorMessage(response, 'Failed to reset dataset'));
  }

  return (await response.json()) as CleaningApplyResponse;
}

export async function rejectCleaningRecommendation(
  datasetId: string,
  recommendationId: string
): Promise<void> {
  const response = await fetch(
    `${API_BASE_URL}/api/datasets/${datasetId}/recommendations/${encodeURIComponent(recommendationId)}/reject`,
    {
      method: 'POST',
      headers: { Accept: 'application/json' },
    }
  );

  if (!response.ok) {
    throw new Error(await parseErrorMessage(response, 'Failed to dismiss recommendation'));
  }
}

export async function fetchAutoVisualizations(
  datasetId: string,
  signal?: AbortSignal
): Promise<VisualizationResponse> {
  const response = await fetch(`${API_BASE_URL}/api/datasets/${datasetId}/visualizations`, {
    method: 'POST',
    headers: { Accept: 'application/json' },
    signal,
  });

  if (!response.ok) {
    throw new Error(await parseErrorMessage(response, 'Failed to generate visualizations'));
  }

  return (await response.json()) as VisualizationResponse;
}

export async function buildCustomVisualization(
  datasetId: string,
  request: ChartRequest
): Promise<VisualizationResponse> {
  const response = await fetch(`${API_BASE_URL}/api/datasets/${datasetId}/visualizations`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(request),
  });

  if (!response.ok) {
    throw new Error(await parseErrorMessage(response, 'Failed to generate custom chart'));
  }

  return (await response.json()) as VisualizationResponse;
}

export async function fetchDatasetInsights(
  datasetId: string,
  signal?: AbortSignal
): Promise<InsightsResponse> {
  const response = await fetch(`${API_BASE_URL}/api/datasets/${datasetId}/insights`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal,
  });

  if (!response.ok) {
    throw new Error(await parseErrorMessage(response, 'Failed to generate insights'));
  }

  return (await response.json()) as InsightsResponse;
}

export async function runStatisticalAnalysis(
  datasetId: string,
  request?: StatisticsRequest,
  signal?: AbortSignal
): Promise<StatisticsResponse> {
  const response = await fetch(`${API_BASE_URL}/api/datasets/${datasetId}/statistics`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: request ? JSON.stringify(request) : undefined,
    signal,
  });

  if (!response.ok) {
    throw new Error(await parseErrorMessage(response, 'Statistical analysis failed'));
  }

  return (await response.json()) as StatisticsResponse;
}

export async function trainMLModels(
  datasetId: string,
  request: MLTrainRequest
): Promise<MLTrainResponse> {
  const response = await fetch(`${API_BASE_URL}/api/datasets/${datasetId}/ml/train`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(request),
  });

  if (!response.ok) {
    throw new Error(await parseErrorMessage(response, 'Machine learning training failed'));
  }

  return (await response.json()) as MLTrainResponse;
}

export async function fetchLatestMLResult(
  datasetId: string,
  signal?: AbortSignal
): Promise<MLTrainResponse | null> {
  const response = await fetch(`${API_BASE_URL}/api/datasets/${datasetId}/ml/latest`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal,
  });

  if (!response.ok) {
    throw new Error(await parseErrorMessage(response, 'Failed to load saved ML results'));
  }

  return (await response.json()) as MLTrainResponse | null;
}

export async function fetchReportSummary(
  datasetId: string,
  signal?: AbortSignal
): Promise<ReportSummaryResponse> {
  const response = await fetch(`${API_BASE_URL}/api/datasets/${datasetId}/reports/summary`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal,
  });

  if (!response.ok) {
    throw new Error(await parseErrorMessage(response, 'Failed to load report summary'));
  }

  return (await response.json()) as ReportSummaryResponse;
}

export async function downloadReportOrExport(
  datasetId: string,
  format: ExportFormat,
  fallbackFilename: string
): Promise<string> {
  const response = await fetch(
    `${API_BASE_URL}/api/datasets/${datasetId}/reports?format=${format}`,
    { method: 'GET' }
  );

  if (!response.ok) {
    throw new Error(await parseErrorMessage(response, `Failed to export ${format.toUpperCase()}`));
  }

  const disposition = response.headers.get('Content-Disposition') ?? '';
  const match = disposition.match(/filename="?([^"]+)"?/i);
  const filename = match?.[1] ?? fallbackFilename;

  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
  return filename;
}

export interface UploadDatasetOptions {
  hasHeader: boolean;
  sheetName?: string;
  filename?: string;
  onProgress?: (percent: number) => void;
}

export function uploadDataset(
  file: File,
  options: UploadDatasetOptions
): Promise<DatasetDetailResponse> {
  return new Promise((resolve, reject) => {
    const formData = new FormData();
    formData.append('file', file, options.filename ?? file.name);
    formData.append('has_header', String(options.hasHeader));
    if (options.sheetName) {
      formData.append('sheet_name', options.sheetName);
    }

    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${API_BASE_URL}/api/datasets/upload`);

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && options.onProgress) {
        const pct = Math.min(100, Math.round((event.loaded / event.total) * 100));
        options.onProgress(pct);
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const parsed = JSON.parse(xhr.responseText) as DatasetDetailResponse;
          resolve(parsed);
        } catch {
          reject(new Error('Invalid response received from server.'));
        }
        return;
      }

      try {
        const errPayload = JSON.parse(xhr.responseText) as { detail?: string };
        reject(new Error(errPayload.detail ?? `Upload failed (HTTP ${xhr.status})`));
      } catch {
        reject(new Error(`Upload failed (HTTP ${xhr.status})`));
      }
    };

    xhr.onerror = () => {
      reject(new Error('Network error occurred while uploading the file.'));
    };

    xhr.send(formData);
  });
}
