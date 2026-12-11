import { UserRole } from '@prisma/client';
import { API, createTestApp, TestApp } from '../utils/test-app';
import { registerVerified, TestUser } from '../utils/factories';

/**
 * A new version of the terms (the client's QA 01.04, message 09.46): the admin adds it as the next
 * version, with a summary of the change and whether it must be accepted again. A user who accepted
 * an older version is told (version, date, summary); when a version since requires it, the user
 * accepts again — kept as evidence (version, time, where from).
 */
describe('terms updates', () => {
  let t: TestApp;
  const added: string[] = [];

  beforeAll(async () => {
    t = await createTestApp();
  });

  afterAll(async () => {
    // The database is shared with the suites that follow (they expect the terms as published).
    await t.prisma.contentPage.deleteMany({ where: { id: { in: added } } });
    // Version 1 back in force for the suites that follow.
    await t.prisma.contentPage.updateMany({ where: { slug: 'tos', locale: 'he', version: 1 }, data: { status: 'PUBLISHED' } });
    await t.close();
  });

  async function admin(): Promise<TestUser> {
    const user = await registerVerified(t);
    await t.prisma.user.update({ where: { id: user.id }, data: { roles: [UserRole.DESIGNER, UserRole.ADMIN] } });
    return user;
  }

  async function publishTerms(by: TestUser, requiresAcceptance: boolean, changeSummary: string) {
    const created = await t.http
      .post(`${API}/admin/content`)
      .set(by.auth)
      .send({ slug: 'tos', locale: 'he', title: 'תקנון', body: { blocks: [{ type: 'paragraph', text: 'נוסח' }] }, requiresAcceptance, changeSummary })
      .expect(201);
    added.push(created.body.data.id);
    await t.http.post(`${API}/admin/content/${created.body.data.id}/publish`).set(by.auth).expect(201);
    return created.body.data as { id: string; version: number };
  }

  it('told of a new version; asked to accept again only when a version requires it; the acceptance is kept', async () => {
    const user = await registerVerified(t);
    const start = (await t.http.get(`${API}/users/me/terms-status`).set(user.auth).expect(200)).body.data;
    expect(start).toMatchObject({ mustAccept: false, notice: false });
    expect(start.acceptedVersion).toBe(start.currentVersion);

    const boss = await admin();
    const minor = await publishTerms(boss, false, 'תיקוני ניסוח');
    expect(minor.version).toBe(start.currentVersion + 1);
    // The terms page serves the new version (a first version without a publish date does not stay on top).
    const page = await t.http.get(`${API}/content/tos`).expect(200);
    expect(page.body.data.version).toBe(minor.version);
    const told = (await t.http.get(`${API}/users/me/terms-status`).set(user.auth).expect(200)).body.data;
    expect(told).toMatchObject({ mustAccept: false, notice: true, currentVersion: minor.version, changeSummary: 'תיקוני ניסוח' });
    expect(told.publishedAt).toBeTruthy();

    const major = await publishTerms(boss, true, 'שינוי ברישיון הגלריה');
    // The older version is archived (kept); it cannot be published over the newer one.
    expect((await t.prisma.contentPage.findUniqueOrThrow({ where: { id: minor.id } })).status).toBe('ARCHIVED');
    await t.http.post(`${API}/admin/content/${minor.id}/publish`).set(boss.auth).expect(409);
    const asked = (await t.http.get(`${API}/users/me/terms-status`).set(user.auth).expect(200)).body.data;
    expect(asked).toMatchObject({ mustAccept: true, currentVersion: major.version, changeSummary: 'שינוי ברישיון הגלריה' });

    // Only the current version is accepted.
    await t.http.post(`${API}/users/me/terms/accept`).set(user.auth).send({ version: minor.version }).expect(400);
    await t.http.post(`${API}/users/me/terms/accept`).set(user.auth).set('User-Agent', 'MyJewel-test').send({ version: major.version }).expect(201);
    const done = (await t.http.get(`${API}/users/me/terms-status`).set(user.auth).expect(200)).body.data;
    expect(done).toMatchObject({ mustAccept: false, notice: false, acceptedVersion: major.version });
    const kept = await t.prisma.userConsent.findFirst({ where: { userId: user.id, kind: 'TERMS', documentVersion: major.version } });
    expect(kept).toMatchObject({ granted: true, source: 'terms_update', userAgent: 'MyJewel-test' });
    // Accepting again keeps one row.
    await t.http.post(`${API}/users/me/terms/accept`).set(user.auth).send({ version: major.version }).expect(201);
    expect(await t.prisma.userConsent.count({ where: { userId: user.id, kind: 'TERMS', documentVersion: major.version } })).toBe(1);
  });
});
