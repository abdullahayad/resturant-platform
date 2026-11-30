import { Check, LocateFixed, Search, X } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api, type Province } from '../lib/api';
import { useArea } from '../lib/area';
import { foldSearchText } from '../lib/searchText';
import { colors, fonts } from '../theme';
import { AppText } from './AppText';
import { BottomSheet, useSheetClose } from './BottomSheet';

// "وين تريد تاكل؟" (as in the design): "Use my current location" always on
// top, the provinces as tabs (scrolling sideways), the chosen province's
// areas below - Baghdad's grouped under Rusafa / Karkh - and a search box
// to jump straight to any area by name.
export function AreaSheet({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  return (
    <BottomSheet onClose={onClose} sheetStyle={[styles.sheet, { paddingBottom: insets.bottom + 16 }]} backdropLabel={t('home.close')}>
      <AreaBody onClose={onClose} />
    </BottomSheet>
  );
}

function AreaBody({ onClose: closeNow }: { onClose: () => void }) {
  const { t, i18n } = useTranslation();
  // Closes with the sheet's slide-down animation.
  const onClose = useSheetClose(closeNow);
  const { area, setArea, nearMe, locating, setNearMe } = useArea();
  const [query, setQuery] = useState('');
  const [provinces, setProvinces] = useState<Province[] | null>(null);
  const [provinceId, setProvinceId] = useState<string | null>(area?.provinceId ?? null);
  const ar = i18n.language === 'ar';
  const name = (x: { nameAr: string; nameEn: string }) => (ar ? x.nameAr : x.nameEn);

  useEffect(() => {
    let cancelled = false;
    api
      .provinces()
      .then((p) => {
        if (!cancelled) setProvinces(p);
      })
      .catch(() => {
        if (!cancelled) setProvinces([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // The tab shown: the chosen area's province, else Baghdad (or the first).
  const shownId =
    provinceId ?? provinces?.find((p) => p.nameEn.toLowerCase().includes('baghdad'))?.id ?? provinces?.[0]?.id ?? null;
  const province = provinces?.find((p) => p.id === shownId) ?? null;
  const groups = province
    ? [
        ...(province.districts.length ? [{ id: 'none', title: null as string | null, districts: province.districts }] : []),
        ...province.zones.map((z) => ({ id: z.id, title: name(z), districts: z.districts })),
      ]
    : [];

  type Named = { id: string; nameAr: string; nameEn: string };
  // Picking a place to visit turns My location off - the customer is
  // looking somewhere else now.
  const pick = (p: Named, district?: Named) => {
    if (nearMe) void setNearMe(false);
    setArea({
      provinceId: p.id,
      provinceNameAr: p.nameAr,
      provinceNameEn: p.nameEn,
      districtId: district?.id,
      districtNameAr: district?.nameAr,
      districtNameEn: district?.nameEn,
    });
    onClose();
  };

  const useMyLocation = async () => {
    if (await setNearMe(true)) {
      setArea(null);
      onClose();
    }
  };

  // Typed search: districts (with their province) and provinces whose
  // name contains the words, either language.
  const matches = useMemo(() => {
    const q = foldSearchText(query);
    if (!q || !provinces) return null;
    const hit = (x: Named) => foldSearchText(x.nameAr).includes(q) || foldSearchText(x.nameEn).includes(q);
    const out: { key: string; province: Named; district?: Named }[] = [];
    for (const p of provinces) {
      if (hit(p)) out.push({ key: p.id, province: p });
      for (const d of [...p.districts, ...p.zones.flatMap((z) => z.districts)]) {
        if (hit(d)) out.push({ key: d.id, province: p, district: d });
      }
    }
    return out.slice(0, 40);
  }, [query, provinces]);

  const row = (label: string, selected: boolean, onPress: () => void, key: string) => (
    <Pressable key={key} style={styles.row} onPress={onPress} accessibilityRole="radio" accessibilityState={{ checked: selected }}>
      <AppText weight={selected ? 'bold' : 'regular'} style={styles.rowText}>
        {label}
      </AppText>
      {selected && (
        <View style={styles.selected}>
          <Check size={16} color={colors.green} strokeWidth={2.6} />
          <AppText weight="semibold" style={styles.selectedText}>
            {t('area.selected')}
          </AppText>
        </View>
      )}
    </Pressable>
  );

  return (
    <>
        <AppText weight="bold" style={styles.title}>
          {t('area.title')}
        </AppText>

        {provinces === null ? (
          <ActivityIndicator color={colors.orange} style={styles.spinner} />
        ) : (
          <>
            {!query && (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tabsScroll} contentContainerStyle={styles.tabs}>
                {provinces.map((p) => {
                  const active = !nearMe && p.id === shownId;
                  return (
                    <Pressable
                      key={p.id}
                      style={[styles.tab, active && styles.tabActive]}
                      onPress={() => setProvinceId(p.id)}
                      accessibilityRole="tab"
                      accessibilityState={{ selected: active }}
                    >
                      <AppText weight={active ? 'bold' : 'semibold'} style={[styles.tabText, active && styles.tabTextActive]}>
                        {name(p)}
                      </AppText>
                    </Pressable>
                  );
                })}
              </ScrollView>
            )}

            <Pressable
              style={[styles.locate, nearMe && styles.locateActive]}
              onPress={useMyLocation}
              disabled={locating}
              accessibilityRole="button"
              accessibilityState={{ checked: nearMe }}
            >
              {locating ? <ActivityIndicator size="small" color={colors.blue} /> : <LocateFixed size={20} color={colors.blue} />}
              <View style={styles.flex}>
                <AppText weight="bold" style={styles.locateText}>
                  {t('area.useMyLocation')}
                </AppText>
                <AppText style={styles.locateHint}>{t('area.myLocationHint')}</AppText>
              </View>
              {nearMe && <Check size={20} color={colors.blue} strokeWidth={2.6} />}
            </Pressable>

            <View style={styles.search}>
              <Search size={18} color={colors.mutedIcon} />
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder={t('area.searchHint')}
                placeholderTextColor={colors.mutedIcon}
                style={styles.searchInput}
                returnKeyType="search"
              />
              {!!query && (
                <Pressable onPress={() => setQuery('')} hitSlop={8} accessibilityLabel={t('explore.clearSearch')}>
                  <X size={18} color={colors.mutedIcon} />
                </Pressable>
              )}
            </View>

            <ScrollView style={styles.list} keyboardShouldPersistTaps="handled">
              {matches ? (
                matches.length ? (
                  matches.map((m) =>
                    row(
                      m.district ? `${name(m.district)} · ${name(m.province)}` : t('area.allOf', { name: name(m.province) }),
                      !nearMe && (m.district ? area?.districtId === m.district.id : area?.provinceId === m.province.id && !area.districtId),
                      () => pick(m.province, m.district),
                      m.key,
                    ),
                  )
                ) : (
                  <AppText style={styles.noMatch}>{t('area.noMatch')}</AppText>
                )
              ) : province ? (
                <>
                  <AppText weight="bold" style={styles.group}>
                    {t('area.areas')}
                  </AppText>
                  {row(
                    t('area.allOf', { name: name(province) }),
                    !nearMe && area?.provinceId === province.id && !area.districtId,
                    () => pick(province),
                    'all',
                  )}
                  {groups.map((g) => (
                    <View key={g.id}>
                      {g.title && (
                        <AppText weight="bold" style={styles.group}>
                          {g.title}
                        </AppText>
                      )}
                      {g.districts.map((d) => row(name(d), !nearMe && area?.districtId === d.id, () => pick(province, d), d.id))}
                    </View>
                  ))}
                  {row(t('area.everywhere'), !area && !nearMe, () => {
                    if (nearMe) void setNearMe(false);
                    setArea(null);
                    onClose();
                  }, 'everywhere')}
                </>
              ) : null}
            </ScrollView>
          </>
        )}
    </>
  );
}

const styles = StyleSheet.create({
  // Same height for every province, so the sheet never jumps.
  sheet: {
    height: '80%',
    backgroundColor: colors.white,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 20,
    gap: 12,
  },
  title: { fontSize: 21, marginHorizontal: 16 },
  spinner: { marginVertical: 30 },
  flex: { flex: 1 },
  // Tabs keep their size however long the list below is.
  tabsScroll: { flexGrow: 0, flexShrink: 0 },
  tabs: { paddingHorizontal: 16, gap: 8 },
  list: { flex: 1 },
  tab: {
    minWidth: 92,
    height: 42,
    paddingHorizontal: 16,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabActive: { backgroundColor: colors.peach, borderColor: colors.orange },
  tabText: { fontSize: 15, color: colors.text },
  tabTextActive: { color: colors.orangeDark },
  locate: {
    marginHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 14,
    backgroundColor: colors.blueTint,
  },
  locateActive: { borderWidth: 1.5, borderColor: colors.blue },
  locateText: { fontSize: 15, color: colors.blue },
  locateHint: { fontSize: 12.5, color: colors.muted },
  search: {
    height: 44,
    marginHorizontal: 16,
    borderRadius: 14,
    backgroundColor: colors.surface,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
  },
  searchInput: { flex: 1, fontFamily: fonts.regular, fontSize: 15, color: colors.text, paddingVertical: 0 },
  group: { fontSize: 13, color: colors.mutedIcon, marginHorizontal: 16, marginTop: 10, marginBottom: 2 },
  row: {
    minHeight: 50,
    marginHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  rowText: { fontSize: 16 },
  selected: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  selectedText: { fontSize: 13, color: colors.green },
  noMatch: { fontSize: 14, color: colors.muted, textAlign: 'center', marginVertical: 24 },
});
