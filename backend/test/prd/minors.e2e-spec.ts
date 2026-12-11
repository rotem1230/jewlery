import { API, createTestApp, TestApp } from '../utils/test-app';
import { DEFAULT_PASSWORD, uniqueEmail, login, VALID_RING_PARAMETERS, itemTypeId, createPublishedJeweler, createPublishedDesign, createQuote, acceptQuote } from '../utils/factories';

/**
 * Minors (the client's QA 01.05, 01.06, 04.02, 05.01; messages 09.04–09.06, 09.19, 09.24, 09.28):
 * under 14 no account; 14–17 only with a parent's approval, given from a link mailed to the parent,
 * in separate parts — using the design tools, publishing to the gallery, contacting jewelers; a
 * minor never buys; a jeweler is an adult.
 */
describe('minors', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await createTestApp();
  });

  afterAll(async () => {
    await t.close();
  });

  /** A birth date `years` years ago (a little less, so the birthday has passed). */
  const bornYearsAgo = (years: number) => {
    const d = new Date();
    d.setFullYear(d.getFullYear() - years);
    d.setDate(d.getDate() - 2);
    return d.toISOString().slice(0, 10);
  };

  async function registerAs(birthDate: string | undefined, extra: Record<string, unknown> = {}) {
    const email = uniqueEmail('minor');
    const res = await t.http.post(`${API}/auth/register`).send({
      email,
      password: DEFAULT_PASSWORD,
      firstName: 'Noa',
      lastName: 'Levi',
      roles: ['DESIGNER'],
      acceptTerms: true,
      ...(birthDate ? { birthDate } : {}),
      ...extra,
    });
    return { email, res };
  }

  async function verifiedLogin(email: string) {
    const token = await t.mailbox.tokenFor(email, 'verify');
    await t.http.post(`${API}/auth/verify-email`).send({ token }).expect(200);
    return login(t, email, DEFAULT_PASSWORD);
  }

  it('under 14: no account (09.04)', async () => {
    const { email, res } = await registerAs(bornYearsAgo(13));
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('AGE_UNDER_MIN');
    expect(await t.prisma.user.findUnique({ where: { email } })).toBeNull();
  });

  it("14–17: a parent's e-mail is needed; the account waits for the parent and cannot design meanwhile (09.05)", async () => {
    const missing = await registerAs(bornYearsAgo(15));
    expect(missing.res.status).toBe(400);
    expect(missing.res.body.code).toBe('GUARDIAN_EMAIL_REQUIRED');
    // The minor's own address is not a parent's.
    const own = uniqueEmail('self');
    const self = await registerAs(bornYearsAgo(15), { email: own, guardianEmail: own });
    expect(self.res.status).toBe(400);

    const parent = uniqueEmail('parent');
    const { email, res } = await registerAs(bornYearsAgo(15), { guardianEmail: parent });
    expect(res.status).toBe(201);
    const teen = await verifiedLogin(email);
    const me = await t.http.get(`${API}/users/me`).set(teen.auth).expect(200);
    expect(me.body.data).toMatchObject({ ageStatus: 'MINOR_PENDING', guardianScopes: [] });
    // The app reads it from /auth/me.
    const authMe = await t.http.get(`${API}/auth/me`).set(teen.auth).expect(200);
    expect(authMe.body.data).toMatchObject({ ageStatus: 'MINOR_PENDING', guardianScopes: [] });
    const ring = await itemTypeId(t);
    const blocked = await t.http.post(`${API}/designs`).set(teen.auth).send({ itemTypeId: ring, title: 'x', parameters: VALID_RING_PARAMETERS }).expect(403);
    expect(blocked.body.code).toBe('GUARDIAN_APPROVAL_REQUIRED');
    // The parent was mailed a link (in the background: waited for).
    expect(await t.mailbox.tokenFor(parent, 'guardian')).toMatch(/^[A-Fa-f0-9]{32,}$/);
  });

  it('the parent approves the design tools only: the minor designs; gallery and jewelers still wait for their own approval (09.06)', async () => {
    const parent = uniqueEmail('parent');
    const { email } = await registerAs(bornYearsAgo(16), { guardianEmail: parent });
    const teen = await verifiedLogin(email);
    const token = await t.mailbox.tokenFor(parent, 'guardian');
    // The page is a form (a mail scanner opening the link approves nothing).
    const page = await t.http.get(`${API}/auth/web/guardian-consent`).query({ token }).expect(200);
    expect(page.text).toContain('אישור זה אינו אישור לתשלום');
    await t.http.post(`${API}/auth/web/guardian-consent`).type('form').send({ token, decision: 'approve' }).expect(200);
    const me = await t.http.get(`${API}/users/me`).set(teen.auth).expect(200);
    expect(me.body.data).toMatchObject({ ageStatus: 'MINOR_APPROVED', guardianScopes: ['USE'] });
    const ring = await itemTypeId(t);
    const design = await t.http.post(`${API}/designs`).set(teen.auth).send({ itemTypeId: ring, title: 'mine', parameters: VALID_RING_PARAMETERS }).expect(201);
    // Publishing waits for the gallery approval.
    const publish = await t.http.post(`${API}/designs/${design.body.data.id}/transition`).set(teen.auth).send({ toStatus: 'PUBLISHED', acceptGalleryLicense: true }).expect(403);
    expect(publish.body.code).toBe('GUARDIAN_APPROVAL_REQUIRED');
    // The minor asks the parent for it: a new link, for that part.
    await t.http.post(`${API}/users/me/guardian/request`).set(teen.auth).send({ scope: 'GALLERY' }).expect(201);
    const second = await t.mailbox.tokenFor(parent, 'guardian');
    expect(second).not.toBe(token);
    // The page for that part is the gallery's (09.19), not the tools'.
    const galleryPage = await t.http.get(`${API}/auth/web/guardian-consent`).query({ token: second }).expect(200);
    expect(galleryPage.text).toContain('ללא חשיפת מידע מזהה של הקטין');
    await t.http.post(`${API}/auth/web/guardian-consent`).type('form').send({ token: second, decision: 'approve' }).expect(200);
    const after = await t.http.get(`${API}/users/me`).set(teen.auth).expect(200);
    expect(after.body.data.guardianScopes).toEqual(['USE', 'GALLERY']);
    // A link is used once.
    await t.http.post(`${API}/auth/web/guardian-consent`).type('form').send({ token, decision: 'approve' }).expect(400);
    // The parent may decline: the link is used, nothing is approved.
    await t.http.post(`${API}/users/me/guardian/request`).set(teen.auth).send({ scope: 'JEWELERS' }).expect(201);
    const third = await t.mailbox.tokenFor(parent, 'guardian');
    expect(third).not.toBe(second);
    await t.http.post(`${API}/auth/web/guardian-consent`).type('form').send({ token: third, decision: 'decline' }).expect(200);
    const declined = await t.http.get(`${API}/users/me`).set(teen.auth).expect(200);
    expect(declined.body.data.guardianScopes).toEqual(['USE', 'GALLERY']);
    await t.http.post(`${API}/auth/web/guardian-consent`).type('form').send({ token: third, decision: 'approve' }).expect(400);
  });

  it('a minor never buys (09.28), even approved', async () => {
    const parent = uniqueEmail('parent');
    const { email } = await registerAs(bornYearsAgo(17), { guardianEmail: parent });
    const teen = await verifiedLogin(email);
    await t.prisma.user.update({ where: { email }, data: { guardianScopes: ['USE', 'GALLERY', 'JEWELERS'], guardianConsentAt: new Date() } });
    // Every way to pay: subscribing, the card page, changing plan, the card update, paying for a piece.
    const paths: Array<[string, Record<string, unknown>]> = [
      ['subscriptions/checkout', { planCode: 'DESIGNER_PREMIUM_QUARTERLY' }],
      ['subscriptions/change-plan', { planCode: 'DESIGNER_PREMIUM_QUARTERLY' }],
      ['subscriptions/payment-method/update', {}],
      ['jewelry-payments/intents', { quoteId: '00000000-0000-4000-8000-000000000000' }],
    ];
    for (const [path, body] of paths) {
      const res = await t.http.post(`${API}/${path}`).set(teen.auth).send(body);
      expect([path, res.status, res.body.code]).toEqual([path, 403, 'MINOR_CANNOT_PURCHASE']);
    }
    // A free trial charges nothing: a minor may take it.
    await t.http.post(`${API}/subscriptions/subscribe`).set(teen.auth).send({ planCode: 'DESIGNER_PREMIUM_QUARTERLY' }).expect(201);
  });

  it('a jeweler is an adult (05.01); an adult designer needs no parent; an older app that sends no birth date is let in, its age unknown', async () => {
    const jeweler = await registerAs(bornYearsAgo(17), { roles: ['JEWELER'], guardianEmail: uniqueEmail('parent') });
    expect(jeweler.res.status).toBe(403);
    expect(jeweler.res.body.code).toBe('JEWELER_MUST_BE_ADULT');
    const adult = await registerAs(bornYearsAgo(30));
    expect(adult.res.status).toBe(201);
    const me = await t.http.get(`${API}/users/me`).set((await verifiedLogin(adult.email)).auth).expect(200);
    expect(me.body.data.ageStatus).toBe('ADULT');
    const older = await registerAs(undefined);
    expect(older.res.status).toBe(201);
    const unknown = await t.http.get(`${API}/users/me`).set((await verifiedLogin(older.email)).auth).expect(200);
    expect(unknown.body.data.ageStatus).toBe('UNKNOWN');
  });

  it('an account without a birth date gives it once; under 14 is refused and nothing is saved', async () => {
    const { email } = await registerAs(undefined);
    const user = await verifiedLogin(email);
    const young = await t.http.patch(`${API}/users/me/age`).set(user.auth).send({ birthDate: bornYearsAgo(12) }).expect(403);
    expect(young.body.code).toBe('AGE_UNDER_MIN');
    const saved = await t.http.patch(`${API}/users/me/age`).set(user.auth).send({ birthDate: bornYearsAgo(25) }).expect(200);
    expect(saved.body.data.ageStatus).toBe('ADULT');
    // Given once: changing it is for support.
    await t.http.patch(`${API}/users/me/age`).set(user.auth).send({ birthDate: bornYearsAgo(40) }).expect(409);
  });

  it("a jeweler reaches a minor only with the parent's approval for jewelers (09.24); the minor too", async () => {
    const parent = uniqueEmail('parent');
    const { email } = await registerAs(bornYearsAgo(16), { guardianEmail: parent });
    const teen = await verifiedLogin(email);
    await t.prisma.user.update({ where: { email }, data: { guardianScopes: ['USE', 'GALLERY'], guardianConsentAt: new Date() } });
    const design = await createPublishedDesign(t, teen);
    const jeweler = await createPublishedJeweler(t);
    // The jeweler cannot open a chat (nor so send a quote).
    const fromJeweler = await t.http.post(`${API}/conversations`).set(jeweler.auth).send({ designId: design.id, participantUserIds: [teen.id] }).expect(403);
    expect(fromJeweler.body.code).toBe('MINOR_NOT_REACHABLE');
    // The minor cannot ask a jeweler for a quote, nor open a chat.
    const asked = await t.http.post(`${API}/atelier/requests`).set(teen.auth).send({ designId: design.id, mode: 'TARGETED', handoffConsent: true, targetJewelerProfileIds: [jeweler.profileId] }).expect(403);
    expect(asked.body).toMatchObject({ code: 'GUARDIAN_APPROVAL_REQUIRED', scope: 'JEWELERS' });
    const chat = await t.http.post(`${API}/conversations`).set(teen.auth).send({ designId: design.id, participantUserIds: [jeweler.id] }).expect(403);
    expect(chat.body).toMatchObject({ code: 'GUARDIAN_APPROVAL_REQUIRED', scope: 'JEWELERS' });
    // With the approval, both ways open.
    await t.prisma.user.update({ where: { email }, data: { guardianScopes: ['USE', 'GALLERY', 'JEWELERS'] } });
    await t.http.post(`${API}/conversations`).set(jeweler.auth).send({ designId: design.id, participantUserIds: [teen.id] }).expect(201);
  });

  it('a minor does not become a jeweler later either (05.01)', async () => {
    const { email } = await registerAs(bornYearsAgo(16), { guardianEmail: uniqueEmail('parent') });
    const teen = await verifiedLogin(email);
    const res = await t.http.post(`${API}/auth/roles`).set(teen.auth).send({ role: 'JEWELER' }).expect(403);
    expect(res.body.code).toBe('JEWELER_MUST_BE_ADULT');
    expect((await t.prisma.user.findUniqueOrThrow({ where: { email } })).roles).toEqual(['DESIGNER']);
  });

  it('waiting for the parent: no design tool works — duplicating, restoring, finishing, AI pictures (09.05)', async () => {
    const { email } = await registerAs(undefined);
    const user = await verifiedLogin(email);
    const ring = await itemTypeId(t);
    const design = (await t.http.post(`${API}/designs`).set(user.auth).send({ itemTypeId: ring, title: 'x', parameters: VALID_RING_PARAMETERS }).expect(201)).body.data;
    await t.http.patch(`${API}/users/me/age`).set(user.auth).send({ birthDate: bornYearsAgo(15), guardianEmail: uniqueEmail('parent') }).expect(200);
    const refused = async (res: { status: number; body: { code?: string } }) => expect([res.status, res.body.code]).toEqual([403, 'GUARDIAN_APPROVAL_REQUIRED']);
    await refused(await t.http.post(`${API}/designs/${design.id}/duplicate`).set(user.auth).send({}));
    await refused(await t.http.post(`${API}/designs/${design.id}/versions/1/restore`).set(user.auth).send({}));
    await refused(await t.http.post(`${API}/designs/${design.id}/finish`).set(user.auth).send({}));
    await refused(await t.http.post(`${API}/ai/inspiration`).set(user.auth).send({ prompt: 'טבעת' }));
  });

  it("a minor's name is not shown to others (03.03, 09.19); deleting the account removes the birth date and the parent's address; the data copy has them", async () => {
    const parent = uniqueEmail('parent');
    const { email } = await registerAs(bornYearsAgo(16), { guardianEmail: parent });
    const teen = await verifiedLogin(email);
    const other = await verifiedLogin((await registerAs(bornYearsAgo(30))).email);
    const shown = await t.http.get(`${API}/users/${teen.id}`).set(other.auth).expect(200);
    expect(shown.body.data).toMatchObject({ firstName: null, lastName: null, avatarUploadId: null });

    const copy = await t.http.get(`${API}/users/me/data`).set(teen.auth).expect(200);
    expect(JSON.stringify(copy.body.data)).toContain(parent);

    await t.http.delete(`${API}/users/me`).set(teen.auth).expect(200);
    const gone = await t.prisma.user.findUniqueOrThrow({ where: { id: teen.id } });
    expect(gone).toMatchObject({ birthDate: null, guardianEmail: null, guardianScopes: [], guardianConsentAt: null });
  });

  it('a minor does not accept a quote (accepting orders the piece; 09.28)', async () => {
    const { email } = await registerAs(bornYearsAgo(17), { guardianEmail: uniqueEmail('parent') });
    const teen = await verifiedLogin(email);
    await t.prisma.user.update({ where: { email }, data: { guardianScopes: ['USE', 'GALLERY', 'JEWELERS'], guardianConsentAt: new Date() } });
    const design = await createPublishedDesign(t, teen);
    const jeweler = await createPublishedJeweler(t);
    const chat = await t.http.post(`${API}/conversations`).set(jeweler.auth).send({ designId: design.id, participantUserIds: [teen.id] }).expect(201);
    const quote = await createQuote(t, jeweler, chat.body.data.id, design.id);
    const res = await acceptQuote(t, teen, quote).expect(403);
    expect(res.body.code).toBe('MINOR_CANNOT_PURCHASE');
  });
});
