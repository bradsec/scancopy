export const SCAN_AREA_KEY = "scan-area-v1";

export const SCAN_AREAS = ["1/1", "2/3", "1/2", "1/4"] as const;
export type ScanArea = typeof SCAN_AREAS[number];
export type ScanAreas = { barcode: ScanArea; text: ScanArea };

const valid = (value: unknown): value is ScanArea => SCAN_AREAS.includes(value as ScanArea);

export function nextScanArea(area: ScanArea): ScanArea {
  return SCAN_AREAS[(SCAN_AREAS.indexOf(area) + 1) % SCAN_AREAS.length];
}

export function readScanAreas(storage: Pick<Storage, "getItem" | "setItem" | "removeItem">): ScanAreas {
  let saved: unknown;
  try {
    saved = JSON.parse(storage.getItem(SCAN_AREA_KEY) ?? "null");
  } catch {
    saved = null;
  }
  const values = saved && typeof saved === "object" ? saved as Record<string, unknown> : {};
  const areas: ScanAreas = {
    barcode: valid(values.barcode) ? values.barcode : "1/1",
    text: valid(values.text) ? values.text : "1/4",
  };
  const old = storage.getItem("barcode-narrow-v1");
  if (old === "true" && !valid(values.barcode)) {
    areas.barcode = "1/4";
    storage.setItem(SCAN_AREA_KEY, JSON.stringify(areas));
  }
  if (old !== null) storage.removeItem("barcode-narrow-v1");
  return areas;
}
