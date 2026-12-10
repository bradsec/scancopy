// Pure logic for the multi-code chooser: which codes count, their order,
// and where their markers go on screen.

export interface Point {
  x: number;
  y: number;
}

export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

interface Area {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface Located {
  rawValue: string;
  boundingBox: Area;
}

// Distinct codes whose centre lies inside the area, nearest the area centre
// first. Codes with the same value count once, as the instance nearest the
// centre, even when the instances report different formats.
export function codesInArea<T extends Located>(detections: readonly T[], area: Area): T[] {
  const cx = area.x + area.width / 2;
  const cy = area.y + area.height / 2;
  const nearest = new Map<string, { code: T; distance: number }>();
  for (const code of detections) {
    if (!code.rawValue) continue;
    const box = code.boundingBox;
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    if (x < area.x || x > area.x + area.width || y < area.y || y > area.y + area.height) continue;
    const distance = Math.hypot(x - cx, y - cy);
    const seen = nearest.get(code.rawValue);
    if (!seen || distance < seen.distance) nearest.set(code.rawValue, { code, distance });
  }
  return [...nearest.values()].sort((a, b) => a.distance - b.distance).map((entry) => entry.code);
}

// Maps media pixels to screen pixels for an element drawn with
// object-fit: cover inside `rect` (its on-screen box, CSS zoom included).
export function coverTransform(
  rect: { left: number; top: number; width: number; height: number },
  width: number,
  height: number,
): ((point: Point) => Point) | null {
  const scale = Math.max(rect.width / width, rect.height / height);
  if (!scale || !Number.isFinite(scale)) return null;
  const left = rect.left + (rect.width - width * scale) / 2;
  const top = rect.top + (rect.height - height * scale) / 2;
  return (point) => ({ x: left + point.x * scale, y: top + point.y * scale });
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

interface Rect {
  left: number;
  top: number;
  width: number;
  height: number;
}

// The part of a width x height media frame that shows inside `view`, in
// media pixels, when the media element is drawn with object-fit: cover in
// `media` (its on-screen box, CSS zoom included). Null when nothing shows.
export function visibleMediaArea(view: Rect, media: Rect, width: number, height: number): Area | null {
  const scale = Math.max(media.width / width, media.height / height);
  if (!scale || !Number.isFinite(scale)) return null;
  const left = media.left + (media.width - width * scale) / 2;
  const top = media.top + (media.height - height * scale) / 2;
  const x0 = clamp((view.left - left) / scale, 0, width);
  const x1 = clamp((view.left + view.width - left) / scale, 0, width);
  const y0 = clamp((view.top - top) / scale, 0, height);
  const y1 = clamp((view.top + view.height - top) / scale, 0, height);
  if (x1 <= x0 || y1 <= y0) return null;
  return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
}

export interface Marker {
  // Badge centre.
  badge: Point;
  // Tap target for the code, at least TARGET square.
  box: Box;
}

const BADGE_RADIUS = 16;
const EDGE_GAP = 8;
export const TARGET = 48;


// One marker per code outline (screen points). The badge sits on the corner
// nearest the top left, kept 8px inside the visible region. A badge whose
// 48px target overlaps an earlier one moves to its code's bottom-right
// corner; if that still overlaps, it stays there and the list rows remain
// the full path.
export function placeMarkers(shapes: readonly (readonly Point[])[], region: Box): Marker[] {
  const inset = EDGE_GAP + BADGE_RADIUS;
  const place = (point: Point): Point => ({
    x: clamp(point.x, region.left + inset, region.right - inset),
    y: clamp(point.y, region.top + inset, region.bottom - inset),
  });
  const overlaps = (a: Point, b: Point) => Math.abs(a.x - b.x) < TARGET && Math.abs(a.y - b.y) < TARGET;
  const markers: Marker[] = [];
  for (const points of shapes) {
    const xs = points.map((p) => p.x);
    const ys = points.map((p) => p.y);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
    const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
    const halfW = Math.max(TARGET, Math.max(...xs) - Math.min(...xs)) / 2;
    const halfH = Math.max(TARGET, Math.max(...ys) - Math.min(...ys)) / 2;
    const sum = (p: Point) => p.x + p.y;
    const near = points.reduce((a, b) => (sum(b) < sum(a) ? b : a));
    const far = points.reduce((a, b) => (sum(b) > sum(a) ? b : a));
    let badge = place(near);
    if (markers.some((m) => overlaps(m.badge, badge))) badge = place(far);
    markers.push({ badge, box: { left: cx - halfW, top: cy - halfH, right: cx + halfW, bottom: cy + halfH } });
  }
  return markers;
}
