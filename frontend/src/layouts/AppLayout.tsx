import {
  BarChart3,
  BrainCircuit,
  Database,
  FilePlus2,
  FileText,
  LayoutDashboard,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  Wrench,
  X,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { DataLensLogo } from '../components/DataLensLogo';
import { NAV_ITEMS, type NavSectionId, type OperatingMode } from '../types/navigation';

const NAV_ICONS: Record<NavSectionId, typeof LayoutDashboard> = {
  overview: LayoutDashboard,
  'new-analysis': FilePlus2,
  datasets: Database,
  cleaning: Wrench,
  visualizations: BarChart3,
  'machine-learning': BrainCircuit,
  reports: FileText,
  settings: Settings,
};

interface AppLayoutProps {
  activeSection: NavSectionId;
  onSelectSection: (section: NavSectionId) => void;
  operatingMode: OperatingMode;
  onChangeMode: (mode: OperatingMode) => void;
  children: ReactNode;
}

export function AppLayout({
  activeSection,
  onSelectSection,
  operatingMode,
  onChangeMode,
  children,
}: AppLayoutProps) {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const activeNav = NAV_ITEMS.find((item) => item.id === activeSection) ?? NAV_ITEMS[0];

  const handleNavigate = (section: NavSectionId) => {
    onSelectSection(section);
    setMobileMenuOpen(false);
  };

  const renderNavList = (compact: boolean) => (
    <nav aria-label="Main navigation" className="flex-1 space-y-1 px-3 py-4">
      {NAV_ITEMS.map((item) => {
        const Icon = NAV_ICONS[item.id];
        const isActive = activeSection === item.id;

        return (
          <button
            key={item.id}
            type="button"
            onClick={() => handleNavigate(item.id)}
            title={compact ? item.label : undefined}
            aria-current={isActive ? 'page' : undefined}
            className={`group flex min-h-[44px] w-full items-center rounded-xl px-3 py-2.5 text-left text-sm font-medium transition-colors ${
              isActive
                ? 'bg-indigo-600 text-white shadow-xs dark:bg-indigo-600 dark:text-white'
                : 'text-slate-600 hover:bg-[var(--bg-subtle)] hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800/80 dark:hover:text-white'
            }`}
          >
            <span className="flex items-center gap-3 overflow-hidden">
              <Icon
                className={`h-5 w-5 shrink-0 ${
                  isActive
                    ? 'text-white'
                    : 'text-slate-400 group-hover:text-indigo-600 dark:text-slate-400 dark:group-hover:text-indigo-300'
                }`}
              />
              {!compact && <span className="truncate">{item.label}</span>}
            </span>
          </button>
        );
      })}
    </nav>
  );

  return (
    <div className="flex min-h-screen overflow-x-hidden bg-[var(--bg-app)] text-[var(--text-primary)]">
      {/* Desktop sidebar */}
      <aside
        className={`hidden border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] transition-all duration-200 lg:flex lg:flex-col ${
          sidebarCollapsed ? 'w-[76px]' : 'w-64'
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-[var(--border-subtle)] px-4">
          <button
            type="button"
            onClick={() => handleNavigate('overview')}
            className="flex items-center gap-2.5 overflow-hidden text-left"
          >
            <DataLensLogo className="h-9 w-9 shrink-0 rounded-lg shadow-xs" />
            {!sidebarCollapsed && (
              <div className="min-w-0">
                <div className="text-base font-bold tracking-tight text-slate-900 dark:text-white">
                  DataLens
                </div>
                <div className="truncate text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Analytics Platform
                </div>
              </div>
            )}
          </button>
          <button
            type="button"
            onClick={() => setSidebarCollapsed((prev) => !prev)}
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-[var(--bg-subtle)] hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </button>
        </div>

        {renderNavList(sidebarCollapsed)}
      </aside>

      {/* Mobile navigation drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation"
        >
          <div
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 flex w-72 max-w-[85vw] flex-col bg-[var(--bg-surface)] shadow-xl">
            <div className="flex h-16 items-center justify-between border-b border-[var(--border-subtle)] px-4">
              <div className="flex items-center gap-2.5">
                <DataLensLogo className="h-9 w-9 shrink-0 rounded-lg" />
                <div>
                  <div className="text-base font-bold text-slate-900 dark:text-white">DataLens</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    Turn Raw Data Into Clear Insights
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="flex h-11 w-11 items-center justify-center rounded-lg text-slate-500 hover:bg-[var(--bg-subtle)] dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {renderNavList(false)}
          </aside>
        </div>
      )}

      {/* Main workspace column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 px-4 backdrop-blur-xs sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="flex h-11 w-11 items-center justify-center rounded-lg border border-[var(--border-subtle)] text-slate-600 hover:bg-[var(--bg-subtle)] dark:text-slate-300 dark:hover:bg-slate-800 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <h1 className="truncate text-base font-semibold text-slate-900 dark:text-white sm:text-lg">
                {activeNav.label}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3">
            {/* Operating Mode Switcher */}
            <div
              role="group"
              aria-label="Operating mode"
              className="inline-flex rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-0.5"
            >
              <button
                type="button"
                onClick={() => onChangeMode('automatic')}
                className={`min-h-[36px] rounded-lg px-3 text-xs font-medium transition-colors ${
                  operatingMode === 'automatic'
                    ? 'bg-[var(--bg-surface)] text-indigo-700 shadow-xs dark:text-indigo-300'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                Auto
              </button>
              <button
                type="button"
                onClick={() => onChangeMode('expert')}
                className={`min-h-[36px] rounded-lg px-3 text-xs font-medium transition-colors ${
                  operatingMode === 'expert'
                    ? 'bg-[var(--bg-surface)] text-indigo-700 shadow-xs dark:text-indigo-300'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                Expert
              </button>
            </div>

            <button
              type="button"
              onClick={() => handleNavigate('new-analysis')}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white shadow-xs transition-colors hover:bg-indigo-700 sm:text-sm"
            >
              <FilePlus2 className="h-4 w-4" />
              <span className="hidden sm:inline">New Analysis</span>
              <span className="sm:hidden">New</span>
            </button>
          </div>
        </header>

        <main className="mx-auto w-full min-w-0 max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}
