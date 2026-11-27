import { useCallback, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthScreen } from './components/auth/AuthScreen';
import { QuickSaveModal, type QuickSavePrefill } from './components/capture/QuickSaveModal';
import { ShareTargetHandler } from './components/capture/ShareTargetHandler';
import { DashboardPage } from './components/dashboard/DashboardPage';
import { UniversalInboxPage } from './components/inbox/UniversalInboxPage';
import { AppShell } from './components/layout/AppShell';
import { GlobalSearchPage } from './components/search/GlobalSearchPage';
import { SettingsPage } from './components/settings/SettingsPage';
import { SubjectsManagerPage } from './components/subjects/SubjectsManagerPage';
import { SubjectWorkspacePage } from './components/subjects/SubjectWorkspacePage';
import { ResourceViewerModal } from './components/viewer/ResourceViewerModal';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { ThemeProvider } from './contexts/ThemeContext';
import { ToastProvider } from './contexts/ToastContext';
import { WorkspaceProvider } from './contexts/WorkspaceContext';
import type { Resource } from './types/models';

function AuthenticatedApp() {
  const { user, loading } = useAuth();
  const [quickSaveOpen, setQuickSaveOpen] = useState(false);
  const [quickSavePrefill, setQuickSavePrefill] = useState<QuickSavePrefill | null>(null);
  const [activeResource, setActiveResource] = useState<Resource | null>(null);

  const openQuickSave = useCallback((prefill: QuickSavePrefill | null = null) => {
    setQuickSavePrefill(prefill);
    setQuickSaveOpen(true);
  }, []);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#151438] text-sm text-indigo-200">
        Loading StudyVault...
      </div>
    );
  }

  if (!user) {
    return <AuthScreen />;
  }

  return (
    <WorkspaceProvider>
      <AppShell onOpenQuickSave={() => openQuickSave(null)}>
        <Routes>
          <Route
            path="/"
            element={
              <DashboardPage
                onOpenQuickSave={() => openQuickSave(null)}
                onOpenResource={setActiveResource}
              />
            }
          />
          <Route
            path="/inbox"
            element={
              <UniversalInboxPage
                onOpenQuickSave={() => openQuickSave({ defaultSubjectId: null })}
                onOpenResource={setActiveResource}
              />
            }
          />
          <Route
            path="/search"
            element={<GlobalSearchPage onOpenResource={setActiveResource} />}
          />
          <Route path="/subjects" element={<SubjectsManagerPage />} />
          <Route
            path="/subjects/:subjectId"
            element={
              <SubjectWorkspacePage
                onOpenQuickSaveForSubject={(subjectId) =>
                  openQuickSave({ defaultSubjectId: subjectId })
                }
                onOpenResource={setActiveResource}
              />
            }
          />
          <Route path="/settings" element={<SettingsPage />} />
          <Route
            path="/share-target"
            element={
              <ShareTargetHandler
                onPrefillQuickSave={(prefill) => openQuickSave(prefill)}
              />
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AppShell>

      <QuickSaveModal
        open={quickSaveOpen}
        prefill={quickSavePrefill}
        onClose={() => {
          setQuickSaveOpen(false);
          setQuickSavePrefill(null);
        }}
      />

      <ResourceViewerModal
        resource={activeResource}
        onClose={() => setActiveResource(null)}
        onSelectResource={setActiveResource}
      />
    </WorkspaceProvider>
  );
}

export function App() {
  return (
    <ToastProvider>
      <ThemeProvider>
        <AuthProvider>
          <BrowserRouter>
            <AuthenticatedApp />
          </BrowserRouter>
        </AuthProvider>
      </ThemeProvider>
    </ToastProvider>
  );
}

export default App;
