import { useEffect, useState, useSyncExternalStore } from 'react';
import { Animated, Easing, Image, StyleSheet } from 'react-native';

// Opening the app: the logo stays up (looking exactly like the system
// splash screen) until Home has loaded its main content, then fades away
// slowly so Home appears complete - like a light coming on - instead of
// its rows popping in one by one. A slow connection waits at most
// MAX_WAIT_MS; screens other than Home (Welcome) release it straight away.
const MAX_WAIT_MS = 4000;
const FADE_MS = 700;

let ready = false;
const listeners = new Set<() => void>();

export function markLaunchReady() {
  if (ready) return;
  ready = true;
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function LaunchOverlay() {
  const isReady = useSyncExternalStore(subscribe, () => ready);
  const [opacity] = useState(() => new Animated.Value(1));
  const [gone, setGone] = useState(false);

  useEffect(() => {
    const timer = setTimeout(markLaunchReady, MAX_WAIT_MS);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!isReady) return;
    Animated.timing(opacity, {
      toValue: 0,
      duration: FADE_MS,
      easing: Easing.inOut(Easing.quad),
      useNativeDriver: true,
    }).start(() => setGone(true));
  }, [isReady, opacity]);

  if (gone) return null;
  return (
    <Animated.View style={[StyleSheet.absoluteFill, styles.screen, { opacity }]} pointerEvents={isReady ? 'none' : 'auto'}>
      <Image source={require('../../assets/images/splash-icon.png')} style={styles.logo} resizeMode="contain" />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  // Same as the system splash: white, the logo centred.
  screen: { backgroundColor: '#ffffff', alignItems: 'center', justifyContent: 'center', zIndex: 100, elevation: 100 },
  logo: { width: 200, height: 200 },
});
