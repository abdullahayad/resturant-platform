import { router } from 'expo-router';
import { CheckCircle2, PenLine, Star } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api, ApiError } from '../lib/api';
import { useAuth } from '../lib/auth';
import { colors } from '../theme';
import { AppText } from './AppText';
import { BottomSheet } from './BottomSheet';

/**
 * The fast way to rate a restaurant, stall or food truck: pick the stars
 * and tap Send - no form. "Add words or photos" opens the full review
 * screen with the stars already filled in instead.
 */
export function QuickRateSheet({
  restaurantId,
  restaurantName,
  initial = 0,
  onClose,
  onRated,
}: {
  restaurantId: string;
  restaurantName: string;
  initial?: number;
  onClose: () => void;
  onRated?: () => void;
}) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { customer, update } = useAuth();
  const needsName = !customer?.name?.trim();
  const [rating, setRating] = useState(initial);
  const [name, setName] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const send = async () => {
    if (!rating) return setError(t('review.needRating'));
    if (needsName && !name.trim()) return setError(t('review.needName'));
    setError(null);
    setSending(true);
    try {
      if (needsName) await update({ name: name.trim() });
      await api.writeReview(restaurantId, { rating });
      setSent(true);
      onRated?.();
    } catch (e) {
      setError(e instanceof ApiError && e.message === 'review-cooldown-active' ? t('review.cooldown') : t('review.failed'));
    } finally {
      setSending(false);
    }
  };

  const addDetails = () => {
    onClose();
    router.push({ pathname: '/review/[id]', params: { id: restaurantId, name: restaurantName, rating: String(rating || '') } });
  };

  return (
    <BottomSheet onClose={onClose} keyboard={needsName} sheetStyle={[styles.sheet, { paddingBottom: insets.bottom + 24 }]} backdropLabel={t('home.close')}>
      {sent ? (
        <View style={styles.center}>
          <CheckCircle2 size={52} color={colors.green} />
          <AppText weight="bold" style={styles.title}>
            {t('quickRate.thanks')}
          </AppText>
          <View style={styles.stars}>
            {[1, 2, 3, 4, 5].map((n) => (
              <Star key={n} size={22} color={colors.orange} fill={n <= rating ? colors.orange : 'transparent'} strokeWidth={1.8} />
            ))}
          </View>
          <Pressable style={styles.primary} onPress={onClose} accessibilityRole="button">
            <AppText weight="bold" style={styles.primaryText}>
              {t('review.done')}
            </AppText>
          </Pressable>
        </View>
      ) : (
        <View style={styles.center}>
          <AppText weight="bold" style={styles.title} numberOfLines={2}>
            {t('quickRate.title', { name: restaurantName })}
          </AppText>
          <View style={styles.stars} accessibilityRole="adjustable" accessibilityValue={{ now: rating, min: 0, max: 5 }}>
            {[1, 2, 3, 4, 5].map((n) => (
              <Pressable key={n} onPress={() => setRating(n)} hitSlop={6} accessibilityLabel={`${n}`}>
                <Star size={46} color={colors.orange} fill={n <= rating ? colors.orange : 'transparent'} strokeWidth={1.6} />
              </Pressable>
            ))}
          </View>
          <AppText weight="semibold" style={styles.word}>
            {rating ? t(`quickRate.word${rating}`) : t('quickRate.tap')}
          </AppText>

          {needsName && (
            <TextInput
              value={name}
              onChangeText={setName}
              placeholder={t('review.yourName')}
              placeholderTextColor={colors.mutedIcon}
              style={styles.input}
              maxLength={100}
            />
          )}

          {error && <AppText style={styles.error}>{error}</AppText>}

          <Pressable
            style={[styles.primary, (!rating || sending) && styles.disabled]}
            onPress={send}
            disabled={!rating || sending}
            accessibilityRole="button"
          >
            {sending ? (
              <ActivityIndicator color={colors.white} />
            ) : (
              <AppText weight="bold" style={styles.primaryText}>
                {t('quickRate.send')}
              </AppText>
            )}
          </Pressable>
          <Pressable style={styles.more} onPress={addDetails} accessibilityRole="button">
            <PenLine size={16} color={colors.orangeDark} />
            <AppText weight="semibold" style={styles.moreText}>
              {t('quickRate.addDetails')}
            </AppText>
          </Pressable>
        </View>
      )}
    </BottomSheet>
  );
}

/** A row of five tappable stars that opens the quick-rate sheet on the chosen star. */
export function TapToRate({ size = 30, onPick }: { size?: number; onPick: (stars: number) => void }) {
  return (
    <View style={styles.inlineStars}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Pressable key={n} onPress={() => onPick(n)} hitSlop={4} accessibilityRole="button" accessibilityLabel={`${n}`}>
          <Star size={size} color={colors.orange} strokeWidth={1.7} />
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: {
    backgroundColor: colors.white,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 24,
    paddingHorizontal: 20,
  },
  center: { alignItems: 'center', gap: 12 },
  title: { fontSize: 20, textAlign: 'center' },
  stars: { flexDirection: 'row', gap: 10, marginTop: 4 },
  inlineStars: { flexDirection: 'row', gap: 6 },
  word: { fontSize: 15, color: colors.orangeDark, minHeight: 22 },
  input: {
    alignSelf: 'stretch',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 15,
    color: colors.text,
  },
  error: { color: colors.red, fontSize: 13.5, textAlign: 'center' },
  primary: {
    alignSelf: 'stretch',
    backgroundColor: colors.orange,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 4,
  },
  primaryText: { color: colors.white, fontSize: 16 },
  disabled: { opacity: 0.45 },
  more: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 6 },
  moreText: { color: colors.orangeDark, fontSize: 14.5 },
});
