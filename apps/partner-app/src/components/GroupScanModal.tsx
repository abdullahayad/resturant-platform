import { useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import { CheckCircle2, ScanLine, Users, X, XCircle } from 'lucide-react-native';
import { useTheme } from '../theme/ThemeContext';
import type { ThemeColors } from '../theme/colors';
import { useAuth } from '../lib/AuthContext';
import { api, type TableGameGroup } from '../lib/api';
import { radii } from '../theme/tokens';

type Step =
  | { kind: 'form' }
  | { kind: 'scanning'; group: TableGameGroup }
  | { kind: 'checking'; group: TableGameGroup }
  | { kind: 'result'; group: TableGameGroup; ok: boolean; text: string };

// Group Scan: the waiter picks the table and the group name, then scans
// every player's "My visit code". Each scan records the visit too. Uses
// expo-camera, which is already in the app (Scan Visit), so no new build.
// Opened with a group (tapped in Today's groups), it goes straight to the
// camera to add more players to it.
export function GroupScanModal({ onClose, group: existing }: { onClose: (changed: boolean) => void; group?: TableGameGroup }) {
  const { t } = useTranslation('tableGame');
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { token } = useAuth();
  const [permission, requestPermission] = useCameraPermissions();
  const [step, setStep] = useState<Step>(existing ? { kind: 'scanning', group: existing } : { kind: 'form' });
  const [table, setTable] = useState('');
  const [name, setName] = useState('');
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const busy = useRef(false);
  const changed = useRef(false);

  const create = async () => {
    if (!token || !table.trim() || name.trim().length < 2) return;
    setCreating(true);
    setFormError(null);
    try {
      const group = await api.createTableGameGroup(token, table.trim(), name.trim());
      changed.current = true;
      busy.current = false;
      setStep({ kind: 'scanning', group });
    } catch (e) {
      setFormError(e instanceof Error ? e.message : t('groupScan.failed'));
    } finally {
      setCreating(false);
    }
  };

  const onScanned = async ({ data }: BarcodeScanningResult) => {
    if (busy.current || !token || step.kind !== 'scanning') return;
    busy.current = true;
    const group = step.group;
    setStep({ kind: 'checking', group });
    try {
      const res = await api.scanIntoTableGameGroup(token, group.id, data);
      const label = res.scanned.customerName;
      setStep({
        kind: 'result',
        group: res,
        ok: true,
        text: res.alreadyInGroup ? t('groupScan.alreadyIn', { name: label }) : t('groupScan.added', { name: label }),
      });
    } catch (e) {
      setStep({ kind: 'result', group, ok: false, text: e instanceof Error ? e.message : t('groupScan.failed') });
    }
  };

  const scanNext = () => {
    if (step.kind !== 'result') return;
    busy.current = false;
    setStep({ kind: 'scanning', group: step.group });
  };

  const close = () => onClose(changed.current);
  const group = step.kind === 'form' ? null : step.group;

  let body;
  if (step.kind === 'form') {
    body = (
      <ScrollView contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled">
        <Text style={styles.label}>{t('groupScan.tableLabel')}</Text>
        <TextInput
          value={table}
          onChangeText={setTable}
          placeholder={t('groupScan.tablePlaceholder')}
          placeholderTextColor={colors.mutedForeground}
          maxLength={20}
          style={styles.input}
        />
        <Text style={styles.label}>{t('groupScan.nameLabel')}</Text>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder={t('groupScan.namePlaceholder')}
          placeholderTextColor={colors.mutedForeground}
          maxLength={24}
          style={styles.input}
        />
        {formError && <Text style={styles.error}>{formError}</Text>}
        <Pressable
          onPress={create}
          disabled={creating || !table.trim() || name.trim().length < 2}
          style={[styles.primaryButton, (creating || !table.trim() || name.trim().length < 2) && styles.disabled]}
        >
          {creating ? (
            <ActivityIndicator color={colors.primaryForeground} />
          ) : (
            <>
              <ScanLine size={18} color={colors.primaryForeground} />
              <Text style={styles.primaryButtonText}>{t('groupScan.create')}</Text>
            </>
          )}
        </Pressable>
      </ScrollView>
    );
  } else if (Platform.OS === 'web') {
    body = <Text style={styles.notice}>{t('groupScan.phoneOnly')}</Text>;
  } else if (permission && !permission.granted) {
    body = (
      <View style={styles.form}>
        <Text style={styles.notice}>{t('groupScan.permissionNeeded')}</Text>
        <Pressable onPress={requestPermission} style={styles.primaryButton}>
          <Text style={styles.primaryButtonText}>{t('groupScan.allowCamera')}</Text>
        </Pressable>
      </View>
    );
  } else if (permission) {
    // The camera stays on between scans (switching it off and on left it
    // black on some phones - see VisitScanModal).
    body = (
      <View style={styles.cameraWrap}>
        <CameraView
          style={StyleSheet.absoluteFill}
          facing="back"
          barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
          onBarcodeScanned={step.kind === 'scanning' ? onScanned : undefined}
        />
        <View style={styles.frame} pointerEvents="none" />
        <Text style={styles.cameraHint}>{step.kind === 'checking' ? '…' : t('groupScan.pointCamera')}</Text>
        {step.kind === 'result' && (
          <View style={styles.resultLayer}>
            <View style={styles.result}>
              {step.ok ? <CheckCircle2 size={44} color={colors.success} /> : <XCircle size={44} color={colors.destructive} />}
              <Text style={styles.resultText}>{step.text}</Text>
              <Pressable onPress={scanNext} style={styles.primaryButton}>
                <ScanLine size={18} color={colors.primaryForeground} />
                <Text style={styles.primaryButtonText}>{t('groupScan.scanNext')}</Text>
              </Pressable>
            </View>
          </View>
        )}
      </View>
    );
  }

  return (
    <Modal visible animationType="slide" onRequestClose={close} statusBarTranslucent>
      <View style={styles.container}>
        <View style={styles.headerRow}>
          <View style={styles.flex1}>
            <Text style={styles.title}>{group ? group.name : t('groupScan.start')}</Text>
            <Text style={styles.subtitle}>
              {group ? `${t('groupScan.table', { table: group.tableLabel })} · ${t('groupScan.players', { count: group.players.length })}` : t('groupScan.body')}
            </Text>
          </View>
          <Pressable onPress={close} style={styles.closeButton} accessibilityRole="button" accessibilityLabel={t('groupScan.done')}>
            <X size={22} color={colors.foreground} />
          </Pressable>
        </View>
        {body}
        {group && (
          <View style={styles.footer}>
            <View style={styles.players}>
              <Users size={16} color={colors.mutedForeground} />
              <Text style={styles.playersText} numberOfLines={2}>
                {group.players.map((p) => p.name ?? '—').join(' · ') || '—'}
              </Text>
            </View>
            <Pressable onPress={close} style={styles.secondaryButton}>
              <Text style={styles.secondaryButtonText}>{t('groupScan.done')}</Text>
            </Pressable>
          </View>
        )}
      </View>
    </Modal>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background, paddingTop: 48 },
    headerRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingHorizontal: 16, paddingBottom: 12 },
    flex1: { flex: 1 },
    title: { fontSize: 20, fontWeight: '700', color: colors.foreground },
    subtitle: { fontSize: 13, color: colors.mutedForeground, marginTop: 4 },
    closeButton: { padding: 6 },
    form: { padding: 16, gap: 10 },
    label: { fontSize: 13.5, fontWeight: '600', color: colors.foreground },
    input: {
      borderRadius: radii.sm,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.secondary,
      color: colors.foreground,
      paddingHorizontal: 12,
      paddingVertical: 10,
      fontSize: 15,
    },
    error: { fontSize: 13, color: colors.destructive },
    notice: { fontSize: 15, color: colors.foreground, textAlign: 'center', padding: 24 },
    primaryButton: {
      flexDirection: 'row',
      gap: 8,
      backgroundColor: colors.primary,
      borderRadius: radii.md,
      paddingVertical: 12,
      paddingHorizontal: 18,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: 8,
    },
    primaryButtonText: { color: colors.primaryForeground, fontSize: 15, fontWeight: '700' },
    secondaryButton: { borderWidth: 1, borderColor: colors.border, borderRadius: radii.md, paddingVertical: 12, alignItems: 'center' },
    secondaryButtonText: { color: colors.foreground, fontSize: 15, fontWeight: '700' },
    disabled: { opacity: 0.5 },
    cameraWrap: { flex: 1, overflow: 'hidden', backgroundColor: '#000' },
    frame: {
      position: 'absolute',
      alignSelf: 'center',
      top: '22%',
      width: 230,
      height: 230,
      borderWidth: 3,
      borderColor: colors.primary,
      borderRadius: 20,
    },
    cameraHint: {
      position: 'absolute',
      bottom: 24,
      alignSelf: 'center',
      color: '#fff',
      fontSize: 15,
      fontWeight: '600',
      backgroundColor: 'rgba(0,0,0,0.55)',
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: 999,
    },
    resultLayer: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'center', padding: 24 },
    result: { backgroundColor: colors.card, borderRadius: radii.md, padding: 20, alignItems: 'center', gap: 10 },
    resultText: { fontSize: 16, fontWeight: '600', color: colors.foreground, textAlign: 'center' },
    footer: { padding: 16, gap: 10, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.card },
    players: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    playersText: { flex: 1, fontSize: 14, color: colors.foreground },
  });
