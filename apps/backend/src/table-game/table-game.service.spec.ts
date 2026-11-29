import { Test } from '@nestjs/testing';
import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { FeatureFlagsService } from '../feature-flags/feature-flags.service';
import { CustomersService } from '../customers/customers.service';
import { TableGameService } from './table-game.service';

describe('TableGameService', () => {
  let service: TableGameService;
  const prisma = {
    db: {
      tableGameSettings: { findUnique: jest.fn(), upsert: jest.fn((a) => a.create) },
      tableGameQuestion: {
        findFirst: jest.fn(),
        findMany: jest.fn().mockResolvedValue([]),
        create: jest.fn((a) => a.data),
        update: jest.fn((a) => a.data),
      },
      tableGameGroup: { findFirst: jest.fn(), create: jest.fn((a) => a.data), findUniqueOrThrow: jest.fn(), findMany: jest.fn() },
      tableGamePlayer: { count: jest.fn(), create: jest.fn() },
      dish: { findFirst: jest.fn() },
    },
  };
  const flags = { resolveEnabledKeys: jest.fn() };
  const customers = { scanVisit: jest.fn() };
  const partner = { sub: 'r1', staffId: 's1' } as never;
  const settings = {
    isActive: true,
    prizeType: 'FREE_ITEM' as const,
    prizeItemEn: 'Free dessert',
    prizeItemAr: 'حلى مجاني',
    prizePercent: null,
    prizesPerDay: 3,
    championPerkEn: '',
    championPerkAr: '',
    floors: 2,
    tables: 18,
    yearOpened: 2015,
    chairColour: 'brown',
    staffColour: null,
    signatureDishId: null,
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    flags.resolveEnabledKeys.mockResolvedValue(['tableGame', 'visitScan']);
    prisma.db.tableGameSettings.findUnique.mockResolvedValue({ isActive: true });
    const module = await Test.createTestingModule({
      providers: [
        TableGameService,
        { provide: PrismaService, useValue: prisma },
        { provide: FeatureFlagsService, useValue: flags },
        { provide: CustomersService, useValue: customers },
      ],
    }).compile();
    service = module.get(TableGameService);
  });

  it('needs the prize before the game can be turned on', async () => {
    await expect(service.updateSettings('r1', { ...settings, prizeItemAr: '' })).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.updateSettings('r1', { ...settings, prizeType: 'PERCENT_OFF', prizePercent: null }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.updateSettings('r1', { ...settings, prizeType: 'PERCENT_OFF', prizePercent: 10 })).resolves.toMatchObject({
      prizeType: 'PERCENT_OFF',
      prizePercent: 10,
    });
    await expect(service.updateSettings('r1', { ...settings, chairColour: 'rainbow' })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('keeps only known template keys', async () => {
    const saved = await service.setTemplates('r1', ['menuDishPrice', 'nope', 'menuDishPrice']);
    expect(saved.selectedTemplates).toEqual(['menuDishPrice']);
  });

  it('checks own questions and sends edited ones back to admin', async () => {
    await expect(service.createQuestion('r1', { text: 'What colour is our door?', choices: ['Red'], correctIndex: 0 })).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(
      service.createQuestion('r1', { text: 'What colour is our door?', choices: ['Red', 'red'], correctIndex: 0 }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.createQuestion('r1', { text: 'What colour is our door?', choices: ['Red', 'Blue'], correctIndex: 2 }),
    ).rejects.toBeInstanceOf(BadRequestException);

    const q = { id: 'q1', restaurantId: 'r1', text: 'What colour is our door?', choices: ['Red', 'Blue'], correctIndex: 0, status: 'APPROVED' };
    prisma.db.tableGameQuestion.findFirst.mockResolvedValue(q);
    await expect(service.updateQuestion('r1', 'q1', { isActive: false })).resolves.toEqual({ isActive: false });
    await expect(service.updateQuestion('r1', 'q1', { correctIndex: 1 })).resolves.toMatchObject({ status: 'PENDING', correctIndex: 1 });
  });

  it('refuses Group Scan when the game is off', async () => {
    flags.resolveEnabledKeys.mockResolvedValueOnce(['visitScan']);
    await expect(service.createGroup(partner, { tableLabel: '4', name: 'Lions' })).rejects.toBeInstanceOf(ForbiddenException);
    prisma.db.tableGameSettings.findUnique.mockResolvedValueOnce({ isActive: false });
    await expect(service.createGroup(partner, { tableLabel: '4', name: 'Lions' })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('refuses links and phone numbers as group names', async () => {
    await expect(service.createGroup(partner, { tableLabel: '4', name: 'call 07801234567' })).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.createGroup(partner, { tableLabel: '4', name: '  The   Lions ' })).resolves.toMatchObject({ name: 'The Lions' });
  });

  it('lets a guest play at most twice a day at one restaurant', async () => {
    prisma.db.tableGameGroup.findFirst.mockResolvedValue({ id: 'g1', players: [] });
    customers.scanVisit.mockResolvedValue({ customerId: 'c1', customerName: 'Ali', level: 1 });
    prisma.db.tableGamePlayer.count.mockResolvedValueOnce(2);
    await expect(service.scanIntoGroup(partner, 'g1', 'code')).rejects.toThrow('already played 2 games');
    expect(prisma.db.tableGamePlayer.create).not.toHaveBeenCalled();

    prisma.db.tableGamePlayer.count.mockResolvedValueOnce(1);
    prisma.db.tableGameGroup.findUniqueOrThrow.mockResolvedValue({
      id: 'g1',
      tableLabel: '4',
      name: 'Lions',
      createdAt: new Date(),
      players: [{ customerId: 'c1', customer: { name: 'Ali Hassan' } }],
    });
    await expect(service.scanIntoGroup(partner, 'g1', 'code')).resolves.toMatchObject({
      players: [{ customerId: 'c1', name: 'Ali' }],
      alreadyInGroup: false,
    });
  });

  it('counts games, guests and repeat players for the dashboard', async () => {
    const now = new Date('2026-11-29T12:00:00Z');
    prisma.db.tableGameGroup.findMany.mockResolvedValueOnce([
      { gameDate: '2026-11-29', tableLabel: '4', players: [{ customerId: 'a' }, { customerId: 'b' }, { customerId: 'c' }] },
      { gameDate: '2026-11-25', tableLabel: '4', players: [{ customerId: 'a' }] },
      { gameDate: '2026-11-01', tableLabel: '7', players: [{ customerId: 'd' }, { customerId: 'e' }] },
    ]);
    await expect(service.stats('r1', now)).resolves.toEqual({
      gamesToday: 1,
      gamesLast7Days: 2,
      gamesTotal: 3,
      players: 6,
      guests: 5,
      playedAgain: 1,
      averageGroupSize: 2,
      topTable: { label: '4', games: 2 },
    });
  });
});
