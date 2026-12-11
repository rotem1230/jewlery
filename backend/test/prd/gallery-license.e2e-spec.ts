import { API, createTestApp, TestApp } from '../utils/test-app';
import { createDraftDesign, registerVerified } from '../utils/factories';

/**
 * Publishing asks for the gallery licence each time (the client's QA 03.01, message 09.18): the
 * design is published only with it accepted, and the acceptance is kept with the design, its
 * version, the terms version in force, the time and where from.
 */
describe('gallery licence on publishing', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await createTestApp();
  });

  afterAll(async () => {
    await t.close();
  });

  it('not published without it; published with it, and kept per design version', async () => {
    const owner = await registerVerified(t);
    const design = await createDraftDesign(t, owner);
    const refused = await t.http.post(`${API}/designs/${design.id}/transition`).set(owner.auth).send({ toStatus: 'PUBLISHED' }).expect(400);
    expect(refused.body.code).toBe('GALLERY_LICENSE_REQUIRED');
    await t.http.post(`${API}/designs/${design.id}/transition`).set(owner.auth).send({ toStatus: 'PUBLISHED', acceptGalleryLicense: false }).expect(400);
    expect((await t.prisma.design.findUniqueOrThrow({ where: { id: design.id } })).status).toBe('DRAFT');

    const published = await t.http
      .post(`${API}/designs/${design.id}/transition`)
      .set(owner.auth)
      .set('User-Agent', 'MyJewel-test')
      .send({ toStatus: 'PUBLISHED', acceptGalleryLicense: true })
      .expect(201);
    const kept = await t.prisma.userConsent.findMany({ where: { userId: owner.id, kind: 'GALLERY_LICENSE' } });
    expect(kept).toHaveLength(1);
    expect(kept[0]).toMatchObject({ granted: true, subject: design.id, subjectVersion: published.body.data.version, source: 'publish', userAgent: 'MyJewel-test' });

    // Back to the drafts and published again: asked again, kept again (another version).
    await t.http.post(`${API}/designs/${design.id}/transition`).set(owner.auth).send({ toStatus: 'ARCHIVED' }).expect(201);
    await t.http.post(`${API}/designs/${design.id}/transition`).set(owner.auth).send({ toStatus: 'DRAFT' }).expect(201);
    await t.http.post(`${API}/designs/${design.id}/transition`).set(owner.auth).send({ toStatus: 'PUBLISHED' }).expect(400);
    await t.http.post(`${API}/designs/${design.id}/transition`).set(owner.auth).send({ toStatus: 'PUBLISHED', acceptGalleryLicense: true }).expect(201);
    expect(await t.prisma.userConsent.count({ where: { userId: owner.id, kind: 'GALLERY_LICENSE', subject: design.id } })).toBe(2);
  });

  it('other moves ask nothing', async () => {
    const owner = await registerVerified(t);
    const design = await createDraftDesign(t, owner);
    await t.http.post(`${API}/designs/${design.id}/transition`).set(owner.auth).send({ toStatus: 'ARCHIVED' }).expect(201);
  });
});
