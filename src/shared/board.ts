import type {
  BoardBackground,
  BoardDocument,
  BoardItem,
  BoardPoint,
  ImageItem,
  ShapeItem,
  StrokeItem,
  TextItem
} from './types'
import {
  MAX_BOARD_BYTES,
  MAX_BOARD_ITEMS,
  MAX_STROKE_POINTS
} from './catalog'

export function emptyBoard(background: BoardBackground = 'grid'): BoardDocument {
  return { schemaVersion: 1, background, items: [] }
}

export function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isFiniteNumber(value: unknown, min = -100000, max = 100000): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max
}

function validColor(value: unknown): value is string {
  return typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value)
}

function validImageSrc(value: unknown): value is string {
  return typeof value === 'string' && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=\r\n]+$/.test(value)
}

function validatePoint(point: unknown): point is BoardPoint {
  if (!isPlainRecord(point)) return false
  return isFiniteNumber(point.x) && isFiniteNumber(point.y) && isFiniteNumber(point.p, 0, 1)
}

function validateItem(item: unknown): item is BoardItem {
  if (!isPlainRecord(item) || typeof item.id !== 'string' || item.id.length > 80) return false
  switch (item.type) {
    case 'stroke': {
      if (!['pencil', 'pen', 'highlighter', 'eraser'].includes(String(item.tool))) return false
      if (!Array.isArray(item.points) || item.points.length === 0 || item.points.length > MAX_STROKE_POINTS) return false
      if (!validColor(item.color)) return false
      if (!isFiniteNumber(item.size, 0.5, 96) || !isFiniteNumber(item.opacity, 0.01, 1)) return false
      return item.points.every(validatePoint)
    }
    case 'shape': {
      if (!['line', 'arrow', 'rect', 'circle', 'triangle', 'axes'].includes(String(item.shape))) return false
      if (!validColor(item.color) || !isFiniteNumber(item.size, 0.5, 96)) return false
      return (
        isFiniteNumber(item.x1) &&
        isFiniteNumber(item.y1) &&
        isFiniteNumber(item.x2) &&
        isFiniteNumber(item.y2)
      )
    }
    case 'text': {
      return (
        isFiniteNumber(item.x) &&
        isFiniteNumber(item.y) &&
        typeof item.text === 'string' &&
        item.text.length > 0 &&
        item.text.length <= 2000 &&
        validColor(item.color) &&
        isFiniteNumber(item.fontSize, 8, 160)
      )
    }
    case 'image': {
      return (
        isFiniteNumber(item.x) &&
        isFiniteNumber(item.y) &&
        isFiniteNumber(item.width, 1, 100000) &&
        isFiniteNumber(item.height, 1, 100000) &&
        validImageSrc(item.src) &&
        ['upload', 'screenshot', 'latex'].includes(String(item.kind)) &&
        typeof item.alt === 'string' &&
        item.alt.length <= 200
      )
    }
    default:
      return false
  }
}

export function validateBoardDocument(value: unknown): string | null {
  if (!isPlainRecord(value)) return '画板数据必须是对象'
  if (value.schemaVersion !== 1) return '不支持的画板数据版本'
  if (!['blank', 'grid', 'lines'].includes(String(value.background))) return '不支持的画板背景'
  if (!Array.isArray(value.items)) return '画板 items 必须是数组'
  if (value.items.length > MAX_BOARD_ITEMS) return '画板元素过多'
  let totalPoints = 0
  for (const item of value.items) {
    if (!validateItem(item)) return '画板元素字段不合法'
    if (item.type === 'stroke') totalPoints += item.points.length
  }
  if (totalPoints > 250000) return '画板笔迹点过多'
  let size = 0
  try {
    size = new TextEncoder().encode(JSON.stringify(value)).byteLength
  } catch {
    return '画板数据无法序列化'
  }
  if (size > MAX_BOARD_BYTES) return '画板数据超过 24MB，请减少图片或笔迹'
  return null
}

export function cloneBoard(board: BoardDocument): BoardDocument {
  // Board payloads are plain JSON data. JSON cloning also works when Vue passes
  // a reactive proxy to a component prop (structuredClone rejects proxies).
  return JSON.parse(JSON.stringify(board)) as BoardDocument
}

export function isStrokeItem(item: BoardItem): item is StrokeItem {
  return item.type === 'stroke'
}

export function isShapeItem(item: BoardItem): item is ShapeItem {
  return item.type === 'shape'
}

export function isTextItem(item: BoardItem): item is TextItem {
  return item.type === 'text'
}

export function isImageItem(item: BoardItem): item is ImageItem {
  return item.type === 'image'
}
