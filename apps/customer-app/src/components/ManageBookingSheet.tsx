import { CalendarCheck2, Minus, Plus, X } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Modal, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api, ApiError, type MyBooking } from '../lib/api';
import { bookingWhen } from '../lib/myBookings';
import { useDateLabels } from '../lib/useDateLabels';
import { colors, fonts } from '../theme';
import { AppText } from './AppText';

const MAX_PARTY = 20;

// An upcoming booking the customer already has: change the guests or the
// notes, or cancel it. Opened from My bookings > Edit, and instead of a new
// booking form when they tap an event they've already booked.
export function ManageBookingSheet({
  booking: b,
  onClose,
  onChanged,
}: {
  booking: MyBooking;
  onClose: () => void;
  onChanged: () => void;
}) {
  const { t, i18n } = useTranslation();
  const ar = i18n.language === 'ar';
  const insets = useSafeAreaInsets();
  const { dateLabel, timeLabel } = useDateLabels();
  const when = bookingWhen(b);
  const [party, setParty] = useState(b.partySize);
  const [notes, setNotes] = useState(b.notes ?? '');
  const [busy, setBusy] = useState<'save' | 'cancel' | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const changed = party !== b.partySize || notes.trim() !== (b.notes ?? '').trim();

  const save = async () => {
    setBusy('save');
    setMessage(null);
    try {
      await api.updateBooking(b.id, { partySize: party, notes: notes.trim() });
      setMessage({ ok: true, text: t('booking.changesSaved') });
      onChanged();
    } catch (e) {
      const left = e instanceof ApiError ? /Only (\d+) seats/.exec(e.message)?.[1] : undefined;
      setMessage({ ok: false, text: left != null ? t('booking.onlyLeft', { n: Number(left) }) : t('booking.failed') });
    } finally {
      setBusy(null);
    }
  };

  const cancel = () =>
    Alert.alert(t('bookings.cancelTitle'), t('bookings.cancelText'), [
      { text: t('bookings.keep'), style: 'cancel' },
      {
        text: t('bookings.cancel'),
        style: 'destructive',
        onPress: async () => {
          setBusy('cancel');
          try {
            await api.cancelBooking(b.id);
            onChanged();
            onClose();
          } catch {
            setBusy(null);
            Alert.alert(t('explore.errorTitle'), t('bookings.cancelFailed'));
          }
        },
      },
    ]);

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel={t('home.close')} />
      <KeyboardAvoidingView behavior="padding">
        <View style={[styles.sheet, { paddingBottom: insets.bottom + 20 }]}>
          <View style={styles.header}>
            <View style={styles.badge}>
              <CalendarCheck2 size={16} color={colors.green} />
              <AppText weight="bold" style={styles.badgeText}>
                {t('booking.youreBooked')} · {t(`bookings.status.${b.status}`)}
              </AppText>
            </View>
            <Pressable onPress={onClose} hitSlop={10} accessibilityLabel={t('home.close')}>
              <X size={22} color={colors.text} />
            </Pressable>
          </View>
          <AppText weight="bold" style={styles.title} numberOfLines={2}>
            {ar ? b.event.titleAr : b.event.titleEn}
          </AppText>
          <AppText style={styles.sub}>
            {(ar ? b.restaurant.nameAr : b.restaurant.nameEn) + ' · ' + dateLabel(when.date)}
            {when.time ? ` · ${timeLabel(when.time)}` : ''}
          </AppText>

          {!!b.restaurantNote && (
            <View style={styles.note}>
              <AppText weight="bold" style={styles.noteTitle}>
                {t('bookings.restaurantNote')}
              </AppText>
              <AppText style={styles.noteText}>{b.restaurantNote}</AppText>
            </View>
          )}

          <ScrollView style={styles.scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.form}>
            <AppText weight="semibold" style={styles.label}>
              {t('booking.guests')}
            </AppText>
            <View style={styles.stepper}>
              <Pressable style={styles.stepButton} onPress={() => setParty((p) => Math.max(1, p - 1))} accessibilityLabel={t('booking.fewer')}>
                <Minus size={20} color={colors.text} />
              </Pressable>
              <AppText weight="bold" style={styles.partyCount}>
                {party}
              </AppText>
              <Pressable
                style={styles.stepButton}
                onPress={() => setParty((p) => Math.min(MAX_PARTY, p + 1))}
                accessibilityLabel={t('booking.more')}
              >
                <Plus size={20} color={colors.text} />
              </Pressable>
            </View>
            <AppText weight="semibold" style={styles.label}>
              {t('booking.notes')}
            </AppText>
            <TextInput
              value={notes}
              onChangeText={setNotes}
              style={[styles.input, styles.notes]}
              multiline
              maxLength={500}
              placeholder={t('booking.notesHint')}
              placeholderTextColor={colors.mutedIcon}
            />
          </ScrollView>

          <View style={styles.footer}>
            {message && <AppText style={message.ok ? styles.ok : styles.error}>{message.text}</AppText>}
            <Pressable
              style={[styles.primary, (!changed || busy !== null) && styles.disabled]}
              onPress={save}
              disabled={!changed || busy !== null}
              accessibilityRole="button"
            >
              {busy === 'save' ? (
                <ActivityIndicator color={colors.white} />
              ) : (
                <AppText weight="bold" style={styles.primaryText}>
                  {t('booking.saveChanges')}
                </AppText>
              )}
            </Pressable>
            <Pressable style={styles.cancel} onPress={cancel} disabled={busy !== null} accessibilityRole="button">
              {busy === 'cancel' ? (
                <ActivityIndicator color={colors.red} />
              ) : (
                <AppText weight="bold" style={styles.cancelText}>
                  {t('bookings.cancel')}
                </AppText>
              )}
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(31,22,64,0.45)' },
  sheet: {
    maxHeight: '90%',
    backgroundColor: colors.white,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 20,
    paddingHorizontal: 16,
  },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.greenTint,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    flexShrink: 1,
  },
  badgeText: { fontSize: 12.5, color: colors.green },
  title: { fontSize: 19, marginTop: 10 },
  sub: { fontSize: 13.5, color: colors.muted, marginTop: 2 },
  note: { marginTop: 10, padding: 10, borderRadius: 12, backgroundColor: colors.surface, gap: 2 },
  noteTitle: { fontSize: 12.5, color: colors.orangeDark },
  noteText: { fontSize: 13.5, color: colors.text },
  scroll: { flexShrink: 1 },
  form: { paddingTop: 12, paddingBottom: 4, gap: 6 },
  label: { fontSize: 13.5, marginTop: 8 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  stepButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  partyCount: { fontSize: 20, minWidth: 26, textAlign: 'center' },
  input: {
    minHeight: 48,
    borderRadius: 14,
    backgroundColor: colors.surface,
    paddingHorizontal: 14,
    fontFamily: fonts.regular,
    fontSize: 15,
    color: colors.text,
  },
  notes: { minHeight: 70, paddingTop: 12, textAlignVertical: 'top' },
  footer: { paddingTop: 6, borderTopWidth: 1, borderTopColor: colors.border, marginTop: 6, gap: 8 },
  primary: {
    marginTop: 6,
    height: 52,
    borderRadius: 16,
    backgroundColor: colors.orange,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryText: { color: colors.white, fontSize: 16 },
  disabled: { opacity: 0.5 },
  cancel: {
    height: 48,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: colors.red,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelText: { color: colors.red, fontSize: 15 },
  ok: { fontSize: 13.5, color: colors.green },
  error: { fontSize: 13.5, color: colors.red },
});
