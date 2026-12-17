import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';
import { PREVIEW_RENDER_VERSION } from './design-preview.service';

/** Every design's picture is drawn again when the pictures change (the client notes of 7.12). */
describe('preview pictures follow the renderer', () => {
  it('the renderer version is 5: the heads, loops and mirrored earrings of the notes of 17.12', () => {
    expect(PREVIEW_RENDER_VERSION).toBe(5);
  });

  it("each version past the first has a migration that clears every design's picture version", () => {
    const dir = join(__dirname, '../../prisma/migrations');
    const clearing = readdirSync(dir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .filter((entry) => /UPDATE "designs" SET "previewVersion" = NULL WHERE "previewVersion" IS NOT NULL;/.test(readFileSync(join(dir, entry.name, 'migration.sql'), 'utf8')));
    expect(clearing).toHaveLength(PREVIEW_RENDER_VERSION - 1);
  });
});
