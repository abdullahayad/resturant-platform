import { createContext, type ReactNode, useCallback, useContext, useEffect, useState } from 'react';
import {
  Animated,
  Easing,
  KeyboardAvoidingView,
  Modal,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

const OPEN_MS = 360;
const CLOSE_MS = 240;

// Lets anything inside a sheet close it with the same smooth animation.
const SheetCloseContext = createContext<(() => void) | null>(null);
export function useSheetClose(fallback: () => void): () => void {
  return useContext(SheetCloseContext) ?? fallback;
}

// Every pop-up sheet in the app: the dark backdrop fades in while the panel
// glides up from the bottom and settles softly, and closing plays it in
// reverse - instead of the panel appearing all at once.
// Use `visible` for sheets that stay mounted, or leave it out for sheets
// that are only rendered while open.
export function BottomSheet({
  visible = true,
  onClose,
  sheetStyle,
  keyboard = false,
  backdropLabel,
  children,
}: {
  visible?: boolean;
  onClose: () => void;
  sheetStyle?: StyleProp<ViewStyle>;
  // Lift the sheet above the keyboard (sheets with text fields).
  keyboard?: boolean;
  backdropLabel?: string;
  children: ReactNode;
}) {
  const { height } = useWindowDimensions();
  const [progress] = useState(() => new Animated.Value(0));
  const [shown, setShown] = useState(visible);
  // Opening mounts it right away; closing waits for the animation.
  if (visible && !shown) setShown(true);

  useEffect(() => {
    if (visible) {
      Animated.timing(progress, {
        toValue: 1,
        duration: OPEN_MS,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start();
    } else {
      Animated.timing(progress, {
        toValue: 0,
        duration: CLOSE_MS,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (finished) setShown(false);
      });
    }
  }, [visible, progress]);

  const close = useCallback(() => {
    Animated.timing(progress, {
      toValue: 0,
      duration: CLOSE_MS,
      easing: Easing.in(Easing.cubic),
      useNativeDriver: true,
    }).start(() => onClose());
  }, [progress, onClose]);

  const translateY = progress.interpolate({ inputRange: [0, 1], outputRange: [height, 0] });
  const panel = (
    <Animated.View style={[sheetStyle, { transform: [{ translateY }] }]}>{children}</Animated.View>
  );

  return (
    <Modal visible={shown} transparent animationType="none" statusBarTranslucent onRequestClose={close}>
      <SheetCloseContext.Provider value={close}>
        <View style={styles.fill}>
          <Animated.View style={[StyleSheet.absoluteFill, styles.backdrop, { opacity: progress }]}>
            <Pressable style={styles.fill} onPress={close} accessibilityLabel={backdropLabel} />
          </Animated.View>
          {keyboard ? <KeyboardAvoidingView behavior="padding">{panel}</KeyboardAvoidingView> : panel}
        </View>
      </SheetCloseContext.Provider>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { backgroundColor: 'rgba(31,22,64,0.45)' },
});
