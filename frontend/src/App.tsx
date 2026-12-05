import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { LoadingSkeletonPanel } from './components/ui';
import { AppLayout } from './layouts/AppLayout';
import { DatasetsPage } from './pages/DatasetsPage';
import { NewAnalysisPage } from './pages/NewAnalysisPage';
import { OverviewPage } from './pages/OverviewPage';
import { SettingsPage } from './pages/SettingsPage';
import {
  deleteDataset,
  fetchDatasetDetail,
  fetchDatasets,
  fetchHealth,
} from './services/api';
import type { DatasetDetailResponse, DatasetListResponse } from './types/dataset';
import type { HealthResponse } from './types/health';
import type { NavSectionId, OperatingMode, ThemeMode } from './types/navigation';

const DataCleaningPage = lazy(() =>
  import('./pages/DataCleaningPage').then((m) => ({ default: m.DataCleaningPage }))
);
const VisualizationsPage = lazy(() =>
  import('./pages/VisualizationsPage').then((m) => ({ default: m.VisualizationsPage }))
);
const MachineLearningPage = lazy(() =>
  import('./pages/MachineLearningPage').then((m) => ({ default: m.MachineLearningPage }))
);
const ReportsPage = lazy(() =>
  import('./pages/ReportsPage').then((m) => ({ default: m.ReportsPage }))
);

const THEME_STORAGE_KEY = 'datalens.ui_theme';
const MODE_STORAGE_KEY = 'datalens.mode';

function getInitialTheme(): ThemeMode {
  const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
  return saved === 'light' ? 'light' : 'midnight';
}

function getInitialMode(): OperatingMode {
  const saved = window.localStorage.getItem(MODE_STORAGE_KEY);
  return saved === 'expert' ? 'expert' : 'automatic';
}

