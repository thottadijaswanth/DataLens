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
export type ThemeMode = 'midnight' | 'light';

export interface NavItemConfig {
  id: NavSectionId;
  label: string;
  group: 'Workspace' | 'Analytics' | 'System';
}

export const NAV_ITEMS: NavItemConfig[] = [
  { id: 'overview', label: 'Overview', group: 'Workspace' },
  { id: 'new-analysis', label: 'New Analysis', group: 'Workspace' },
  { id: 'datasets', label: 'My Datasets', group: 'Workspace' },
  { id: 'cleaning', label: 'Data Cleaning', group: 'Analytics' },
  { id: 'visualizations', label: 'Visualizations', group: 'Analytics' },
  { id: 'machine-learning', label: 'Machine Learning', group: 'Analytics' },
  { id: 'reports', label: 'Reports', group: 'Analytics' },
  { id: 'settings', label: 'Settings', group: 'System' },
];
