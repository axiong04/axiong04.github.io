import { useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from '@/lib/firebase';
import { auth } from '@/lib/firebase';
import { USE_FIREBASE } from '@/lib/config';

/** Current signed-in user (null when signed out, undefined while loading).
 *  Mock mode (USE_FIREBASE=false): no Firebase subscription — resolves to signed-out
 *  immediately (loading=false) so the app renders without a backend. */
export function useAuth() {
  const [user, setUser] = useState<User | null | undefined>(USE_FIREBASE ? undefined : null);
  useEffect(() => {
    if (!USE_FIREBASE || !auth) return; // mock: never touch Firebase auth
    return onAuthStateChanged(auth, setUser);
  }, []);
  return { user, uid: user?.uid ?? null, loading: user === undefined };
}
