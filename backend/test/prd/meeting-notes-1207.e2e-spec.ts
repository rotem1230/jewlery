import { API, createTestApp, TestApp } from '../utils/test-app';
import { createDraftDesign, createPublishedDesign, registerVerified } from '../utils/factories';

/**
 * The client meeting of 7.12.2026, note 8: "my designs" gets a "jewelry I finished" tab — drafts
 * whose designer tapped "continue to the design details" at the end of the studio, and has not
 * published yet. The design stays a draft; it is marked finished (finishedAt).
 */
describe('meeting of 7.12: finished designs', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await createTestApp();
  });

  afterAll(async () => {
    await t.close();
  });

  const finish = (id: string, auth: Record<string, string>) => t.http.post(`${API}/designs/${id}/finish`).set(auth);
  const list = (auth: Record<string, string>, query: string) => t.http.get(`${API}/designs?${query}`).set(auth).expect(200);
  const ids = (res: { body: { data: { items: Array<{ id: string }> } } }) => res.body.data.items.map((d) => d.id).sort();

  it('finishing a draft marks it finished: it stays a draft, at the same version', async () => {
    const owner = await registerVerified(t);
    const design = await createDraftDesign(t, owner);
    const before = await t.prisma.design.findUniqueOrThrow({ where: { id: design.id } });

    const res = await finish(design.id, owner.auth).expect(201);
    expect(res.body.data).toEqual(expect.objectContaining({ id: design.id, status: 'DRAFT', version: before.version }));
    expect(typeof res.body.data.finishedAt).toBe('string');

    const row = await t.prisma.design.findUniqueOrThrow({ where: { id: design.id } });
    expect(row.finishedAt).toBeInstanceOf(Date);
    expect(row.status).toBe('DRAFT');
    const audit = await t.prisma.auditLog.findFirst({ where: { entityId: design.id, action: 'design.finish' } });
    expect(audit).not.toBeNull();
  });

  it('finishing again keeps the first time (a retry or a second visit changes nothing)', async () => {
    const owner = await registerVerified(t);
    const design = await createDraftDesign(t, owner);
    const first = await finish(design.id, owner.auth).expect(201);
    const second = await finish(design.id, owner.auth).expect(201);
    expect(second.body.data.finishedAt).toBe(first.body.data.finishedAt);
  });

  it('the list splits the drafts: finished, and still in the works; the counts tell both', async () => {
    const owner = await registerVerified(t);
    const done = await createDraftDesign(t, owner);
    const inWorks = await createDraftDesign(t, owner);
    await createPublishedDesign(t, owner);
    await finish(done.id, owner.auth).expect(201);

    const finished = await list(owner.auth, 'status=DRAFT&finished=true');
    expect(ids(finished)).toEqual([done.id]);
    const drafts = await list(owner.auth, 'status=DRAFT&finished=false');
    expect(ids(drafts)).toEqual([inWorks.id]);
    // Without the filter (older apps), every draft, as before.
    expect(ids(await list(owner.auth, 'status=DRAFT'))).toEqual([done.id, inWorks.id].sort());

    expect(finished.body.data.tabCounts).toEqual({ all: 3, drafts: 2, finished: 1, published: 1, completed: 0, archive: 0 });
  });

  it('"finished" takes only true or false', async () => {
    const owner = await registerVerified(t);
    await t.http.get(`${API}/designs?finished=yes`).set(owner.auth).expect(400);
  });

  it('only the owner finishes a design; a stranger, no one signed in, or a missing design are refused', async () => {
    const owner = await registerVerified(t);
    const stranger = await registerVerified(t);
    const design = await createDraftDesign(t, owner);
    await finish(design.id, stranger.auth).expect(403);
    await t.http.post(`${API}/designs/${design.id}/finish`).expect(401);
    await finish('00000000-0000-4000-8000-000000000000', owner.auth).expect(404);
    const row = await t.prisma.design.findUniqueOrThrow({ where: { id: design.id } });
    expect(row.finishedAt).toBeNull();
  });

  it('a design that is not a draft is not "finished" (it is published, completed or archived)', async () => {
    const owner = await registerVerified(t);
    const design = await createPublishedDesign(t, owner);
    const res = await finish(design.id, owner.auth).expect(409);
    expect(res.body.code ?? res.body.error?.code ?? JSON.stringify(res.body)).toContain('DESIGN_NOT_DRAFT');
  });

  it('moved back to the drafts, a design is in the works again; a copy starts in the works', async () => {
    const owner = await registerVerified(t);
    const design = await createDraftDesign(t, owner);
    await finish(design.id, owner.auth).expect(201);

    const copy = await t.http.post(`${API}/designs/${design.id}/duplicate`).set(owner.auth).expect(201);
    expect(copy.body.data.finishedAt).toBeNull();

    await t.http.post(`${API}/designs/${design.id}/transition`).set(owner.auth).send({ toStatus: 'ARCHIVED' }).expect(201);
    await t.http.post(`${API}/designs/${design.id}/transition`).set(owner.auth).send({ toStatus: 'DRAFT' }).expect(201);
    const row = await t.prisma.design.findUniqueOrThrow({ where: { id: design.id } });
    expect(row.finishedAt).toBeNull();
  });
});
