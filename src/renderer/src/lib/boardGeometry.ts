import type { BoardDocument, BoardItem, ShapeItem, ShapeKind, StrokeItem } from '@shared/types'

export interface Bounds {
  x: number
  y: number
  width: number
  height: number
}

export interface Point {
  x: number
  y: number
}

function textLineWidth(line: string, fontSize: number): number {
  let units = 0
  for (const char of Array.from(line)) {
    units += /[\u2e80-\uffff]/.test(char) ? 1 : 0.62
  }
  return units * fontSize
}

export function getItemBounds(item: BoardItem): Bounds {
  if (item.type === 'stroke') {
    let minX = Infinity
    let minY = Infinity
    let maxX = -Infinity
    let maxY = -Infinity
    for (const point of item.points) {
      minX = Math.min(minX, point.x)
      minY = Math.min(minY, point.y)
      maxX = Math.max(maxX, point.x)
      maxY = Math.max(maxY, point.y)
    }
    const margin = item.size + 2
    return {
      x: minX - margin,
      y: minY - margin,
      width: Math.max(1, maxX - minX + margin * 2),
      height: Math.max(1, maxY - minY + margin * 2)
    }
  }
  if (item.type === 'shape') {
    const margin = item.size + (item.shape === 'arrow' || item.shape === 'axes' ? 26 : 6)
    const minX = Math.min(item.x1, item.x2) - margin
    const minY = Math.min(item.y1, item.y2) - margin
    const maxX = Math.max(item.x1, item.x2) + margin
    const maxY = Math.max(item.y1, item.y2) + margin
    return { x: minX, y: minY, width: maxX - minX, height: maxY - minY }
  }
  if (item.type === 'text') {
    const lines = item.text.split('\n')
    const width = Math.max(12, ...lines.map((line) => textLineWidth(line, item.fontSize)))
    return {
      x: item.x - 4,
      y: item.y - 2,
      width: width + 8,
      height: Math.max(1, lines.length) * item.fontSize * 1.42 + 4
    }
  }
  return { x: item.x, y: item.y, width: item.width, height: item.height }
}

export function unionBounds(boundsList: Bounds[]): Bounds | null {
  if (boundsList.length === 0) return null
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const bounds of boundsList) {
    minX = Math.min(minX, bounds.x)
    minY = Math.min(minY, bounds.y)
    maxX = Math.max(maxX, bounds.x + bounds.width)
    maxY = Math.max(maxY, bounds.y + bounds.height)
  }
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY }
}

export function getSelectionBounds(items: BoardItem[], selectedIds: ReadonlySet<string>): Bounds | null {
  return unionBounds(items.filter((item) => selectedIds.has(item.id)).map(getItemBounds))
}

export function getBoardContentBounds(items: BoardItem[]): Bounds | null {
  return unionBounds(items.map(getItemBounds))
}

export function pointInBounds(point: Point, bounds: Bounds, pad = 0): boolean {
  return (
    point.x >= bounds.x - pad &&
    point.x <= bounds.x + bounds.width + pad &&
    point.y >= bounds.y - pad &&
    point.y <= bounds.y + bounds.height + pad
  )
}

function isOnSegment(point: Point, a: Point, b: Point): boolean {
  const cross = (point.y - a.y) * (b.x - a.x) - (point.x - a.x) * (b.y - a.y)
  if (Math.abs(cross) > 1e-7) return false
  return (
    point.x >= Math.min(a.x, b.x) - 1e-7 &&
    point.x <= Math.max(a.x, b.x) + 1e-7 &&
    point.y >= Math.min(a.y, b.y) - 1e-7 &&
    point.y <= Math.max(a.y, b.y) + 1e-7
  )
}

export function pointInPolygon(point: Point, polygon: Point[]): boolean {
  if (polygon.length < 3) return false
  let inside = false
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i]
    const b = polygon[j]
    if (isOnSegment(point, a, b)) return true
    const intersects =
      a.y > point.y !== b.y > point.y &&
      point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y) + a.x
    if (intersects) inside = !inside
  }
  return inside
}

function orientation(a: Point, b: Point, c: Point): number {
  return (b.y - a.y) * (c.x - b.x) - (b.x - a.x) * (c.y - b.y)
}

