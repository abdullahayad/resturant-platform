import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import { SentryModule, SentryGlobalFilter } from '@sentry/nestjs/setup';
import { SecurityAlertThrottlerGuard } from './common/security-alert-throttler.guard';
import { AppController } from './app.controller';
import { LegalController } from './legal/legal.controller';
import { SiteController } from './site/site.controller';
import { SupportSessionPageController } from './support-session/support-session-page.controller';
import { ReviewPageController } from './review-page/review-page.controller';
import { AppService } from './app.service';
import { PrismaModule } from './prisma/prisma.module';
import { RestaurantActivityLogModule } from './restaurant-activity-log/restaurant-activity-log.module';
import { MasterDataModule } from './master-data/master-data.module';
import { RestaurantsModule } from './restaurants/restaurants.module';
import { AuthModule } from './auth/auth.module';
import { UploadsModule } from './uploads/uploads.module';
import { StoriesModule } from './stories/stories.module';
import { DishesModule } from './dishes/dishes.module';
import { GalleryModule } from './gallery/gallery.module';
import { ReviewsModule } from './reviews/reviews.module';
import { AdminUsersModule } from './admin-users/admin-users.module';
import { StatsModule } from './stats/stats.module';
import { StaffModule } from './staff/staff.module';
import { EventsModule } from './events/events.module';
import { ChefsModule } from './chefs/chefs.module';
import { NotificationsModule } from './notifications/notifications.module';
import { PromotionsModule } from './promotions/promotions.module';
import { FeaturedModule } from './featured/featured.module';
import { VerificationDocumentsModule } from './verification-documents/verification-documents.module';
import { LoyaltyModule } from './loyalty/loyalty.module';
import { FeatureFlagsModule } from './feature-flags/feature-flags.module';
import { AnalyticsModule } from './analytics/analytics.module';
import { ActivityModule } from './activity/activity.module';
import { PreviewModule } from './preview/preview.module';
import { PaymentAccountsModule } from './payment-accounts/payment-accounts.module';
import { ChainsModule } from './chains/chains.module';
import { MoodsModule } from './moods/moods.module';
import { DiscoverModule } from './discover/discover.module';
import { CustomersModule } from './customers/customers.module';
import { HealthyModule } from './healthy/healthy.module';
import { HomeBannersModule } from './home-banners/home-banners.module';
import { RamadanModule } from './ramadan/ramadan.module';
import { InfoCheckModule } from './info-check/info-check.module';
import { TableGameModule } from './table-game/table-game.module';
import { AppVersionModule } from './app-version/app-version.module';
import { AdminActivityModule } from './admin-activity/admin-activity.module';

@Module({
  imports: [
    SentryModule.forRoot(),
    ConfigModule.forRoot({ isGlobal: true }),
    // App-wide default; individual routes (e.g. the public reservation
    // endpoint) can tighten this further with @Throttle().
    ThrottlerModule.forRoot({ throttlers: [{ ttl: 60_000, limit: 100 }] }),
    PrismaModule,
    RestaurantActivityLogModule,
    AuthModule,
    MasterDataModule,
    RestaurantsModule,
    UploadsModule,
    StoriesModule,
    DishesModule,
    GalleryModule,
    ReviewsModule,
    AdminUsersModule,
    StatsModule,
    StaffModule,
    EventsModule,
    ChefsModule,
    NotificationsModule,
    PromotionsModule,
    FeaturedModule,
    VerificationDocumentsModule,
    LoyaltyModule,
    FeatureFlagsModule,
    AnalyticsModule,
    ActivityModule,
    PreviewModule,
    PaymentAccountsModule,
    ChainsModule,
    MoodsModule,
    DiscoverModule,
    CustomersModule,
    HealthyModule,
    HomeBannersModule,
    RamadanModule,
    AppVersionModule,
    InfoCheckModule,
    TableGameModule,
    AdminActivityModule,
  ],
  controllers: [AppController, LegalController, SiteController, SupportSessionPageController, ReviewPageController],
  providers: [
    // Must come before any other exception filter (none currently exist).
    { provide: APP_FILTER, useClass: SentryGlobalFilter },
    AppService,
    { provide: APP_GUARD, useClass: SecurityAlertThrottlerGuard },
  ],
})
export class AppModule {}
