// Web only (the browser test version): expo-secure-store has no web
// version, so metro.config.js points it here and the browser's own storage
// keeps the same keys (welcome seen, area, Healthy mode, sign-in). Phones
// keep using the real secure storage.
function store(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export async function getItemAsync(key: string): Promise<string | null> {
  return store()?.getItem(key) ?? null;
}

export async function setItemAsync(key: string, value: string): Promise<void> {
  store()?.setItem(key, value);
}

export async function deleteItemAsync(key: string): Promise<void> {
  store()?.removeItem(key);
}
