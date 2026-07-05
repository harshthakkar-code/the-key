"use client";

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

/**
 * Holds the "current user" for the stubbed auth. In a real app this would come
 * from a session; here we let the reviewer switch identity to exercise the
 * authorization rules. The chosen id is sent as the `x-user-id` header.
 */
interface SessionContextValue {
  userId: string | null;
  setUserId: (id: string) => void;
  ready: boolean;
}

const SessionContext = createContext<SessionContextValue | null>(null);

const STORAGE_KEY = "forum.userId";
const DEFAULT_USER = "user-alice";

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [userId, setUserIdState] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    setUserIdState(stored ?? DEFAULT_USER);
    setReady(true);
  }, []);

  const value = useMemo<SessionContextValue>(
    () => ({
      userId,
      ready,
      setUserId: (id: string) => {
        setUserIdState(id);
        window.localStorage.setItem(STORAGE_KEY, id);
      },
    }),
    [userId, ready],
  );

  return (
    <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
  );
}

export function useSession(): SessionContextValue {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error("useSession must be used within a SessionProvider");
  return ctx;
}
