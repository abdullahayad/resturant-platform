import * as SecureStore from 'expo-secure-store';
import { createContext, type ReactNode, useContext, useEffect, useMemo, useState } from 'react';

const KEY = 'ligeta.healthy';

// The "صحي" switch on Home: one app-wide choice to see only places with
// the LiGETA Healthy tag. Home, Explore and Offers all read and change it,
// and the phone remembers it.
interface HealthyMode {
  healthy: boolean;
  setHealthy: (on: boolean) => void;
}

const HealthyContext = createContext<HealthyMode | null>(null);

export function HealthyProvider({ children }: { children: ReactNode }) {
  const [healthy, setHealthyState] = useState(false);

  useEffect(() => {
    SecureStore.getItemAsync(KEY)
      .then((v) => {
        if (v === '1') setHealthyState(true);
      })
      .catch(() => {});
  }, []);

  const value = useMemo<HealthyMode>(
    () => ({
      healthy,
      setHealthy: (on) => {
        setHealthyState(on);
        (on ? SecureStore.setItemAsync(KEY, '1') : SecureStore.deleteItemAsync(KEY)).catch(() => {});
      },
    }),
    [healthy],
  );

  return <HealthyContext.Provider value={value}>{children}</HealthyContext.Provider>;
}

export function useHealthyMode(): HealthyMode {
  const state = useContext(HealthyContext);
  if (!state) throw new Error('useHealthyMode must be used inside HealthyProvider');
  return state;
}
