import { MapPin } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import type { RestaurantCard as Card } from '../lib/api';
import { colors } from '../theme';
import { AppText } from './AppText';

// Web (the browser test version) only: react-native-maps has no web
// version, so the Map view shows a note instead. Phones show the real map.
export function ExploreMap({ total }: {
  restaurants: Card[];
  point: { lat: number; lng: number } | null;
  provinceNameEn?: string | null;
  total: number;
  onLocate?: () => void;
  locating?: boolean;
}) {
  return (
    <View style={styles.box}>
      <MapPin size={34} color={colors.orange} />
      <AppText weight="bold" style={styles.title}>
        Map view works in the phone app
      </AppText>
      <AppText style={styles.text}>{total} places in this list. Switch to List to see them here.</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 24 },
  title: { fontSize: 17, textAlign: 'center' },
  text: { fontSize: 14, color: colors.muted, textAlign: 'center' },
});
