import {
  BarChart3,
  BrainCircuit,
  ChevronRight,
  Database,
  FilePlus2,
  FileSpreadsheet,
  FileText,
  LayoutDashboard,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings,
  Sun,
  User,
  Wrench,
  X,
} from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { DataLensLogo } from '../components/DataLensLogo';
import type { DatasetSummary } from '../types/dataset';
import {
  NAV_ITEMS,
  type NavSectionId,
  type OperatingMode,
  type ThemeMode,
} from '../types/navigation';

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
  theme: ThemeMode;
  onChangeTheme: (theme: ThemeMode) => void;
  datasets: DatasetSummary[];
  activeDatasetName: string | null;
  onOpenDataset: (datasetId: string) => void;
  children: ReactNode;
}

export function AppLayout({
  activeSection,
  onSelectSection,
  operatingMode,
  onChangeMode,
  theme,
  onChangeTheme,
  datasets,
  activeDatasetName,
  onOpenDataset,
  children,
}: AppLayoutProps) {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);

  const activeNav = NAV_ITEMS.find((item) => item.id === activeSection) ?? NAV_ITEMS[0];

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return datasets.filter((d) => d.name.toLowerCase().includes(q)).slice(0, 5);
  }, [datasets, searchQuery]);

  const handleNavigate = (section: NavSectionId) => {
    onSelectSection(section);
    setMobileMenuOpen(false);
    setProfileMenuOpen(false);
  };

  const navGroups: Array<'Workspace' | 'Analytics'> = ['Workspace', 'Analytics'];

  const renderNavContent = (compact: boolean) => (
    <div className="flex flex-1 flex-col justify-between overflow-y-auto px-3 py-4">
      <nav aria-label="Main navigation" className="space-y-5">
        {navGroups.map((groupName) => {
          const groupItems = NAV_ITEMS.filter((item) => item.group === groupName);
          return (
            <div key={groupName} className="space-y-1">
              {!compact && (
                <div className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-widest text-[var(--text-secondary)]/70">
                  {groupName}
                </div>
              )}
              {groupItems.map((item) => {
                const Icon = NAV_ICONS[item.id];
                const isActive = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavigate(item.id)}
                    title={compact ? item.label : undefined}
                    aria-current={isActive ? 'page' : undefined}
                    className={`group relative flex min-h-[44px] w-full items-center rounded-xl px-3 py-2.5 text-left text-sm font-medium transition-all ${
                      isActive
                        ? 'border border-[#22D3EE]/35 bg-gradient-to-r from-[#22D3EE]/15 via-[#3B82F6]/10 to-transparent text-[#22D3EE]'
                        : 'border border-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {isActive && (
                      <span
                        aria-hidden="true"
                        className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-[#22D3EE]"
                      />
                    )}
                    <span className="flex items-center gap-3 overflow-hidden">
                      <Icon
                        className={`h-5 w-5 shrink-0 transition-colors ${
                          isActive
                            ? 'text-[#22D3EE]'
                            : 'text-[var(--text-secondary)] group-hover:text-[#22D3EE]'
                        }`}
                      />
                      {!compact && <span className="truncate">{item.label}</span>}
                    </span>
                  </button>
                );
              })}
            </div>
          );
        })}
      </nav>

      {/* Bottom Workspace Profile & Settings */}
      <div className="mt-6 space-y-2 border-t border-[var(--border-color)] pt-4">
        {activeDatasetName && !compact && (
          <div className="rounded-xl border border-[#26344D] bg-[#17233B]/70 px-3 py-2">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-[#22D3EE]">
              Active Dataset
            </div>
            <div className="mt-0.5 flex items-center gap-1.5 text-xs font-medium text-[var(--text-primary)]">
              <FileSpreadsheet className="h-3.5 w-3.5 shrink-0 text-[#8B5CF6]" />
              <span className="truncate">{activeDatasetName}</span>
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={() => handleNavigate('settings')}
          title={compact ? 'Settings' : undefined}
          aria-current={activeSection === 'settings' ? 'page' : undefined}
          className={`group flex min-h-[44px] w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-sm font-medium transition-colors ${
            activeSection === 'settings'
              ? 'border border-[#22D3EE]/35 bg-[#22D3EE]/12 text-[#22D3EE]'
              : 'border border-transparent text-[var(--text-secondary)] hover:bg-[#17233B]/70 hover:text-[var(--text-primary)]'
          }`}
        >
          <span className="flex items-center gap-3 overflow-hidden">
            <Settings
              className={`h-5 w-5 shrink-0 ${
                activeSection === 'settings'
                  ? 'text-[#22D3EE]'
                  : 'text-[var(--text-secondary)] group-hover:text-[#22D3EE]'
              }`}
            />
            {!compact && <span className="truncate">Settings</span>}
          </span>
          {!compact && (
            <span className="rounded-md bg-[#17233B] px-1.5 py-0.5 text-[10px] uppercase text-[var(--text-secondary)]">
              {operatingMode === 'automatic' ? 'Auto' : 'Pro'}
            </span>
          )}
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen overflow-x-hidden bg-[var(--bg-primary)] text-[var(--text-primary)]">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden border-r border-[var(--border-color)] bg-[var(--bg-secondary)] transition-all duration-200 lg:flex lg:flex-col ${
          sidebarCollapsed ? 'w-[78px]' : 'w-64'
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-[var(--border-color)] px-4">
          <button
            type="button"
            onClick={() => handleNavigate('overview')}
            className="flex items-center gap-2.5 overflow-hidden text-left"
          >
            <DataLensLogo className="h-9 w-9 shrink-0 rounded-xl" />
            {!sidebarCollapsed && (
              <div className="min-w-0">
                <div className="text-base font-bold tracking-tight text-[var(--text-primary)]">
                  DataLens
                </div>
                <div className="truncate text-[11px] font-medium text-[#22D3EE]">
                  Analytics Suite
                </div>
              </div>
            )}
          </button>
          <button
            type="button"
            onClick={() => setSidebarCollapsed((prev) => !prev)}
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[#17233B] hover:text-[var(--text-primary)]"
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </button>
        </div>

        {renderNavContent(sidebarCollapsed)}
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation"
        >
          <div
            className="fixed inset-0 bg-black/65 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 flex w-72 max-w-[85vw] flex-col border-r border-[var(--border-color)] bg-[var(--bg-secondary)] shadow-2xl">
            <div className="flex h-16 items-center justify-between border-b border-[var(--border-color)] px-4">
              <div className="flex items-center gap-2.5">
                <DataLensLogo className="h-9 w-9 shrink-0 rounded-xl" />
                <div>
                  <div className="text-base font-bold text-[var(--text-primary)]">DataLens</div>
                  <div className="text-[11px] text-[#22D3EE]">Analytics Suite</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="flex h-11 w-11 items-center justify-center rounded-xl text-[var(--text-secondary)] hover:bg-[#17233B]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {renderNavContent(false)}
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-[var(--border-color)] bg-[var(--bg-secondary)]/90 px-4 backdrop-blur-md sm:px-6">
          {/* Left: Mobile Menu + Breadcrumb */}
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--border-color)] text-[var(--text-secondary)] hover:bg-[#17233B] lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>

            <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-sm">
              <button
                type="button"
                onClick={() => handleNavigate('overview')}
                className="hidden text-[var(--text-secondary)] hover:text-[#22D3EE] sm:inline"
              >
                DataLens
              </button>
              <ChevronRight className="hidden h-3.5 w-3.5 text-[var(--text-secondary)]/60 sm:inline" />
              <h1 className="truncate font-semibold text-[var(--text-primary)]">
                {activeNav.label}
              </h1>
              {activeDatasetName && (
                <>
                  <ChevronRight className="hidden h-3.5 w-3.5 text-[var(--text-secondary)]/60 md:inline" />
                  <span className="hidden max-w-[180px] truncate rounded-md border border-[var(--border-color)] bg-[#17233B] px-2 py-0.5 text-xs text-[#22D3EE] md:inline-block">
                    {activeDatasetName}
                  </span>
                </>
              )}
            </nav>
          </div>

          {/* Right: Dataset Search, Mode Toggle, Profile Menu, New Analysis */}
          <div className="flex items-center gap-2 sm:gap-3">
            {/* Global Dataset Search (uses real datasets list) */}
            <div className="relative hidden md:block">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-secondary)]" />
              <input
                type="search"
                value={searchQuery}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => setTimeout(() => setSearchFocused(false), 150)}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search datasets..."
                aria-label="Search uploaded datasets"
                className="dl-input min-h-[38px] w-44 rounded-xl pl-8 pr-3 text-xs placeholder:text-[var(--text-secondary)]/70 lg:w-56"
              />
              {searchFocused && searchQuery.trim() !== '' && (
                <div className="dl-card absolute right-0 mt-1.5 w-64 rounded-xl p-1.5 shadow-xl">
                  {searchResults.length === 0 ? (
                    <div className="px-3 py-2 text-xs text-[var(--text-secondary)]">
                      No matching datasets
                    </div>
                  ) : (
                    searchResults.map((ds) => (
                      <button
                        key={ds.id}
                        type="button"
                        onMouseDown={() => {
                          onOpenDataset(ds.id);
                          setSearchQuery('');
                        }}
                        className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs hover:bg-[#1D2C49]"
                      >
                        <span className="truncate font-medium text-[var(--text-primary)]">
                          {ds.name}
                        </span>
                        <span className="ml-2 shrink-0 text-[11px] text-[var(--text-secondary)]">
                          {ds.row_count.toLocaleString()}r
                        </span>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>

            {/* Operating Mode Switcher */}
            <div
              role="group"
              aria-label="Operating mode"
              className="inline-flex rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)]/80 p-0.5"
            >
              <button
                type="button"
                onClick={() => onChangeMode('automatic')}
                className={`min-h-[34px] rounded-lg px-2.5 text-xs font-medium transition-colors sm:px-3 ${
                  operatingMode === 'automatic'
                    ? 'bg-[var(--bg-card)] text-[#22D3EE] shadow-xs'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                Auto
              </button>
              <button
                type="button"
                onClick={() => onChangeMode('expert')}
                className={`min-h-[34px] rounded-lg px-2.5 text-xs font-medium transition-colors sm:px-3 ${
                  operatingMode === 'expert'
                    ? 'bg-[var(--bg-card)] text-[#8B5CF6] shadow-xs'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                Expert
              </button>
            </div>

            {/* Workspace Profile Menu */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setProfileMenuOpen((prev) => !prev)}
                aria-label="Workspace menu"
                aria-expanded={profileMenuOpen}
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-color)] bg-[#17233B] text-[var(--text-secondary)] transition-colors hover:border-[#22D3EE]/50 hover:text-[#22D3EE]"
              >
                <User className="h-4 w-4" />
              </button>
              {profileMenuOpen && (
                <div className="dl-card absolute right-0 mt-2 w-56 rounded-xl p-2 shadow-2xl">
                  <div className="border-b border-[var(--border-color)] px-3 py-2">
                    <div className="text-xs font-semibold text-[var(--text-primary)]">
                      Local Workspace
                    </div>
                    <div className="text-[11px] text-[var(--text-secondary)]">
                      {datasets.length} dataset(s) ·{' '}
                      {operatingMode === 'automatic' ? 'Auto Mode' : 'Expert Mode'}
                    </div>
                  </div>
                  <div className="mt-1 space-y-1">
                    <button
                      type="button"
                      onClick={() => {
                        onChangeTheme(theme === 'midnight' ? 'light' : 'midnight');
                        setProfileMenuOpen(false);
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs text-[var(--text-secondary)] hover:bg-[#1D2C49] hover:text-[var(--text-primary)]"
                    >
                      {theme === 'midnight' ? (
                        <Sun className="h-3.5 w-3.5 text-[#F59E0B]" />
                      ) : (
                        <Moon className="h-3.5 w-3.5 text-[#8B5CF6]" />
                      )}
                      <span>
                        Switch to {theme === 'midnight' ? 'Daylight Theme' : 'Midnight Theme'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleNavigate('settings')}
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs text-[var(--text-secondary)] hover:bg-[#1D2C49] hover:text-[var(--text-primary)]"
                    >
                      <Settings className="h-3.5 w-3.5 text-[#22D3EE]" />
                      <span>Platform Settings</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => handleNavigate('new-analysis')}
              className="dl-btn-primary inline-flex min-h-[38px] items-center gap-2 rounded-xl px-3.5 py-2 text-xs sm:text-sm"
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
