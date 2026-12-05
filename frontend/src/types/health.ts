export interface DatabaseStatus {
  connected: boolean;
  engine: string;
}

export interface StorageStatus {
  writable: boolean;
  max_upload_size_mb: number;
}

export interface HealthResponse {
  status: string;
  service: string;
  version: string;
  environment: string;
  phase: string;
  timestamp: string;
  database: DatabaseStatus;
  storage: StorageStatus;
}
