import { UserRole } from '@prisma/client';
import { API, createTestApp, TestApp } from '../utils/test-app';
import { createPublishedDesign, createPublishedJeweler, DEFAULT_PASSWORD, registerVerified, TestUser } from '../utils/factories';

/**
 * The admin manages users (the client's QA 08.01; images §7 "manage users, suspend an account"):
 * finds them, sees an account's summary (never private content), suspends an account with a
 * reason the user is told (message 09.45) — its sessions end at once — and lifts it; reviews the
 * chat reports (05.08); exports the reports for Excel (06.05). Every action is logged.
 */
describe('admin: users, suspension, reports, export', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await createTestApp();
  });

  afterAll(async () => {
    await t.close();
  });

  async function admin(): Promise<TestUser> {
    const user = await registerVerified(t);
    await t.prisma.user.update({ where: { id: user.id }, data: { roles: [UserRole.DESIGNER, UserRole.ADMIN] } });
    return user;
  }

  it('only an admin; finds users by e-mail, role and status; the summary carries no secrets or private content', async () => {
    const boss = await admin();
    const someone = await registerVerified(t);
    await t.http.get(`${API}/admin/users`).set(someone.auth).expect(403);

    const found = await t.http.get(`${API}/admin/users`).query({ q: someone.email }).set(boss.auth).expect(200);
    expect(found.body.data.items).toHaveLength(1);
    expect(found.body.data.items[0]).toMatchObject({ id: someone.id, email: someone.email, status: 'ACTIVE', roles: ['DESIGNER'], ageStatus: 'UNKNOWN' });
    expect(found.body.data.pagination).toMatchObject({ page: 1, total: 1 });
    const jewelers = await t.http.get(`${API}/admin/users`).query({ q: someone.email, role: 'JEWELER' }).set(boss.auth).expect(200);
    expect(jewelers.body.data.items).toHaveLength(0);

    const detail = await t.http.get(`${API}/admin/users/${someone.id}`).set(boss.auth).expect(200);
    expect(detail.body.data).toMatchObject({ id: someone.id, designs: 0, conversations: 0 });
    const text = JSON.stringify(detail.body.data);
    expect(text).not.toContain('passwordHash');
    expect(text).not.toContain('tokenHash');
  });

  it('grants a second role once without changing the active role or issuing a session', async () => {
    const boss = await admin();
    const user = await registerVerified(t);
    await t.prisma.user.update({ where: { id: user.id }, data: { birthDate: new Date('1990-01-01') } });
    const path = `${API}/admin/users/${user.id}/roles`;
    await t.http.post(path).set(user.auth).send({ role: 'JEWELER' }).expect(403);
    await t.http.post(path).set(boss.auth).send({ role: 'ADMIN' }).expect(400);
    const grant = () => t.http.post(path).set(boss.auth).send({ role: 'JEWELER' }).expect(201);
    const results = await Promise.all([grant(), grant()]);
    for (const res of results) expect(res.body.data).toEqual({ ok: true });
    const stored = await t.prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(stored.roles).toEqual(['DESIGNER', 'JEWELER']);
    expect(stored.activeRole).toBe('DESIGNER');
    expect(await t.prisma.auditLog.count({ where: { action: 'admin.user.grant_role', entityId: user.id, actorUserId: boss.id } })).toBe(1);
    await t.http.get(`${API}/auth/me`).set(user.auth).expect(200);
    const maker = await registerVerified(t, { roles: [UserRole.JEWELER] });
    await t.http.post(`${API}/admin/users/${maker.id}/roles`).set(boss.auth).send({ role: 'DESIGNER' }).expect(201);
    expect(await t.prisma.user.findUniqueOrThrow({ where: { id: maker.id } })).toMatchObject({ roles: ['JEWELER', 'DESIGNER'], activeRole: 'JEWELER' });
  });

  it('requires an adult for a jeweler grant and refuses inactive accounts', async () => {
    const boss = await admin();
    const user = await registerVerified(t);
    const grant = () => t.http.post(`${API}/admin/users/${user.id}/roles`).set(boss.auth).send({ role: 'JEWELER' });
    await grant().expect(403);
    const minor = new Date();
    minor.setUTCFullYear(minor.getUTCFullYear() - 16);
    await t.prisma.user.update({ where: { id: user.id }, data: { birthDate: minor, guardianScopes: ['USE', 'JEWELERS'] } });
    expect((await grant().expect(403)).body.code).toBe('JEWELER_MUST_BE_ADULT');
    await t.prisma.user.update({ where: { id: user.id }, data: { status: 'SUSPENDED', birthDate: new Date('1990-01-01') } });
    await grant().expect(400);
    expect((await t.prisma.user.findUniqueOrThrow({ where: { id: user.id } })).roles).toEqual(['DESIGNER']);
  });

  it('suspends with a reason: sessions end, sign-in says why; lifted, it works again; logged', async () => {
    const boss = await admin();
    const user = await registerVerified(t);
    await t.http.post(`${API}/admin/users/${user.id}/suspend`).set(boss.auth).send({}).expect(400);
    await t.http.post(`${API}/admin/users/${user.id}/suspend`).set(boss.auth).send({ reason: 'הפרת תנאי השימוש' }).expect(201);
    expect((await t.http.get(`${API}/auth/me`).set(user.auth).expect(401)).body.code).toBe('ACCOUNT_SUSPENDED');
    const signIn = await t.http.post(`${API}/auth/login`).send({ email: user.email, password: DEFAULT_PASSWORD }).expect(403);
    expect(signIn.body).toMatchObject({ code: 'ACCOUNT_SUSPENDED', reason: 'הפרת תנאי השימוש' });
    expect(await t.prisma.auditLog.count({ where: { action: 'admin.user.suspend', entityId: user.id, actorUserId: boss.id } })).toBe(1);

    await t.http.post(`${API}/admin/users/${user.id}/unsuspend`).set(boss.auth).expect(201);
    await t.http.post(`${API}/auth/login`).send({ email: user.email, password: DEFAULT_PASSWORD }).expect(201);
    // An admin does not suspend themself.
    await t.http.post(`${API}/admin/users/${boss.id}/suspend`).set(boss.auth).send({ reason: 'x' }).expect(400);
  });

  it('the chat reports: open ones listed; reviewed, they leave the list — optionally suspending the reported user', async () => {
    const boss = await admin();
    const designer = await registerVerified(t);
    const design = await createPublishedDesign(t, designer);
    const jeweler = await createPublishedJeweler(t);
    const chat = await t.http.post(`${API}/conversations`).set(jeweler.auth).send({ designId: design.id, participantUserIds: [designer.id] }).expect(201);
    await t.http.post(`${API}/conversations/${chat.body.data.id}/report`).set(designer.auth).send({ reason: 'ספאם' }).expect(201);
    const uniqueName = `Atelier ${jeweler.profileId.slice(0, 8)}`;
    await t.prisma.jewelerProfile.update({ where: { id: jeweler.profileId }, data: { businessName: uniqueName } });
    const listedBefore = await t.http.get(`${API}/atelier/jewelers`).query({ q: uniqueName }).expect(200);
    expect(JSON.stringify(listedBefore.body.data)).toContain(jeweler.profileId);

    const open = await t.http.get(`${API}/admin/chat-reports`).set(boss.auth).expect(200);
    const mine = open.body.data.items.find((r: { conversationId: string }) => r.conversationId === chat.body.data.id);
    expect(mine).toMatchObject({ reason: 'ספאם', reporter: { id: designer.id }, reported: { id: jeweler.id } });
    // The messages themselves are not part of it.
    expect(mine.messages).toBeUndefined();

    // A suspension needs the admin's own reason (the report's text is not told to the reported user).
    await t.http.post(`${API}/admin/chat-reports/${mine.id}/review`).set(boss.auth).send({ suspendReported: true }).expect(400);
    await t.http.post(`${API}/admin/chat-reports/${mine.id}/review`).set(boss.auth).send({ suspendReported: true, reason: 'ספאם חוזר' }).expect(201);
    const after = await t.http.get(`${API}/admin/chat-reports`).set(boss.auth).expect(200);
    expect(after.body.data.items.some((r: { id: string }) => r.id === mine.id)).toBe(false);
    expect((await t.prisma.user.findUniqueOrThrow({ where: { id: jeweler.id } })).status).toBe('SUSPENDED');
    expect((await t.prisma.user.findUniqueOrThrow({ where: { id: jeweler.id } })).suspensionReason).toBe('ספאם חוזר');
    // A suspended jeweler leaves the directory and is not reached by requests; their page is gone.
    const listed = await t.http.get(`${API}/atelier/jewelers`).query({ q: uniqueName }).expect(200);
    expect(JSON.stringify(listed.body.data)).not.toContain(jeweler.profileId);
    await t.http.get(`${API}/jeweler-profiles/${jeweler.profileId}`).expect(404);
    const request = await t.http
      .post(`${API}/atelier/requests`)
      .set(designer.auth)
      .send({ designId: design.id, mode: 'TARGETED', handoffConsent: true, targetJewelerProfileIds: [jeweler.profileId] });
    expect(request.status).toBe(400);
  });

  it('a report whose suspension is refused stays open; lifting the suspension of an unconfirmed account keeps it unconfirmed', async () => {
    const boss = await admin();
    const designer = await registerVerified(t);
    const design = await createPublishedDesign(t, designer);
    const otherAdmin = await createPublishedJeweler(t);
    const chat = await t.http.post(`${API}/conversations`).set(otherAdmin.auth).send({ designId: design.id, participantUserIds: [designer.id] }).expect(201);
    await t.prisma.user.update({ where: { id: otherAdmin.id }, data: { roles: ['JEWELER', 'ADMIN'] } });
    await t.http.post(`${API}/conversations/${chat.body.data.id}/report`).set(designer.auth).send({}).expect(201);
    const report = (await t.prisma.chatReport.findFirstOrThrow({ where: { conversationId: chat.body.data.id } })).id;
    await t.http.post(`${API}/admin/chat-reports/${report}/review`).set(boss.auth).send({ suspendReported: true, reason: 'x' }).expect(400);
    expect((await t.prisma.chatReport.findUniqueOrThrow({ where: { id: report } })).reviewedAt).toBeNull();

    const pending = await registerVerified(t);
    await t.prisma.user.update({ where: { id: pending.id }, data: { emailVerifiedAt: null, status: 'PENDING_VERIFICATION' } });
    await t.http.post(`${API}/admin/users/${pending.id}/suspend`).set(boss.auth).send({ reason: 'בדיקה' }).expect(201);
    await t.http.post(`${API}/admin/users/${pending.id}/unsuspend`).set(boss.auth).expect(201);
    expect((await t.prisma.user.findUniqueOrThrow({ where: { id: pending.id } })).status).toBe('PENDING_VERIFICATION');
    // A reason of spaces is no reason.
    await t.http.post(`${API}/admin/users/${pending.id}/suspend`).set(boss.auth).send({ reason: '   ' }).expect(400);
    // A full name finds the account.
    await t.prisma.user.update({ where: { id: designer.id }, data: { firstName: 'דנה', lastName: 'כהןזהב' } });
    const found = await t.http.get(`${API}/admin/users`).query({ q: 'דנה כהןזהב' }).set(boss.auth).expect(200);
    expect(found.body.data.items.map((u: { id: string }) => u.id)).toContain(designer.id);
  });

  it('exports a report as a CSV file Excel opens in Hebrew', async () => {
    const boss = await admin();
    const res = await t.http.get(`${API}/admin/reports/usage.csv`).set(boss.auth).buffer(true).parse((r, done) => {
      const chunks: Buffer[] = [];
      r.on('data', (c: Buffer) => chunks.push(c));
      r.on('end', () => done(null, Buffer.concat(chunks)));
    }).expect(200);
    expect(res.headers['content-type']).toContain('text/csv');
    expect(res.headers['content-disposition']).toContain('attachment');
    const body = res.body as Buffer;
    // UTF-8 with a byte-order mark: Excel reads the Hebrew.
    expect([...body.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    const firstLine = body.subarray(3).toString('utf8').split('\r\n')[0];
    expect(firstLine).toContain('email');
    const someone = await registerVerified(t);
    await t.http.get(`${API}/admin/reports/usage.csv`).set(someone.auth).expect(403);
  });

  it('a signed link the phone opens in the browser downloads the CSV; only for an admin, for minutes, unaltered', async () => {
    const boss = await admin();
    const someone = await registerVerified(t);
    await t.http.post(`${API}/admin/reports/export-link`).set(someone.auth).send({ kind: 'usage' }).expect(403);
    await t.http.post(`${API}/admin/reports/export-link`).set(boss.auth).send({ kind: 'secrets' }).expect(400);
    const link = await t.http.post(`${API}/admin/reports/export-link`).set(boss.auth).send({ kind: 'analytics' }).expect(201);
    const url = new URL(link.body.data.url);
    expect(url.pathname).toContain('/reports/export/analytics.csv');
    const path = `${url.pathname.replace(/^.*?\/api\/v1/, API)}${url.search}`;
    const file = await t.http.get(path).expect(200);
    expect(file.headers['content-type']).toContain('text/csv');
    expect(file.headers['content-disposition']).toContain('attachment');
    // Altered (another report, or a longer life): refused.
    await t.http.get(path.replace('analytics.csv', 'usage.csv')).expect(403);
    const exp = url.searchParams.get('exp') as string;
    await t.http.get(path.replace(`exp=${exp}`, `exp=${Number(exp) + 3600}`)).expect(403);
    // The admin is no longer one: the link stops.
    await t.prisma.user.update({ where: { id: boss.id }, data: { roles: ['DESIGNER'] } });
    await t.http.get(path).expect(403);
  });
});
