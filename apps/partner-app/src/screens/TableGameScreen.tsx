import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { CheckSquare, Circle, CircleDot, Dices, Gift, Lightbulb, Minus, Plus, ScanLine, Square, Trash2, Users } from 'lucide-react-native';
import { useTheme } from '../theme/ThemeContext';
import type { ThemeColors } from '../theme/colors';
import { useAuth } from '../lib/AuthContext';
import {
  api,
  type TableGameGroup,
  type TableGameOverview,
  type TableGameQuestion,
  type TableGameSettings,
  type TableGameTemplate,
  type Text2,
} from '../lib/api';
import { ChipSelect } from '../components/ChipSelect';
import { GroupScanModal } from '../components/GroupScanModal';
import { LoadingState } from '../components/LoadingState';
import { radii, cardShadow } from '../theme/tokens';

const TEMPLATE_GROUPS: TableGameTemplate['group'][] = ['menu', 'offers', 'events', 'place'];
const PERCENTS = [5, 10, 15, 20, 25, 30, 40, 50];

type Message = { ok: boolean; text: string } | null;

// Table Game: Group Scan for every staff member; the game setup (prize,
// game facts, round 3 questions) for the owner and managers. The customer
// app's game reads this setup when a group starts playing.
export function TableGameScreen() {
  const { t } = useTranslation('tableGame');
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { token, staff } = useAuth();
  const canSetUp = !staff || staff.role !== 'MENU_EDITOR';
  const [data, setData] = useState<TableGameOverview | null>(null);
  const [loading, setLoading] = useState(canSetUp);
  const [groups, setGroups] = useState<TableGameGroup[]>([]);
  const [scanOpen, setScanOpen] = useState(false);
  // A group from Today's groups, reopened to add more players.
  const [scanGroup, setScanGroup] = useState<TableGameGroup | undefined>(undefined);

  const load = useCallback(() => {
    if (!token) return;
    if (canSetUp) {
      api
        .tableGame(token)
        .then(setData)
        .catch(() => {})
        .finally(() => setLoading(false));
    }
    api.tableGameGroupsToday(token).then(setGroups).catch(() => {});
  }, [token, canSetUp]);

  useEffect(load, [load]);

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <View style={styles.titleRow}>
        <Dices size={22} color={colors.primary} />
        <Text style={styles.title}>{t('title')}</Text>
      </View>
      <Text style={styles.muted}>{t('subtitle')}</Text>

      <View style={styles.card}>
        <View style={styles.cardTitleRow}>
          <ScanLine size={20} color={colors.primary} />
          <View style={styles.flex1}>
            <Text style={styles.cardTitle}>{t('groupScan.title')}</Text>
            <Text style={styles.muted}>{t('groupScan.body')}</Text>
          </View>
        </View>
        {data && !data.settings.isActive && <Text style={styles.warn}>{t('groupScan.needOn')}</Text>}
        <Pressable
          style={[styles.primaryButton, data && !data.settings.isActive && styles.disabled]}
          disabled={!!data && !data.settings.isActive}
          onPress={() => {
            setScanGroup(undefined);
            setScanOpen(true);
          }}
        >
          <ScanLine size={18} color={colors.primaryForeground} />
          <Text style={styles.primaryButtonText}>{t('groupScan.start')}</Text>
        </Pressable>
        <Text style={styles.label}>{t('groupScan.today')}</Text>
        {groups.length > 0 && <Text style={styles.muted}>{t('groupScan.tapToAdd')}</Text>}
        {groups.length === 0 ? (
          <Text style={styles.muted}>{t('groupScan.none')}</Text>
        ) : (
          groups.map((g) => (
            <Pressable
              key={g.id}
              style={styles.groupRow}
              onPress={() => {
                setScanGroup(g);
                setScanOpen(true);
              }}
              accessibilityRole="button"
            >
              <Users size={16} color={colors.mutedForeground} />
              <View style={styles.flex1}>
                <Text style={styles.groupName}>
                  {g.name} · {t('groupScan.table', { table: g.tableLabel })}
                </Text>
                <Text style={styles.muted} numberOfLines={1}>
                  {t('groupScan.players', { count: g.players.length })}
                  {g.players.length ? ` - ${g.players.map((p) => p.name ?? '—').join(', ')}` : ''}
                </Text>
              </View>
              <Plus size={18} color={colors.primary} />
            </Pressable>
          ))
        )}
      </View>

      {canSetUp && (loading ? <LoadingState /> : data && <Setup data={data} reload={load} />)}

      {scanOpen && (
        <GroupScanModal
          group={scanGroup}
          onClose={(changed) => {
            setScanOpen(false);
            if (changed) load();
          }}
        />
      )}
    </ScrollView>
  );
}