export function App() {
  const [activeSection, setActiveSection] = useState<NavSectionId>('overview');
  const [operatingMode, setOperatingMode] = useState<OperatingMode>(getInitialMode);
  const [theme, setTheme] = useState<ThemeMode>(getInitialTheme);

  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [healthLoading, setHealthLoading] = useState<boolean>(true);
  const [healthError, setHealthError] = useState<string | null>(null);

  const [datasetList, setDatasetList] = useState<DatasetListResponse | null>(null);
  const [datasetsLoading, setDatasetsLoading] = useState<boolean>(false);
  const [activeDataset, setActiveDataset] = useState<DatasetDetailResponse | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'light') {
      root.classList.remove('dark');
      root.classList.add('theme-light');
    } else {
      root.classList.remove('theme-light');
      root.classList.add('dark');
    }
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  }, [theme]);

  useEffect(() => {
    window.localStorage.setItem(MODE_STORAGE_KEY, operatingMode);
  }, [operatingMode]);

  const loadHealth = useCallback(async (signal?: AbortSignal) => {
    setHealthLoading(true);
    setHealthError(null);
    try {
      const data = await fetchHealth(signal);
      setHealth(data);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
      const message =
        err instanceof Error ? err.message : 'Unable to reach DataLens backend API.';
      setHealthError(message);
      setHealth(null);
    } finally {
      setHealthLoading(false);
    }
  }, []);

  const loadDatasets = useCallback(async (signal?: AbortSignal) => {
    setDatasetsLoading(true);
    try {
      const list = await fetchDatasets(signal);
      setDatasetList(list);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
    } finally {
      setDatasetsLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void loadHealth(controller.signal);
    void loadDatasets(controller.signal);
    return () => controller.abort();
  }, [loadHealth, loadDatasets]);

  const handleDatasetLoaded = (detail: DatasetDetailResponse) => {
    setActiveDataset(detail);
    void loadDatasets();
  };

  const handleOpenDataset = async (datasetId: string) => {
    const detail = await fetchDatasetDetail(datasetId);
    setActiveDataset(detail);
    setActiveSection('new-analysis');
  };

  const handleSelectDataset = async (datasetId: string) => {
    const detail = await fetchDatasetDetail(datasetId);
    setActiveDataset(detail);
  };

  const handleRefreshActiveDataset = async (datasetId: string) => {
    const detail = await fetchDatasetDetail(datasetId);
    setActiveDataset(detail);
    await loadDatasets();
  };

  const handleDeleteDataset = async (datasetId: string) => {
    await deleteDataset(datasetId);
    if (activeDataset?.dataset.id === datasetId) {
      setActiveDataset(null);
    }
    await loadDatasets();
  };

  const maxUploadSizeMb = health?.storage.max_upload_size_mb ?? 50;

  const renderContent = () => {
    if (activeSection === 'overview') {
      return (
        <OverviewPage
          operatingMode={operatingMode}
          health={health}
          healthLoading={healthLoading}
          healthError={healthError}
          datasetList={datasetList}
          onNavigate={setActiveSection}
          onOpenDataset={(id) => void handleOpenDataset(id)}
        />
      );
    }

    if (activeSection === 'new-analysis') {
      return (
        <NewAnalysisPage
          activeDataset={activeDataset}
          onDatasetLoaded={handleDatasetLoaded}
          onClearActiveDataset={() => setActiveDataset(null)}
          maxUploadSizeMb={maxUploadSizeMb}
          operatingMode={operatingMode}
        />
      );
    }

    if (activeSection === 'datasets') {
      return (
        <DatasetsPage
          datasets={datasetList?.datasets ?? []}
          loading={datasetsLoading}
          onOpenDataset={(id) => void handleOpenDataset(id)}
          onDeleteDataset={handleDeleteDataset}
          onStartNewAnalysis={() => {
            setActiveDataset(null);
            setActiveSection('new-analysis');
          }}
        />
      );
    }

    if (activeSection === 'cleaning') {
      return (
        <Suspense fallback={<LoadingSkeletonPanel label="Loading Data Cleaning workspace..." />}>
          <DataCleaningPage
            activeDataset={activeDataset}
            datasets={datasetList?.datasets ?? []}
            operatingMode={operatingMode}
            onSelectDataset={handleSelectDataset}
            onRefreshActiveDataset={handleRefreshActiveDataset}
            onStartNewAnalysis={() => {
              setActiveDataset(null);
              setActiveSection('new-analysis');
            }}
          />
        </Suspense>
      );
    }

    if (activeSection === 'visualizations') {
      return (
        <Suspense fallback={<LoadingSkeletonPanel label="Loading Visualizations workspace..." />}>
          <VisualizationsPage
            activeDataset={activeDataset}
            datasets={datasetList?.datasets ?? []}
            operatingMode={operatingMode}
            onSelectDataset={handleSelectDataset}
            onStartNewAnalysis={() => {
              setActiveDataset(null);
              setActiveSection('new-analysis');
            }}
          />
        </Suspense>
      );
    }

    if (activeSection === 'machine-learning') {
      return (
        <Suspense fallback={<LoadingSkeletonPanel label="Loading Machine Learning workspace..." />}>
          <MachineLearningPage
            activeDataset={activeDataset}
            datasets={datasetList?.datasets ?? []}
            operatingMode={operatingMode}
            onSelectDataset={handleSelectDataset}
            onStartNewAnalysis={() => {
              setActiveDataset(null);
              setActiveSection('new-analysis');
            }}
          />
        </Suspense>
      );
    }

    if (activeSection === 'reports') {
      return (
        <Suspense fallback={<LoadingSkeletonPanel label="Loading Reports workspace..." />}>
          <ReportsPage
            activeDataset={activeDataset}
            datasets={datasetList?.datasets ?? []}
            onSelectDataset={handleSelectDataset}
            onExportCompleted={() => loadDatasets()}
            onStartNewAnalysis={() => {
              setActiveDataset(null);
              setActiveSection('new-analysis');
            }}
          />
        </Suspense>
      );
    }

    return (
      <SettingsPage
        theme={theme}
        onChangeTheme={setTheme}
        operatingMode={operatingMode}
        onChangeMode={setOperatingMode}
        health={health}
        healthLoading={healthLoading}
        healthError={healthError}
        onRefreshHealth={() => void loadHealth()}
      />
    );
  };

  return (
    <AppLayout
      activeSection={activeSection}
      onSelectSection={setActiveSection}
      operatingMode={operatingMode}
      onChangeMode={setOperatingMode}
      theme={theme}
      onChangeTheme={setTheme}
      datasets={datasetList?.datasets ?? []}
      activeDatasetName={activeDataset?.dataset.name ?? null}
      onOpenDataset={(id) => void handleOpenDataset(id)}
    >
      {renderContent()}
    </AppLayout>
  );
}

export default App;
