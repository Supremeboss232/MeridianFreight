import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
  type User,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../lib/firebase.ts';
import type { UserRole } from '../lib/types.ts';

interface AuthContextValue {
  authReady: boolean;
  user: User | null;
  idToken: string | null;
  role: UserRole;
  authError: string | null;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
  refreshRole: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [idToken, setIdToken] = useState<string | null>(null);
  const [role, setRole] = useState<UserRole>('customer');
  const [authError, setAuthError] = useState<string | null>(null);

  const syncUserSession = async (fbUser: User) => {
    try {
      const token = await fbUser.getIdToken();
      setIdToken(token);

      const resp = await fetch('/api/secure/me', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (resp.ok) {
        const data = (await resp.json()) as { user: { role: UserRole } };
        setRole(data.user.role);
      }

      // Persist public-safe profile & PII-isolated contact record in Firestore
      const userDocRef = doc(db, 'users', fbUser.uid);
      try {
        const snap = await getDoc(userDocRef);
        if (!snap.exists()) {
          const initialRole: UserRole =
            fbUser.emailVerified && fbUser.email?.toLowerCase() === 'supremercydoe@gmail.com'
              ? 'admin'
              : 'customer';
          await setDoc(userDocRef, {
            uid: fbUser.uid,
            displayName: fbUser.displayName || fbUser.email?.split('@')[0] || 'User',
            role: initialRole,
            avatarUrl: fbUser.photoURL || '',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          await setDoc(doc(db, 'users', fbUser.uid, 'private', 'contact'), {
            uid: fbUser.uid,
            email: fbUser.email || '',
            updatedAt: serverTimestamp(),
          });
        } else {
          const existingRole = snap.data()?.role as UserRole | undefined;
          if (existingRole) setRole(existingRole);
        }
      } catch (fsErr) {
        // Surface Firestore errors cleanly through structured handler only if unexpected
        if (fsErr instanceof Error && fsErr.message.includes('permission')) {
          handleFirestoreError(fsErr, OperationType.WRITE, `users/${fbUser.uid}`);
        }
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to verify session.');
    }
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (nextUser) {
        await syncUserSession(nextUser);
      } else {
        setIdToken(null);
        setRole('customer');
      }
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  const signInWithGoogle = async () => {
    setAuthError(null);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      await syncUserSession(result.user);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google sign-in cancelled or blocked.');
    }
  };

  const signOut = async () => {
    await firebaseSignOut(auth);
    setUser(null);
    setIdToken(null);
    setRole('customer');
  };

  const refreshRole = async () => {
    if (user) {
      await syncUserSession(user);
    }
  };

  return (
    <AuthContext.Provider
      value={{ authReady, user, idToken, role, authError, signInWithGoogle, signOut, refreshRole }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
