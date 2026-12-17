import { randomUUID } from 'crypto';
import { readFileSync } from 'fs';
import { join } from 'path';
import { scratchDatabase, ScratchDatabase } from '../utils/migration-db';

/**
 * Data migrations are tested against the data production may already hold: migrate a scratch
 * database to the state before the migration, insert that data, then apply the migration.
 */
describe('data migrations on existing data', () => {
  let db: ScratchDatabase;

  afterEach(async () => {
    await db?.drop();
  });

  async function insertUser(sub: string | null, createdAt: string): Promise<string> {
    const id = randomUUID();
    await db.sql.$executeRawUnsafe(
      `INSERT INTO "users" ("id", "email", "passwordHash", "authProvider", "authProviderSub", "createdAt", "updatedAt")
       VALUES ($1::uuid, $2, 'x', 'GOOGLE', $3, $4::timestamp, $4::timestamp)`,
      id,
      `${id}@example.test`,
      sub,
      createdAt,
    );
    return id;
  }

  it('the unique external-identity index is created even when duplicates already exist', async () => {
    db = await scratchDatabase('mig_identity');
    db.migrateTo('20260914120000_phase3_geo_and_jewelry_pay');
    const original = await insertUser('google-sub-1', '2026-01-01 10:00:00');
    const duplicate = await insertUser('google-sub-1', '2026-02-01 10:00:00');
    const unrelated = await insertUser('google-sub-2', '2026-03-01 10:00:00');

    db.migrateTo('20261012100000_auth_identity_unique');

    const rows = await db.sql.$queryRawUnsafe<Array<{ id: string; authProviderSub: string | null; email: string }>>(
      `SELECT "id", "authProviderSub", "email" FROM "users" ORDER BY "createdAt"`,
    );
    const byId = new Map(rows.map((row) => [row.id, row]));
    // The first account keeps the identity; the duplicate is kept (data intact) but unlinked.
    expect(byId.get(original)?.authProviderSub).toBe('google-sub-1');
    expect(byId.get(duplicate)?.authProviderSub).not.toBe('google-sub-1');
    expect(byId.get(duplicate)?.email).toBe(`${duplicate}@example.test`);
    expect(byId.get(unrelated)?.authProviderSub).toBe('google-sub-2');
  });

  it("duplicate reviews by one author keep only the newest, and ratings are recomputed", async () => {
    db = await scratchDatabase('mig_reviews');
    db.migrateTo('20261012100000_auth_identity_unique');
    const jeweler = await insertUser(null, '2026-01-01 10:00:00');
    const author = await insertUser(null, '2026-01-01 10:00:00');
    const other = await insertUser(null, '2026-01-01 10:00:00');
    const region = randomUUID();
    await db.sql.$executeRawUnsafe(
      `INSERT INTO "regions" ("id", "code", "labelHe") VALUES ($1::uuid, 'MIG', 'מרכז')`,
      region,
    );
    const profile = randomUUID();
    await db.sql.$executeRawUnsafe(
      `INSERT INTO "jeweler_profiles" ("id", "userId", "businessName", "regionId", "phone", "ratingAvg", "reviewCount", "updatedAt")
       VALUES ($1::uuid, $2::uuid, 'Atelier', $3::uuid, '+972500000000', 3.00, 3, now())`,
      profile,
      jeweler,
      region,
    );
    const review = (authorId: string, rating: number, createdAt: string) =>
      db.sql.$executeRawUnsafe(
        `INSERT INTO "reviews" ("id", "jewelerProfileId", "authorUserId", "reviewerName", "rating", "comment", "createdAt")
         VALUES ($1::uuid, $2::uuid, $3::uuid, 'R', $4, 'c', $5::timestamp)`,
        randomUUID(),
        profile,
        authorId,
        rating,
        createdAt,
      );
    await review(author, 1, '2026-02-01 10:00:00');
    await review(author, 5, '2026-03-01 10:00:00');
    await review(other, 3, '2026-02-15 10:00:00');

    db.migrateTo('20261012110000_media_reviews_outbox_hardening');

    const reviews = await db.sql.$queryRawUnsafe<Array<{ authorUserId: string; rating: number }>>(
      `SELECT "authorUserId", "rating" FROM "reviews" WHERE "jewelerProfileId" = $1::uuid ORDER BY "rating"`,
      profile,
    );
    expect(reviews).toEqual([
      { authorUserId: other, rating: 3 },
      { authorUserId: author, rating: 5 },
    ]);
    const [stats] = await db.sql.$queryRawUnsafe<Array<{ ratingAvg: string; reviewCount: number }>>(
      `SELECT "ratingAvg"::text AS "ratingAvg", "reviewCount" FROM "jeweler_profiles" WHERE "id" = $1::uuid`,
      profile,
    );
    expect(stats).toEqual({ ratingAvg: '4.00', reviewCount: 2 });
  });

  it("references to another user's upload are removed, the owner's own references are kept", async () => {
    db = await scratchDatabase('mig_media_owner');
    db.migrateTo('20261012110000_media_reviews_outbox_hardening');
    const victim = await insertUser(null, '2026-01-01 10:00:00');
    const other = await insertUser(null, '2026-01-01 10:00:00');
    const upload = async (owner: string) => {
      const id = randomUUID();
      await db.sql.$executeRawUnsafe(
        `INSERT INTO "uploads" ("id", "ownerUserId", "bucket", "objectKey", "mimeType", "sizeBytes", "status")
         VALUES ($1::uuid, $2::uuid, 'local-dev', $3, 'image/png', 10, 'READY')`,
        id,
        owner,
        `local/${id}.png`,
      );
      return id;
    };
    const victimUpload = await upload(victim);
    const ownUpload = await upload(other);

    const itemType = randomUUID();
    await db.sql.$executeRawUnsafe(`INSERT INTO "item_types" ("id", "code", "labelHe") VALUES ($1::uuid, 'MIGRING', 'טבעת')`, itemType);
    const design = async (thumbnail: string) => {
      const id = randomUUID();
      await db.sql.$executeRawUnsafe(
        `INSERT INTO "designs" ("id", "ownerUserId", "itemTypeId", "parameters", "thumbnailUploadId", "updatedAt")
         VALUES ($1::uuid, $2::uuid, $3::uuid, '{}'::jsonb, $4::uuid, now())`,
        id,
        other,
        itemType,
        thumbnail,
      );
      return id;
    };
    const stolenThumb = await design(victimUpload);
    const ownThumb = await design(ownUpload);
    await db.sql.$executeRawUnsafe(`UPDATE "users" SET "avatarUploadId" = $1::uuid WHERE "id" = $2::uuid`, victimUpload, other);
    const conversation = randomUUID();
    await db.sql.$executeRawUnsafe(
      `INSERT INTO "conversations" ("id", "designId", "updatedAt") VALUES ($1::uuid, $2::uuid, now())`,
      conversation,
      ownThumb,
    );
    const message = randomUUID();
    await db.sql.$executeRawUnsafe(
      `INSERT INTO "messages" ("id", "conversationId", "senderId", "type", "imageUploadId")
       VALUES ($1::uuid, $2::uuid, $3::uuid, 'IMAGE', $4::uuid)`,
      message,
      conversation,
      other,
      victimUpload,
    );

    db.migrateTo('20261012120000_cross_owner_media_cleanup');

    const thumbs = await db.sql.$queryRawUnsafe<Array<{ id: string; thumbnailUploadId: string | null }>>(
      `SELECT "id", "thumbnailUploadId" FROM "designs"`,
    );
    const byId = new Map(thumbs.map((row) => [row.id, row.thumbnailUploadId]));
    expect(byId.get(stolenThumb)).toBeNull();
    expect(byId.get(ownThumb)).toBe(ownUpload);
    const [user] = await db.sql.$queryRawUnsafe<Array<{ avatarUploadId: string | null }>>(
      `SELECT "avatarUploadId" FROM "users" WHERE "id" = $1::uuid`,
      other,
    );
    expect(user.avatarUploadId).toBeNull();
    const [msg] = await db.sql.$queryRawUnsafe<Array<{ imageUploadId: string | null }>>(
      `SELECT "imageUploadId" FROM "messages" WHERE "id" = $1::uuid`,
      message,
    );
    expect(msg.imageUploadId).toBeNull();
  });

  async function insertPlan(code: string, price: number): Promise<string> {
    const id = randomUUID();
    await db.sql.$executeRawUnsafe(
      `INSERT INTO "plan_catalog" ("id", "code", "role", "nameHe", "billingCycle", "price", "currency", "inclusions")
       VALUES ($1::uuid, $2, 'DESIGNER', 'תוכנית', 'MONTHLY', $3, 'ILS', '{}'::jsonb)`,
      id,
      code,
      price,
    );
    return id;
  }

  async function insertSubscription(userId: string, planId: string, status: string, createdAt: string): Promise<string> {
    const id = randomUUID();
    await db.sql.$executeRawUnsafe(
      `INSERT INTO "subscriptions" ("id", "userId", "planId", "role", "status", "billingCycle", "currentPeriodStart", "currentPeriodEnd", "createdAt", "updatedAt")
       VALUES ($1::uuid, $2::uuid, $3::uuid, 'DESIGNER', $4::"SubscriptionStatus", 'MONTHLY', now(), now() + interval '30 days', $5::timestamp, now())`,
      id,
      userId,
      planId,
      status,
      createdAt,
    );
    return id;
  }

  async function subscriptionStatuses(userId: string): Promise<Map<string, string>> {
    const rows = await db.sql.$queryRawUnsafe<Array<{ id: string; status: string }>>(
      `SELECT "id", "status"::text AS "status" FROM "subscriptions" WHERE "userId" = $1::uuid`,
      userId,
    );
    return new Map(rows.map((row) => [row.id, row.status]));
  }

  it('duplicate live subscriptions from before the guard keep one live (the paid one, else the newest); the database then refuses a second one', async () => {
    db = await scratchDatabase('mig_live_subscription');
    db.migrateTo('20261012120000_cross_owner_media_cleanup');
    const free = await insertPlan('MIG_FREE', 0);
    const paid = await insertPlan('MIG_PAID', 10);

    const payer = await insertUser(null, '2026-01-01 10:00:00');
    const paying = await insertSubscription(payer, paid, 'ACTIVE', '2026-02-01 10:00:00');
    const laterTrial = await insertSubscription(payer, paid, 'TRIALING', '2026-03-01 10:00:00');
    const newestFree = await insertSubscription(payer, free, 'ACTIVE', '2026-04-01 10:00:00');

    const freeOnly = await insertUser(null, '2026-01-01 10:00:00');
    const oldest = await insertSubscription(freeOnly, free, 'ACTIVE', '2026-02-01 10:00:00');
    const middle = await insertSubscription(freeOnly, free, 'ACTIVE', '2026-03-01 10:00:00');
    const newest = await insertSubscription(freeOnly, free, 'ACTIVE', '2026-04-01 10:00:00');

    db.migrateTo('20261012130000_billing_correctness');

    const payerStatus = await subscriptionStatuses(payer);
    expect(payerStatus.get(paying)).toBe('ACTIVE');
    expect(payerStatus.get(laterTrial)).toBe('CANCELLED');
    expect(payerStatus.get(newestFree)).toBe('CANCELLED');
    const freeStatus = await subscriptionStatuses(freeOnly);
    expect(freeStatus.get(newest)).toBe('ACTIVE');
    expect(freeStatus.get(middle)).toBe('CANCELLED');
    expect(freeStatus.get(oldest)).toBe('CANCELLED');
    await expect(insertSubscription(freeOnly, free, 'ACTIVE', '2026-05-01 10:00:00')).rejects.toThrow();
  });

  it('among paid duplicates, the one still in good standing (ACTIVE) is kept over a newer past-due one', async () => {
    db = await scratchDatabase('mig_live_standing');
    db.migrateTo('20261012120000_cross_owner_media_cleanup');
    const paid = await insertPlan('MIG_PAID', 10);
    const user = await insertUser(null, '2026-01-01 10:00:00');
    const active = await insertSubscription(user, paid, 'ACTIVE', '2026-02-01 10:00:00');
    const pastDue = await insertSubscription(user, paid, 'PAST_DUE', '2026-03-01 10:00:00');

    db.migrateTo('20261012130000_billing_correctness');

    const status = await subscriptionStatuses(user);
    expect(status.get(active)).toBe('ACTIVE');
    expect(status.get(pastDue)).toBe('CANCELLED');
    const [log] = await db.sql.$queryRawUnsafe<Array<{ payload: { keptSubscriptionId: string } }>>(
      `SELECT "payload" FROM "event_logs" WHERE "eventKey" = 'subscription.superseded_by_migration' AND "entityId" = $1`,
      pastDue,
    );
    expect(log.payload.keptSubscriptionId).toBe(active);
  });

  it('payment events recorded before outcomes existed are marked LEGACY, not claimed as applied', async () => {
    db = await scratchDatabase('mig_payment_outcome');
    db.migrateTo('20261012120000_cross_owner_media_cleanup');
    await db.sql.$executeRawUnsafe(
      `INSERT INTO "payment_events" ("id", "provider", "providerEventId", "type", "payload")
       VALUES ($1::uuid, 'stripe', 'evt_legacy', 'invoice.paid', '{}'::jsonb)`,
      randomUUID(),
    );

    db.migrateTo('20261012130000_billing_correctness');

    const [row] = await db.sql.$queryRawUnsafe<Array<{ outcome: string }>>(
      `SELECT "outcome" FROM "payment_events" WHERE "providerEventId" = 'evt_legacy'`,
    );
    expect(row.outcome).toBe('LEGACY');
  });

  it('existing subscriptions keep the price of their plan as the agreed price', async () => {
    db = await scratchDatabase('mig_agreed_price');
    db.migrateTo('20261012130000_billing_correctness');
    const paid = await insertPlan('MIG_PAID', 10);
    const user = await insertUser(null, '2026-01-01 10:00:00');
    const sub = await insertSubscription(user, paid, 'ACTIVE', '2026-02-01 10:00:00');

    db.migrateTo('20261013100000_billing_agreed_price');

    const [row] = await db.sql.$queryRawUnsafe<Array<{ price: string; currency: string }>>(
      `SELECT "price"::text AS "price", "currency" FROM "subscriptions" WHERE "id" = $1::uuid`,
      sub,
    );
    expect(row).toEqual({ price: '10.00', currency: 'ILS' });
  });

  it('the pricing table of 19.10: the plans it replaces are no longer offered, their subscriptions carry on, and plans can be quarterly', async () => {
    db = await scratchDatabase('mig_pricing_table');
    db.migrateTo('20261017130000_design_preview_key');
    const pro = await insertPlan('DESIGNER_PRO', 49.9);
    await insertPlan('JEWELER_BASIC', 0);
    await insertPlan('JEWELER_ACTIVE', 199);
    await insertPlan('DESIGNER_FREE', 0);
    const user = await insertUser(null, '2026-01-01 10:00:00');
    const sub = randomUUID();
    await db.sql.$executeRawUnsafe(
      `INSERT INTO "subscriptions" ("id", "userId", "planId", "role", "status", "billingCycle", "price", "currency", "currentPeriodStart", "currentPeriodEnd", "createdAt", "updatedAt")
       VALUES ($1::uuid, $2::uuid, $3::uuid, 'DESIGNER', 'TRIALING', 'MONTHLY', 49.9, 'ILS', now(), now() + interval '14 days', now(), now())`,
      sub,
      user,
      pro,
    );

    db.migrateTo('20261019120000_pricing_table_plans');

    const plans = await db.sql.$queryRawUnsafe<Array<{ code: string; isActive: boolean }>>(
      `SELECT "code", "isActive" FROM "plan_catalog" ORDER BY "code"`,
    );
    expect(plans).toEqual([
      { code: 'DESIGNER_FREE', isActive: true },
      { code: 'DESIGNER_PRO', isActive: false },
      { code: 'JEWELER_ACTIVE', isActive: false },
      { code: 'JEWELER_BASIC', isActive: false },
    ]);
    const [kept] = await db.sql.$queryRawUnsafe<Array<{ status: string; planId: string }>>(
      `SELECT "status"::text AS "status", "planId"::text AS "planId" FROM "subscriptions" WHERE "id" = $1::uuid`,
      sub,
    );
    expect(kept).toEqual({ status: 'TRIALING', planId: pro });
    await db.sql.$executeRawUnsafe(`UPDATE "plan_catalog" SET "billingCycle" = 'QUARTERLY' WHERE "code" = 'DESIGNER_FREE'`);
  });

  it('pending outbox events stay deliverable and voice-note types are allowed after the upgrade', async () => {
    db = await scratchDatabase('mig_outbox');
    db.migrateTo('20261012100000_auth_identity_unique');
    await db.sql.$executeRawUnsafe(
      `INSERT INTO "outbox_events" ("id", "type", "payload") VALUES ($1::uuid, 'notification.push', '{}'::jsonb)`,
      randomUUID(),
    );
    await db.sql.$executeRawUnsafe(
      `INSERT INTO "app_configs" ("id", "key", "value", "version", "updatedAt")
       VALUES ($1::uuid, 'upload_limits', '{"allowedMimeTypes":["image/png"]}'::jsonb, 4, now())`,
      randomUUID(),
    );

    db.migrateTo('20261012110000_media_reviews_outbox_hardening');

    const [event] = await db.sql.$queryRawUnsafe<Array<{ nextAttemptAt: Date | null; deadAt: Date | null }>>(
      `SELECT "nextAttemptAt", "deadAt" FROM "outbox_events"`,
    );
    expect(event).toEqual({ nextAttemptAt: null, deadAt: null });
    const [config] = await db.sql.$queryRawUnsafe<Array<{ value: { allowedMimeTypes: string[] }; version: number }>>(
      `SELECT "value", "version" FROM "app_configs" WHERE "key" = 'upload_limits'`,
    );
    expect(config.value.allowedMimeTypes).toEqual(expect.arrayContaining(['image/png', 'audio/m4a', 'audio/mpeg']));
    expect(config.version).toBe(5);
    const [stamp] = await db.sql.$queryRawUnsafe<Array<{ updatedAt: Date }>>(
      `SELECT "updatedAt" FROM "app_configs" WHERE "key" = 'upload_limits'`,
    );
    // Stored as UTC wall-clock like every Prisma DateTime (not shifted by the session time zone).
    expect(Math.abs(stamp.updatedAt.getTime() - Date.now())).toBeLessThan(5 * 60_000);
  });
  it("each jeweler's existing deliveries get the order status of what already happened to them", async () => {
    db = await scratchDatabase('mig_order_status');
    db.migrateTo('20261013110000_session_version');
    const designer = await insertUser(null, '2026-01-01 10:00:00');
    const region = randomUUID();
    await db.sql.$executeRawUnsafe(`INSERT INTO "regions" ("id", "code", "labelHe") VALUES ($1::uuid, 'MIG_REGION', 'אזור')`, region);
    const jeweler = async () => {
      const userId = await insertUser(null, '2026-01-01 10:00:00');
      const profileId = randomUUID();
      await db.sql.$executeRawUnsafe(
        `INSERT INTO "jeweler_profiles" ("id", "userId", "businessName", "regionId", "phone", "updatedAt")
         VALUES ($1::uuid, $2::uuid, 'Atelier', $3::uuid, '+972501234567', now())`,
        profileId,
        userId,
        region,
      );
      return { userId, profileId };
    };
    const itemType = randomUUID();
    await db.sql.$executeRawUnsafe(`INSERT INTO "item_types" ("id", "code", "labelHe") VALUES ($1::uuid, 'MIGORDER', 'טבעת')`, itemType);
    const design = randomUUID();
    await db.sql.$executeRawUnsafe(
      `INSERT INTO "designs" ("id", "ownerUserId", "itemTypeId", "parameters", "updatedAt")
       VALUES ($1::uuid, $2::uuid, $3::uuid, '{}'::jsonb, now())`,
      design,
      designer,
      itemType,
    );
    const conversation = randomUUID();
    await db.sql.$executeRawUnsafe(
      `INSERT INTO "conversations" ("id", "designId", "updatedAt") VALUES ($1::uuid, $2::uuid, now())`,
      conversation,
      design,
    );
    const request = async (status: string) => {
      const id = randomUUID();
      await db.sql.$executeRawUnsafe(
        `INSERT INTO "design_requests" ("id", "designId", "requesterId", "mode", "status", "updatedAt")
         VALUES ($1::uuid, $2::uuid, $3::uuid, 'TARGETED', $4::"DesignRequestStatus", now())`,
        id,
        design,
        designer,
        status,
      );
      return id;
    };
    const deliver = (requestId: string, profileId: string) =>
      db.sql.$executeRawUnsafe(
        `INSERT INTO "design_request_targets" ("requestId", "jewelerProfileId") VALUES ($1::uuid, $2::uuid)`,
        requestId,
        profileId,
      );
    const quote = (requestId: string, authorUserId: string, status: string) =>
      db.sql.$executeRawUnsafe(
        `INSERT INTO "quotes" ("id", "conversationId", "designId", "designRequestId", "authorUserId", "materialsCost", "laborCost",
                               "totalPrice", "currency", "etaBusinessDays", "status", "updatedAt")
         VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5::uuid, 100, 50, 150, 'ILS', 10, $6::"QuoteStatus", now())`,
        randomUUID(),
        conversation,
        design,
        requestId,
        authorUserId,
        status,
      );

    const winner = await jeweler();
    const loser = await jeweler();
    const pending = await jeweler();
    const untouched = await jeweler();
    const completed = await request('COMPLETED');
    await deliver(completed, winner.profileId);
    await deliver(completed, loser.profileId);
    await quote(completed, winner.userId, 'ACCEPTED');
    await quote(completed, loser.userId, 'DECLINED');
    const open = await request('QUOTE_SUBMITTED');
    await deliver(open, pending.profileId);
    await deliver(open, untouched.profileId);
    await quote(open, pending.userId, 'PENDING');
    const cancelled = await request('CANCELLED');
    await deliver(cancelled, untouched.profileId);

    db.migrateTo('20261013120000_jeweler_order_status');

    const rows = await db.sql.$queryRawUnsafe<Array<{ requestId: string; jewelerProfileId: string; status: string }>>(
      `SELECT "requestId", "jewelerProfileId", "status"::text AS "status" FROM "design_request_targets"`,
    );
    const status = (requestId: string, profileId: string) =>
      rows.find((row) => row.requestId === requestId && row.jewelerProfileId === profileId)?.status;
    expect(status(completed, winner.profileId)).toBe('COMPLETED');
    expect(status(completed, loser.profileId)).toBe('CLOSED');
    expect(status(open, pending.profileId)).toBe('QUOTE_SUBMITTED');
    expect(status(open, untouched.profileId)).toBe('NEW');
    expect(status(cancelled, untouched.profileId)).toBe('CLOSED');
  });

  it('the client catalogue: its stones, settings and elements, older codes kept but no longer offered, an admin choice kept', async () => {
    db = await scratchDatabase('mig_catalog');
    db.migrateTo('20261020120000_terms_and_consents');
    const types: Record<string, string> = {};
    for (const code of ['RING', 'NECKLACE', 'BRACELET', 'EARRINGS']) {
      types[code] = randomUUID();
      await db.sql.$executeRawUnsafe(`INSERT INTO "item_types" ("id", "code", "labelHe") VALUES ($1::uuid, $2, $2)`, types[code], code);
    }
    // The first seed: four settings on every piece, four stones with sample options, four elements.
    const setting = async (code: string, labelHe: string, min: number | null) => {
      const id = randomUUID();
      await db.sql.$executeRawUnsafe(
        `INSERT INTO "settings" ("id", "code", "labelHe", "minBandWidthMm") VALUES ($1::uuid, $2, $3, $4)`,
        id,
        code,
        labelHe,
        min,
      );
      for (const typeId of Object.values(types)) {
        await db.sql.$executeRawUnsafe(`INSERT INTO "setting_item_types" ("settingId", "itemTypeId") VALUES ($1::uuid, $2::uuid)`, id, typeId);
      }
    };
    await setting('4_PRONG', 'משבצת 4 צבתות', 1.5);
    await setting('6_PRONG', 'משבצת 6 צבתות', 1.8);
    await setting('BEZEL', 'משבצת סגורה', 2);
    await setting('PAVE', 'פאבה', 1.2);
    const diamond = randomUUID();
    await db.sql.$executeRawUnsafe(`INSERT INTO "stones" ("id", "code", "nameHe") VALUES ($1::uuid, 'DIAMOND', 'יהלום')`, diamond);
    for (const [kind, value] of [['SHAPE', 'ROUND'], ['COLOR', 'D'], ['SIZE_MM', '1.0'], ['CLARITY', 'VVS1']]) {
      await db.sql.$executeRawUnsafe(
        `INSERT INTO "stone_options" ("id", "stoneId", "kind", "value") VALUES ($1::uuid, $2::uuid, $3, $4)`,
        randomUUID(),
        diamond,
        kind,
        value,
      );
    }
    await db.sql.$executeRawUnsafe(`INSERT INTO "element_catalog" ("id", "code", "labelHe") VALUES ($1::uuid, 'INITIAL', 'אות')`, randomUUID());
    // An admin turned the heart off.
    await db.sql.$executeRawUnsafe(`INSERT INTO "element_catalog" ("id", "code", "labelHe", "isActive") VALUES ($1::uuid, 'HEART', 'לב', false)`, randomUUID());

    db.migrateTo('20261025120000_client_catalog');

    const settings = await db.sql.$queryRawUnsafe<Array<{ code: string; labelHe: string; isActive: boolean; minBandWidthMm: string | null }>>(
      `SELECT "code", "labelHe", "isActive", "minBandWidthMm"::text AS "minBandWidthMm" FROM "settings"`,
    );
    const byCode = new Map(settings.map((row) => [row.code, row]));
    expect(settings.filter((row) => row.isActive)).toHaveLength(22);
    expect(byCode.get('4_PRONG')?.isActive).toBe(false);
    expect(byCode.get('6_PRONG')?.isActive).toBe(false);
    expect(byCode.get('BEZEL')).toMatchObject({ labelHe: 'משבצת סגורה (Bezel)', isActive: true, minBandWidthMm: '2.00' });
    expect(byCode.get('PAVE')).toMatchObject({ labelHe: 'פאווה – 2 שורות ומעלה (Pavé)', minBandWidthMm: null });
    const links = await db.sql.$queryRawUnsafe<Array<{ setting: string; type: string }>>(
      `SELECT s."code" AS "setting", t."code" AS "type" FROM "setting_item_types" l
       JOIN "settings" s ON s."id" = l."settingId" JOIN "item_types" t ON t."id" = l."itemTypeId"`,
    );
    const typesOf = (code: string) => links.filter((l) => l.setting === code).map((l) => l.type).sort();
    // Band styles only on rings; heads on every piece.
    expect(typesOf('PAVE')).toEqual(['RING']);
    expect(typesOf('BAND_SCALLOP')).toEqual(['RING']);
    expect(typesOf('BASKET')).toEqual(['BRACELET', 'EARRINGS', 'NECKLACE', 'RING']);

    const stones = await db.sql.$queryRawUnsafe<Array<{ code: string }>>(`SELECT "code" FROM "stones" WHERE "isActive"`);
    expect(stones).toHaveLength(24);
    const options = await db.sql.$queryRawUnsafe<Array<{ stone: string; kind: string; value: string; isActive: boolean }>>(
      `SELECT s."code" AS "stone", o."kind", o."value", o."isActive" FROM "stone_options" o JOIN "stones" s ON s."id" = o."stoneId"`,
    );
    const option = (stone: string, kind: string, value: string) =>
      options.find((o) => o.stone === stone && o.kind === kind && o.value === value)?.isActive;
    expect(option('DIAMOND', 'SHAPE', 'ROSE')).toBe(true);
    expect(option('DIAMOND', 'COLOR', 'D')).toBe(false);
    expect(option('DIAMOND', 'SIZE_MM', '1.0')).toBe(false);
    // An option the admin added stays.
    expect(option('DIAMOND', 'CLARITY', 'VVS1')).toBe(true);
    expect(options.filter((o) => o.stone === 'TURQUOISE' && o.isActive).map((o) => o.value).sort()).toEqual(['CABOCHON', 'CABOCHON_OVAL']);

    const elements = await db.sql.$queryRawUnsafe<Array<{ code: string; isActive: boolean }>>(`SELECT "code", "isActive" FROM "element_catalog"`);
    const element = new Map(elements.map((row) => [row.code, row.isActive]));
    expect(elements).toHaveLength(24);
    expect(element.get('INITIAL')).toBe(false);
    expect(element.get('HEART')).toBe(false);
    expect(element.get('ANGEL_WINGS')).toBe(true);
  });

  it("the client notes of 23.11: metals, every ring size, the new cuts, the guide; an admin's own rows and edits kept", async () => {
    db = await scratchDatabase('mig_notes_1123');
    db.migrateTo('20261025120000_client_catalog');
    const ring = randomUUID();
    await db.sql.$executeRawUnsafe(`INSERT INTO "item_types" ("id", "code", "labelHe") VALUES ($1::uuid, 'RING', 'טבעת')`, ring);
    const necklace = randomUUID();
    await db.sql.$executeRawUnsafe(`INSERT INTO "item_types" ("id", "code", "labelHe") VALUES ($1::uuid, 'NECKLACE', 'שרשרת')`, necklace);
    // The metals as seeded before: 12K gold and platinum offered.
    const metal = async (code: string, purities: string[]) => {
      const id = randomUUID();
      await db.sql.$executeRawUnsafe(`INSERT INTO "metals" ("id", "code", "labelHe") VALUES ($1::uuid, $2, $2)`, id, code);
      for (const purity of purities) {
        await db.sql.$executeRawUnsafe(
          `INSERT INTO "metal_purities" ("id", "metalId", "code") VALUES ($1::uuid, $2::uuid, $3)`,
          randomUUID(),
          id,
          purity,
        );
      }
    };
    await metal('YELLOW_GOLD', ['12K', '14K', '18K']);
    await metal('PLATINUM', ['950']);
    await metal('SILVER', ['925']);
    // The earlier ring chart, an EU row an admin added, and a necklace length.
    const size = async (typeId: string, standard: string, sizeCode: string, sortOrder: number, mm: number | null) =>
      db.sql.$executeRawUnsafe(
        `INSERT INTO "size_charts" ("id", "itemTypeId", "standard", "sizeCode", "diameterMinMm", "diameterMaxMm", "sortOrder")
         VALUES ($1::uuid, $2::uuid, $3, $4, $5, $5, $6)`,
        randomUUID(),
        typeId,
        standard,
        sizeCode,
        mm,
        sortOrder,
      );
    await size(ring, 'IL', '52', 0, 16.5);
    await size(ring, 'US', '6.00', 0, 16.5);
    await size(ring, 'US', '9.00', 3, 18.9);
    await size(ring, 'EU', '60', 9, 19.1);
    await size(necklace, 'IL', '45', 0, null);
    // The Hebrew ring guide as first seeded; the English one an admin wrote.
    const migration = readFileSync(join(__dirname, '../../prisma/migrations/20261123120000_client_notes/migration.sql'), 'utf8');
    const legacyTips = JSON.parse(/-> 'tips' = '(.*)'::jsonb;/.exec(migration)![1].replace(/''/g, "'")) as string[];
    const guide = async (locale: string, tips: string[]) =>
      db.sql.$executeRawUnsafe(
        `INSERT INTO "measurement_guides" ("id", "itemTypeId", "locale", "title", "body", "updatedAt") VALUES ($1::uuid, $2::uuid, $3, 'x', $4::jsonb, now())`,
        randomUUID(),
        ring,
        locale,
        JSON.stringify({ tips, table: [{ size: 'old' }] }),
      );
    await guide('he', legacyTips);
    await guide('en', ['Measure at the end of the day.']);
    const owner = await insertUser(null, '2026-01-01 10:00:00');
    const design = randomUUID();
    await db.sql.$executeRawUnsafe(
      `INSERT INTO "designs" ("id", "ownerUserId", "itemTypeId", "parameters", "previewVersion", "updatedAt")
       VALUES ($1::uuid, $2::uuid, $3::uuid, '{"metal":{"metalCode":"PLATINUM","purityCode":"950"}}'::jsonb, 2, now())`,
      design,
      owner,
      ring,
    );

    db.migrateTo('20261123120000_client_notes');

    const purities = await db.sql.$queryRawUnsafe<Array<{ metal: string; code: string; isActive: boolean }>>(
      `SELECT m."code" AS "metal", p."code", p."isActive" FROM "metal_purities" p JOIN "metals" m ON m."id" = p."metalId"`,
    );
    const offered = (m: string, p: string) => purities.find((row) => row.metal === m && row.code === p)?.isActive;
    expect(offered('YELLOW_GOLD', '12K')).toBe(false);
    expect(offered('YELLOW_GOLD', '14K')).toBe(true);
    expect(offered('SILVER', '925')).toBe(true);
    const metals = await db.sql.$queryRawUnsafe<Array<{ code: string; isActive: boolean }>>(`SELECT "code", "isActive" FROM "metals"`);
    expect(metals.find((m) => m.code === 'PLATINUM')?.isActive).toBe(false);

    const sizeRows = () =>
      db.sql.$queryRawUnsafe<Array<{ typeId: string; standard: string; sizeCode: string; min: string | null; isActive: boolean }>>(
        `SELECT "itemTypeId"::text AS "typeId", "standard", "sizeCode", "diameterMinMm"::text AS "min", "isActive" FROM "size_charts"`,
      );
    const rows = await sizeRows();
    const ringRows = rows.filter((r) => r.typeId === ring && r.isActive);
    expect(ringRows.filter((r) => r.standard === 'IL').map((r) => Number(r.sizeCode)).sort((a, b) => a - b)).toEqual(
      Array.from({ length: 27 }, (_, i) => 44 + i),
    );
    expect(ringRows.filter((r) => r.standard === 'US')).toHaveLength(27);
    // IL 52 takes the PRD's diameters; the earlier chart's US 9.00 is retired, not deleted.
    expect(ringRows.find((r) => r.standard === 'IL' && r.sizeCode === '52')?.min).toBe('16.55');
    expect(rows.find((r) => r.standard === 'US' && r.sizeCode === '9.00')?.isActive).toBe(false);
    // Rows the migration does not own are left as they were.
    expect(rows.find((r) => r.standard === 'EU' && r.sizeCode === '60')?.isActive).toBe(true);
    expect(rows.find((r) => r.typeId === necklace)?.isActive).toBe(true);

    const shapes = await db.sql.$queryRawUnsafe<Array<{ stone: string; value: string }>>(
      `SELECT s."code" AS "stone", o."value" FROM "stone_options" o JOIN "stones" s ON s."id" = o."stoneId" WHERE o."kind" = 'SHAPE' AND o."isActive"`,
    );
    const diamondShapes = shapes.filter((row) => row.stone === 'DIAMOND').map((row) => row.value);
    expect(diamondShapes).toEqual(expect.arrayContaining(['PEAR', 'HEART', 'MARQUISE', 'PRINCESS', 'BAGUETTE', 'TRILLION']));
    // Cabochon-only stones get no faceted cuts.
    expect(shapes.filter((row) => row.stone === 'TURQUOISE').map((row) => row.value).sort()).toEqual(['CABOCHON', 'CABOCHON_OVAL']);

    const guides = await db.sql.$queryRawUnsafe<Array<{ locale: string; body: { tips: string[]; table: unknown[] } }>>(
      `SELECT "locale", "body" FROM "measurement_guides"`,
    );
    const he = guides.find((g) => g.locale === 'he')!;
    expect(he.body.tips).not.toEqual(legacyTips);
    expect(he.body.tips.length).toBeGreaterThanOrEqual(5);
    expect(he.body.table.length).toBeGreaterThan(1);
    expect(guides.find((g) => g.locale === 'en')!.body).toEqual({ tips: ['Measure at the end of the day.'], table: [{ size: 'old' }] });

    // The design keeps its metal; its picture is drawn again.
    const [saved] = await db.sql.$queryRawUnsafe<Array<{ parameters: unknown; previewVersion: number | null }>>(
      `SELECT "parameters", "previewVersion" FROM "designs" WHERE "id" = $1::uuid`,
      design,
    );
    expect(saved).toEqual({ parameters: { metal: { metalCode: 'PLATINUM', purityCode: '950' } }, previewVersion: null });

    // Applied again (say, by hand after a failure half-way), nothing changes.
    for (const statement of migration.split(/;\s*\n/)) {
      const sql = statement.replace(/^\s*--.*$/gm, '').trim();
      if (sql && !/^SET LOCAL/i.test(sql)) await db.sql.$executeRawUnsafe(sql);
    }
    expect(await sizeRows()).toEqual(expect.arrayContaining(rows));
    expect(await sizeRows()).toHaveLength(rows.length);
  });

  it("the client notes of 7.12: every design's picture is drawn again, nothing else changes", async () => {
    db = await scratchDatabase('mig_preview_v4');
    db.migrateTo('20261123120000_client_notes');
    const ring = randomUUID();
    await db.sql.$executeRawUnsafe(`INSERT INTO "item_types" ("id", "code", "labelHe") VALUES ($1::uuid, 'RING', 'טבעת')`, ring);
    const owner = await insertUser(null, '2026-01-01 10:00:00');
    const design = async (previewVersion: number | null) => {
      const id = randomUUID();
      await db.sql.$executeRawUnsafe(
        `INSERT INTO "designs" ("id", "ownerUserId", "itemTypeId", "parameters", "previewVersion", "updatedAt")
         VALUES ($1::uuid, $2::uuid, $3::uuid, '{"stones":[{"stoneCode":"DIAMOND"}]}'::jsonb, $4, '2026-12-01 10:00:00')`,
        id,
        owner,
        ring,
        previewVersion,
      );
      return id;
    };
    const drawn = await design(3);
    const never = await design(null);
    const rows = () =>
      db.sql.$queryRawUnsafe<Array<{ id: string; parameters: unknown; previewVersion: number | null; updatedAt: Date }>>(
        `SELECT "id"::text, "parameters", "previewVersion", "updatedAt" FROM "designs" ORDER BY "id"`,
      );
    const before = await rows();

    db.migrateTo('20261207120000_preview_v4');

    const after = await rows();
    expect(after.find((r) => r.id === drawn)!.previewVersion).toBeNull();
    expect(after.find((r) => r.id === never)!.previewVersion).toBeNull();
    // Only the picture version: the designs themselves, and when they were last changed, stay.
    expect(after.map(({ previewVersion: _v, ...rest }) => rest)).toEqual(before.map(({ previewVersion: _v, ...rest }) => rest));

    // Applied again, nothing changes.
    await applyAgain('20261207120000_preview_v4');
    expect(await rows()).toEqual(after);
  });

  it("the client's tables of 11.12: three heads on every piece, coral as cabochons; an admin's choice kept", async () => {
    db = await scratchDatabase('mig_client_tables');
    db.migrateTo('20261207120000_preview_v4');
    for (const code of ['RING', 'NECKLACE', 'BRACELET', 'EARRINGS']) {
      await db.sql.$executeRawUnsafe(`INSERT INTO "item_types" ("id", "code", "labelHe") VALUES ($1::uuid, $2, $2)`, randomUUID(), code);
    }
    // A band style already there (the client catalogue's), and an admin who turned it off.
    await db.sql.$executeRawUnsafe(`UPDATE "settings" SET "isActive" = false WHERE "code" = 'PAVE'`);

    db.migrateTo('20261211120000_client_tables');

    const settings = await db.sql.$queryRawUnsafe<Array<{ code: string; labelHe: string; isActive: boolean; minBandWidthMm: string | null; sortOrder: number }>>(
      `SELECT "code", "labelHe", "isActive", "minBandWidthMm"::text AS "minBandWidthMm", "sortOrder" FROM "settings" ORDER BY "sortOrder"`,
    );
    const heads = settings.filter((s) => ['DOUBLE_PRONG', 'DOUBLE_CLAW_PRONG', 'V_PRONG'].includes(s.code));
    expect(heads).toEqual([
      { code: 'DOUBLE_PRONG', labelHe: 'שיניים כפולות (Double-Prong)', isActive: true, minBandWidthMm: '1.80', sortOrder: 12 },
      { code: 'DOUBLE_CLAW_PRONG', labelHe: 'טפרים כפולים (Double Claw-Prong)', isActive: true, minBandWidthMm: '1.80', sortOrder: 13 },
      { code: 'V_PRONG', labelHe: 'שן V (V-Prong)', isActive: true, minBandWidthMm: '1.80', sortOrder: 14 },
    ]);
    // The band styles come after the heads; the admin's choice stays.
    expect(settings.find((s) => s.code === 'PAVE')).toMatchObject({ isActive: false, sortOrder: 16 });
    const links = await db.sql.$queryRawUnsafe<Array<{ setting: string; type: string }>>(
      `SELECT s."code" AS "setting", t."code" AS "type" FROM "setting_item_types" l
       JOIN "settings" s ON s."id" = l."settingId" JOIN "item_types" t ON t."id" = l."itemTypeId"`,
    );
    expect(links.filter((l) => l.setting === 'V_PRONG').map((l) => l.type).sort()).toEqual(['BRACELET', 'EARRINGS', 'NECKLACE', 'RING']);

    const coral = await db.sql.$queryRawUnsafe<Array<{ nameHe: string; isActive: boolean; sortOrder: number }>>(
      `SELECT "nameHe", "isActive", "sortOrder" FROM "stones" WHERE "code" = 'CORAL'`,
    );
    expect(coral).toEqual([{ nameHe: 'אלמוג', isActive: true, sortOrder: 25 }]);
    const shapes = await db.sql.$queryRawUnsafe<Array<{ value: string }>>(
      `SELECT o."value" FROM "stone_options" o JOIN "stones" s ON s."id" = o."stoneId" WHERE s."code" = 'CORAL' AND o."kind" = 'SHAPE' AND o."isActive" ORDER BY o."sortOrder"`,
    );
    expect(shapes.map((s) => s.value)).toEqual(['CABOCHON', 'CABOCHON_OVAL']);

    // Applied again, nothing changes (an admin who turns coral off is not overruled either).
    await db.sql.$executeRawUnsafe(`UPDATE "stones" SET "isActive" = false WHERE "code" = 'CORAL'`);
    const before = await db.sql.$queryRawUnsafe(`SELECT "code", "isActive", "sortOrder" FROM "settings" ORDER BY "code"`);
    await applyAgain('20261211120000_client_tables');
    expect(await db.sql.$queryRawUnsafe(`SELECT "code", "isActive", "sortOrder" FROM "settings" ORDER BY "code"`)).toEqual(before);
    expect(await db.sql.$queryRawUnsafe(`SELECT "isActive" FROM "stones" WHERE "code" = 'CORAL'`)).toEqual([{ isActive: false }]);
  });

  it("the client's names of 17.12: Hebrew only and red gold, an admin's choices kept; pictures are drawn again by the last one only", async () => {
    db = await scratchDatabase('mig_names_dec17');
    db.migrateTo('20261217120000_support_requests');
    await db.sql.$executeRawUnsafe(`INSERT INTO "metals" ("id", "code", "labelHe", "labelEn") VALUES (gen_random_uuid(), 'ROSE_GOLD', 'זהב ורוד', 'Rose Gold') ON CONFLICT ("code") DO NOTHING`);
    await db.sql.$executeRawUnsafe(`UPDATE "settings" SET "isActive" = false WHERE "code" = 'PAVE'`);

    db.migrateTo('20261217130000_client_names');
    const names = async () => ({
      metal: await db.sql.$queryRawUnsafe(`SELECT "labelHe" FROM "metals" WHERE "code" = 'ROSE_GOLD'`),
      settings: await db.sql.$queryRawUnsafe<Array<{ code: string; labelHe: string; isActive: boolean }>>(`SELECT "code", "labelHe", "isActive" FROM "settings" ORDER BY "code"`),
      cuts: await db.sql.$queryRawUnsafe<Array<{ value: string; labelHe: string }>>(`SELECT DISTINCT "value", "labelHe" FROM "stone_options" WHERE "kind" = 'SHAPE' ORDER BY "value"`),
      elements: await db.sql.$queryRawUnsafe<Array<{ code: string; labelHe: string }>>(`SELECT "code", "labelHe" FROM "element_catalog" WHERE "isActive" ORDER BY "code"`),
    });
    const after = await names();
    expect(after.metal).toEqual([{ labelHe: 'זהב אדום' }]);
    expect(after.settings.find((s) => s.code === 'PAVE')).toEqual({ code: 'PAVE', labelHe: 'פאווה', isActive: false });
    expect(after.cuts.find((c) => c.value === 'ASSCHER')?.labelHe).toBe('מרובע');
    expect(after.elements.length).toBeGreaterThan(20);
    const latin = [...after.settings.filter((s) => !/^[46]_PRONG$/.test(s.code)), ...after.elements].filter((row) => /[A-Za-z(]/.test(row.labelHe));
    expect(latin).toEqual([]);
    await applyAgain('20261217130000_client_names');
    expect(await names()).toEqual(after);

    const migrations = join(__dirname, '../../prisma/migrations');
    const clears = (name: string) => /"previewVersion" = NULL/.test(readFileSync(join(migrations, name, 'migration.sql'), 'utf8'));
    // The older server would mark its own pictures as current: cleared only once the new one is live.
    expect(['20261217130000_client_names', '20261217140000_ai_creation_kinds', '20261217150000_preview_v5'].map(clears)).toEqual([false, false, true]);
  });

  /** A migration's statements once more, as if it ran twice. */
  async function applyAgain(name: string): Promise<void> {
    const migration = readFileSync(join(__dirname, `../../prisma/migrations/${name}/migration.sql`), 'utf8');
    for (const statement of migration.split(/;\s*\n/)) {
      const sql = statement.replace(/^\s*--.*$/gm, '').trim();
      if (sql && !/^SET LOCAL/i.test(sql)) await db.sql.$executeRawUnsafe(sql);
    }
  }
});
