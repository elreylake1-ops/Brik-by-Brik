export type RoomScanImport = {
  version: 1
  areaSqm: number
  floorCount: number
  wallCount: number
  method: "roomplan-floor-bounds"
}

export function parseRoomScan(text: string): RoomScanImport | null {
  if (text.length > 10000) return null
  try {
    const value = JSON.parse(text) as Partial<RoomScanImport> | null
    if (!value || value.version !== 1 || value.method !== "roomplan-floor-bounds" ||
        typeof value.areaSqm !== "number" || !Number.isFinite(value.areaSqm) ||
        value.areaSqm <= 0 || value.areaSqm > 1000 ||
        !Number.isInteger(value.floorCount) || (value.floorCount ?? 0) < 1 || (value.floorCount ?? 0) > 100 ||
        !Number.isInteger(value.wallCount) || (value.wallCount ?? 0) < 0 || (value.wallCount ?? 0) > 500) return null
    return value as RoomScanImport
  } catch { return null }
}
