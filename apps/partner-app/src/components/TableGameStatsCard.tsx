import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Dices } from 'lucide-react-native';
import { useTheme } from '../theme/ThemeContext';
import type { ThemeColors } from '../theme/colors';
import { useAuth } from '../lib/AuthContext';
import { api, type TableGameStats } from '../lib/api';
import { radii, cardShadow } from '../theme/tokens';

const GAME_GREEN = '#22C55E';

// Dashboard: Table Game numbers in their own card. Only shown when the
// game is switched on for this restaurant (the tableGame flag); owner and
// managers only - for anyone else the stats don't load and it stays hidden.
export function TableGameStatsCard() {
  const { t } = useTranslation('tableGame');
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { token } = useAuth();
  const [stats, setStats] = useState<TableGameStats | null>(null);

  useEffect(() => {
    if (!token) return;
    api.tableGameStats(token).then(setStats).catch(() => {});
  }, [token]);

  if (!stats) return null;
  const items: { label: string; value: string }[] = [
    { label: t('stats.today'), value: String(stats.gamesToday) },
    { label: t('stats.last7'), value: String(stats.gamesLast7Days) },
    { label: t('stats.total'), value: String(stats.gamesTotal) },
    { label: t('stats.players'), value: String(stats.players) },
    { label: t('stats.guests'), value: String(stats.guests) },
    { label: t('stats.playedAgain'), value: String(stats.playedAgain) },
    { label: t('stats.groupSize'), value: stats.averageGroupSize ? String(stats.averageGroupSize) : '—' },
    { label: t('stats.topTable'), value: stats.topTable ? stats.topTable.label : '—' },
  ];

  return (
    <View style={styles.card}>
      <View style={styles.titleRow}>
        <View style={styles.iconTile}>
          <Dices size={18} color={GAME_GREEN} />
        </View>
        <View style={styles.flex1}>
          <Text style={styles.title}>{t('stats.title')}</Text>
          <Text style={styles.muted}>{t('stats.subtitle')}</Text>
        </View>
      </View>
      <View style={styles.grid}>
        {items.map((it) => (
          <View key={it.label} style={styles.cell}>
            <Text style={styles.value}>{it.value}</Text>
            <Text style={styles.label} numberOfLines={2}>
              {it.label}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    card: {
      borderRadius: radii.md,
      borderWidth: 1,
      borderColor: 'rgba(34,197,94,0.35)',
      backgroundColor: colors.card,
      padding: 16,
      gap: 12,
      ...cardShadow,
    },
    titleRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    iconTile: {
      width: 34,
      height: 34,
      borderRadius: 10,
      backgroundColor: 'rgba(34,197,94,0.15)',
      alignItems: 'center',
      justifyContent: 'center',
    },
    flex1: { flex: 1 },
    title: { fontSize: 16, fontWeight: '700', color: colors.foreground },
    muted: { fontSize: 12.5, color: colors.mutedForeground },
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    cell: {
      flexGrow: 1,
      flexBasis: '22%',
      minWidth: 72,
      borderRadius: radii.sm,
      backgroundColor: colors.secondary,
      paddingVertical: 10,
      paddingHorizontal: 8,
      alignItems: 'center',
      gap: 2,
    },
    value: { fontSize: 20, fontWeight: '700', color: colors.foreground },
    label: { fontSize: 11.5, color: colors.mutedForeground, textAlign: 'center' },
  });
