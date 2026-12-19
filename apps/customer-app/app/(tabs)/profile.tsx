import { router, useFocusEffect } from 'expo-router';
import {
  Bookmark,
  CalendarCheck,
  ChevronLeft,
  ChevronRight,
  Eye,
  Gift,
  LifeBuoy,
  LogOut,
  MessageSquareText,
  Pencil,
  QrCode,
  Trash2,
  User,
} from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Alert,
  I18nManager,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '../../src/components/AppText';
import { LegalFooter } from '../../src/components/LegalLinks';
import { StampCardBox } from '../../src/components/StampCardBox';
import { VisitCodeSheet } from '../../src/components/VisitCodeSheet';
import { api, type MyVisit, type NamedRef } from '../../src/lib/api';
import { useAuth } from '../../src/lib/auth';
import { chooseLanguage, type Language } from '../../src/i18n';
import { useDateLabels } from '../../src/lib/useDateLabels';
import { isActiveBooking } from '../../src/lib/myBookings';
import { useSaved } from '../../src/lib/saved';
import { colors, fonts, TAB_BAR_SPACE } from '../../src/theme';

export default function ProfileScreen() {
  const { t, i18n } = useTranslation();
  const insets = useSafeAreaInsets();
  const { status, customer, refresh, update, signOut, deleteAccount } = useAuth();
  const { dateLabel } = useDateLabels();
  const [showCode, setShowCode] = useState(false);
  const [editing, setEditing] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const [visits, setVisits] = useState<MyVisit[]>([]);
  const [followed, setFollowed] = useState<Awaited<ReturnType<typeof api.followedRestaurants>>>([]);
  const [critics, setCritics] = useState<Awaited<ReturnType<typeof api.followedCriticsList>>>([]);
  const [stampCards, setStampCards] = useState<Awaited<ReturnType<typeof api.myStampCards>>>([]);
  const [cuisines, setCuisines] = useState<NamedRef[]>([]);
  const [showAllFollowed, setShowAllFollowed] = useState(false);
  const [showRewards, setShowRewards] = useState(false);
  const [upcoming, setUpcoming] = useState(0);
  const saved = useSaved();
  const ar = i18n.language === 'ar';
  const Chevron = I18nManager.isRTL ? ChevronLeft : ChevronRight;

  // Fresh level and visits every time the tab is opened (a restaurant may
  // have just scanned the code).
  useFocusEffect(
    useCallback(() => {
      if (status !== 'signedIn') return;
      let cancelled = false;
      refresh();
      api
        .myVisits()
        .then((v) => {
          if (!cancelled) setVisits(v.items.slice(0, 5));
        })
        .catch(() => {});
      api
        .followedRestaurants()
        .then((f) => {
          if (!cancelled) setFollowed(f);
        })
        .catch(() => {});
      api
        .myStampCards()
        .then((c) => {
          if (!cancelled) setStampCards(c);
        })
        .catch(() => {});
      api
        .followedCriticsList()
        .then((c) => {
          if (!cancelled) setCritics(c);
        })
        .catch(() => {});
      api
        .myBookings(1)
        .then((b) => {
          if (!cancelled) setUpcoming(b.items.filter(isActiveBooking).length);
        })
        .catch(() => {});
      api
        .foodCategories()
        .then((c) => {
          if (!cancelled) setCuisines(c);
        })
        .catch(() => {});
      return () => {
        cancelled = true;
      };
    }, [status, refresh]),
  );

  if (status === 'loading') {
    return (
      <SafeAreaView style={styles.center}>
        <ActivityIndicator color={colors.orange} />
      </SafeAreaView>
    );
  }

  if (status === 'signedOut' || !customer) {
    return (
      <SafeAreaView style={styles.safe} edges={['top']}>
        <ScrollView contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + TAB_BAR_SPACE }]}>
          <AppText weight="bold" style={styles.title}>
            {t('tabs.profile')}
          </AppText>
          <View style={styles.signedOut}>
            <View style={styles.avatarBig}>
              <User size={40} color={colors.orange} />
            </View>
            <AppText weight="bold" style={styles.signedOutTitle}>
              {t('profile.signInTitle')}
            </AppText>
            <AppText style={styles.signedOutText}>{t('profile.signInText')}</AppText>
            <Pressable style={styles.primary} onPress={() => router.push('/login')} accessibilityRole="button">
              <AppText weight="bold" style={styles.primaryText}>
                {t('profile.signIn')}
              </AppText>
            </Pressable>
          </View>
          <View style={[styles.card, { marginTop: 18 }]}>
            <Pressable style={styles.settingRow} onPress={() => router.push('/saved')} accessibilityRole="link">
              <Bookmark size={20} color={colors.text} />
              <AppText weight="semibold" style={[styles.settingTitle, { flex: 1 }]}>
                {t('saved.title')}
              </AppText>
              <Chevron size={18} color={colors.mutedIcon} />
            </Pressable>
          </View>
          <LanguageSwitch />
          <LegalFooter />
        </ScrollView>
      </SafeAreaView>
    );
  }

  const { level, visitCount, nextLevelAt } = customer;

  const saveName = async () => {
    setEditing(false);
    if (nameDraft.trim() === (customer.name ?? '')) return;
    try {
      await update({ name: nameDraft.trim() });
    } catch {
      Alert.alert(t('explore.errorTitle'), t('explore.errorText'));
    }
  };

  const confirmDelete = () =>
    Alert.alert(t('profile.deleteTitle'), t('profile.deleteText'), [
      { text: t('profile.cancel'), style: 'cancel' },
      {
        text: t('profile.deleteConfirm'),
        style: 'destructive',
        onPress: () => deleteAccount().catch(() => Alert.alert(t('explore.errorTitle'), t('explore.errorText'))),
      },
    ]);

  const CRITIC_MIN_VISITS = customer.criticMinVisits || 25;
  const levelNames = [t('profile.levelNames.1'), t('profile.levelNames.2'), t('profile.levelNames.3'), t('profile.levelNames.4'), t('profile.levelNames.5')];
  const readyRewards = stampCards.filter((c) => c.ready).length;
  const visitsToCritic = Math.max(0, CRITIC_MIN_VISITS - visitCount);

  const menuRow = (
    key: string,
    Icon: typeof Bookmark,
    label: string,
    value: string | null,
    onPress: () => void,
    last = false,
  ) => (
    <View key={key}>
      <Pressable style={styles.menuRow} onPress={onPress} accessibilityRole="button">
        <View style={styles.menuIcon}>
          <Icon size={18} color={colors.text} />
        </View>
        <AppText weight="semibold" style={styles.menuLabel}>
          {label}
        </AppText>
        {!!value && <AppText style={styles.menuValue}>{value}</AppText>}
        <Chevron size={18} color={colors.mutedIcon} />
      </Pressable>
      {!last && <View style={styles.divider} />}
    </View>
  );

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={[styles.page, { paddingBottom: insets.bottom + TAB_BAR_SPACE }]}>
        {/* Header, as in the design: avatar, name, phone, edit; the stats below. */}
        <View style={styles.hero}>
          <View style={styles.heroTop}>
            <View style={styles.avatar}>
              <AppText weight="bold" style={styles.avatarText}>
                {(customer.name ?? '؟').trim().charAt(0).toUpperCase()}
              </AppText>
            </View>
            <View style={styles.flexOne}>
              {editing ? (
                <TextInput
                  value={nameDraft}
                  onChangeText={setNameDraft}
                  onBlur={saveName}
                  onSubmitEditing={saveName}
                  autoFocus
                  maxLength={60}
                  style={styles.nameInput}
                  placeholder={t('profile.namePlaceholder')}
                  placeholderTextColor={colors.mutedIcon}
                />
              ) : (
                <AppText weight="bold" style={styles.name} numberOfLines={1}>
                  {customer.name || t('profile.addName')}
                </AppText>
              )}
              <AppText style={styles.phone}>{customer.phone}</AppText>
            </View>
            <Pressable
              style={styles.editButton}
              onPress={() => {
                setNameDraft(customer.name ?? '');
                setEditing(true);
              }}
              accessibilityRole="button"
              accessibilityLabel={t('profile.editName')}
            >
              <Pencil size={17} color={colors.text} />
            </Pressable>
          </View>
          <View style={styles.heroStats}>
            {[
              { n: followed.length, label: t('profile.statFollowing') },
              { n: visitCount, label: t('profile.statVisits') },
              { n: customer.reviewCount ?? 0, label: t('profile.statReviews') },
            ].map((s) => (
              <View key={s.label} style={styles.heroStat}>
                <AppText weight="bold" style={styles.statNum}>
                  {s.n}
                </AppText>
                <AppText style={styles.statLabel} numberOfLines={1}>
                  {s.label}
                </AppText>
              </View>
            ))}
          </View>
        </View>

        <View style={styles.body}>
          {/* Restaurants I follow: round logos; "Manage all" opens the full list. */}
          {followed.length > 0 && (
            <View style={styles.section}>
              <View style={styles.sectionHead}>
                <AppText weight="bold" style={styles.secTitle}>
                  {t('profile.followingTitle')}
                </AppText>
                <Pressable onPress={() => setShowAllFollowed((v) => !v)} hitSlop={8} accessibilityRole="button">
                  <AppText weight="semibold" style={styles.link}>
                    {showAllFollowed ? t('profile.showLess') : t('profile.manageAll')}
                  </AppText>
                </Pressable>
              </View>
              {showAllFollowed ? (
                <View style={styles.box}>
                  {followed.map((r, i) => (
                    <View key={r.id}>
                      <Pressable
                        style={styles.listRow}
                        onPress={() => router.push({ pathname: '/restaurant/[id]', params: { id: r.id } })}
                        accessibilityRole="link"
                      >
                        {r.logoUrl ? (
                          <Image source={{ uri: r.logoUrl }} style={styles.listLogo} />
                        ) : (
                          <View style={[styles.listLogo, styles.logoEmpty]} />
                        )}
                        <View style={styles.flexOne}>
                          <AppText weight="semibold">{ar ? r.nameAr : r.nameEn}</AppText>
                          {r.district && <AppText style={styles.muted}>{ar ? r.district.nameAr : r.district.nameEn}</AppText>}
                        </View>
                        <Chevron size={18} color={colors.mutedIcon} />
                      </Pressable>
                      {i < followed.length - 1 && <View style={styles.divider} />}
                    </View>
                  ))}
                </View>
              ) : (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.circleRow}>
                  {followed.map((r) => (
                    <Pressable
                      key={r.id}
                      style={styles.circleItem}
                      onPress={() => router.push({ pathname: '/restaurant/[id]', params: { id: r.id } })}
                      accessibilityRole="link"
                    >
                      {r.logoUrl ? (
                        <Image source={{ uri: r.logoUrl }} style={styles.circle} />
                      ) : (
                        <View style={[styles.circle, styles.circleEmpty]}>
                          <AppText weight="bold" style={styles.circleInitial}>
                            {(ar ? r.nameAr : r.nameEn).trim().charAt(0)}
                          </AppText>
                        </View>
                      )}
                      <AppText weight="semibold" style={styles.circleName} numberOfLines={2}>
                        {ar ? r.nameAr : r.nameEn}
                      </AppText>
                    </Pressable>
                  ))}
                </ScrollView>
              )}
            </View>
          )}

          {/* Level card */}
          <View style={styles.lvCard}>
            <View style={styles.lvTop}>
              <View style={styles.flexOne}>
                <AppText weight="bold" style={styles.levelOf}>
                  {t('profile.levelOf', { n: level, total: 5 })}
                </AppText>
                <AppText weight="bold" style={styles.levelName}>
                  {levelNames[level - 1]}
                </AppText>
              </View>
              <Pressable style={styles.lvCode} onPress={() => setShowCode(true)} accessibilityRole="button">
                <QrCode size={18} color={colors.navy} />
                <AppText weight="bold" style={styles.lvCodeText}>
                  {t('profile.visitCode')}
                </AppText>
              </Pressable>
            </View>
            <View style={styles.segments}>
              {[1, 2, 3, 4, 5].map((n) => (
                <View key={n} style={[styles.segment, n <= level && styles.segmentOn]} />
              ))}
            </View>
            <AppText style={styles.lvHint}>
              {nextLevelAt ? t('profile.toNext', { n: nextLevelAt - visitCount, level: level + 1 }) : t('profile.topLevel')}
            </AppText>
            {!customer.isCritic && (
              <View style={styles.criticBox}>
                <AppText style={styles.criticLead}>{t('profile.toCritic')}</AppText>
                <View style={styles.reqRow}>
                  <AppText style={styles.reqLabel}>{t('profile.statVisits')}</AppText>
                  <AppText style={styles.reqValue}>
                    {visitsToCritic === 0 ? '✓' : `${visitCount} / ${CRITIC_MIN_VISITS}`}
                  </AppText>
                </View>
                <View style={styles.reqBar}>
                  <View
                    style={[
                      styles.reqFill,
                      visitsToCritic === 0 && styles.reqDone,
                      { width: `${Math.min(100, Math.round((visitCount / CRITIC_MIN_VISITS) * 100))}%` },
                    ]}
                  />
                </View>
                <View style={styles.reqRow}>
                  <AppText style={styles.reqLabel}>{t('profile.public')}</AppText>
                  <AppText style={styles.reqValue}>{customer.isPublic ? '✓' : t('profile.off')}</AppText>
                </View>
                <View style={styles.reqBar}>
                  <View style={[styles.reqFill, styles.reqDone, { width: customer.isPublic ? '100%' : '0%' }]} />
                </View>
              </View>
            )}
            <AppText style={styles.levelFoot}>{t('profile.onlyVerified')}</AppText>
          </View>

          {/* Critics I follow */}
          {critics.length > 0 && (
            <View style={styles.section}>
              <AppText weight="bold" style={styles.secTitle}>
                {t('profile.criticsTitle')}
              </AppText>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.circleRow}>
                {critics.map((c) => (
                  <Pressable
                    key={c.id}
                    style={styles.circleItem}
                    onPress={() => router.push({ pathname: '/critic/[id]', params: { id: c.id } })}
                    accessibilityRole="link"
                  >
                    <View style={[styles.circle, c.isStar ? styles.criticStar : styles.criticPlain]}>
                      <AppText weight="bold" style={styles.criticInitial}>
                        {c.name.trim().charAt(0).toUpperCase()}
                      </AppText>
                    </View>
                    <AppText weight="semibold" style={styles.circleName} numberOfLines={2}>
                      {c.name}
                    </AppText>
                    <AppText weight="semibold" style={[styles.criticTag, c.isStar && styles.criticTagStar]}>
                      {c.isStar ? t('profile.starTag', { n: c.level }) : t('profile.criticTag', { n: c.level })}
                    </AppText>
                  </Pressable>
                ))}
              </ScrollView>
            </View>
          )}

          {/* Menu */}
          <View style={styles.box}>
            {menuRow('bookings', CalendarCheck, t('profile.myBookings'), upcoming ? t('profile.upcoming', { count: upcoming }) : null, () =>
              router.push('/bookings'),
            )}
            {menuRow('reviews', MessageSquareText, t('profile.myReviews'), customer.reviewCount ? String(customer.reviewCount) : null, () =>
              router.push('/my-reviews'),
            )}
            {menuRow('saved', Bookmark, t('saved.title'), saved.items.length ? String(saved.items.length) : null, () => router.push('/saved'))}
            {menuRow(
              'rewards',
              Gift,
              t('profile.myRewards'),
              stampCards.length ? (readyRewards ? t('profile.rewardsReady', { count: readyRewards }) : String(stampCards.length)) : null,
              () => setShowRewards((v) => !v),
            )}
            {menuRow('help', LifeBuoy, t('profile.help'), null, () => router.push('/help'), true)}
          </View>

          {showRewards && (
            <View style={styles.section}>
              {stampCards.length === 0 ? (
                <AppText style={styles.muted}>{t('profile.noRewards')}</AppText>
              ) : (
                <View style={styles.stampList}>
                  {stampCards.map((c) => (
                    <Pressable
                      key={c.restaurant.id}
                      onPress={() => router.push({ pathname: '/restaurant/[id]', params: { id: c.restaurant.id } })}
                      accessibilityRole="link"
                    >
                      <StampCardBox offer={c} progress={c} title={ar ? c.restaurant.nameAr : c.restaurant.nameEn} />
                    </Pressable>
                  ))}
                </View>
              )}
            </View>
          )}

          {/* Settings */}
          <View style={styles.box}>
            <View style={styles.settingRow}>
              <View style={styles.flexOne}>
                <AppText weight="semibold" style={styles.settingTitle}>
                  {t('profile.notifyFollowing')}
                </AppText>
                <AppText style={styles.muted}>{t('profile.notifyFollowingText')}</AppText>
              </View>
              <Switch
                value={customer.notifyFollowing}
                onValueChange={(v) => update({ notifyFollowing: v }).catch(() => {})}
                trackColor={{ true: colors.orange, false: colors.border }}
                thumbColor={colors.white}
              />
            </View>
            <View style={styles.divider} />
            <View style={styles.settingRow}>
              <View style={styles.flexOne}>
                <AppText weight="semibold" style={styles.settingTitle}>
                  {t('profile.notifyCampaigns')}
                </AppText>
                <AppText style={styles.muted}>{t('profile.notifyCampaignsText')}</AppText>
              </View>
              <Switch
                value={customer.notifyCampaigns}
                onValueChange={(v) => update({ notifyCampaigns: v }).catch(() => {})}
                trackColor={{ true: colors.orange, false: colors.border }}
                thumbColor={colors.white}
              />
            </View>
            <View style={styles.divider} />
            <View style={styles.settingRow}>
              <View style={styles.flexOne}>
                <AppText weight="semibold" style={styles.settingTitle}>
                  {t('profile.public')}
                </AppText>
                <AppText style={styles.muted}>{level < 4 ? t('profile.publicLocked') : t('profile.publicText')}</AppText>
                {customer.isCritic && (
                  <Pressable
                    style={styles.previewLink}
                    onPress={() => router.push({ pathname: '/critic/[id]', params: { id: customer.id } })}
                    hitSlop={6}
                    accessibilityRole="link"
                  >
                    <Eye size={15} color={colors.blue} />
                    <AppText weight="semibold" style={styles.link}>
                      {t('profile.previewPublic')}
                    </AppText>
                  </Pressable>
                )}
              </View>
              <Switch
                value={customer.isPublic}
                onValueChange={(v) => update({ isPublic: v }).catch(() => {})}
                trackColor={{ true: colors.orange, false: colors.border }}
                thumbColor={colors.white}
              />
            </View>
            {customer.isPublic && (
              <View style={styles.specialtyBox}>
                <AppText style={styles.muted}>{t('critics.specialtiesHint')}</AppText>
                <View style={styles.specialties}>
                  {cuisines.map((c) => {
                    const on = customer.specialtyIds.includes(c.id);
                    const full = !on && customer.specialtyIds.length >= 3;
                    return (
                      <Pressable
                        key={c.id}
                        style={[styles.specialty, on && styles.specialtyOn, full && styles.specialtyFull]}
                        disabled={full}
                        onPress={() =>
                          update({
                            specialtyIds: on ? customer.specialtyIds.filter((x) => x !== c.id) : [...customer.specialtyIds, c.id],
                          }).catch(() => {})
                        }
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: on, disabled: full }}
                      >
                        <AppText weight="semibold" style={[styles.specialtyText, on && styles.specialtyTextOn]}>
                          {ar ? c.nameAr : c.nameEn}
                        </AppText>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            )}
          </View>

          <LanguageSwitch />

          {/* Recent visits */}
          {visits.length > 0 && (
            <View style={styles.section}>
              <AppText weight="bold" style={styles.secTitle}>
                {t('profile.recentVisits')}
              </AppText>
              <View style={styles.box}>
                {visits.map((v, i) => (
                  <View key={v.id}>
                    <Pressable
                      style={styles.listRow}
                      onPress={() => router.push({ pathname: '/restaurant/[id]', params: { id: v.restaurant.id } })}
                      accessibilityRole="link"
                    >
                      {v.restaurant.logoUrl ? (
                        <Image source={{ uri: v.restaurant.logoUrl }} style={styles.listLogo} />
                      ) : (
                        <View style={[styles.listLogo, styles.logoEmpty]} />
                      )}
                      <View style={styles.flexOne}>
                        <AppText weight="semibold">{ar ? v.restaurant.nameAr : v.restaurant.nameEn}</AppText>
                        <AppText style={styles.muted}>{dateLabel(v.visitDate)}</AppText>
                      </View>
                      <Chevron size={18} color={colors.mutedIcon} />
                    </Pressable>
                    {i < visits.length - 1 && <View style={styles.divider} />}
                  </View>
                ))}
              </View>
            </View>
          )}

          <View style={styles.box}>
            <Pressable style={styles.menuRow} onPress={signOut} accessibilityRole="button">
              <View style={styles.menuIcon}>
                <LogOut size={18} color={colors.text} />
              </View>
              <AppText weight="semibold" style={styles.menuLabel}>
                {t('profile.signOut')}
              </AppText>
            </Pressable>
            <View style={styles.divider} />
            <Pressable style={styles.menuRow} onPress={confirmDelete} accessibilityRole="button">
              <View style={[styles.menuIcon, styles.menuIconDanger]}>
                <Trash2 size={18} color={colors.red} />
              </View>
              <AppText weight="semibold" style={[styles.menuLabel, { color: colors.red }]}>
                {t('profile.delete')}
              </AppText>
            </Pressable>
          </View>
          <LegalFooter />
        </View>
      </ScrollView>

      {showCode && <VisitCodeSheet level={level} onClose={() => setShowCode(false)} />}
    </SafeAreaView>
  );
}

