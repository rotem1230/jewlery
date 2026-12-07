import Ajv from 'ajv';
import { PrismaService } from '../database/prisma.service';
import { WizardEngineService } from './wizard-engine.service';

const SCHEMA = {
  type: 'object',
  required: ['size'],
  properties: { size: { type: 'object' } },
};

/** Prisma returns a fresh object graph on every query; the fake does the same. */
function prismaReturning(updatedAt: () => Date) {
  return {
    itemType: {
      findUnique: async () => ({
        id: 'item-1',
        code: 'RING',
        config: {
          id: 'config-1',
          itemTypeId: 'item-1',
          parametersSchema: JSON.parse(JSON.stringify(SCHEMA)),
          compatibilityRules: [],
          updatedAt: updatedAt(),
        },
      }),
    },
    setting: {
      findUnique: async ({ where }: { where: { code: string } }) =>
        where.code === 'BRIGHT_CUT' ? { code: 'BRIGHT_CUT', minBandWidthMm: 2.5 } : null,
    },
    metal: {
      findUnique: async ({ where }: { where: { code: string } }) =>
        ({
          YELLOW_GOLD: {
            code: 'YELLOW_GOLD',
            isActive: true,
            purities: [
              { code: '14K', isActive: true },
              { code: '12K', isActive: false },
            ],
          },
          PLATINUM: { code: 'PLATINUM', isActive: false, purities: [{ code: '950', isActive: true }] },
        })[where.code] ?? null,
    },
  } as unknown as PrismaService;
}

