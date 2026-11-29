import { CustomerNotificationsService } from '../push/customer-notifications.service';
import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { EventsService, NO_SHOW_LIMIT } from './events.service';
import { normalizePhone } from '../common/phone';
import { PrismaService } from '../prisma/prisma.service';
import { PushService } from '../push/push.service';
import { LoyaltyService } from '../loyalty/loyalty.service';
import { RestaurantActivityLogService } from '../restaurant-activity-log/restaurant-activity-log.service';
import { Prisma } from '../../generated/prisma/client';

describe('EventsService', () => {
  let service: EventsService;

  let prisma: any;

  const restaurantId = 'r1';
  const eventId = 'e1';

  const bookableRecurringEvent = {
    id: eventId,
    restaurantId,
    isActive: true,
    isRecurring: true,
    eventDate: null,
    recurringDaysOfWeek: [5], // Friday
    capacity: 10,
    titleEn: 'Live Music Night',
    restaurant: { status: 'APPROVED', publishStatus: 'APPROVED', notifyNewBooking: false },
  };

  const bookableMultiDayRecurringEvent = {
    ...bookableRecurringEvent,
    recurringDaysOfWeek: [0, 2], // Sunday and Tuesday
    titleEn: "Chef's Table",
  };

  const bookableOneOffEvent = {
    id: eventId,
    restaurantId,
    isActive: true,
    isRecurring: false,
    eventDate: new Date('2026-09-10T00:00:00Z'),
    recurringDaysOfWeek: [],
    capacity: 5,
    titleEn: 'Grand Opening',
    restaurant: { status: 'APPROVED', publishStatus: 'APPROVED', notifyNewBooking: false },
  };

  beforeEach(async () => {
    prisma = {
      db: {
        restaurantEvent: {
          findUnique: jest.fn(),
          findMany: jest.fn(),
          create: jest.fn(),
          update: jest.fn(),
          delete: jest.fn(),
        },
        chefTableBooking: {
          findUnique: jest.fn(),
          // No earlier booking by the same number unless a test says so.
          findFirst: jest.fn().mockResolvedValue(null),
          findMany: jest.fn(),
          create: jest.fn(),
          update: jest.fn(),
          groupBy: jest.fn().mockResolvedValue([]),
          updateMany: jest.fn(),
          count: jest.fn().mockResolvedValue(0),
        },
        restaurant: { findUnique: jest.fn().mockResolvedValue({ nameEn: "R", nameAr: "ر" }) },
        $transaction: jest.fn(),
      },
    };
    // $transaction just runs the callback with a tx that reuses the same mocks.
    prisma.db.$transaction.mockImplementation((cb: (tx: unknown) => unknown) => cb(prisma.db));

    const module = await Test.createTestingModule({
      providers: [
        EventsService,
        { provide: PrismaService, useValue: prisma },
        { provide: PushService, useValue: { sendToRestaurants: jest.fn().mockResolvedValue(undefined) } },
        {
          provide: LoyaltyService,
          useValue: {
            currentTiersForPhones: jest.fn().mockResolvedValue(new Map()),
            maybeAutoIssue: jest.fn().mockResolvedValue(undefined),
          },
        },
        { provide: RestaurantActivityLogService, useValue: { log: jest.fn() } },
        {
          provide: CustomerNotificationsService,
          useValue: {
            followedRestaurantNews: jest.fn().mockResolvedValue(undefined),
            bookingStatusChanged: jest.fn().mockResolvedValue(undefined),
            eventChangedForBookings: jest.fn().mockResolvedValue(undefined),
          },
        },
      ],
    }).compile();

    service = module.get(EventsService);
  });

  describe('availability / assertValidOccurrence', () => {
    it("accepts a date matching a recurring event's day of week", async () => {
      prisma.db.restaurantEvent.findUnique.mockResolvedValueOnce(bookableRecurringEvent);
      prisma.db.chefTableBooking.findMany.mockResolvedValueOnce([{ partySize: 3 }]);

      // 2026-09-11 is a Friday.
      const result = await service.availability(restaurantId, eventId, '2026-09-11');

      expect(result).toEqual({ capacity: 10, reserved: 3, remaining: 7 });
    });

    it('rejects a date that does not fall on the recurring day', async () => {
      prisma.db.restaurantEvent.findUnique.mockResolvedValueOnce(bookableRecurringEvent);

      // 2026-09-12 is a Saturday, not the event's Friday.
      await expect(service.availability(restaurantId, eventId, '2026-09-12')).rejects.toThrow(BadRequestException);
    });

    it("accepts a date matching any of a multi-day recurring event's days", async () => {
      prisma.db.restaurantEvent.findUnique.mockResolvedValueOnce(bookableMultiDayRecurringEvent);
      prisma.db.chefTableBooking.findMany.mockResolvedValueOnce([]);
      // 2026-09-13 is a Sunday.
      await expect(service.availability(restaurantId, eventId, '2026-09-13')).resolves.toEqual({
        capacity: 10,
        reserved: 0,
        remaining: 10,
      });

      prisma.db.restaurantEvent.findUnique.mockResolvedValueOnce(bookableMultiDayRecurringEvent);
      prisma.db.chefTableBooking.findMany.mockResolvedValueOnce([]);
      // 2026-09-15 is a Tuesday.
      await expect(service.availability(restaurantId, eventId, '2026-09-15')).resolves.toEqual({
        capacity: 10,
        reserved: 0,
        remaining: 10,
      });
    });

    it("rejects a date that falls on neither of a multi-day recurring event's days", async () => {
      prisma.db.restaurantEvent.findUnique.mockResolvedValueOnce(bookableMultiDayRecurringEvent);

      // 2026-09-14 is a Monday - not Sunday or Tuesday.
      await expect(service.availability(restaurantId, eventId, '2026-09-14')).rejects.toThrow(BadRequestException);
    });

    it("accepts a date matching a one-off event's exact date", async () => {
      prisma.db.restaurantEvent.findUnique.mockResolvedValueOnce(bookableOneOffEvent);
      prisma.db.chefTableBooking.findMany.mockResolvedValueOnce([]);

      const result = await service.availability(restaurantId, eventId, '2026-09-10');

      expect(result).toEqual({ capacity: 5, reserved: 0, remaining: 5 });
    });

    it("rejects a date that does not match a one-off event's date", async () => {
      prisma.db.restaurantEvent.findUnique.mockResolvedValueOnce(bookableOneOffEvent);

      await expect(service.availability(restaurantId, eventId, '2026-09-11')).rejects.toThrow(BadRequestException);
    });

    it('rejects a malformed date string', async () => {
      prisma.db.restaurantEvent.findUnique.mockResolvedValueOnce(bookableOneOffEvent);

      await expect(service.availability(restaurantId, eventId, 'not-a-date')).rejects.toThrow(BadRequestException);
    });

    it('throws NotFoundException for an event belonging to another restaurant', async () => {
      prisma.db.restaurantEvent.findUnique.mockResolvedValueOnce({ ...bookableOneOffEvent, restaurantId: 'other' });

      await expect(service.availability(restaurantId, eventId, '2026-09-10')).rejects.toThrow(NotFoundException);
    });

    it('throws NotFoundException for an event on a non-approved restaurant', async () => {
      prisma.db.restaurantEvent.findUnique.mockResolvedValueOnce({
        ...bookableOneOffEvent,
        restaurant: { status: 'SUSPENDED', publishStatus: 'APPROVED', notifyNewBooking: false },
      });

      await expect(service.availability(restaurantId, eventId, '2026-09-10')).rejects.toThrow(NotFoundException);
    });

    it('throws NotFoundException for an unpublished restaurant or a hidden event', async () => {
      prisma.db.restaurantEvent.findUnique.mockResolvedValueOnce({
        ...bookableOneOffEvent,
        restaurant: { status: 'APPROVED', publishStatus: 'PENDING', notifyNewBooking: false },
      });
      await expect(service.availability(restaurantId, eventId, '2026-09-10')).rejects.toThrow(NotFoundException);

      prisma.db.restaurantEvent.findUnique.mockResolvedValueOnce({
        ...bookableOneOffEvent,
        moderationStatus: 'HIDDEN',
      });
      await expect(service.availability(restaurantId, eventId, '2026-09-10')).rejects.toThrow(NotFoundException);
    });
  });

  describe('createReservation', () => {
    it("rejects a booking that would exceed the event's remaining capacity", async () => {
      prisma.db.restaurantEvent.findUnique.mockResolvedValueOnce(bookableOneOffEvent);
      prisma.db.chefTableBooking.findMany.mockResolvedValueOnce([{ partySize: 4 }]); // 4 of 5 already taken

      await expect(
        service.createReservation(restaurantId, eventId, {
          idempotencyKey: 'key-1',
          guestName: 'Ali',
          guestPhone: '0770',
          partySize: 2, // would push to 6, over the 5 capacity
          reservationDate: '2026-09-10',
        }),
      ).rejects.toThrow(BadRequestException);
      expect(prisma.db.chefTableBooking.create).not.toHaveBeenCalled();
    });

    it('refuses a second booking by the same number for the same event and day', async () => {
      prisma.db.restaurantEvent.findUnique.mockResolvedValueOnce(bookableOneOffEvent);
      prisma.db.chefTableBooking.findFirst.mockResolvedValueOnce({ id: 'earlier' });
      await expect(
        service.createReservation(restaurantId, eventId, {
          idempotencyKey: 'key-dup',
          guestName: 'Ali',
          guestPhone: '0770',
          partySize: 2,
          reservationDate: '2026-09-10',
        }),
      ).rejects.toThrow(ConflictException);
      expect(prisma.db.chefTableBooking.create).not.toHaveBeenCalled();
    });

    it('allows a booking that fits within remaining capacity', async () => {
      prisma.db.restaurantEvent.findUnique.mockResolvedValueOnce(bookableOneOffEvent);
      prisma.db.chefTableBooking.findMany.mockResolvedValueOnce([{ partySize: 2 }]); // 2 of 5 taken
      prisma.db.chefTableBooking.create.mockResolvedValueOnce({ id: 'booking1' });

      const result = await service.createReservation(restaurantId, eventId, {
        idempotencyKey: 'key-2',
        guestName: 'Ali',
        guestPhone: '0770',
        partySize: 3,
        reservationDate: '2026-09-10',
      });

      expect(result).toEqual({ id: 'booking1' });
      expect(prisma.db.chefTableBooking.create).toHaveBeenCalledTimes(1);
    });

    it('returns the existing booking instead of creating a duplicate when the same idempotency key resubmits', async () => {
      prisma.db.chefTableBooking.findUnique.mockResolvedValueOnce({
        id: 'booking1',
        restaurantId,
        eventId,
        idempotencyKey: 'key-3',
      });

      const result = await service.createReservation(restaurantId, eventId, {
        idempotencyKey: 'key-3',
        guestName: 'Ali',
        guestPhone: '0770',
        partySize: 3,
        reservationDate: '2026-09-10',
      });

      expect(result).toEqual({ id: 'booking1', restaurantId, eventId, idempotencyKey: 'key-3' });
      // Never even looked at the event or capacity - the resubmission
      // short-circuits before any of that.
      expect(prisma.db.restaurantEvent.findUnique).not.toHaveBeenCalled();
      expect(prisma.db.chefTableBooking.create).not.toHaveBeenCalled();
    });

    it('rejects a key that was already used for a different restaurant/event instead of returning that unrelated booking', async () => {
      prisma.db.chefTableBooking.findUnique.mockResolvedValueOnce({
        id: 'other-booking',
        restaurantId: 'some-other-restaurant',
        eventId: 'some-other-event',
        idempotencyKey: 'key-5',
      });

      await expect(
        service.createReservation(restaurantId, eventId, {
          idempotencyKey: 'key-5',
          guestName: 'Ali',
          guestPhone: '0770',
          partySize: 1,
          reservationDate: '2026-09-10',
        }),
      ).rejects.toThrow(BadRequestException);
      expect(prisma.db.chefTableBooking.create).not.toHaveBeenCalled();
    });

    it('hands back the winning row when two simultaneous requests race on the same key', async () => {
      prisma.db.restaurantEvent.findUnique.mockResolvedValueOnce(bookableOneOffEvent);
      prisma.db.chefTableBooking.findMany.mockResolvedValueOnce([]);
      prisma.db.chefTableBooking.create.mockRejectedValueOnce(
        new Prisma.PrismaClientKnownRequestError('Unique constraint failed on the fields: (`idempotencyKey`)', {
          code: 'P2002',
          clientVersion: '7.9.1',
        }),
      );
      prisma.db.chefTableBooking.findUnique
        .mockResolvedValueOnce(null) // pre-check: no existing booking yet
        .mockResolvedValueOnce({ id: 'winner' }); // after losing the race, fetch what the other request created

      const result = await service.createReservation(restaurantId, eventId, {
        idempotencyKey: 'key-4',
        guestName: 'Ali',
        guestPhone: '0770',
        partySize: 1,
        reservationDate: '2026-09-10',
      });

      expect(result).toEqual({ id: 'winner' });
    });
  });

  describe('no-shows', () => {
    const user = { sub: 'u1', restaurantId, role: 'OWNER' } as never;

    it('pauses booking for a number with too many recent no-shows', async () => {
      prisma.db.restaurantEvent.findUnique.mockResolvedValueOnce(bookableOneOffEvent);
      prisma.db.chefTableBooking.groupBy.mockResolvedValueOnce([
        { guestPhoneNormalized: normalizePhone('0770'), _count: { _all: NO_SHOW_LIMIT } },
      ]);

      await expect(
        service.createReservation(restaurantId, eventId, {
          idempotencyKey: 'key-ns',
          guestName: 'Ali',
          guestPhone: '0770',
          partySize: 2,
          reservationDate: '2026-09-10',
        }),
      ).rejects.toThrow(ForbiddenException);
      expect(prisma.db.chefTableBooking.create).not.toHaveBeenCalled();
    });

    it('only marks a confirmed booking whose day has come', async () => {
      const future = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000);
      const booking = {
        id: 'b1',
        restaurantId,
        status: 'CONFIRMED',
        reservationDate: future,
        guestPhoneNormalized: 'x',
        guestName: 'Ali',
        event: { titleEn: 'E', titleAr: 'E' },
        restaurant: { nameEn: 'R', nameAr: 'R' },
      };
      prisma.db.chefTableBooking.findUnique.mockResolvedValueOnce(booking);
      await expect(service.updateReservationStatus(restaurantId, 'b1', { status: 'NO_SHOW' }, user)).rejects.toThrow(
        BadRequestException,
      );

      prisma.db.chefTableBooking.findUnique.mockResolvedValueOnce({
        ...booking,
        status: 'PENDING',
        reservationDate: new Date(),
      });
      await expect(service.updateReservationStatus(restaurantId, 'b1', { status: 'NO_SHOW' }, user)).rejects.toThrow(
        BadRequestException,
      );

      prisma.db.chefTableBooking.findUnique.mockResolvedValueOnce({
        ...booking,
        reservationDate: new Date(Date.now() - 60_000),
      });
      prisma.db.chefTableBooking.update.mockResolvedValueOnce({ id: 'b1', status: 'NO_SHOW' });
      await expect(
        service.updateReservationStatus(restaurantId, 'b1', { status: 'NO_SHOW' }, user),
      ).resolves.toMatchObject({
        status: 'NO_SHOW',
      });
    });

    it('saves the cancel reason on the booking and sends it to the guest', async () => {
      prisma.db.chefTableBooking.findUnique.mockResolvedValueOnce({
        id: 'b1',
        restaurantId,
        status: 'CONFIRMED',
        reservationDate: new Date(),
        guestPhoneNormalized: '07701234567',
        guestName: 'Ali',
        event: { titleEn: 'E', titleAr: 'E' },
        restaurant: { nameEn: 'R', nameAr: 'R' },
      });
      prisma.db.chefTableBooking.update.mockResolvedValueOnce({ id: 'b1', status: 'CANCELLED' });
      await service.updateReservationStatus(restaurantId, 'b1', { status: 'CANCELLED', note: ' Fully booked, sorry ' }, user);
      expect(prisma.db.chefTableBooking.update).toHaveBeenCalledWith(
        expect.objectContaining({ data: { status: 'CANCELLED', restaurantNote: 'Fully booked, sorry' } }),
      );
      const notifications = (service as unknown as { customerNotifications: { bookingStatusChanged: jest.Mock } }).customerNotifications;
      expect(notifications.bookingStatusChanged).toHaveBeenCalledWith(expect.objectContaining({ note: 'Fully booked, sorry' }));
    });

    it("shows staff each guest's recent no-shows", async () => {
      prisma.db.chefTableBooking.findMany.mockResolvedValueOnce([{ id: 'b1', guestPhone: '0770' }]);
      prisma.db.chefTableBooking.groupBy.mockResolvedValueOnce([
        { guestPhoneNormalized: normalizePhone('0770'), _count: { _all: 2 } },
      ]);
      const [r] = await service.listReservations(restaurantId);
      expect(r).toMatchObject({ guestNoShows: 2 });
    });
  });

  describe('list', () => {
    it("excludes hidden events from the restaurant's own list", async () => {
      prisma.db.restaurantEvent.findMany.mockResolvedValueOnce([]);

      await service.list(restaurantId);

      expect(prisma.db.restaurantEvent.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ moderationStatus: { not: 'HIDDEN' } }),
        }),
      );
    });

    it('adds a live bookedCount, scoped to the next occurrence, only for events with a capacity set', async () => {
      prisma.db.restaurantEvent.findMany.mockResolvedValueOnce([
        { id: 'e1', capacity: 12, isRecurring: false, eventDate: new Date('2026-10-03'), recurringDaysOfWeek: [] },
        { id: 'e2', capacity: null, isRecurring: false, eventDate: new Date('2026-10-03'), recurringDaysOfWeek: [] },
      ]);
      prisma.db.chefTableBooking.findMany.mockResolvedValueOnce([{ partySize: 5 }, { partySize: 3 }]);

      const result = await service.list(restaurantId);

      expect(result[0]).toEqual(expect.objectContaining({ id: 'e1', bookedCount: 8 }));
      expect(result[1]).toEqual(expect.objectContaining({ id: 'e2', bookedCount: null, capacityDate: null }));
      // Only the capacity-having event should have triggered a bookings lookup.
      expect(prisma.db.chefTableBooking.findMany).toHaveBeenCalledTimes(1);
    });
  });

  describe('admin moderation', () => {
    it('moderate() throws NotFoundException for a missing event', async () => {
      prisma.db.restaurantEvent.findUnique.mockResolvedValueOnce(null);

      await expect(service.moderate('missing', { status: 'HIDDEN' })).rejects.toThrow(NotFoundException);
      expect(prisma.db.restaurantEvent.update).not.toHaveBeenCalled();
    });

    it('moderate() updates the moderation status', async () => {
      prisma.db.restaurantEvent.findUnique.mockResolvedValueOnce({ id: eventId });
      prisma.db.restaurantEvent.update.mockResolvedValueOnce({ id: eventId, moderationStatus: 'HIDDEN' });

      await service.moderate(eventId, { status: 'HIDDEN' });

      expect(prisma.db.restaurantEvent.update).toHaveBeenCalledWith(
        expect.objectContaining({ data: { moderationStatus: 'HIDDEN' } }),
      );
    });
  });

  describe('changing or removing an event with booked guests', () => {
    const owned = {
      id: 'ev1',
      restaurantId,
      titleEn: 'Night',
      titleAr: 'ليلة',
      isActive: true,
      price: null,
      capacity: null,
      isRecurring: false,
      eventDate: new Date('2026-12-10T17:00:00Z'),
      recurringDaysOfWeek: [],
      recurringTime: null,
      deletedAt: null,
    };
    const user = { sub: restaurantId } as never;
    const booked = [{ id: 'b1', guestPhoneNormalized: '07701234567' }];

    it('needs a note for the guests when the date changes, then moves and tells them', async () => {
      prisma.db.restaurantEvent.findUnique.mockResolvedValue(owned);
      prisma.db.chefTableBooking.findMany.mockResolvedValue(booked);
      await expect(service.update(restaurantId, 'ev1', { eventDate: '2026-12-11T17:00:00Z' }, user)).rejects.toThrow(BadRequestException);

      const moved = new Date('2026-12-11T17:00:00Z');
      prisma.db.restaurantEvent.update.mockResolvedValueOnce({ ...owned, eventDate: moved });
      await service.update(restaurantId, 'ev1', { eventDate: '2026-12-11T17:00:00Z', changeNote: 'Moved a day for the match' }, user);
      expect(prisma.db.chefTableBooking.updateMany).toHaveBeenCalledWith({
        where: { id: { in: ['b1'] } },
        data: { restaurantNote: 'Moved a day for the match', reservationDate: moved },
      });
    });

    it('cancels the bookings when the event is switched off', async () => {
      prisma.db.restaurantEvent.findUnique.mockResolvedValue(owned);
      prisma.db.chefTableBooking.findMany.mockResolvedValue(booked);
      prisma.db.restaurantEvent.update.mockResolvedValueOnce({ ...owned, isActive: false });
      await service.update(restaurantId, 'ev1', { isActive: false, changeNote: 'Singer is ill' }, user);
      expect(prisma.db.chefTableBooking.updateMany).toHaveBeenCalledWith({
        where: { id: { in: ['b1'] } },
        data: { status: 'CANCELLED', restaurantNote: 'Singer is ill' },
      });
    });

    it('keeps an event that has bookings hidden instead of erasing it', async () => {
      prisma.db.restaurantEvent.findUnique.mockResolvedValue(owned);
      prisma.db.chefTableBooking.findMany.mockResolvedValue(booked);
      await expect(service.remove(restaurantId, 'ev1', user)).rejects.toThrow(BadRequestException);

      prisma.db.chefTableBooking.count.mockResolvedValueOnce(3);
      await service.remove(restaurantId, 'ev1', user, 'Closed for renovation');
      expect(prisma.db.restaurantEvent.delete).not.toHaveBeenCalled();
      expect(prisma.db.restaurantEvent.update).toHaveBeenCalledWith({
        where: { id: 'ev1' },
        data: { isActive: false, deletedAt: expect.any(Date) },
      });
    });

    it('erases an event nobody ever booked', async () => {
      prisma.db.restaurantEvent.findUnique.mockResolvedValue(owned);
      prisma.db.chefTableBooking.findMany.mockResolvedValue([]);
      await service.remove(restaurantId, 'ev1', user);
      expect(prisma.db.restaurantEvent.delete).toHaveBeenCalledWith({ where: { id: 'ev1' } });
    });
  });
});
