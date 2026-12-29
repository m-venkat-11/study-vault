import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  deleteUser,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import { localDb } from '../db/indexedDb';
import { auth, googleProvider, isFirebaseConfigured } from '../lib/firebase';
import { firestoreRepo } from '../services/firestoreRepository';
import type { UserPreferences, UserProfile } from '../types/models';

export const LOCAL_WORKSPACE_UID = 'local-workspace';
const LOCAL_SESSION_KEY = 'studyvault_local_workspace_active';
export const ACTIVE_VAULT_STORAGE_KEY = 'studyvault_active_vault_id';

const DEFAULT_PREFERENCES: UserPreferences = {
  theme: 'starlight-minimal',
  accentVariant: 'violet',
  showMotivationCard: true,
  showQuoteStrip: true,
  reducedMotion: false,
  sidebarCollapsed: false,
  defaultAcademicYearId: null,
  defaultSemesterId: null,
  lastUsedSubjectId: null,
  offlineAutoCacheFavorites: true,
};

export type AuthMode = 'firebase' | 'local-dev' | 'unauthenticated';

interface AuthContextValue {
  user: UserProfile | null;
  firebaseUser: User | null;
  authMode: AuthMode;
  loading: boolean;
  error: string | null;
  isFirebaseConfigured: boolean;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, pass: string) => Promise<void>;
  signUpWithEmail: (email: string, pass: string, displayName: string) => Promise<void>;
  enterLocalWorkspaceMode: (displayName?: string) => Promise<void>;
  logout: () => Promise<void>;
  updateUserProfile: (
    patch: Omit<Partial<UserProfile>, 'preferences'> & {
      preferences?: Partial<UserPreferences>;
    },
  ) => Promise<void>;
  deleteAccountAndData: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authMode, setAuthMode] = useState<AuthMode>('unauthenticated');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isFirebaseConfigured || !auth) {
      const localActive = localStorage.getItem(LOCAL_SESSION_KEY) === 'true';
      if (localActive) {
        void (async () => {
          let profile = await localDb.getProfile(LOCAL_WORKSPACE_UID);
          if (!profile) {
            const now = Date.now();
            profile = {
              uid: LOCAL_WORKSPACE_UID,
              displayName: 'Parker V',
              email: 'local-browser-workspace',
              photoURL: null,
              roleLabel: 'Student',
              createdAt: now,
              updatedAt: now,
              preferences: DEFAULT_PREFERENCES,
            };
            await localDb.putProfile(profile);
          }
          setUser(profile);
          setAuthMode('local-dev');
          setLoading(false);
        })();
      } else {
        setAuthMode('unauthenticated');
        setLoading(false);
      }
      return;
    }

    const unsubscribe = onAuthStateChanged(
      auth,
      async (fbUser) => {
        if (!fbUser) {
          setFirebaseUser(null);
          setUser(null);
          setAuthMode('unauthenticated');
          setLoading(false);
          return;
        }

        setFirebaseUser(fbUser);
        try {
          const cached = await localDb.getProfile(fbUser.uid);
          const remote = navigator.onLine
            ? await firestoreRepo.getUserProfile(fbUser.uid).catch(() => null)
            : null;
          const now = Date.now();
          const base = remote ?? cached;
          const profile: UserProfile = {
            uid: fbUser.uid,
            displayName: fbUser.displayName || base?.displayName || 'Student',
            email: fbUser.email || base?.email || '',
            photoURL: fbUser.photoURL ?? base?.photoURL ?? null,
            roleLabel: base?.roleLabel || 'Student',
            createdAt: base?.createdAt || now,
            updatedAt: now,
            preferences: {
              ...DEFAULT_PREFERENCES,
              ...(base?.preferences ?? {}),
            },
          };

          await localDb.putProfile(profile);
          if (navigator.onLine) {
            void firestoreRepo.saveUserProfile(profile).catch(() => { });
          }
          setUser(profile);
          setAuthMode('firebase');
          setError(null);
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Failed to load profile.');
        } finally {
          setLoading(false);
        }
      },
      (authErr) => {
        setError(authErr.message);
        setLoading(false);
      },
    );

    return unsubscribe;
  }, []);

  const signInWithGoogle = useCallback(async () => {
    setError(null);
    if (!isFirebaseConfigured || !auth || !googleProvider) {
      setError('Firebase credentials are not configured in .env yet.');
      return;
    }
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err: unknown) {
      let message = err instanceof Error ? err.message : 'Google Sign-In failed. Please try again.';
      const code = (err as { code?: string })?.code;
      if (code === 'auth/unauthorized-domain') {
        const host = typeof window !== 'undefined' ? window.location.hostname : 'your domain';
        message = `Domain "${host}" is not authorized yet. Add "${host}" to Firebase Console -> Authentication -> Settings -> Authorized domains.`;
      }
      setError(message);
      throw err;
    }
  }, []);

  const signInWithEmail = useCallback(async (email: string, pass: string) => {
    setError(null);
    if (!isFirebaseConfigured || !auth) {
      setError('Firebase credentials are not configured in .env yet.');
      return;
    }
    try {
      await signInWithEmailAndPassword(auth, email.trim(), pass);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Sign in failed. Check your email & password.';
      setError(message);
      throw err;
    }
  }, []);

  const signUpWithEmail = useCallback(async (email: string, pass: string, displayName: string) => {
    setError(null);
    if (!isFirebaseConfigured || !auth) {
      setError('Firebase credentials are not configured in .env yet.');
      return;
    }
    try {
      const res = await createUserWithEmailAndPassword(auth, email.trim(), pass);
      if (displayName.trim()) {
        await updateProfile(res.user, { displayName: displayName.trim() });
      }
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Account creation failed. Please try again.';
      setError(message);
      throw err;
    }
  }, []);

  const enterLocalWorkspaceMode = useCallback(async (displayName = 'Student') => {
    const existing = await localDb.getProfile(LOCAL_WORKSPACE_UID);
    const now = Date.now();
    const profile: UserProfile = existing ?? {
      uid: LOCAL_WORKSPACE_UID,
      displayName: displayName.trim() || 'Student',
      email: 'local-browser-workspace',
      photoURL: null,
      roleLabel: 'Student • Local Mode',
      createdAt: now,
      updatedAt: now,
      preferences: DEFAULT_PREFERENCES,
    };
    await localDb.putProfile(profile);
    localStorage.setItem(LOCAL_SESSION_KEY, 'true');
    setUser(profile);
    setAuthMode('local-dev');
    setError(null);
  }, []);

  const logout = useCallback(async () => {
    const currentUid = user?.uid;
    if (authMode === 'firebase' && auth) {
      await signOut(auth);
    }
    localStorage.removeItem(LOCAL_SESSION_KEY);
    localStorage.removeItem(ACTIVE_VAULT_STORAGE_KEY);
    if (currentUid) {
      localStorage.removeItem(`${ACTIVE_VAULT_STORAGE_KEY}_${currentUid}`);
    }
    setFirebaseUser(null);
    setUser(null);
    setAuthMode('unauthenticated');
  }, [authMode, user?.uid]);

  const updateUserProfile = useCallback(
    async (
      patch: Omit<Partial<UserProfile>, 'preferences'> & {
        preferences?: Partial<UserPreferences>;
      },
    ) => {
      if (!user) return;
      const updated: UserProfile = {
        ...user,
        ...patch,
        preferences: {
          ...user.preferences,
          ...(patch.preferences ?? {}),
        },
        updatedAt: Date.now(),
      };
      setUser(updated);
      await localDb.putProfile(updated);
      if (authMode === 'firebase' && navigator.onLine) {
        void firestoreRepo.saveUserProfile(updated).catch(() => { });
      }
    },
    [authMode, user],
  );

  const deleteAccountAndData = useCallback(async () => {
    if (!user) return;
    const uid = user.uid;

    if (authMode === 'firebase' && firebaseUser) {
      const resources = await localDb.listScoped<{ storagePath?: string | null; thumbnailPath?: string | null }>('resources', uid);
      for (const r of resources) {
        await firestoreRepo.deleteStorageFile(r.storagePath ?? null).catch(() => { });
        await firestoreRepo.deleteStorageFile(r.thumbnailPath ?? null).catch(() => { });
      }
      await firestoreRepo.deleteAllUserFirestoreData(uid);
      await localDb.clearAllUserData(uid);
      try {
        await deleteUser(firebaseUser);
      } catch (err) {
        await signOut(auth!);
        throw err;
      }
    } else {
      await localDb.clearAllUserData(uid);
      localStorage.removeItem(LOCAL_SESSION_KEY);
    }

    localStorage.removeItem(ACTIVE_VAULT_STORAGE_KEY);
    localStorage.removeItem(`${ACTIVE_VAULT_STORAGE_KEY}_${uid}`);
    setFirebaseUser(null);
    setUser(null);
    setAuthMode('unauthenticated');
  }, [authMode, firebaseUser, user]);

  return (
    <AuthContext.Provider
      value={{
        user,
        firebaseUser,
        authMode,
        loading,
        error,
        isFirebaseConfigured,
        signInWithGoogle,
        signInWithEmail,
        signUpWithEmail,
        enterLocalWorkspaceMode,
        logout,
        updateUserProfile,
        deleteAccountAndData,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