describe('WizardEngineService.validateParameters', () => {
  afterEach(() => jest.restoreAllMocks());

  it('compiles an unchanged item-type schema once, not on every validation', async () => {
    const compile = jest.spyOn(Ajv.prototype, 'compile');
    const stamp = new Date('2026-01-01T00:00:00Z');
    const wizard = new WizardEngineService(prismaReturning(() => stamp));

    for (let i = 0; i < 5; i += 1) {
      await wizard.validateParameters('item-1', { size: {} });
    }
    expect(compile).toHaveBeenCalledTimes(1);
  });

  it('recompiles when the schema version changes', async () => {
    const compile = jest.spyOn(Ajv.prototype, 'compile');
    let stamp = new Date('2026-01-01T00:00:00Z');
    const wizard = new WizardEngineService(prismaReturning(() => stamp));

    await wizard.validateParameters('item-1', { size: {} });
    stamp = new Date('2026-02-01T00:00:00Z');
    await wizard.validateParameters('item-1', { size: {} });
    expect(compile).toHaveBeenCalledTimes(2);
  });

  it('still rejects invalid parameters from a cached validator', async () => {
    const stamp = new Date('2026-01-01T00:00:00Z');
    const wizard = new WizardEngineService(prismaReturning(() => stamp));
    await wizard.validateParameters('item-1', { size: {} });
    const result = await wizard.validateParameters('item-1', {});
    expect(result.valid).toBe(false);
  });

  it('keeps to the client catalogue: a cut the stone does not come in is refused', async () => {
    const wizard = new WizardEngineService(prismaReturning(() => new Date('2026-01-01T00:00:00Z')));
    const result = await wizard.validateParameters('item-1', { size: {}, stones: [{ stoneCode: 'OPAL', cutCode: 'ROUND' }] });
    expect(result).toEqual({ valid: false, errors: ['/stones/0/cutCode OPAL comes only as CABOCHON, CABOCHON_OVAL'] });
  });

  it('a head chosen as headCode needs its minimum band width, as the older settingCode did', async () => {
    const wizard = new WizardEngineService(prismaReturning(() => new Date('2026-01-01T00:00:00Z')));
    const narrow = await wizard.validateParameters('item-1', { size: { bandWidthMm: 2 }, setting: { headCode: 'BRIGHT_CUT' } });
    expect(narrow.errors).toEqual(['Band width 2mm is below the minimum 2.5mm required by setting "BRIGHT_CUT"']);
    expect((await wizard.validateParameters('item-1', { size: { bandWidthMm: 2.5 }, setting: { headCode: 'BRIGHT_CUT' } })).valid).toBe(true);
    // No head: nothing to hold.
    expect((await wizard.validateParameters('item-1', { size: { bandWidthMm: 1 }, setting: { headCode: 'NONE', settingCode: 'BRIGHT_CUT' } })).valid).toBe(true);
  });

  it("a stone's own head needs its minimum band width, with the centre head's message (note 15)", async () => {
    const wizard = new WizardEngineService(prismaReturning(() => new Date('2026-01-01T00:00:00Z')));
    const ring = (bandWidthMm: number, headCode = 'BRIGHT_CUT', setting: Record<string, unknown> = {}) => ({
      size: { bandWidthMm },
      setting,
      stones: [{ stoneCode: 'DIAMOND' }, { stoneCode: 'DIAMOND', headCode, placement: { angleDeg: 140 } }],
    });
    const message = 'Band width 2mm is below the minimum 2.5mm required by setting "BRIGHT_CUT"';
    expect((await wizard.validateParameters('item-1', ring(2))).errors).toEqual([message]);
    expect((await wizard.validateParameters('item-1', ring(2.5))).valid).toBe(true);
    // The centre's and a stone's head the same: said once.
    expect((await wizard.validateParameters('item-1', ring(2, 'BRIGHT_CUT', { headCode: 'BRIGHT_CUT' }))).errors).toEqual([message]);
    // A head with no minimum: nothing to hold.
    expect((await wizard.validateParameters('item-1', ring(1, 'BASKET'))).valid).toBe(true);
    // Saved so (the minimum raised since): the same head on the same band passes; a new one, or a
    // narrower band, is checked.
    expect((await wizard.validateParameters('item-1', ring(2), ring(2))).valid).toBe(true);
    expect((await wizard.validateParameters('item-1', ring(1.8), ring(2))).errors).toEqual([message.replace('2mm', '1.8mm')]);
    const twice = { ...ring(2), stones: [...ring(2).stones, { stoneCode: 'DIAMOND', headCode: 'BRIGHT_CUT' }] };
    expect((await wizard.validateParameters('item-1', twice, ring(2))).errors).toEqual([message]);
  });

  it('a metal or purity chosen now must be one on offer; a design saved in it before keeps it', async () => {
    const wizard = new WizardEngineService(prismaReturning(() => new Date('2026-01-01T00:00:00Z')));
    const check = (metal: Record<string, string>, previous?: unknown) =>
      wizard.validateParameters('item-1', { size: {}, metal }, previous);

    expect((await check({ metalCode: 'YELLOW_GOLD', purityCode: '14K' })).valid).toBe(true);
    expect((await check({ metalCode: 'YELLOW_GOLD', purityCode: '12K' })).errors).toEqual(['/metal/purityCode 12K is not offered for YELLOW_GOLD']);
    expect((await check({ metalCode: 'YELLOW_GOLD', purityCode: '10K' })).errors).toEqual(['/metal/purityCode 10K is not offered for YELLOW_GOLD']);
    expect((await check({ metalCode: 'PLATINUM', purityCode: '950' })).errors).toEqual(['/metal/metalCode PLATINUM is not offered']);
    expect((await check({ metalCode: 'TITANIUM' })).errors).toEqual(['/metal/metalCode TITANIUM is not offered']);

    // Saved before the change: the same metal and purity stay valid.
    const older = { size: {}, metal: { metalCode: 'YELLOW_GOLD', purityCode: '12K' } };
    expect((await check({ metalCode: 'YELLOW_GOLD', purityCode: '12K' }, older)).valid).toBe(true);
    expect((await check({ metalCode: 'PLATINUM', purityCode: '950' }, { metal: { metalCode: 'PLATINUM', purityCode: '950' } })).valid).toBe(true);
  });
});
