import { router, useFocusEffect } from 'expo-router';
import { Moon } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { api, type RamadanStatus } from '../lib/api';
import { useArea } from '../lib/area';
import { addDays, baghdadNow } from '../lib/format';
import { placeForProvince, ramadanTimes } from '../lib/prayerTimes';
import { useDateLabels } from '../lib/useDateLabels';
import { colors } from '../theme';
import { AppText } from './AppText';

const toMinutes = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

// Ramadan on Home, switched on from the admin portal: a compact card with
// the countdown the week before, then the day number, a live countdown to
// iftar (or to the end of suhoor), today's approximate times for the
// chosen area, and shortcuts to iftar events and places open for suhoor.
export function RamadanCard() {
  const { t, i18n } = useTranslation();
  const ar = i18n.language === 'ar';
  const { area } = useArea();
  const { timeLabel } = useDateLabels();
  const [status, setStatus] = useState<RamadanStatus | null>(null);
  const [, tick] = useState(0);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      api
        .ramadan()
        .then((s) => {
          if (!cancelled) setStatus(s);
        })
        .catch(() => {});
      return () => {
        cancelled = true;
      };
    }, []),
  );

  // Keeps the countdown current.
  useEffect(() => {
    if (status?.phase !== 'ramadan') return;
    const timer = setInterval(() => tick((n) => n + 1), 30_000);
    return () => clearInterval(timer);
  }, [status?.phase]);

  if (!status || status.phase === 'off') return null;

  const place = placeForProvince(area?.provinceNameEn);
  const placeName = area ? (ar ? area.provinceNameAr : area.provinceNameEn) : ar ? 'بغداد' : 'Baghdad';
  const now = baghdadNow();

  let headline = '';
  let times: { suhoorEnds: string; iftar: string } | null = null;
  if (status.phase === 'countdown') {
    headline = t('ramadan.startsIn', { count: status.daysUntil });
  } else {
    times = ramadanTimes(now.date, place);
    const minute = toMinutes(now.time);
    const dawn = toMinutes(times.suhoorEnds);
    const sunset = toMinutes(times.iftar);
    const left = (target: number) => {
      const m = target - minute;
      return t('ramadan.hm', { h: Math.floor(m / 60), m: m % 60 });
    };
    if (minute < dawn) headline = t('ramadan.suhoorEndsIn', { time: left(dawn) });
    else if (minute < sunset) headline = t('ramadan.iftarIn', { time: left(sunset) });
    else headline = t('ramadan.iftarNow', { time: timeLabel(ramadanTimes(addDays(now.date, 1), place).suhoorEnds) });
  }

  return (
    <View style={styles.card}>
      <View style={styles.top}>
        <View style={styles.moon}>
          <Moon size={18} color="#F6D58E" fill="#F6D58E" />
        </View>
        <View style={styles.flex}>
          <AppText weight="bold" style={styles.title} numberOfLines={1}>
            {status.phase === 'ramadan' ? t('ramadan.day', { day: status.day, total: status.totalDays }) : t('ramadan.kareem')}
          </AppText>
          {!!headline && (
            <AppText style={styles.headline} numberOfLines={1}>
              {headline}
            </AppText>
          )}
        </View>
        {times && (
          <View style={styles.times}>
            <View style={styles.time}>
              <AppText style={styles.timeLabel}>{t('ramadan.suhoorEnds')}</AppText>
              <AppText weight="bold" style={styles.timeValue}>
                {timeLabel(times.suhoorEnds)}
              </AppText>
            </View>
            <View style={styles.time}>
              <AppText style={styles.timeLabel}>{t('ramadan.iftar')}</AppText>
              <AppText weight="bold" style={styles.timeValue}>
                {timeLabel(times.iftar)}
              </AppText>
            </View>
          </View>
        )}
      </View>

      {(status.iftarEventType || status.suhoorMood) && (
        <View style={styles.row}>
          {status.iftarEventType && (
            <Pressable
              style={styles.shortcut}
              onPress={() => router.navigate({ pathname: '/events', params: { typeId: status.iftarEventType!.id } })}
              accessibilityRole="button"
            >
              <AppText weight="bold" style={styles.shortcutText} numberOfLines={1}>
                {(status.iftarEventType.icon ? status.iftarEventType.icon + ' ' : '') + t('ramadan.iftarPlaces')}
              </AppText>
            </Pressable>
          )}
          {status.suhoorMood && (
            <Pressable
              style={styles.shortcut}
              onPress={() =>
                router.push({
                  pathname: '/explore',
                  params: { moodId: status.suhoorMood!.id, moodName: ar ? status.suhoorMood!.nameAr : status.suhoorMood!.nameEn },
                })
              }
              accessibilityRole="button"
            >
              <AppText weight="bold" style={styles.shortcutText} numberOfLines={1}>
                {status.suhoorMood.emoji + ' ' + t('ramadan.suhoorPlaces')}
              </AppText>
            </Pressable>
          )}
        </View>
      )}
      {times && <AppText style={styles.note}>{t('ramadan.note', { place: placeName })}</AppText>}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { marginHorizontal: 16, marginTop: 12, borderRadius: 18, backgroundColor: '#1F1640', paddingHorizontal: 14, paddingVertical: 12, gap: 10 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  moon: { width: 34, height: 34, borderRadius: 17, backgroundColor: 'rgba(246,213,142,0.15)', alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1 },
  title: { fontSize: 15, color: colors.white },
  headline: { fontSize: 13, color: '#F6D58E', marginTop: 1 },
  times: { flexDirection: 'row', gap: 12 },
  time: { alignItems: 'center' },
  timeLabel: { fontSize: 11, color: 'rgba(255,255,255,0.7)' },
  timeValue: { fontSize: 14, color: colors.white },
  row: { flexDirection: 'row', gap: 8 },
  shortcut: { flex: 1, height: 36, borderRadius: 10, backgroundColor: colors.orange, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  shortcutText: { color: colors.white, fontSize: 13 },
  note: { fontSize: 11, color: 'rgba(255,255,255,0.55)' },
});
