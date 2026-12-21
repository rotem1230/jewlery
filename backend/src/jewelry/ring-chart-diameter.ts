import type { PrismaService } from '../database/prisma.service';

/** Mean inner diameter of the design's ring size in the size chart, when the chart has it. */
export async function ringChartDiameter(prisma: PrismaService, itemTypeId: string, parameters: unknown): Promise<number | null> {
  const size = (parameters as { size?: { standard?: unknown; sizeCode?: unknown } } | null)?.size;
  if (typeof size?.standard !== 'string' || typeof size?.sizeCode !== 'string') return null;
  const row = await prisma.sizeChart.findFirst({
    where: { itemTypeId, standard: size.standard, sizeCode: size.sizeCode, isActive: true },
    select: { diameterMinMm: true, diameterMaxMm: true },
  });
  const min = row?.diameterMinMm != null ? Number(row.diameterMinMm) : null;
  const max = row?.diameterMaxMm != null ? Number(row.diameterMaxMm) : null;
  if (min != null && max != null) return (min + max) / 2;
  return min ?? max;
}
