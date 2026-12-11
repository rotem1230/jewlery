import { API, createTestApp, TestApp } from '../utils/test-app';
import { createPublishedDesign, createPublishedJeweler, registerVerified } from '../utils/factories';

/**
 * A design goes to a jeweler only with the user's approval for that jeweler (the client's QA 05.03,
 * message 09.23): the request names each jeweler and is refused without the approval; each approval
 * is kept (jeweler, design, version, time, where from). The jeweler has the user's name, the area
 * and the design; the phone and e-mail only once a quote is accepted (product decision D1). A
 * request sent to many jewelers at once cannot be approved per jeweler: it is off unless switched on.
 */
describe('handing a design to a jeweler', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await createTestApp();
    // As in production: the switch off (another suite may have left it on in the shared database).
    await t.prisma.featureFlag.upsert({
      where: { key: 'atelier_broadcast' },
      update: { enabled: false },
      create: { key: 'atelier_broadcast', enabled: false, rolloutPct: 100 },
    });
  });

  afterAll(async () => {
    await t.close();
  });

  it('refused without the approval; with it, kept per jeweler; no phone or e-mail before a quote is accepted', async () => {
    const designer = await registerVerified(t);
    await t.prisma.user.update({ where: { id: designer.id }, data: { phone: '+972501112233', firstName: 'דנה', lastName: 'כהן' } });
    const design = await createPublishedDesign(t, designer);
    const chosen = await createPublishedJeweler(t);
    const other = await createPublishedJeweler(t);
    const body = { designId: design.id, mode: 'TARGETED', targetJewelerProfileIds: [chosen.profileId, other.profileId] };

    const refused = await t.http.post(`${API}/atelier/requests`).set(designer.auth).send(body).expect(400);
    expect(refused.body.code).toBe('HANDOFF_CONSENT_REQUIRED');
    expect(await t.prisma.designRequest.count({ where: { designId: design.id } })).toBe(0);

    const sent = await t.http.post(`${API}/atelier/requests`).set(designer.auth).set('User-Agent', 'MyJewel-test').send({ ...body, handoffConsent: true }).expect(201);
    const kept = await t.prisma.userConsent.findMany({ where: { userId: designer.id, kind: 'JEWELER_HANDOFF' }, orderBy: { subject: 'asc' } });
    expect(kept.map((row) => row.subject).sort()).toEqual([`${design.id}:${chosen.profileId}`, `${design.id}:${other.profileId}`].sort());
    expect(kept[0]).toMatchObject({ granted: true, source: 'jeweler_handoff', userAgent: 'MyJewel-test' });

    // The chosen jeweler sees the request, without the phone or e-mail (product decision D1).
    const seen = await t.http.get(`${API}/atelier/requests/${sent.body.data.id}`).set(chosen.auth).expect(200);
    const shown = JSON.stringify(seen.body.data);
    expect(shown).not.toContain(designer.email);
    expect(shown).not.toContain('+972501112233');
  });

  it('a jeweler who opens a chat on a published design gets no contact details', async () => {
    const designer = await registerVerified(t);
    const design = await createPublishedDesign(t, designer);
    const jeweler = await createPublishedJeweler(t);
    const chat = await t.http.post(`${API}/conversations`).set(jeweler.auth).send({ designId: design.id, participantUserIds: [designer.id] }).expect(201);
    const text = JSON.stringify(chat.body.data);
    expect(text).not.toContain(designer.email);
  });

  it('a request to many jewelers at once is off unless switched on', async () => {
    const designer = await registerVerified(t);
    const design = await createPublishedDesign(t, designer);
    await createPublishedJeweler(t);
    const res = await t.http.post(`${API}/atelier/requests`).set(designer.auth).send({ designId: design.id, mode: 'BROADCAST', handoffConsent: true }).expect(403);
    expect(res.body.code).toBe('BROADCAST_DISABLED');
  });
});