function segmentsIntersect(a: Point, b: Point, c: Point, d: Point): boolean {
  const o1 = orientation(a, b, c)
  const o2 = orientation(a, b, d)
  const o3 = orientation(c, d, a)
  const o4 = orientation(c, d, b)
  if (((o1 > 0 && o2 < 0) || (o1 < 0 && o2 > 0)) && ((o3 > 0 && o4 < 0) || (o3 < 0 && o4 > 0))) return true
  if (Math.abs(o1) < 1e-7 && isOnSegment(c, a, b)) return true
  if (Math.abs(o2) < 1e-7 && isOnSegment(d, a, b)) return true
  if (Math.abs(o3) < 1e-7 && isOnSegment(a, c, d)) return true
  return Math.abs(o4) < 1e-7 && isOnSegment(b, c, d)
}

export function itemIntersectsPolygon(item: BoardItem, polygon: Point[]): boolean {
  if (polygon.length < 3) return false
  const bounds = getItemBounds(item)
  const corners: Point[] = [
    { x: bounds.x, y: bounds.y },
    { x: bounds.x + bounds.width, y: bounds.y },
    { x: bounds.x + bounds.width, y: bounds.y + bounds.height },
    { x: bounds.x, y: bounds.y + bounds.height },
    { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 }
  ]
  if (corners.some((corner) => pointInPolygon(corner, polygon))) return true
  if (polygon.some((point) => pointInBounds(point, bounds))) return true
  for (let i = 0; i < 4; i += 1) {
    const a = corners[i]
    const b = corners[(i + 1) % 4]
    for (let j = 0; j < polygon.length; j += 1) {
      const c = polygon[j]
      const d = polygon[(j + 1) % polygon.length]
      if (segmentsIntersect(a, b, c, d)) return true
    }
  }
  return false
}

export function itemsInLasso(items: BoardItem[], polygon: Point[]): string[] {
  if (polygon.length < 3) return []
  return items.filter((item) => itemIntersectsPolygon(item, polygon)).map((item) => item.id)
}

export function hitTestTopmost(items: BoardItem[], point: Point, pad = 4): string | null {
  for (let i = items.length - 1; i >= 0; i -= 1) {
    const item = items[i]
    if (item.type === 'stroke' || item.type === 'shape') {
      if (pointInBounds(point, getItemBounds(item), pad)) return item.id
    } else if (pointInBounds(point, getItemBounds(item), pad)) {
      return item.id
    }
  }
  return null
}

export function translateItem<T extends BoardItem>(item: T, dx: number, dy: number): T {
  if (item.type === 'stroke') {
    return {
      ...item,
      points: item.points.map((point) => ({ ...point, x: point.x + dx, y: point.y + dy }))
    }
  }
  if (item.type === 'shape') {
    return { ...item, x1: item.x1 + dx, y1: item.y1 + dy, x2: item.x2 + dx, y2: item.y2 + dy }
  }
  return { ...item, x: item.x + dx, y: item.y + dy }
}

export function constrainShapeEndpoint(
  shape: ShapeKind,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  constrain: boolean
): Point {
  if (!constrain || shape === 'axes') return { x: x2, y: y2 }
  const dx = x2 - x1
  const dy = y2 - y1
  if (shape === 'line' || shape === 'arrow') {
    const length = Math.hypot(dx, dy)
    const angle = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4)
    return { x: x1 + Math.cos(angle) * length, y: y1 + Math.sin(angle) * length }
  }
  const side = Math.max(Math.abs(dx), Math.abs(dy))
  return { x: x1 + (dx < 0 ? -side : side), y: y1 + (dy < 0 ? -side : side) }
}

export function isStrokeLike(item: BoardItem): item is StrokeItem {
  return item.type === 'stroke'
}

export function isShapeLike(item: BoardItem): item is ShapeItem {
  return item.type === 'shape'
}

export function boundsCorners(bounds: Bounds): Point[] {
  return [
    { x: bounds.x, y: bounds.y },
    { x: bounds.x + bounds.width, y: bounds.y },
    { x: bounds.x + bounds.width, y: bounds.y + bounds.height },
    { x: bounds.x, y: bounds.y + bounds.height }
  ]
}