// العربية / English - works signed in or not. Switching between Arabic
// (right-to-left) and English restarts the app into the new layout.
function LanguageSwitch() {
  const { t, i18n } = useTranslation();
  const current = i18n.language as Language;
  const options: { lang: Language; label: string }[] = [
    { lang: 'ar', label: 'العربية' },
    { lang: 'en', label: 'English' },
  ];
  return (
    <View style={[styles.card, styles.languageCard]}>
      <AppText weight="semibold" style={styles.settingTitle}>
        {t('profile.language')}
      </AppText>
      <View style={styles.languageOptions}>
        {options.map((o) => (
          <Pressable
            key={o.lang}
            style={[styles.languageOption, current === o.lang && styles.languageOptionActive]}
            onPress={() => current !== o.lang && chooseLanguage(o.lang)}
            accessibilityRole="radio"
            accessibilityState={{ checked: current === o.lang }}
          >
            <AppText weight="bold" style={[styles.languageText, current === o.lang && styles.languageTextActive]}>
              {o.label}
            </AppText>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flexGrow: 1 },
  hero: { backgroundColor: colors.peach, paddingHorizontal: 16, paddingTop: 16, paddingBottom: 18, gap: 16 },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  flexOne: { flex: 1 },
  editButton: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  heroStats: { flexDirection: 'row', gap: 10 },
  heroStat: { flex: 1, backgroundColor: colors.white, borderRadius: 16, paddingVertical: 12, alignItems: 'center', gap: 2 },
  body: { paddingHorizontal: 16, paddingTop: 18, gap: 18 },
  section: { gap: 10 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  secTitle: { fontSize: 19 },
  box: { backgroundColor: colors.white, borderRadius: 18, borderWidth: 1, borderColor: colors.border },
  muted: { fontSize: 12.5, color: colors.muted },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 },
  listLogo: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.surface },
  logoEmpty: { backgroundColor: colors.peach },
  circleRow: { gap: 14, paddingEnd: 8 },
  circleItem: { width: 76, alignItems: 'center', gap: 5 },
  circle: { width: 68, height: 68, borderRadius: 34, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.border },
  circleEmpty: { backgroundColor: colors.peach },
  circleInitial: { fontSize: 22, color: colors.orangeDark },
  circleName: { fontSize: 12, textAlign: 'center' },
  criticPlain: { backgroundColor: colors.blue, borderColor: colors.blue },
  criticStar: { backgroundColor: colors.navy, borderColor: colors.orange, borderWidth: 3 },
  criticTag: { fontSize: 11.5, color: colors.blue },
  criticTagStar: { color: colors.orangeDark },
  lvCard: { backgroundColor: colors.navy, borderRadius: 22, padding: 18, gap: 12 },
  lvTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  levelOf: { fontSize: 12.5, color: '#F2A15E' },
  levelName: { fontSize: 26, color: colors.white },
  lvCode: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.white, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 11 },
  lvCodeText: { fontSize: 14, color: colors.navy },
  segments: { flexDirection: 'row', gap: 6 },
  segment: { flex: 1, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.18)' },
  segmentOn: { backgroundColor: colors.orange },
  lvHint: { color: '#D8D2F0', fontSize: 13 },
  criticBox: { gap: 6 },
  criticLead: { color: colors.white, fontSize: 13.5 },
  reqRow: { flexDirection: 'row', justifyContent: 'space-between' },
  reqLabel: { color: colors.white, fontSize: 13 },
  reqValue: { color: '#D8D2F0', fontSize: 13 },
  reqBar: { height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.15)', overflow: 'hidden', marginBottom: 4 },
  reqFill: { height: 6, borderRadius: 3, backgroundColor: colors.orange },
  reqDone: { backgroundColor: '#4CC37A' },
  levelFoot: { color: 'rgba(255,255,255,0.6)', fontSize: 12 },
  menuRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 12 },
  menuIcon: { width: 36, height: 36, borderRadius: 10, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  menuIconDanger: { backgroundColor: '#FBE7E7' },
  menuLabel: { flex: 1, fontSize: 15 },
  menuValue: { fontSize: 13, color: colors.muted },
  previewLink: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 6 },
  specialtyBox: { paddingHorizontal: 14, paddingBottom: 14, gap: 8 },
  stampList: { gap: 10 },
  criticAvatar: { backgroundColor: colors.navy, alignItems: 'center', justifyContent: 'center' },
  criticInitial: { color: colors.white, fontSize: 18 },
  languageCard: { padding: 14, gap: 10 },
  criticCard: { padding: 14, gap: 8 },
  link: { fontSize: 13.5, color: colors.blue },
  specialties: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  specialty: { borderRadius: 999, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 12, paddingVertical: 6 },
  specialtyOn: { backgroundColor: colors.blueTint, borderColor: colors.blue },
  specialtyFull: { opacity: 0.4 },
  specialtyText: { fontSize: 13 },
  specialtyTextOn: { color: colors.blue },
  languageOptions: { flexDirection: 'row', gap: 8 },
  languageOption: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  languageOptionActive: { borderColor: colors.orange, backgroundColor: colors.peach },
  languageText: { fontSize: 15, color: colors.muted },
  languageTextActive: { color: colors.orangeDark },
  safe: { flex: 1, backgroundColor: colors.background },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background },
  scroll: { paddingHorizontal: 16, paddingTop: 8 },
  title: { fontSize: 26, marginBottom: 16 },
  signedOut: { alignItems: 'center', gap: 10, backgroundColor: colors.peach, borderRadius: 24, padding: 24 },
  avatarBig: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  signedOutTitle: { fontSize: 19, textAlign: 'center' },
  signedOutText: { fontSize: 14, color: colors.muted, textAlign: 'center', lineHeight: 21 },
  primary: {
    alignSelf: 'stretch',
    height: 52,
    borderRadius: 16,
    backgroundColor: colors.orange,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
  },
  primaryText: { color: colors.white, fontSize: 16 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 16 },
  avatar: {
    width: 62,
    height: 62,
    borderRadius: 31,
    backgroundColor: colors.peach,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontSize: 26, color: colors.orangeDark },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  name: { fontSize: 20 },
  nameInput: {
    fontFamily: fonts.bold,
    fontSize: 19,
    color: colors.text,
    borderBottomWidth: 1.5,
    borderBottomColor: colors.orange,
    paddingVertical: 2,
  },
  phone: { fontSize: 13.5, color: colors.muted },
  stats: { flexDirection: 'row', gap: 10, marginBottom: 16 },
  stat: { flex: 1, backgroundColor: colors.white, borderRadius: 16, borderWidth: 1, borderColor: colors.border, paddingVertical: 12, alignItems: 'center', gap: 2 },
  statNum: { fontSize: 20, color: colors.text },
  statLabel: { fontSize: 12, color: colors.muted },
  levelCard: { backgroundColor: colors.navy, borderRadius: 22, padding: 18, gap: 10 },
  levelTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  levelTitle: { color: colors.white, fontSize: 22 },
  levelVisits: { color: '#D8D2F0', fontSize: 13.5 },
  bar: { height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.18)', overflow: 'hidden' },
  barFill: { height: 8, borderRadius: 4, backgroundColor: colors.orange },
  levelHint: { color: '#D8D2F0', fontSize: 13 },
  codeButton: {
    height: 50,
    borderRadius: 15,
    backgroundColor: colors.orange,
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  codeButtonText: { color: colors.white, fontSize: 15.5 },
  card: { backgroundColor: colors.white, borderRadius: 18, borderWidth: 1, borderColor: colors.border, marginTop: 14 },
  settingRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 },
  settingTitle: { fontSize: 15 },
  settingText: { fontSize: 12.5, color: colors.muted },
  divider: { height: 1, backgroundColor: colors.border, marginHorizontal: 14 },
  sectionTitle: { fontSize: 17, marginTop: 20 },
  visitRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 },
  visitLogo: { width: 40, height: 40, borderRadius: 12 },
  visitLogoEmpty: { backgroundColor: colors.surface },
});
