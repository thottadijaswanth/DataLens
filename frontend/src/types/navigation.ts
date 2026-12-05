export type NavSectionId =
  | 'overview'
  | 'new-analysis'
  | 'datasets'
  | 'cleaning'
  | 'visualizations'
  | 'machine-learning'
  | 'reports'
  | 'settings';

export type OperatingMode = 'automatic' | 'expert';
export type ThemeMode = 'light' | 'dark';

export interface NavItemConfig {
  id: NavSectionId;
  label: string;
}

export const NAV_ITEMS: NavItemConfig[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'new-analysis', label: 'New Analysis' },
  { id: 'datasets', label: 'My Datasets' },
  { id: 'cleaning', label: 'Data Cleaning' },
  { id: 'visualizations', label: 'Visualizations' },
  { id: 'machine-learning', label: 'Machine Learning' },
  { id: 'reports', label: 'Reports' },
  { id: 'settings', label: 'Settings' },
];
