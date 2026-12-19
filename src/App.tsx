import React, { useEffect, useMemo, useState } from 'react';
import { AiAssistantService } from './core/aiAssistant';
import { ExtensionManager } from './core/extensionSystem';
import { GitHubIntegration } from './core/gitHubAndGit';
import { StudioProjectStore } from './core/projectStore';
import {
  applyThemeToDocument,
  SettingsRepository,
  ThemeMode,
} from './core/themeMode';
import { UpdateCenterRepository } from './core/updateCenter';
import { Dialog } from './components/Dialog';
import { StudioRoute, StudioRouteFrame } from './components/StudioNavigation';
import { AiStudioScreen } from './screens/AiStudioScreen';
import { ExtensionManagementScreen } from './screens/ExtensionManagementScreen';
import { ProjectCreationScreen } from './screens/ProjectCreationScreen';
import { ProjectsScreen } from './screens/ProjectsScreen';
import { SourceControlScreen } from './screens/SourceControlScreen';
import { StudioCapabilityScreen } from './screens/StudioCapabilityScreen';
import { ThemeSettingsScreen } from './screens/ThemeSettingsScreen';
import { UpdateCenterScreen } from './screens/UpdateCenterScreen';
import { WorkspaceScreen } from './screens/WorkspaceScreen';

export function App() {
  const services = useMemo(() => {
    const settingsRepository = new SettingsRepository();
    const projectStore = new StudioProjectStore();
    const gitHubIntegration = new GitHubIntegration(projectStore);
    const aiAssistantService = new AiAssistantService();
    const extensionManager = new ExtensionManager();
    const updateCenterRepository = new UpdateCenterRepository(extensionManager);
    return {
      settingsRepository,
      projectStore,
      gitHubIntegration,
      aiAssistantService,
      extensionManager,
      updateCenterRepository,
    };
  }, []);

  const [themeMode, setThemeMode] = useState<ThemeMode>(() => {
    try {
      return services.settingsRepository.getThemeMode();
    } catch {
      return ThemeMode.SYSTEM;
    }
  });
  const [route, setRoute] = useState<StudioRoute>('home');
  const [showUpdateCenter, setShowUpdateCenter] = useState(false);
  const [aiProjectPrompt, setAiProjectPrompt] = useState('');
  const [workspaceRefreshKey, setWorkspaceRefreshKey] = useState(0);
  const [workspaceHasUnsaved, setWorkspaceHasUnsaved] = useState(false);
  const [showUnsavedWarning, setShowUnsavedWarning] = useState(false);

  useEffect(() => {
    applyThemeToDocument(themeMode);
    if (themeMode !== ThemeMode.SYSTEM) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const listener = () => applyThemeToDocument(ThemeMode.SYSTEM);
    mq.addEventListener('change', listener);
    return () => mq.removeEventListener('change', listener);
  }, [themeMode]);

  const handleThemeChange = (mode: ThemeMode) => {
    services.settingsRepository.setThemeMode(mode);
    setThemeMode(mode);
  };

  const navigate = (nextRoute: StudioRoute) => {
    const guardedRoutes: StudioRoute[] = [
      'projects',
      'new-project',
      'ai-studio',
      'source-control',
    ];
    if (workspaceHasUnsaved && guardedRoutes.includes(nextRoute)) {
      setShowUnsavedWarning(true);
      return;
    }
    if (nextRoute !== 'settings') {
      setShowUpdateCenter(false);
    }
    setRoute(nextRoute);
  };

  const returnToWorkspace = () => {
    setWorkspaceRefreshKey((k) => k + 1);
    setRoute('home');
  };

  return (
    <div className="h-screen w-screen overflow-hidden bg-[var(--studio-bg)] text-[var(--studio-text)]">
      {route === 'home' && (
        <WorkspaceScreen
          store={services.projectStore}
          gitHubIntegration={services.gitHubIntegration}
          aiAssistantService={services.aiAssistantService}
          onNavigateRoute={navigate}
          projectRefreshKey={workspaceRefreshKey}
          onUnsavedStateChanged={setWorkspaceHasUnsaved}
        />
      )}

      {route === 'projects' && (
        <StudioRouteFrame currentRoute="projects" onNavigate={navigate}>
          <ProjectsScreen
            store={services.projectStore}
            onOpenProject={() => returnToWorkspace()}
          />
        </StudioRouteFrame>
      )}

      {route === 'new-project' && (
        <StudioRouteFrame currentRoute="new-project" onNavigate={navigate}>
          <ProjectCreationScreen
            store={services.projectStore}
            gitHubIntegration={services.gitHubIntegration}
            onBack={() => navigate('home')}
            onProjectReady={returnToWorkspace}
            onOpenAiStudio={(prompt) => {
              setAiProjectPrompt(prompt);
              setWorkspaceRefreshKey((k) => k + 1);
              setRoute('ai-studio');
            }}
          />
        </StudioRouteFrame>
      )}

      {route === 'ai-studio' && (
        <StudioRouteFrame currentRoute="ai-studio" onNavigate={navigate}>
          <AiStudioScreen
            service={services.aiAssistantService}
            projectStore={services.projectStore}
            onBack={() => navigate('home')}
            initialPrompt={aiProjectPrompt}
            onProjectFilesChanged={() => setWorkspaceRefreshKey((k) => k + 1)}
          />
        </StudioRouteFrame>
      )}

      {route === 'source-control' && (
        <StudioRouteFrame currentRoute="source-control" onNavigate={navigate}>
          <SourceControlScreen
            integration={services.gitHubIntegration}
            onProjectCloned={returnToWorkspace}
          />
        </StudioRouteFrame>
      )}

      {route === 'extensions' && (
        <StudioRouteFrame currentRoute="extensions" onNavigate={navigate}>
          <ExtensionManagementScreen
            manager={services.extensionManager}
            onBack={() => navigate('home')}
          />
        </StudioRouteFrame>
      )}

      {(route === 'development' || route === 'build-deploy') && (
        <StudioRouteFrame currentRoute={route} onNavigate={navigate}>
          <StudioCapabilityScreen
            route={route}
            onOpenHome={() => navigate('home')}
          />
        </StudioRouteFrame>
      )}

      {route === 'settings' && (
        <StudioRouteFrame currentRoute="settings" onNavigate={navigate}>
          {showUpdateCenter ? (
            <UpdateCenterScreen
              repository={services.updateCenterRepository}
              extensionManager={services.extensionManager}
              aiAssistantService={services.aiAssistantService}
              projectStore={services.projectStore}
              onBack={() => setShowUpdateCenter(false)}
            />
          ) : (
            <ThemeSettingsScreen
              themeMode={themeMode}
              onThemeModeSelected={handleThemeChange}
              onBack={() => navigate('home')}
              onOpenUpdateCenter={() => setShowUpdateCenter(true)}
            />
          )}
        </StudioRouteFrame>
      )}

      <Dialog
        open={showUnsavedWarning}
        title="Unsaved project changes"
        onClose={() => setShowUnsavedWarning(false)}
        footer={
          <button
            type="button"
            onClick={() => setShowUnsavedWarning(false)}
            className="rounded-md bg-[var(--studio-primary)] px-4 py-1.5 text-xs font-semibold text-[var(--studio-on-primary)]"
          >
            OK
          </button>
        }
      >
        <p className="text-sm text-[var(--studio-text-muted)]">
          Save or close unsaved files before opening AI Studio, opening or creating a project, or switching repositories.
        </p>
      </Dialog>
    </div>
  );
}
export default App;