function toForm(s: TableGameSettings): TableGameSettings {
  return {
    isActive: s.isActive,
    prizeType: s.prizeType,
    prizeItemEn: s.prizeItemEn,
    prizeItemAr: s.prizeItemAr,
    prizePercent: s.prizePercent,
    prizesPerDay: s.prizesPerDay,
    championPerkEn: s.championPerkEn,
    championPerkAr: s.championPerkAr,
    floors: s.floors,
    tables: s.tables,
    yearOpened: s.yearOpened,
    chairColour: s.chairColour,
    staffColour: s.staffColour,
    signatureDishId: s.signatureDishId,
  };
}

function Setup({ data, reload }: { data: TableGameOverview; reload: () => void }) {
  const { t, i18n } = useTranslation('tableGame');
  const ar = i18n.language === 'ar';
  const tx = (v: Text2) => (ar ? v.ar : v.en);
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { token } = useAuth();
  const [form, setForm] = useState<TableGameSettings>(() => toForm(data.settings));
  const [saving, setSaving] = useState<'settings' | 'facts' | null>(null);
  const [message, setMessage] = useState<{ where: 'settings' | 'facts'; m: Message } | null>(null);
  const [selected, setSelected] = useState<string[]>(data.settings.selectedTemplates);

  useEffect(() => {
    setForm(toForm(data.settings));
    setSelected(data.settings.selectedTemplates);
  }, [data]);

  const set = <K extends keyof TableGameSettings>(key: K, value: TableGameSettings[K]) => {
    setMessage(null);
    setForm((f) => ({ ...f, [key]: value }));
  };

  const save = async (where: 'settings' | 'facts') => {
    if (!token) return;
    setSaving(where);
    try {
      await api.updateTableGameSettings(token, form);
      setMessage({ where, m: { ok: true, text: t('settings.saved') } });
      reload();
    } catch (e) {
      setMessage({ where, m: { ok: false, text: e instanceof Error ? e.message : t('settings.failed') } });
    } finally {
      setSaving(null);
    }
  };

  const toggleTemplate = (key: string) => {
    if (!token) return;
    const next = selected.includes(key) ? selected.filter((k) => k !== key) : [...selected, key];
    setSelected(next);
    api
      .setTableGameTemplates(token, next)
      .then(reload)
      .catch(() => setSelected(selected));
  };

  const numberField = (key: 'floors' | 'tables' | 'yearOpened', label: string, max: number) => (
    <View style={styles.factField}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        value={form[key] == null ? '' : String(form[key])}
        onChangeText={(v) => {
          const n = parseInt(v.replace(/[^0-9]/g, ''), 10);
          set(key, Number.isFinite(n) ? Math.min(n, max) : null);
        }}
        keyboardType="number-pad"
        maxLength={4}
        placeholder="—"
        placeholderTextColor={colors.mutedForeground}
        style={styles.input}
      />
    </View>
  );

  const colourOptions = Object.entries(data.colours).map(([id, v]) => ({ id, label: tx(v) }));
  const summary = data.summary;

  return (
    <>
      {/* Game & prize */}
      <View style={styles.card}>
        <View style={styles.cardTitleRow}>
          <Gift size={20} color={colors.primary} />
          <View style={styles.flex1}>
            <Text style={styles.cardTitle}>{t('settings.title')}</Text>
            <Text style={styles.muted}>{t('settings.onHint')}</Text>
          </View>
        </View>
        <View style={styles.row}>
          <Text style={styles.label}>{form.isActive ? t('settings.on') : t('settings.off')}</Text>
          <Switch value={form.isActive} onValueChange={(v) => set('isActive', v)} />
        </View>

        <Text style={styles.label}>{t('settings.prizeType')}</Text>
        <ChipSelect
          multi={false}
          options={[
            { id: 'FREE_ITEM', label: t('settings.freeItem') },
            { id: 'PERCENT_OFF', label: t('settings.percentOff') },
          ]}
          selectedIds={[form.prizeType]}
          onToggle={(id) => set('prizeType', id as TableGameSettings['prizeType'])}
        />
        {form.prizeType === 'FREE_ITEM' ? (
          <>
            <Text style={styles.label}>{t('settings.itemEn')}</Text>
            <TextInput
              value={form.prizeItemEn}
              onChangeText={(v) => set('prizeItemEn', v)}
              placeholder={t('settings.itemPlaceholderEn')}
              placeholderTextColor={colors.mutedForeground}
              maxLength={80}
              style={styles.input}
            />
            <Text style={styles.label}>{t('settings.itemAr')}</Text>
            <TextInput
              value={form.prizeItemAr}
              onChangeText={(v) => set('prizeItemAr', v)}
              placeholder={t('settings.itemPlaceholderAr')}
              placeholderTextColor={colors.mutedForeground}
              maxLength={80}
              style={[styles.input, styles.rtl]}
            />
          </>
        ) : (
          <>
            <Text style={styles.label}>{t('settings.percent')}</Text>
            <ChipSelect
              multi={false}
              options={PERCENTS.map((p) => ({ id: String(p), label: `${p}%` }))}
              selectedIds={form.prizePercent ? [String(form.prizePercent)] : []}
              onToggle={(id) => set('prizePercent', Number(id))}
            />
          </>
        )}

        <View style={styles.row}>
          <View style={styles.flex1}>
            <Text style={styles.label}>{t('settings.perDay')}</Text>
            <Text style={styles.muted}>{t('settings.perDayHint')}</Text>
          </View>
          <View style={styles.stepper}>
            <Pressable style={styles.stepButton} onPress={() => set('prizesPerDay', Math.max(1, form.prizesPerDay - 1))} accessibilityLabel="-">
              <Minus size={18} color={colors.foreground} />
            </Pressable>
            <Text style={styles.count}>{form.prizesPerDay}</Text>
            <Pressable style={styles.stepButton} onPress={() => set('prizesPerDay', Math.min(100, form.prizesPerDay + 1))} accessibilityLabel="+">
              <Plus size={18} color={colors.foreground} />
            </Pressable>
          </View>
        </View>

        <Text style={styles.label}>{t('settings.perk')}</Text>
        <Text style={styles.muted}>{t('settings.perkHint')}</Text>
        <TextInput
          value={form.championPerkEn}
          onChangeText={(v) => set('championPerkEn', v)}
          placeholder={t('settings.perkPlaceholderEn')}
          placeholderTextColor={colors.mutedForeground}
          maxLength={80}
          style={styles.input}
        />
        <TextInput
          value={form.championPerkAr}
          onChangeText={(v) => set('championPerkAr', v)}
          placeholder={t('settings.perkPlaceholderAr')}
          placeholderTextColor={colors.mutedForeground}
          maxLength={80}
          style={[styles.input, styles.rtl]}
        />
        <SaveButton busy={saving === 'settings'} onPress={() => save('settings')} label={t('settings.save')} />
        {message?.where === 'settings' && message.m && <Text style={message.m.ok ? styles.ok : styles.error}>{message.m.text}</Text>}
      </View>

      {/* Game facts */}
      <View style={styles.card}>
        <View style={styles.cardTitleRow}>
          <Lightbulb size={20} color={colors.primary} />
          <View style={styles.flex1}>
            <Text style={styles.cardTitle}>{t('facts.title')}</Text>
            <Text style={styles.muted}>{t('facts.body')}</Text>
          </View>
        </View>
        <View style={styles.factsRow}>
          {numberField('floors', t('facts.floors'), 30)}
          {numberField('tables', t('facts.tables'), 500)}
          {numberField('yearOpened', t('facts.yearOpened'), 2100)}
        </View>
        <Text style={styles.label}>{t('facts.chairColour')}</Text>
        <ChipSelect
          multi={false}
          options={colourOptions}
          selectedIds={form.chairColour ? [form.chairColour] : []}
          onToggle={(id) => set('chairColour', form.chairColour === id ? null : id)}
        />
        <Text style={styles.label}>{t('facts.staffColour')}</Text>
        <ChipSelect
          multi={false}
          options={colourOptions}
          selectedIds={form.staffColour ? [form.staffColour] : []}
          onToggle={(id) => set('staffColour', form.staffColour === id ? null : id)}
        />
        <Text style={styles.label}>{t('facts.signatureDish')}</Text>
        {data.dishes.length === 0 ? (
          <Text style={styles.muted}>{t('facts.none')}</Text>
        ) : (
          <ChipSelect
            multi={false}
            options={data.dishes.map((d) => ({ id: d.id, label: ar ? d.nameAr : d.nameEn }))}
            selectedIds={form.signatureDishId ? [form.signatureDishId] : []}
            onToggle={(id) => set('signatureDishId', form.signatureDishId === id ? null : id)}
          />
        )}
        <SaveButton busy={saving === 'facts'} onPress={() => save('facts')} label={t('settings.save')} />
        {message?.where === 'facts' && message.m && <Text style={message.m.ok ? styles.ok : styles.error}>{message.m.text}</Text>}
      </View>

      {/* Round 3: ready questions */}
      <View style={styles.card}>
        <View style={styles.cardTitleRow}>
          <CheckSquare size={20} color={colors.primary} />
          <View style={styles.flex1}>
            <Text style={styles.cardTitle}>{t('questions.title')}</Text>
            <Text style={styles.muted}>{t('questions.body')}</Text>
          </View>
        </View>
        <View style={styles.summaryBox}>
          <Text style={styles.summaryText}>{t('questions.summary', { ready: summary.readyTemplates, own: summary.approvedOwn })}</Text>
          <Text style={styles.muted}>
            {summary.autoFill > 0
              ? t('questions.autoFill', { perGame: summary.perGame, count: summary.autoFill })
              : t('questions.full', { perGame: summary.perGame })}
          </Text>
          {!summary.priceFresh && <Text style={styles.warn}>{t('questions.priceOff')}</Text>}
        </View>

        {TEMPLATE_GROUPS.map((group) => (
          <View key={group} style={styles.templateGroup}>
            <Text style={styles.groupTitle}>{t(`questions.groups.${group}`)}</Text>
            {data.templates
              .filter((tp) => tp.group === group)
              .map((tp) => {
                const on = selected.includes(tp.key);
                return (
                  <Pressable key={tp.key} style={[styles.templateRow, on && styles.templateRowOn]} onPress={() => toggleTemplate(tp.key)}>
                    {on ? <CheckSquare size={20} color={colors.primary} /> : <Square size={20} color={colors.mutedForeground} />}
                    <View style={styles.flex1}>
                      <Text style={styles.templateLabel}>{tx(tp.label)}</Text>
                      {tp.sample ? (
                        <Text style={styles.muted}>
                          {t('questions.example')} {tx(tp.sample.text)} {'· '}
                          {t('questions.answer', { answer: tx(tp.sample.choices[tp.sample.correctIndex]) })}
                        </Text>
                      ) : (
                        <Text style={styles.warn}>{t('questions.needs', { needs: tx(tp.needs) })}</Text>
                      )}
                    </View>
                  </Pressable>
                );
              })}
          </View>
        ))}
      </View>

      <OwnQuestions questions={data.questions} reload={reload} />
    </>
  );
}

