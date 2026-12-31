import { router, useFocusEffect } from 'expo-router';
import { ArrowUp, Bell, CalendarDays, ChevronDown, Clock, Leaf, LocateFixed, MapPin, Percent, Search, Star, Utensils } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  useWindowDimensions,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '../../src/components/AppText';
import { RamadanCard } from '../../src/components/RamadanCard';
import { RateRecentVisit } from '../../src/components/RateRecentVisit';
import { SurpriseMe } from '../../src/components/SurpriseMe';
import { AreaSheet } from '../../src/components/AreaSheet';
import { RestaurantCard as RestaurantListCard } from '../../src/components/RestaurantCard';
import {
  api,
  type BudgetDish,
  type Chef,
  type Critic,
  type Cuisine,
  type HomeBanner,
  type Mood,
  type MoodGroup,
  type RestaurantCard,
} from '../../src/lib/api';
import { useArea } from '../../src/lib/area';
import { useHealthyMode } from '../../src/lib/healthyMode';
import { markLaunchReady } from '../../src/lib/launchGate';
import { useAuth } from '../../src/lib/auth';
import { formatIqd } from '../../src/lib/format';
import { colors, TAB_BAR_SPACE } from '../../src/theme';
import { BottomSheet } from '../../src/components/BottomSheet';

// Home shows 9 moods; the 10th tile opens all of them (matches the admin
// portal's Customer Moods page, which explains the same rule).
// Home shows 5 mood cards; the 6th card opens all moods.
const HOME_MOOD_COUNT = 5;
// Cuisine row: All + 6 circles; the last circle opens all cuisines.
const HOME_CUISINE_COUNT = 6;
// Sections of the cuisines "See all" sheet, in this order.
const CUISINE_SECTIONS = ['CUISINE', 'DISH', 'PLACE'] as const;
const GROUP_ORDER: MoodGroup[] = ['CLASSIC', 'PEOPLE', 'PLACE', 'TIME', 'FOOD', 'SEASONAL'];
const TILE_COLORS = ['#FDF0E6', '#E6EDFC', '#F5DDE3', '#F6E3D3', '#F8EBC6', '#E4E1F0', '#E3F1E6', '#EADFD3'];

