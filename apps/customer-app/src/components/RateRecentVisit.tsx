import * as SecureStore from 'expo-secure-store';
import { useFocusEffect } from 'expo-router';
import { Store, X } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import { api, type MyVisit } from '../lib/api';
import { useAuth } from '../lib/auth';
import { colors } from '../theme';
import { AppText } from './AppText';
import { QuickRateSheet, TapToRate } from './QuickRateSheet';

// Visits the customer closed with × (newest few kept), so they aren't asked again.
const DISMISSED_KEY = 'ligeta.rateDismissed';
const ASK_FOR_DAYS = 3;

async function readDismissed(): Promise<string[]> {
  try {
    return JSON.parse((await SecureStore.getItemAsync(DISMISSED_KEY)) ?? '[]') as string[];
  } catch {
    return [];
  }
}

/**
 * Home card after a verified visit: "How was <place>?" with five stars.
 * Shows the newest visit from the last few days that the customer hasn't
 * rated since and hasn't dismissed. One tap on a star → quick-rate sheet.
 */
export function RateRecentVisit() {
  const { t, i18n } = useTranslation();
  const { status } = useAuth();
  const [visit, setVisit] = useState<MyVisit | null>(null);
  const [stars, setStars] = useState<number | null>(null);
  // Rated: the card goes once the thank-you sheet is closed.
  const [rated, setRated] = useState(false);

  useFocusEffect(
    useCallback(() => {
      if (status !== 'signedIn') {
        setVisit(null);
        return;
      }
      let cancelled = false;
      (async () => {
        try {
          const [visits, reviews, dismissed] = await Promise.all([api.myVisits(1), api.myReviews(1), readDismissed()]);
          const since = new Date(Date.now() - ASK_FOR_DAYS * 86400000).toISOString().slice(0, 10);
          const next = visits.items.find(
            (v) =>
              v.visitDate.slice(0, 10) >= since &&
              !dismissed.includes(v.id) &&
              !reviews.items.some((r) => r.restaurant.id === v.restaurant.id && r.createdAt.slice(0, 10) >= v.visitDate.slice(0, 10)),
          );
          if (!cancelled) setVisit(next ?? null);
        } catch {
          // Nothing to ask about when offline.
        }
      })();
      return () => {
        cancelled = true;
      };
    }, [status]),
  );

  if (!visit) return null;
  const place = i18n.language === 'ar' ? visit.restaurant.nameAr : visit.restaurant.nameEn;

  const dismiss = async () => {
    const list = await readDismissed();
    await SecureStore.setItemAsync(DISMISSED_KEY, JSON.stringify([visit.id, ...list].slice(0, 30))).catch(() => {});
    setVisit(null);
  };

  return (
    <View style={styles.card}>
      {visit.restaurant.logoUrl ? (
        <Image source={{ uri: visit.restaurant.logoUrl }} style={styles.logo} />
      ) : (
        <View style={[styles.logo, styles.logoEmpty]}>
          <Store size={22} color={colors.orangeDark} />
        </View>
      )}
      <View style={styles.body}>
        <AppText weight="bold" style={styles.title} numberOfLines={1}>
          {t('quickRate.title', { name: place })}
        </AppText>
        <TapToRate size={28} onPick={setStars} />
      </View>
      <Pressable onPress={dismiss} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('home.close')} style={styles.close}>
        <X size={18} color={colors.mutedIcon} />
      </Pressable>

      {stars != null && (
        <QuickRateSheet
          restaurantId={visit.restaurant.id}
          restaurantName={place}
          initial={stars}
          onClose={() => {
            setStars(null);
            if (rated) {
              setRated(false);
              setVisit(null);
            }
          }}
          onRated={() => setRated(true)}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginHorizontal: 16,
    marginTop: 12,
    padding: 12,
    borderRadius: 16,
    backgroundColor: colors.peach,
  },
  logo: { width: 52, height: 52, borderRadius: 26, backgroundColor: colors.white },
  logoEmpty: { alignItems: 'center', justifyContent: 'center' },
  body: { flex: 1, gap: 6 },
  title: { fontSize: 15 },
  close: { alignSelf: 'flex-start' },
});