function SaveButton({ busy, onPress, label }: { busy: boolean; onPress: () => void; label: string }) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  return (
    <Pressable onPress={onPress} disabled={busy} style={[styles.primaryButton, busy && styles.disabled]}>
      {busy ? <ActivityIndicator color={colors.primaryForeground} /> : <Text style={styles.primaryButtonText}>{label}</Text>}
    </Pressable>
  );
}

type Draft = { id: string | null; text: string; choices: string[]; correctIndex: number };
const emptyDraft = (): Draft => ({ id: null, text: '', choices: ['', ''], correctIndex: 0 });

function OwnQuestions({ questions, reload }: { questions: TableGameQuestion[]; reload: () => void }) {
  const { t } = useTranslation('tableGame');
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { token } = useAuth();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const submit = async () => {
    if (!token || !draft) return;
    const choices = draft.choices.map((c) => c.trim());
    const filled = choices.filter(Boolean);
    if (draft.text.trim().length < 5 || filled.length < 2 || !choices[draft.correctIndex]) {
      setError(t('questions.needText'));
      return;
    }
    // Drop empty answer boxes, keeping the right answer pointed at.
    const correct = choices[draft.correctIndex];
    const payload = { text: draft.text.trim(), choices: filled, correctIndex: filled.indexOf(correct) };
    setSaving(true);
    setError(null);
    try {
      if (draft.id) await api.updateTableGameQuestion(token, draft.id, payload);
      else await api.createTableGameQuestion(token, payload);
      setDraft(null);
      reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : t('questions.failed'));
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = (q: TableGameQuestion, isActive: boolean) => {
    if (!token) return;
    api.updateTableGameQuestion(token, q.id, { isActive }).then(reload).catch(() => {});
  };

  const remove = (id: string) => {
    if (!token) return;
    setConfirmDeleteId(null);
    api.deleteTableGameQuestion(token, id).then(reload).catch(() => {});
  };

  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>{t('questions.ownTitle')}</Text>
      <Text style={styles.muted}>{t('questions.ownBody')}</Text>

      {questions.length === 0 && !draft && <Text style={styles.muted}>{t('questions.noOwn')}</Text>}
      {questions.map((q) => (
        <View key={q.id} style={styles.ownRow}>
          <View style={styles.row}>
            <View
              style={[
                styles.badge,
                q.status === 'APPROVED' ? styles.badgeOk : q.status === 'REJECTED' ? styles.badgeBad : styles.badgeWait,
              ]}
            >
              <Text
                style={[
                  styles.badgeText,
                  { color: q.status === 'APPROVED' ? colors.success : q.status === 'REJECTED' ? colors.destructive : colors.primary },
                ]}
              >
                {t(`questions.status.${q.status}`)}
              </Text>
            </View>
            <Switch value={q.isActive} onValueChange={(v) => toggleActive(q, v)} />
          </View>
          <Text style={styles.ownText}>{q.text}</Text>
          {q.choices.map((c, i) => (
            <Text key={i} style={[styles.ownChoice, i === q.correctIndex && styles.ownChoiceRight]}>
              {i === q.correctIndex ? '✓ ' : '• '}
              {c}
            </Text>
          ))}
          {q.status === 'REJECTED' && q.rejectionReason && <Text style={styles.error}>{t('questions.reason', { reason: q.rejectionReason })}</Text>}
          <View style={styles.actions}>
            <Pressable onPress={() => setDraft({ id: q.id, text: q.text, choices: [...q.choices], correctIndex: q.correctIndex })}>
              <Text style={styles.link}>{t('questions.edit')}</Text>
            </Pressable>
            {confirmDeleteId === q.id ? (
              <>
                <Text style={styles.muted}>{t('questions.deleteConfirm')}</Text>
                <Pressable onPress={() => remove(q.id)}>
                  <Text style={styles.danger}>{t('questions.delete')}</Text>
                </Pressable>
                <Pressable onPress={() => setConfirmDeleteId(null)}>
                  <Text style={styles.link}>{t('questions.cancel')}</Text>
                </Pressable>
              </>
            ) : (
              <Pressable onPress={() => setConfirmDeleteId(q.id)} accessibilityLabel={t('questions.delete')}>
                <Trash2 size={18} color={colors.destructive} />
              </Pressable>
            )}
          </View>
        </View>
      ))}

      {draft ? (
        <View style={styles.draft}>
          <Text style={styles.label}>{t('questions.questionLabel')}</Text>
          <TextInput
            value={draft.text}
            onChangeText={(v) => setDraft({ ...draft, text: v })}
            placeholder={t('questions.questionPlaceholder')}
            placeholderTextColor={colors.mutedForeground}
            maxLength={200}
            multiline
            style={[styles.input, styles.multiline]}
          />
          <Text style={styles.label}>{t('questions.answersLabel')}</Text>
          {draft.choices.map((c, i) => (
            <View key={i} style={styles.choiceRow}>
              <Pressable onPress={() => setDraft({ ...draft, correctIndex: i })} hitSlop={8} accessibilityRole="radio">
                {draft.correctIndex === i ? <CircleDot size={22} color={colors.success} /> : <Circle size={22} color={colors.mutedForeground} />}
              </Pressable>
              <TextInput
                value={c}
                onChangeText={(v) => setDraft({ ...draft, choices: draft.choices.map((x, j) => (j === i ? v : x)) })}
                placeholder={t('questions.answerPlaceholder', { n: i + 1 })}
                placeholderTextColor={colors.mutedForeground}
                maxLength={80}
                style={[styles.input, styles.flex1]}
              />
              {draft.choices.length > 2 && (
                <Pressable
                  onPress={() =>
                    setDraft({
                      ...draft,
                      choices: draft.choices.filter((_, j) => j !== i),
                      correctIndex: draft.correctIndex === i ? 0 : draft.correctIndex > i ? draft.correctIndex - 1 : draft.correctIndex,
                    })
                  }
                  hitSlop={8}
                >
                  <Minus size={18} color={colors.mutedForeground} />
                </Pressable>
              )}
            </View>
          ))}
          {draft.choices.length < 4 && (
            <Pressable onPress={() => setDraft({ ...draft, choices: [...draft.choices, ''] })}>
              <Text style={styles.link}>+ {t('questions.addAnswer')}</Text>
            </Pressable>
          )}
          {error && <Text style={styles.error}>{error}</Text>}
          <View style={styles.actions}>
            <Pressable onPress={submit} disabled={saving} style={[styles.primaryButton, styles.flex1, saving && styles.disabled]}>
              {saving ? <ActivityIndicator color={colors.primaryForeground} /> : <Text style={styles.primaryButtonText}>{t('questions.saveQuestion')}</Text>}
            </Pressable>
            <Pressable
              onPress={() => {
                setDraft(null);
                setError(null);
              }}
              style={styles.secondaryButton}
            >
              <Text style={styles.secondaryButtonText}>{t('questions.cancel')}</Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <Pressable onPress={() => setDraft(emptyDraft())} style={styles.secondaryButton}>
          <Text style={styles.secondaryButtonText}>+ {t('questions.add')}</Text>
        </Pressable>
      )}
    </View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: { gap: 16, paddingBottom: 40 },
    titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    title: { fontSize: 20, fontWeight: '600', color: colors.foreground },
    card: {
      borderRadius: radii.md,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.card,
      padding: 16,
      gap: 10,
      ...cardShadow,
    },
    cardTitleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
    cardTitle: { fontSize: 16, fontWeight: '700', color: colors.foreground },
    flex1: { flex: 1 },
    muted: { fontSize: 13, color: colors.mutedForeground },
    warn: { fontSize: 13, color: colors.primary },
    label: { fontSize: 13.5, fontWeight: '600', color: colors.foreground },
    row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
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
    multiline: { minHeight: 64, textAlignVertical: 'top' },
    rtl: { textAlign: 'right', writingDirection: 'rtl' },
    stepper: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    stepButton: {
      width: 38,
      height: 38,
      borderRadius: 19,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    count: { fontSize: 18, fontWeight: '700', color: colors.foreground, minWidth: 28, textAlign: 'center' },
    primaryButton: {
      flexDirection: 'row',
      gap: 8,
      backgroundColor: colors.primary,
      borderRadius: radii.md,
      paddingVertical: 12,
      paddingHorizontal: 16,
      alignItems: 'center',
      justifyContent: 'center',
    },
    primaryButtonText: { color: colors.primaryForeground, fontSize: 15, fontWeight: '700' },
    secondaryButton: {
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radii.md,
      paddingVertical: 12,
      paddingHorizontal: 16,
      alignItems: 'center',
    },
    secondaryButtonText: { color: colors.foreground, fontSize: 15, fontWeight: '700' },
    disabled: { opacity: 0.5 },
    ok: { fontSize: 13, color: colors.success },
    error: { fontSize: 13, color: colors.destructive },
    groupRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 },
    groupName: { fontSize: 14, fontWeight: '600', color: colors.foreground },
    factsRow: { flexDirection: 'row', gap: 10 },
    factField: { flex: 1, gap: 6 },
    summaryBox: { borderRadius: radii.sm, backgroundColor: colors.secondary, padding: 12, gap: 4 },
    summaryText: { fontSize: 14, fontWeight: '700', color: colors.foreground },
    templateGroup: { gap: 6, marginTop: 6 },
    groupTitle: { fontSize: 14, fontWeight: '700', color: colors.primary },
    templateRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 10,
      padding: 10,
      borderRadius: radii.sm,
      borderWidth: 1,
      borderColor: colors.border,
    },
    templateRowOn: { borderColor: colors.primary, backgroundColor: colors.primaryTint15 },
    templateLabel: { fontSize: 14, fontWeight: '600', color: colors.foreground },
    ownRow: { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 10, gap: 4 },
    ownText: { fontSize: 15, fontWeight: '600', color: colors.foreground },
    ownChoice: { fontSize: 13.5, color: colors.mutedForeground },
    ownChoiceRight: { color: colors.success, fontWeight: '600' },
    badge: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 },
    badgeOk: { backgroundColor: colors.successTint15 },
    badgeBad: { backgroundColor: colors.destructiveTint15 },
    badgeWait: { backgroundColor: colors.primaryTint15 },
    badgeText: { fontSize: 12, fontWeight: '600' },
    actions: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 4, flexWrap: 'wrap' },
    link: { fontSize: 14, fontWeight: '600', color: colors.primary },
    danger: { fontSize: 14, fontWeight: '700', color: colors.destructive },
    draft: { gap: 8, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 10 },
    choiceRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  });