export default function HomeScreen() {
  const { t, i18n } = useTranslation();
  const insets = useSafeAreaInsets();
  const [moods, setMoods] = useState<Mood[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [allOpen, setAllOpen] = useState(false);
  const [cuisinesOpen, setCuisinesOpen] = useState(false);
  const [featured, setFeatured] = useState<RestaurantCard[]>([]);
  const [healthy, setHealthy] = useState<BudgetDish[]>([]);
  const [banners, setBanners] = useState<HomeBanner[]>([]);
  const [cuisines, setCuisines] = useState<Cuisine[]>([]);
  const [chefs, setChefs] = useState<Chef[]>([]);
  const [critics, setCritics] = useState<Critic[]>([]);
  const [areaOpen, setAreaOpen] = useState(false);
  const [bannersDone, setBannersDone] = useState(false);
  const { area, nearMe, point, place, setNearMe } = useArea();
  const { healthy: healthyOnly, setHealthy: setHealthyOnly } = useHealthyMode();
  // "Suggested for you": places in the chosen area (nearest first with My
  // location), only Healthy-tagged ones while the صحي switch is on.
  const [suggested, setSuggested] = useState<RestaurantCard[] | null>(null);
  useEffect(() => {
    let cancelled = false;
    api
      .restaurants({
        provinceId: point || !area || area.districtId ? undefined : area.provinceId,
        districtId: point ? undefined : area?.districtId,
        lat: point?.lat,
        lng: point?.lng,
        healthyOnly: healthyOnly || undefined,
      })
      .then((r) => {
        if (!cancelled) setSuggested(r.items.slice(0, 6));
      })
      .catch(() => {
        if (!cancelled) setSuggested([]);
      });
    return () => {
      cancelled = true;
    };
  }, [area, point, healthyOnly]);

  // "All restaurants" after every section, loading more as the customer
  // scrolls (like the end of a Zomato home).
  const [all, setAll] = useState<{ items: RestaurantCard[]; page: number; total: number } | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const allQuery = {
    provinceId: point || !area || area.districtId ? undefined : area.provinceId,
    districtId: point ? undefined : area?.districtId,
    lat: point?.lat,
    lng: point?.lng,
    healthyOnly: healthyOnly || undefined,
  };
  useEffect(() => {
    let cancelled = false;
    api
      .restaurants({
        provinceId: point || !area || area.districtId ? undefined : area.provinceId,
        districtId: point ? undefined : area?.districtId,
        lat: point?.lat,
        lng: point?.lng,
        healthyOnly: healthyOnly || undefined,
        page: 1,
      })
      .then((r) => {
        if (!cancelled) setAll({ items: r.items, page: 1, total: r.total });
      })
      .catch(() => {
        if (!cancelled) setAll({ items: [], page: 1, total: 0 });
      });
    return () => {
      cancelled = true;
    };
  }, [area, point, healthyOnly]);
  // App start: the logo stays until Home's main rows are in (or failed),
  // then fades out to show Home complete.
  useEffect(() => {
    if ((moods !== null || failed) && suggested !== null && all !== null && bannersDone) markLaunchReady();
  }, [moods, failed, suggested, all, bannersDone]);

  const loadMore = async () => {
    if (!all || loadingMore || all.items.length >= all.total) return;
    setLoadingMore(true);
    try {
      const r = await api.restaurants({ ...allQuery, page: all.page + 1 });
      setAll((prev) => (prev ? { items: [...prev.items, ...r.items], page: prev.page + 1, total: r.total } : prev));
    } catch {
      // Stays as is; scrolling again tries again.
    } finally {
      setLoadingMore(false);
    }
  };
  const scrollRef = useRef<ScrollView>(null);
  const [showTop, setShowTop] = useState(false);
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
    setShowTop(contentOffset.y > 1400);
    if (contentOffset.y + layoutMeasurement.height > contentSize.height - 900) void loadMore();
  };
  const { status } = useAuth();
  const [unread, setUnread] = useState(0);

  // The bell's count, fresh each time Home comes back into view.
  useFocusEffect(
    useCallback(() => {
      if (status !== 'signedIn') return;
      let cancelled = false;
      api
        .unreadNotifications()
        .then((r) => {
          if (!cancelled) setUnread(r.count);
        })
        .catch(() => {});
      return () => {
        cancelled = true;
      };
    }, [status]),
  );
  const { width } = useWindowDimensions();
  const bannerWidth = width - 32;

  // Pull-to-refresh only; the first load happens in the effect below.
  const load = useCallback(async () => {
    try {
      setMoods(await api.moods());
      setFailed(false);
      setFeatured(await api.featured());
      setHealthy((await api.healthyDishes()).items);
      setBanners(await api.homeBanners());
      setCuisines(await api.cuisines());
      setChefs(await api.chefs());
      setCritics(await api.critics());
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    api
      .moods()
      .then((m) => {
        if (!cancelled) setMoods(m);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    api
      .featured()
      .then((f) => {
        if (!cancelled) setFeatured(f);
      })
      .catch(() => {});
    api
      .healthyDishes()
      .then((h) => {
        if (!cancelled) setHealthy(h.items);
      })
      .catch(() => {});
    // Each Home row loads on its own - one failing never blanks the others.
    const keep = <T,>(request: Promise<T>, set: (value: T) => void) =>
      request
        .then((value) => {
          if (!cancelled) set(value);
        })
        .catch(() => {});
    keep(api.homeBanners(), setBanners).finally(() => {
      if (!cancelled) setBannersDone(true);
    });
    keep(api.cuisines(), setCuisines);
    keep(api.chefs(), setChefs);
    keep(api.critics(), setCritics);
    return () => {
      cancelled = true;
    };
  }, []);

  const refresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const name = (m: Mood) => (i18n.language === 'ar' ? m.nameAr : m.nameEn);
  const ar = i18n.language === 'ar';
  const areaTitle = nearMe
    ? (place?.title ?? t('area.myLocation'))
    : area
    ? ar
      ? (area.districtNameAr ?? area.provinceNameAr)
      : (area.districtNameEn ?? area.provinceNameEn)
    : t('home.everywhere');
  const areaSubtitle = nearMe
    ? (place?.subtitle ?? t('area.myLocationHint'))
    : area
    ? area.districtId
      ? ar
        ? area.provinceNameAr
        : area.provinceNameEn
      : t('home.allAreas')
    : t('home.chooseArea');

  // Where a banner leads, as set in Admin > Home Layout.
  const openBanner = (b: HomeBanner) => {
    if (b.linkType === 'RESTAURANT' && b.linkValue) {
      router.push({ pathname: '/restaurant/[id]', params: { id: b.linkValue } });
    } else if (b.linkType === 'MOOD' && b.linkValue) {
      const mood = list.find((m) => m.id === b.linkValue);
      router.push({ pathname: '/explore', params: { moodId: b.linkValue, moodName: mood ? name(mood) : '' } });
    } else if (b.linkType === 'HEALTHY') {
      router.push({ pathname: '/explore', params: { healthy: '1' } });
    } else if (b.linkType === 'OFFERS') {
      router.push('/offers');
    } else if (b.linkType === 'EVENTS') {
      router.push('/events');
    }
  };
  const featuredShown = healthyOnly ? featured.filter((r) => r.isHealthy) : featured;
  const list = moods ?? [];
  // From 6 moods on, the 6th card is always "All moods".
  const showMore = list.length > HOME_MOOD_COUNT;
  const homeMoods = showMore ? list.slice(0, HOME_MOOD_COUNT) : list;
  // Three cards a row, like the design: name at the top, food photo (or a
  // big emoji) tucked into the bottom corner.
  const cardW = Math.floor((width - 32 - 20) / 3);
  const cardSize = { width: cardW, height: Math.round(cardW * 1.12) };
  const showCuisineMore = cuisines.length > HOME_CUISINE_COUNT;
  const rowCuisines = showCuisineMore ? cuisines.slice(0, HOME_CUISINE_COUNT) : cuisines;

  const tile = (m: Mood, index: number) => (
    <Pressable
      key={m.id}
      style={[styles.moodCard, cardSize]}
      accessibilityRole="button"
      accessibilityLabel={name(m)}
      onPress={() => {
        setAllOpen(false);
        router.push({ pathname: '/explore', params: { moodId: m.id, moodName: name(m) } });
      }}
    >
      <AppText weight="bold" style={styles.moodCardName} numberOfLines={2}>
        {name(m)}
      </AppText>
      {m.photoUrl ? (
        <Image
          source={{ uri: m.photoUrl }}
          style={[styles.moodCardPhoto, { width: cardW * 0.68, height: cardW * 0.68, borderRadius: cardW * 0.34 }]}
          resizeMode="cover"
        />
      ) : (
        <View
          style={[
            styles.moodCardEmojiWrap,
            { width: cardW * 0.6, height: cardW * 0.6, borderRadius: cardW * 0.3, backgroundColor: TILE_COLORS[index % TILE_COLORS.length] },
          ]}
        >
          <AppText style={[styles.moodCardEmoji, { fontSize: cardW * 0.3, lineHeight: cardW * 0.38 }]}>{m.emoji}</AppText>
        </View>
      )}
    </Pressable>
  );

  // A peek at the moods behind "All moods": three small photos/emojis.
  const allMoodsCard = (
    <Pressable style={[styles.moodCard, styles.moodAllCard, cardSize]} onPress={() => setAllOpen(true)} accessibilityRole="button">
      <AppText weight="bold" style={[styles.moodCardName, styles.moodAllName]} numberOfLines={2}>
        {t('home.allMoods')}
      </AppText>
      <View style={styles.moodPeek}>
        {list.slice(HOME_MOOD_COUNT, HOME_MOOD_COUNT + 3).map((m, i) => (
          <View key={m.id} style={[styles.moodPeekItem, i > 0 && styles.moodPeekOverlap]}>
            {m.photoUrl ? (
              <Image source={{ uri: m.photoUrl }} style={styles.moodPeekPhoto} />
            ) : (
              <AppText style={styles.moodPeekEmoji}>{m.emoji}</AppText>
            )}
          </View>
        ))}
      </View>
      <AppText weight="bold" style={styles.moodAllCount}>
        +{list.length - HOME_MOOD_COUNT}
      </AppText>
    </Pressable>
  );

  const cuisineCircle = (c: (typeof cuisines)[number], i: number, inSheet = false) => (
    <Pressable
      key={c.id}
      style={inSheet ? [styles.cuisine, styles.cuisineInSheet, { width: Math.floor((width - 32) / 4) }] : styles.cuisine}
      onPress={() => {
        setCuisinesOpen(false);
        router.push({ pathname: '/explore', params: { cuisines: c.id } });
      }}
      accessibilityRole="button"
      accessibilityLabel={ar ? c.nameAr : c.nameEn}
    >
      {c.photoUrl ? (
        <Image source={{ uri: c.photoUrl }} style={styles.cuisinePhoto} />
      ) : (
        <View style={[styles.cuisinePhoto, styles.cuisineNoPhoto, { backgroundColor: TILE_COLORS[i % TILE_COLORS.length] }]}>
          <AppText style={styles.cuisineIcon}>{c.icon ?? '🍽️'}</AppText>
        </View>
      )}
      <AppText weight="semibold" style={styles.cuisineName} numberOfLines={1}>
        {ar ? c.nameAr : c.nameEn}
      </AppText>
    </Pressable>
  );

  return (
    <SafeAreaView style={[styles.safe, healthyOnly && styles.safeHealthy]} edges={['top']}>
        <View style={[styles.header, healthyOnly && styles.headerHealthy]}>
          {healthyOnly && (
            <View style={styles.headerLeaf} pointerEvents="none">
              <Leaf size={150} color={colors.healthyLeaf} strokeWidth={1.2} />
            </View>
          )}
          <View style={styles.headerTop}>
          <Pressable
            style={styles.location}
            onPress={() => setAreaOpen(true)}
            accessibilityRole="button"
            accessibilityLabel={t('home.chooseArea')}
          >
            <View style={styles.row}>
              <MapPin size={20} color={colors.orange} fill={colors.orange} stroke={colors.peach} />
              <AppText weight="bold" style={styles.city}>
                {areaTitle}
              </AppText>
              <ChevronDown size={16} color={colors.text} />
            </View>
            <AppText style={styles.area}>{areaSubtitle}</AppText>
          </Pressable>
          <View style={[styles.healthyPill, healthyOnly && styles.healthyPillOn]}>
            <Leaf size={15} color={colors.green} />
            <AppText weight="bold" style={styles.healthyPillText}>
              {t('home.healthySwitch')}
            </AppText>
            <Switch
              value={healthyOnly}
              onValueChange={setHealthyOnly}
              trackColor={{ false: colors.border, true: '#9ED3AE' }}
              thumbColor={healthyOnly ? colors.green : colors.white}
              accessibilityLabel={t('home.healthySwitch')}
              style={styles.healthySwitch}
            />
          </View>
          {status === 'signedIn' && (
            <Pressable
              style={styles.bell}
              onPress={() => router.push('/notifications')}
              accessibilityRole="button"
              accessibilityLabel={t('notifications.title')}
            >
              <Bell size={22} color={colors.text} />
              {unread > 0 && (
                <View style={styles.bellBadge}>
                  <AppText weight="bold" style={styles.bellBadgeText}>
                    {unread > 9 ? '9+' : unread}
                  </AppText>
                </View>
              )}
            </Pressable>
          )}
          </View>

        </View>

        {/* Fixed at the top: search + quick filters. */}
        <View style={[styles.stickyBar, healthyOnly && styles.headerHealthy]}>
          <Pressable style={styles.search} onPress={() => router.push('/explore')} accessibilityRole="search">
            <Search size={20} color={healthyOnly ? colors.green : colors.orange} strokeWidth={2.2} />
            <AppText style={styles.searchHint}>{healthyOnly ? t('home.searchHintHealthy') : t('home.searchHint')}</AppText>
          </Pressable>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.quickScroll} contentContainerStyle={styles.quickRow}>
            {[
              {
                key: 'near',
                label: t('home.quickNear'),
                icon: <LocateFixed size={15} color={nearMe ? colors.white : colors.orange} />,
                active: nearMe,
                onPress: () => void setNearMe(!nearMe),
              },
              {
                key: 'top',
                label: t('home.quickTop'),
                icon: <Star size={15} color={colors.orange} />,
                active: false,
                onPress: () => router.push({ pathname: '/explore', params: { sort: 'rating' } }),
              },
              {
                key: 'open',
                label: t('home.quickOpen'),
                icon: <Clock size={15} color={colors.orange} />,
                active: false,
                onPress: () => router.push({ pathname: '/explore', params: { open: '1' } }),
              },
              {
                key: 'offers',
                label: t('home.quickOffers'),
                icon: <Percent size={15} color={colors.orange} />,
                active: false,
                onPress: () => router.push('/offers'),
              },
              {
                key: 'events',
                label: t('home.quickEvents'),
                icon: <CalendarDays size={15} color={colors.orange} />,
                active: false,
                onPress: () => router.push('/events'),
              },
              {
                key: 'healthy',
                label: t('home.healthySwitch'),
                icon: <Leaf size={15} color={healthyOnly ? colors.white : colors.green} />,
                active: healthyOnly,
                onPress: () => setHealthyOnly(!healthyOnly),
              },
            ].map((c) => (
              <Pressable
                key={c.key}
                style={[styles.quickChip, healthyOnly && styles.quickChipHealthy, c.active && (c.key === 'healthy' || healthyOnly ? styles.quickChipGreen : styles.quickChipActive)]}
                onPress={c.onPress}
                accessibilityRole="button"
                accessibilityState={{ selected: c.active }}
              >
                {c.icon}
                <AppText weight="semibold" style={[styles.quickText, c.active && styles.quickTextActive]}>
                  {c.label}
                </AppText>
              </Pressable>
            ))}
          </ScrollView>
        </View>

      <ScrollView
        ref={scrollRef}
        onScroll={onScroll}
        scrollEventThrottle={200}
        style={[styles.scrollView, healthyOnly && styles.scrollHealthy]}
        contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + TAB_BAR_SPACE }]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.orange} />}
      >
        <RamadanCard />
        <RateRecentVisit />


        {!healthyOnly && banners.length > 0 && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            snapToInterval={bannerWidth + 10}
            decelerationRate="fast"
            contentContainerStyle={styles.bannerRow}
          >
            {banners.map((b) => (
              <Pressable
                key={b.id}
                style={[styles.banner, { width: bannerWidth, backgroundColor: b.color ?? colors.orange }]}
                onPress={() => openBanner(b)}
                disabled={b.linkType === 'NONE'}
                accessibilityRole={b.linkType === 'NONE' ? 'text' : 'button'}
              >
                {b.imageUrl && <Image source={{ uri: b.imageUrl }} style={StyleSheet.absoluteFill} resizeMode="cover" />}
                {b.imageUrl && <View style={styles.bannerShade} />}
                <AppText weight="bold" style={styles.bannerTitle} numberOfLines={2}>
                  {ar ? b.titleAr : b.titleEn}
                </AppText>
                {!!(ar ? b.subtitleAr : b.subtitleEn) && (
                  <AppText style={styles.bannerSubtitle} numberOfLines={2}>
                    {ar ? b.subtitleAr : b.subtitleEn}
                  </AppText>
                )}
              </Pressable>
            ))}
          </ScrollView>
        )}

        {/* Cuisine circles, as in the design: All first, then the ones the
            admin switched on (Master Data > Food Categories), photo or emoji. */}
        {!healthyOnly && cuisines.length > 0 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.cuisineRow}>
            <Pressable
              style={styles.cuisine}
              onPress={() => router.push('/explore')}
              accessibilityRole="button"
              accessibilityLabel={t('home.allCuisines')}
            >
              <View style={[styles.cuisinePhoto, styles.cuisineNoPhoto, styles.cuisineAll]}>
                <AppText style={styles.cuisineIcon}>🍽️</AppText>
              </View>
              <AppText weight="bold" style={[styles.cuisineName, styles.cuisineAllName]} numberOfLines={1}>
                {t('home.allCuisines')}
              </AppText>
            </Pressable>
            {rowCuisines.map((c, i) => cuisineCircle(c, i))}
            {showCuisineMore && (
              <Pressable style={styles.cuisine} onPress={() => setCuisinesOpen(true)} accessibilityRole="button" accessibilityLabel={t('home.seeAll')}>
                <View style={[styles.cuisinePhoto, styles.cuisineNoPhoto, styles.cuisineMore]}>
                  <AppText weight="bold" style={styles.cuisineMoreCount}>
                    +{cuisines.length - HOME_CUISINE_COUNT}
                  </AppText>
                </View>
                <AppText weight="bold" style={[styles.cuisineName, styles.cuisineAllName]} numberOfLines={1}>
                  {t('home.seeAll')}
                </AppText>
              </Pressable>
            )}
          </ScrollView>
        )}

        {!healthyOnly && (
        <AppText weight="bold" style={styles.sectionTitle}>
          {t('home.moodTitle')}
        </AppText>
        )}
        {healthyOnly ? null : failed && moods === null ? (
          <AppText style={styles.error}>{t('home.moodsError')}</AppText>
        ) : (
          <View style={styles.grid}>
            {moods === null
              ? Array.from({ length: 6 }, (_, i) => <View key={i} style={[styles.moodCard, cardSize, styles.skeleton]} />)
              : homeMoods.map(tile)}
            {showMore && allMoodsCard}
          </View>
        )}


        {suggested !== null && suggested.length > 0 && (
          <View>
            <View style={styles.sectionHeader}>
              <AppText weight="bold" style={[styles.sectionTitle, styles.sectionTitleInline]}>
                {t('home.suggested')}
              </AppText>
              <Pressable onPress={() => router.push('/explore')} hitSlop={8} accessibilityRole="link">
                <AppText weight="semibold" style={styles.sectionLink}>
                  {t('home.seeAll')}
                </AppText>
              </Pressable>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.suggestRow}>
              {suggested.map((r) => (
                <Pressable
                  key={r.id}
                  style={styles.suggestCard}
                  onPress={() => router.push({ pathname: '/restaurant/[id]', params: { id: r.id } })}
                  accessibilityRole="button"
                  accessibilityLabel={ar ? r.nameAr : r.nameEn}
                >
                  {r.coverPhotoUrl ? (
                    <Image source={{ uri: r.coverPhotoUrl }} style={styles.suggestPhoto} />
                  ) : (
                    <View style={[styles.suggestPhoto, styles.featuredNoPhoto]}>
                      <Utensils size={26} color={colors.orange} />
                    </View>
                  )}
                  {r.rating != null && (
                    <View style={styles.suggestRating}>
                      <Star size={11} color={colors.white} fill={colors.white} />
                      <AppText weight="bold" style={styles.suggestRatingText}>
                        {r.rating.toFixed(1)}
                      </AppText>
                    </View>
                  )}
                  {r.isHealthy && (
                    <View style={styles.suggestHealthy}>
                      <AppText weight="bold" style={styles.suggestHealthyText}>
                        {'🌿 ' + t('home.healthySwitch')}
                      </AppText>
                    </View>
                  )}
                  <View style={styles.suggestBody}>
                    <AppText weight="bold" style={styles.suggestName} numberOfLines={1}>
                      {ar ? r.nameAr : r.nameEn}
                    </AppText>
                    <AppText style={styles.suggestMeta} numberOfLines={1}>
                      {[
                        r.distanceKm != null ? t('home.km', { n: r.distanceKm }) : null,
                        r.isOpenNow ? t('home.openNow') : null,
                        r.hasOffer ? t('home.hasOffer') : null,
                      ]
                        .filter(Boolean)
                        .join(' · ') || (r.district ? (ar ? r.district.nameAr : r.district.nameEn) : '')}
                    </AppText>
                  </View>
                </Pressable>
              ))}
            </ScrollView>
          </View>
        )}

        {!healthyOnly && <SurpriseMe />}

        {healthy.length > 0 && (
          <>
            <View style={styles.sectionHeader}>
              <AppText weight="bold" style={[styles.sectionTitle, styles.sectionTitleInline]}>
                {t('home.healthyDishes')}
              </AppText>
              <Pressable
                onPress={() => router.push({ pathname: '/explore', params: { healthy: '1' } })}
                hitSlop={8}
                accessibilityRole="link"
              >
                <AppText weight="semibold" style={styles.sectionLink}>
                  {t('home.healthyRestaurants')}
                </AppText>
              </Pressable>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.featuredRow}>
              {healthy.map((d) => (
                <Pressable
                  key={d.id}
                  style={styles.healthyCard}
                  onPress={() => router.push({ pathname: '/restaurant/[id]', params: { id: d.restaurant.id } })}
                  accessibilityRole="button"
                  accessibilityLabel={i18n.language === 'ar' ? d.nameAr : d.nameEn}
                >
                  {d.photoUrl ? (
                    <Image source={{ uri: d.photoUrl }} style={styles.healthyPhoto} resizeMode="cover" />
                  ) : (
                    <View style={[styles.healthyPhoto, styles.healthyNoPhoto]}>
                      <AppText style={styles.healthyLeaf}>🌿</AppText>
                    </View>
                  )}
                  <View style={styles.featuredBody}>
                    <AppText weight="bold" style={styles.healthyName} numberOfLines={1}>
                      {i18n.language === 'ar' ? d.nameAr : d.nameEn}
                    </AppText>
                    <AppText style={styles.featuredMetaText} numberOfLines={1}>
                      {i18n.language === 'ar' ? d.restaurant.nameAr : d.restaurant.nameEn}
                    </AppText>
                    <AppText weight="bold" style={styles.healthyPrice}>
                      {formatIqd(d.discountedPrice ?? d.price)} IQD
                    </AppText>
                  </View>
                </Pressable>
              ))}
            </ScrollView>
          </>
        )}

        {featuredShown.length > 0 && (
          <>
            <AppText weight="bold" style={styles.sectionTitle}>
              {t('home.dontMiss')}
            </AppText>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.featuredRow}>
              {featuredShown.map((r) => (
                <Pressable
                  key={r.id}
                  style={styles.featured}
                  onPress={() => router.push({ pathname: '/restaurant/[id]', params: { id: r.id } })}
                  accessibilityRole="button"
                  accessibilityLabel={i18n.language === 'ar' ? r.nameAr : r.nameEn}
                >
                  {r.coverPhotoUrl ? (
                    <Image source={{ uri: r.coverPhotoUrl }} style={styles.featuredPhoto} resizeMode="cover" />
                  ) : (
                    <View style={[styles.featuredPhoto, styles.featuredNoPhoto]}>
                      <Utensils size={30} color={colors.orange} strokeWidth={1.6} />
                    </View>
                  )}
                  <View style={styles.sponsored}>
                    <AppText weight="bold" style={styles.sponsoredText}>
                      {t('home.sponsored')}
                    </AppText>
                  </View>
                  <View style={styles.featuredBody}>
                    <AppText weight="bold" style={styles.featuredName} numberOfLines={1}>
                      {i18n.language === 'ar' ? r.nameAr : r.nameEn}
                    </AppText>
                    <View style={styles.featuredMeta}>
                      {r.rating != null && (
                        <>
                          <Star size={12} color={colors.orange} fill={colors.orange} />
                          <AppText weight="semibold" style={styles.featuredMetaText}>
                            {r.rating.toFixed(1)}
                          </AppText>
                        </>
                      )}
                      <AppText style={styles.featuredMetaText} numberOfLines={1}>
                        {r.foodCategories
                          .slice(0, 2)
                          .map((f) => (i18n.language === 'ar' ? f.nameAr : f.nameEn))
                          .join(' · ')}
                      </AppText>
                    </View>
                  </View>
                </Pressable>
              ))}
            </ScrollView>
          </>
        )}

        {!healthyOnly && critics.length > 0 && (
          <>
            <AppText weight="bold" style={styles.sectionTitle}>
              {t('home.critics')}
            </AppText>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.featuredRow}>
              {critics.slice(0, 15).map((c) => (
                <Pressable
                  key={c.id}
                  style={styles.critic}
                  onPress={() => router.push({ pathname: '/critic/[id]', params: { id: c.id } })}
                  accessibilityRole="button"
                  accessibilityLabel={c.name}
                >
                  <View style={[styles.criticAvatar, c.isStar && styles.criticStar]}>
                    <AppText weight="bold" style={styles.criticInitial}>
                      {c.name.charAt(0)}
                    </AppText>
                  </View>
                  <AppText weight="bold" style={styles.chefName} numberOfLines={1}>
                    {c.isStar ? '⭐ ' : ''}
                    {c.name}
                  </AppText>
                  <AppText style={styles.chefPlace} numberOfLines={1}>
                    {c.specialties[0]
                      ? `${c.specialties[0].icon ?? ''} ${ar ? c.specialties[0].nameAr : c.specialties[0].nameEn}`.trim()
                      : t('critics.reviewsCount', { n: c.reviewCount })}
                  </AppText>
                </Pressable>
              ))}
            </ScrollView>
          </>
        )}

        {!healthyOnly && chefs.length > 0 && (
          <>
            <AppText weight="bold" style={styles.sectionTitle}>
              {t('home.chefs')}
            </AppText>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.featuredRow}>
              {chefs.map((c) => (
                <Pressable
                  key={c.id}
                  style={styles.chef}
                  onPress={() => router.push({ pathname: '/restaurant/[id]', params: { id: c.restaurant.id } })}
                  accessibilityRole="button"
                  accessibilityLabel={c.name}
                >
                  {c.photoUrl ? (
                    <Image source={{ uri: c.photoUrl }} style={styles.chefPhoto} />
                  ) : (
                    <View style={[styles.chefPhoto, styles.chefNoPhoto]}>
                      <AppText style={styles.cuisineIcon}>👨‍🍳</AppText>
                    </View>
                  )}
                  <AppText weight="bold" style={styles.chefName} numberOfLines={1}>
                    {c.name}
                  </AppText>
                  <AppText style={styles.chefPlace} numberOfLines={1}>
                    {ar ? c.restaurant.nameAr : c.restaurant.nameEn}
                  </AppText>
                </Pressable>
              ))}
            </ScrollView>
          </>
        )}
            {all && all.items.length > 0 && (
          <View>
            <AppText weight="bold" style={styles.sectionTitle}>
              {healthyOnly ? t('home.allHealthy', { count: all.total }) : t('home.allRestaurants', { count: all.total })}
            </AppText>
            <View style={styles.allList}>
              {all.items.map((r) => (
                <RestaurantListCard
                  key={r.id}
                  restaurant={r}
                  onPress={() => router.push({ pathname: '/restaurant/[id]', params: { id: r.id } })}
                />
              ))}
            </View>
            {loadingMore && <ActivityIndicator color={colors.orange} style={styles.allSpinner} />}
            {!loadingMore && all.items.length >= all.total && (
              <AppText style={styles.allEnd}>{t('home.allSeen')}</AppText>
            )}
          </View>
        )}
      </ScrollView>

      {showTop && (
        <Pressable
          style={[styles.backTop, { bottom: insets.bottom + TAB_BAR_SPACE - 8 }]}
          onPress={() => scrollRef.current?.scrollTo({ y: 0, animated: true })}
          accessibilityRole="button"
          accessibilityLabel={t('home.backToTop')}
        >
          <ArrowUp size={16} color={colors.white} />
          <AppText weight="bold" style={styles.backTopText}>
            {t('home.backToTop')}
          </AppText>
        </Pressable>
      )}

      {areaOpen && <AreaSheet onClose={() => setAreaOpen(false)} />}

      <BottomSheet visible={cuisinesOpen} onClose={() => setCuisinesOpen(false)} sheetStyle={styles.sheet} backdropLabel={t('home.close')} closeButton>
          <AppText weight="bold" style={styles.sheetTitle}>
            {t('home.cuisinesTitle')}
          </AppText>
          <ScrollView>
            {CUISINE_SECTIONS.map((kind) => {
              const items = cuisines.filter((c) => (c.kind ?? 'CUISINE') === kind);
              if (!items.length) return null;
              return (
                <View key={kind}>
                  <AppText weight="bold" style={styles.groupTitle}>
                    {t(`home.cuisineKinds.${kind}`)}
                  </AppText>
                  <View style={styles.cuisineSheetGrid}>{items.map((c) => cuisineCircle(c, cuisines.indexOf(c), true))}</View>
                </View>
              );
            })}
          </ScrollView>
      </BottomSheet>

      <BottomSheet visible={allOpen} onClose={() => setAllOpen(false)} sheetStyle={styles.sheet} backdropLabel={t('home.close')} closeButton>
          <AppText weight="bold" style={styles.sheetTitle}>
            {t('home.allMoods')}
          </AppText>
          <ScrollView>
            {GROUP_ORDER.map((group) => {
              const items = list.filter((m) => m.group === group);
              if (!items.length) return null;
              return (
                <View key={group}>
                  <AppText weight="bold" style={styles.groupTitle}>
                    {t(`home.groups.${group}`)}
                  </AppText>
                  <View style={styles.grid}>{items.map((m) => tile(m, list.indexOf(m)))}</View>
                </View>
              );
            })}
          </ScrollView>
      </BottomSheet>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.peach },
  // No background on the (very long) content: Android can't draw one view
  // taller than its graphics limit, which blanked Home once All restaurants
  // loaded. The colour sits on the scroll view itself (screen-sized).
  scrollView: { flex: 1, backgroundColor: colors.background },
  scroll: { flexGrow: 1 },
  scrollHealthy: { backgroundColor: colors.healthyPage },
  header: { backgroundColor: colors.peach, paddingHorizontal: 16, paddingTop: 8, paddingBottom: 12, gap: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  location: { alignSelf: 'flex-start', minHeight: 44, flexShrink: 1 },
  headerTop: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 },
  bell: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  bellBadge: {
    position: 'absolute',
    top: -2,
    end: -2,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    backgroundColor: colors.orange,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bellBadgeText: { color: colors.white, fontSize: 10.5, lineHeight: 14 },
  city: { fontSize: 20 },
  area: { fontSize: 13, color: colors.muted, paddingStart: 25 },
  search: {
    height: 52,
    borderRadius: 16,
    backgroundColor: colors.white,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
  },
  searchHint: { fontSize: 15, color: colors.mutedIcon },
  sectionTitle: { fontSize: 21, marginTop: 26, marginBottom: 14, marginHorizontal: 16 },
  bannerRow: { paddingHorizontal: 16, gap: 10, paddingTop: 14 },
  banner: { height: 118, borderRadius: 20, overflow: 'hidden', justifyContent: 'flex-end', padding: 14 },
  bannerShade: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.35)' },
  bannerTitle: { color: colors.white, fontSize: 21 },
  bannerSubtitle: { color: colors.white, fontSize: 13.5, opacity: 0.92, marginTop: 2 },
  cuisineRow: { paddingHorizontal: 16, gap: 14, paddingTop: 20 },
  cuisine: { width: 76, alignItems: 'center', gap: 6 },
  cuisinePhoto: { width: 72, height: 72, borderRadius: 36, backgroundColor: colors.surface },
  cuisineNoPhoto: { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.peach },
  cuisineIcon: { fontSize: 32, lineHeight: 40 },
  cuisineName: { fontSize: 12, textAlign: 'center' },
  cuisineAll: { borderWidth: 2, borderColor: colors.orange },
  cuisineAllName: { color: colors.orangeDark },
  chef: { width: 96, alignItems: 'center', gap: 4 },
  critic: { width: 92, alignItems: 'center', gap: 4 },
  criticAvatar: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: colors.blueTint,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.white,
  },
  criticStar: { borderColor: colors.orange },
  criticInitial: { fontSize: 28, color: colors.blue },
  chefPhoto: { width: 76, height: 76, borderRadius: 38, backgroundColor: colors.surface },
  chefNoPhoto: { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.peach },
  chefName: { fontSize: 13, textAlign: 'center' },
  chefPlace: { fontSize: 11.5, color: colors.muted, textAlign: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 16, gap: 10 },
  moodCard: {
    borderRadius: 18,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 10,
    overflow: 'hidden',
  },
  moodCardName: { fontSize: 14, lineHeight: 18 },
  // A round 'plate' peeking out of the corner, like the emoji circles, with
  // a white rim and a soft shadow so any photo sits nicely on the card.
  moodCardPhoto: {
    position: 'absolute',
    right: -8,
    bottom: -8,
    borderWidth: 3,
    borderColor: colors.white,
    backgroundColor: colors.surface,
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  moodCardEmojiWrap: { position: 'absolute', right: -6, bottom: -6, alignItems: 'center', justifyContent: 'center' },
  moodCardEmoji: { textAlign: 'center' },
  moodAllCard: { backgroundColor: colors.orange, borderColor: colors.orange },
  moodAllName: { color: colors.white },
  moodPeek: { flexDirection: 'row', marginTop: 10 },
  moodPeekItem: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.white,
    borderWidth: 2,
    borderColor: colors.orange,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  moodPeekOverlap: { marginLeft: -10 },
  moodPeekPhoto: { width: '100%', height: '100%' },
  moodPeekEmoji: { fontSize: 17, lineHeight: 22 },
  moodAllCount: { position: 'absolute', right: 10, bottom: 8, fontSize: 22, color: colors.white },
  cuisineMore: { borderWidth: 2, borderStyle: 'dashed', borderColor: colors.orange, backgroundColor: colors.white },
  cuisineMoreCount: { fontSize: 18, color: colors.orangeDark },
  cuisineInSheet: { marginBottom: 14 },
  cuisineSheetGrid: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 16 },
  skeleton: { backgroundColor: colors.surface },
  error: { marginHorizontal: 16, fontSize: 14, color: colors.muted },
  featuredRow: { paddingHorizontal: 16, gap: 12 },
  healthyPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 44,
    paddingStart: 12,
    paddingEnd: 4,
    borderRadius: 22,
    backgroundColor: colors.white,
    marginStart: 'auto',
  },
  healthyPillOn: { backgroundColor: colors.greenTint },
  healthyPillText: { fontSize: 13.5, color: colors.green },
  healthySwitch: { transform: [{ scale: 0.85 }] },
  suggestRow: { paddingHorizontal: 16, gap: 12 },
  safeHealthy: { backgroundColor: colors.healthyBg },
  headerHealthy: { backgroundColor: colors.healthyBg, overflow: 'hidden' },
  headerLeaf: { position: 'absolute', top: -34, end: -40 },
  quickChipHealthy: { borderColor: '#CFE6D6' },
  flexOne: { flex: 1 },
  stickyBar: { backgroundColor: colors.peach, paddingHorizontal: 16, paddingBottom: 12, gap: 10 },
  quickScroll: { flexGrow: 0 },
  quickRow: { gap: 8 },
  quickChip: {
    height: 36,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    borderRadius: 18,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
  },
  quickChipActive: { backgroundColor: colors.orange, borderColor: colors.orange },
  quickChipGreen: { backgroundColor: colors.green, borderColor: colors.green },
  quickText: { fontSize: 13, color: colors.text },
  quickTextActive: { color: colors.white },
  allList: { paddingHorizontal: 16, gap: 14 },
  allSpinner: { marginVertical: 20 },
  allEnd: { textAlign: 'center', color: colors.muted, fontSize: 13, marginVertical: 20 },
  backTop: {
    position: 'absolute',
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.navy,
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 9,
  },
  backTopText: { color: colors.white, fontSize: 13 },
  suggestCard: {
    width: 200,
    borderRadius: 18,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  suggestPhoto: { width: '100%', height: 112, backgroundColor: colors.surface },
  suggestRating: {
    position: 'absolute',
    top: 8,
    end: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: colors.green,
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  suggestRatingText: { color: colors.white, fontSize: 11.5 },
  suggestHealthy: {
    position: 'absolute',
    top: 84,
    start: 8,
    backgroundColor: colors.white,
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  suggestHealthyText: { color: colors.green, fontSize: 11 },
  suggestBody: { padding: 10, gap: 2 },
  suggestName: { fontSize: 14.5 },
  suggestMeta: { fontSize: 12, color: colors.muted },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginEnd: 16 },
  sectionTitleInline: { flexShrink: 1 },
  sectionLink: { fontSize: 13.5, color: colors.green },
  healthyCard: {
    width: 160,
    borderRadius: 18,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  healthyPhoto: { width: '100%', height: 110, backgroundColor: colors.surface },
  healthyNoPhoto: { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.greenTint },
  healthyLeaf: { fontSize: 34, lineHeight: 42 },
  healthyName: { fontSize: 14 },
  healthyPrice: { fontSize: 13.5, color: colors.green, marginTop: 2 },
  featured: { width: 230, borderRadius: 18, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  featuredPhoto: { width: '100%', height: 130, backgroundColor: colors.surface },
  featuredNoPhoto: { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.peach },
  sponsored: { position: 'absolute', top: 8, start: 8, backgroundColor: 'rgba(31,22,64,0.78)', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  sponsoredText: { color: colors.white, fontSize: 10.5 },
  featuredBody: { padding: 10, gap: 2 },
  featuredName: { fontSize: 15 },
  featuredMeta: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  featuredMetaText: { fontSize: 12, color: colors.muted, flexShrink: 1 },
  backdrop: { flex: 1, backgroundColor: 'rgba(31,22,64,0.45)' },
  sheet: {
    maxHeight: '75%',
    backgroundColor: colors.white,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 20,
    paddingBottom: 32,
  },
  sheetTitle: { fontSize: 20, marginHorizontal: 16, marginBottom: 6 },
  groupTitle: { fontSize: 13, color: colors.mutedIcon, marginHorizontal: 16, marginTop: 14, marginBottom: 10 },
});
