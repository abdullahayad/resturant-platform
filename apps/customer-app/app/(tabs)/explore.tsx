import { router, useLocalSearchParams } from 'expo-router';
import { ArrowUpDown, Check, List, Map as MapIcon, MapPin, Search, X } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '../../src/components/AppText';
import { DishSearchRow } from '../../src/components/DishSearchRow';
import { ExploreMap } from '../../src/components/ExploreMap';
import { RestaurantCard } from '../../src/components/RestaurantCard';
import { api, type BudgetDish, type DiscoverQuery, type DiscoverSort, type NamedRef, type RestaurantCard as Card } from '../../src/lib/api';
import { useHealthyMode } from '../../src/lib/healthyMode';
import { useArea } from '../../src/lib/area';
import { colors, fonts, TAB_BAR_SPACE } from '../../src/theme';

const SEARCH_DELAY_MS = 350;
const SORTS: DiscoverSort[] = ['recommended', 'rating', 'newest'];
// "Nearest" only makes sense once Near me has the phone's location.
const SORTS_NEAR: DiscoverSort[] = ['nearest', ...SORTS];

interface Results {
  key: string;
  items: Card[];
  total: number;
  page: number;
  failed: boolean;
}

export default function ExploreScreen() {
  const { t, i18n } = useTranslation();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ moodId?: string; moodName?: string; healthy?: string; cuisines?: string; sort?: string; open?: string }>();
  const moodId = params.moodId || undefined;
  // Healthy mode lives in the route (?healthy=1), like the mood, so Home's
  // "healthy restaurants" link and the chip drive the same filter.
  const healthyMode = useHealthyMode();
  const healthyOnly = healthyMode.healthy || params.healthy === '1';
  // Cuisine chips live in the route too, so Home's cuisine row can open
  // Explore with one already picked.
  const cuisineIds = useMemo(() => (params.cuisines ? params.cuisines.split(',') : []), [params.cuisines]);
  // The area chosen on Home.
  const { area, setArea, point, locating, setNearMe } = useArea();

  const [text, setText] = useState('');
  const [q, setQ] = useState('');
  // Home's quick chips open Explore with ?sort=rating or ?open=1; the
  // controls here take over from there.
  const [sortState, setSortState] = useState<DiscoverSort>('recommended');
  const sort: DiscoverSort = (params.sort as DiscoverSort) || sortState;
  const setSort = (v: DiscoverSort | ((s: DiscoverSort) => DiscoverSort)) => {
    setSortState(typeof v === 'function' ? v(sort) : v);
    if (params.sort) router.setParams({ sort: '' });
  };
  const [openNowState, setOpenNowState] = useState(false);
  const openNow = openNowState || params.open === '1';
  const setOpenNow = (v: boolean | ((o: boolean) => boolean)) => {
    const next = typeof v === 'function' ? v(openNow) : v;
    setOpenNowState(next);
    if (!next && params.open) router.setParams({ open: '' });
  };
  const [offersOnly, setOffersOnly] = useState(false);
  const [cuisines, setCuisines] = useState<NamedRef[]>([]);
  const [sortOpen, setSortOpen] = useState(false);
  // List or map of the same results.
  const [view, setView] = useState<'list' | 'map'>('list');
  const [results, setResults] = useState<Results | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const listRef = useRef<FlatList<Card>>(null);
  // Dishes matching the search words, kept with the words they belong to.
  const [dishes, setDishes] = useState<{ q: string; items: BudgetDish[]; total: number } | null>(null);

  const query = useMemo<DiscoverQuery>(
    () => ({
      q: q || undefined,
      sort,
      openNow,
      offersOnly,
      healthyOnly,
      foodCategoryIds: cuisineIds,
      provinceId: area && !area.districtId ? area.provinceId : undefined,
      districtId: area?.districtId,
      moodId,
      lat: point?.lat,
      lng: point?.lng,
    }),
    [q, sort, openNow, offersOnly, healthyOnly, cuisineIds, moodId, point, area],
  );
  // Results belong to the filters they were fetched for; while the
  // filters have moved on, the screen shows the loading state instead.
  const key = JSON.stringify(query);
  const current = results?.key === key ? results : null;

  // Wait for a pause in typing before searching.
  useEffect(() => {
    const timer = setTimeout(() => setQ(text.trim()), SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [text]);

  useEffect(() => {
    let cancelled = false;
    api
      .foodCategories()
      .then((list) => {
        if (!cancelled) setCuisines(list);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const fetchFirstPage = useCallback(
    () =>
      api.restaurants({ ...query, page: 1 }).then(
        (page): Results => ({ key, items: page.items, total: page.total, page: 1, failed: false }),
        (): Results => ({ key, items: [], total: 0, page: 1, failed: true }),
      ),
    [query, key],
  );

  useEffect(() => {
    let cancelled = false;
    fetchFirstPage().then((r) => {
      if (!cancelled) {
        setResults(r);
        listRef.current?.scrollToOffset({ offset: 0, animated: false });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [fetchFirstPage]);

  useEffect(() => {
    if (!q) return;
    let cancelled = false;
    api
      .searchDishes(q)
      .then((page) => {
        if (!cancelled) setDishes({ q, items: page.items, total: page.total });
      })
      .catch(() => {
        if (!cancelled) setDishes({ q, items: [], total: 0 });
      });
    return () => {
      cancelled = true;
    };
  }, [q]);
  const dishRow = q && dishes?.q === q && dishes.items.length ? dishes : null;

  const refresh = async () => {
    setRefreshing(true);
    setResults(await fetchFirstPage());
    setRefreshing(false);
  };

  const loadMore = async () => {
    if (!current || loadingMore || current.items.length >= current.total) return;
    setLoadingMore(true);
    try {
      const next = await api.restaurants({ ...query, page: current.page + 1 });
      setResults((prev) =>
        prev?.key === key ? { ...prev, items: [...prev.items, ...next.items], page: next.page } : prev,
      );
    } catch {
      // The next scroll to the bottom simply tries again.
    } finally {
      setLoadingMore(false);
    }
  };

  // Asks for the location only when the customer taps Near me, and only
  // while the app is open (no background location, see app.json). Shared
  // with Home's "My location" (lib/area.tsx).
  const toggleNearMe = async () => {
    if (point) {
      await setNearMe(false);
      if (sort === 'nearest') setSort('recommended');
      return;
    }
    if (await setNearMe(true)) setSort('nearest');
  };

  // Near me switched on elsewhere (Home) - show the nearest first here too.
  useEffect(() => {
    if (point) setSort((s) => (s === 'recommended' ? 'nearest' : s));
    else setSort((s) => (s === 'nearest' ? 'recommended' : s));
  }, [!!point]); // eslint-disable-line react-hooks/exhaustive-deps

  const name = (x: NamedRef) => (i18n.language === 'ar' ? x.nameAr : x.nameEn);
  const toggleCuisine = (id: string) =>
    router.setParams({
      cuisines: (cuisineIds.includes(id) ? cuisineIds.filter((x) => x !== id) : [...cuisineIds, id]).join(','),
    });
  const clearMood = () => router.setParams({ moodId: '', moodName: '' });
  const setHealthy = (on: boolean) => {
    healthyMode.setHealthy(on);
    if (!on && params.healthy) router.setParams({ healthy: '' });
  };
  const hasFilters = !!moodId || healthyOnly || openNow || offersOnly || cuisineIds.length > 0 || !!q;
  const clearAll = () => {
    setText('');
    setQ('');
    setOpenNow(false);
    setOffersOnly(false);
    if (cuisineIds.length) router.setParams({ cuisines: '' });
    if (moodId) clearMood();
    if (healthyOnly) setHealthy(false);
  };

  const chip = (label: string, active: boolean, onPress: () => void, keyName: string) => (
    <Pressable
      key={keyName}
      style={[styles.chip, active && styles.chipActive]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
    >
      {active && <Check size={14} color={colors.orangeDark} strokeWidth={2.6} />}
      <AppText weight="semibold" style={[styles.chipText, active && styles.chipTextActive]}>
        {label}
      </AppText>
    </Pressable>
  );

  const header = (
    <View style={styles.header}>
      <View style={styles.titleRow}>
        <AppText weight="bold" style={styles.title}>
          {t('tabs.explore')}
        </AppText>
        <Pressable
          style={styles.viewToggle}
          onPress={() => setView((v) => (v === 'list' ? 'map' : 'list'))}
          accessibilityRole="button"
          accessibilityLabel={view === 'list' ? t('explore.showMap') : t('explore.showList')}
        >
          {view === 'list' ? <MapIcon size={17} color={colors.white} /> : <List size={17} color={colors.white} />}
          <AppText weight="bold" style={styles.viewToggleText}>
            {view === 'list' ? t('explore.map') : t('explore.list')}
          </AppText>
        </Pressable>
      </View>
      <View style={styles.search}>
        <Search size={20} color={colors.orange} strokeWidth={2.2} />
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder={t('home.searchHint')}
          placeholderTextColor={colors.mutedIcon}
          style={styles.searchInput}
          returnKeyType="search"
          onSubmitEditing={() => setQ(text.trim())}
          accessibilityLabel={t('explore.search')}
        />
        {!!text && (
          <Pressable onPress={() => setText('')} hitSlop={10} accessibilityLabel={t('explore.clearSearch')}>
            <X size={18} color={colors.mutedIcon} />
          </Pressable>
        )}
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        <Pressable style={[styles.chip, styles.sortChip]} onPress={() => setSortOpen(true)} accessibilityRole="button">
          <ArrowUpDown size={14} color={colors.blue} strokeWidth={2.4} />
          <AppText weight="semibold" style={[styles.chipText, { color: colors.blue }]}>
            {t(`explore.sort.${sort}`)}
          </AppText>
        </Pressable>
        <Pressable
          style={[styles.chip, !!point && styles.chipActive]}
          onPress={toggleNearMe}
          disabled={locating}
          accessibilityRole="button"
          accessibilityState={{ selected: !!point }}
        >
          {locating ? (
            <ActivityIndicator size="small" color={colors.orange} />
          ) : (
            <MapPin size={14} color={point ? colors.orangeDark : colors.text} strokeWidth={2.4} />
          )}
          <AppText weight="semibold" style={[styles.chipText, !!point && styles.chipTextActive]}>
            {t('explore.nearMe')}
          </AppText>
        </Pressable>
        {chip(t('explore.openNow'), openNow, () => setOpenNow((v) => !v), 'open')}
        {chip(t('explore.healthy'), healthyOnly, () => setHealthy(!healthyOnly), 'healthy')}
        {chip(t('explore.offersOnly'), offersOnly, () => setOffersOnly((v) => !v), 'offers')}
        {cuisines.map((c) => chip(name(c), cuisineIds.includes(c.id), () => toggleCuisine(c.id), c.id))}
      </ScrollView>

      {(!!moodId || !!area || current) && (
        <View style={styles.summary}>
          {area && (
            <Pressable style={styles.moodChip} onPress={() => setArea(null)} accessibilityLabel={t('area.clear')}>
              <AppText weight="semibold" style={styles.moodChipText}>
                {i18n.language === 'ar'
                  ? (area.districtNameAr ?? area.provinceNameAr)
                  : (area.districtNameEn ?? area.provinceNameEn)}
              </AppText>
              <X size={14} color={colors.white} strokeWidth={2.6} />
            </Pressable>
          )}
          {!!moodId && (
            <Pressable style={styles.moodChip} onPress={clearMood} accessibilityLabel={t('explore.clearMood')}>
              <AppText weight="semibold" style={styles.moodChipText}>
                {params.moodName || t('explore.mood')}
              </AppText>
              <X size={14} color={colors.white} strokeWidth={2.6} />
            </Pressable>
          )}
          {current && !current.failed && (
            <AppText style={styles.count}>{t('explore.results', { n: current.total })}</AppText>
          )}
        </View>
      )}
    </View>
  );

  const empty = !current ? (
    <View style={styles.skeletons}>
      {[0, 1].map((i) => (
        <View key={i} style={styles.skeleton} />
      ))}
    </View>
  ) : (
    <View style={styles.empty}>
      <AppText weight="bold" style={styles.emptyTitle}>
        {current.failed ? t('explore.errorTitle') : t('explore.emptyTitle')}
      </AppText>
      <AppText style={styles.emptyText}>{current.failed ? t('explore.errorText') : t('explore.emptyText')}</AppText>
      {!current.failed && hasFilters && (
        <Pressable style={styles.clearAll} onPress={clearAll} accessibilityRole="button">
          <AppText weight="bold" style={styles.clearAllText}>
            {t('explore.clearAll')}
          </AppText>
        </Pressable>
      )}
    </View>
  );

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      {header}
      {view === 'map' ? (
        <ExploreMap restaurants={current?.items ?? []} point={point} provinceNameEn={area?.provinceNameEn} total={current?.total ?? 0}
          onLocate={toggleNearMe}
          locating={locating}
        />
      ) : (
      <FlatList
        ref={listRef}
        data={current?.items ?? []}
        keyExtractor={(r) => r.id}
        renderItem={({ item }) => (
          <RestaurantCard
            restaurant={item}
            onPress={() => router.push({ pathname: '/restaurant/[id]', params: { id: item.id } })}
          />
        )}
        contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + TAB_BAR_SPACE }]}
        ListHeaderComponent={dishRow && current?.items.length ? <DishSearchRow dishes={dishRow.items} total={dishRow.total} /> : null}
        ListEmptyComponent={empty}
        ListFooterComponent={loadingMore ? <ActivityIndicator color={colors.orange} style={styles.more} /> : null}
        onEndReached={loadMore}
        onEndReachedThreshold={0.5}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.orange} />}
      />
      )}

      <Modal visible={sortOpen} transparent animationType="slide" onRequestClose={() => setSortOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setSortOpen(false)} accessibilityLabel={t('home.close')} />
        <View style={[styles.sheet, { paddingBottom: insets.bottom + 24 }]}>
          <AppText weight="bold" style={styles.sheetTitle}>
            {t('explore.sortBy')}
          </AppText>
          {(point ? SORTS_NEAR : SORTS).map((s) => (
            <Pressable
              key={s}
              style={styles.sortRow}
              onPress={() => {
                setSort(s);
                setSortOpen(false);
              }}
              accessibilityRole="radio"
              accessibilityState={{ checked: sort === s }}
            >
              <AppText weight={sort === s ? 'bold' : 'regular'} style={styles.sortText}>
                {t(`explore.sort.${s}`)}
              </AppText>
              {sort === s && <Check size={20} color={colors.orange} strokeWidth={2.6} />}
            </Pressable>
          ))}
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  header: { paddingTop: 8, gap: 12, borderBottomWidth: 1, borderBottomColor: colors.border, paddingBottom: 10 },
  title: { fontSize: 26 },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginHorizontal: 16 },
  viewToggle: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 38, paddingHorizontal: 14, borderRadius: 19, backgroundColor: colors.navy },
  viewToggleText: { color: colors.white, fontSize: 13.5 },
  search: {
    height: 50,
    marginHorizontal: 16,
    borderRadius: 16,
    backgroundColor: colors.surface,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
  },
  searchInput: { flex: 1, fontFamily: fonts.regular, fontSize: 15, color: colors.text, paddingVertical: 0 },
  chips: { paddingHorizontal: 16, gap: 8 },
  chip: {
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.white,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  chipActive: { backgroundColor: colors.peach, borderColor: colors.orange },
  sortChip: { backgroundColor: colors.blueTint, borderColor: colors.blueTint },
  chipText: { fontSize: 13.5, color: colors.text },
  chipTextActive: { color: colors.orangeDark },
  summary: { flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: 16 },
  moodChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.navy,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  moodChipText: { color: colors.white, fontSize: 13 },
  count: { fontSize: 13, color: colors.muted },
  list: { padding: 16, gap: 14, flexGrow: 1 },
  skeletons: { gap: 14 },
  skeleton: { height: 260, borderRadius: 20, backgroundColor: colors.surface },
  more: { marginVertical: 12 },
  empty: { alignItems: 'center', paddingTop: 48, paddingHorizontal: 24, gap: 8 },
  emptyTitle: { fontSize: 18 },
  emptyText: { fontSize: 14, color: colors.muted, textAlign: 'center' },
  clearAll: { marginTop: 10, backgroundColor: colors.orange, borderRadius: 14, paddingHorizontal: 20, paddingVertical: 11 },
  clearAllText: { color: colors.white, fontSize: 14 },
  backdrop: { flex: 1, backgroundColor: 'rgba(31,22,64,0.45)' },
  sheet: { backgroundColor: colors.white, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingTop: 20 },
  sheetTitle: { fontSize: 20, marginHorizontal: 16, marginBottom: 6 },
  sortRow: {
    minHeight: 54,
    marginHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  sortText: { fontSize: 16 },
});
