import type { BoardDocument, BoardItem, ShapeItem, StrokeItem } from '@shared/types'
import { getBoardContentBounds, getItemBounds, getSelectionBounds, type Point } from './boardGeometry'

export const PAPER_COLOR = '#fffdf8'
const GRID_COLOR = '#e8e2d7'
const INK_ACCENT = '#1b6b63'

export interface BoardView {
  zoom: number
  panX: number
  panY: number
}

export interface BoardExtras {
  previewStroke?: StrokeItem | null
  previewShape?: ShapeItem | null
  lasso?: Point[] | null
  selectedIds?: ReadonlySet<string> | null
}

export function drawBackground(
  ctx: CanvasRenderingContext2D,
  background: BoardDocument['background'],
  width: number,
  height: number,
  view: BoardView
): void {
  if (background === 'blank') return
  ctx.save()
  ctx.strokeStyle = GRID_COLOR
  ctx.lineWidth = 1
  if (background === 'grid') {
    const spacing = 28 * view.zoom
    const offsetX = ((view.panX % spacing) + spacing) % spacing
    const offsetY = ((view.panY % spacing) + spacing) % spacing
    ctx.beginPath()
    for (let x = offsetX; x <= width; x += spacing) {
      const px = Math.round(x) + 0.5
      ctx.moveTo(px, 0)
      ctx.lineTo(px, height)
    }
    for (let y = offsetY; y <= height; y += spacing) {
      const py = Math.round(y) + 0.5
      ctx.moveTo(0, py)
      ctx.lineTo(width, py)
    }
    ctx.stroke()
  } else {
    const spacing = 34 * view.zoom
    const offsetY = ((view.panY % spacing) + spacing) % spacing
    ctx.beginPath()
    for (let y = offsetY; y <= height; y += spacing) {
      const py = Math.round(y) + 0.5
      ctx.moveTo(0, py)
      ctx.lineTo(width, py)
    }
    ctx.stroke()
  }
  ctx.restore()
}

function pressureWidthFactor(tool: StrokeItem['tool'], pressure: number): number {
  if (tool === 'pen') return 0.32 + 0.88 * pressure
  if (tool === 'pencil') return 0.5 + 0.55 * pressure
  return 0.85 + 0.15 * pressure
}

function tracePath(ctx: CanvasRenderingContext2D, points: StrokeItem['points']): void {
  if (points.length === 0) return
  ctx.beginPath()
  ctx.moveTo(points[0].x, points[0].y)
  if (points.length === 2) {
    ctx.lineTo(points[1].x, points[1].y)
    return
  }
  // 以相邻点的中点作为曲线端点、原点作为控制点，得到平滑且经过中点的曲线；
  // 鼠标/触控笔采样点较稀时也不会出现折线感。
  for (let i = 1; i < points.length - 1; i += 1) {
    const current = points[i]
    const next = points[i + 1]
    ctx.quadraticCurveTo(current.x, current.y, (current.x + next.x) / 2, (current.y + next.y) / 2)
  }
  const last = points[points.length - 1]
  ctx.lineTo(last.x, last.y)
}

function drawStroke(ctx: CanvasRenderingContext2D, item: StrokeItem): void {
  if (item.points.length === 0) return
  ctx.save()
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  const constantWidth = item.tool === 'highlighter' || item.tool === 'eraser'
  if (item.tool === 'eraser') {
    ctx.globalCompositeOperation = 'destination-out'
    ctx.globalAlpha = 1
    ctx.strokeStyle = '#000000'
    ctx.fillStyle = '#000000'
  } else {
    ctx.globalCompositeOperation = 'source-over'
    ctx.globalAlpha = item.opacity
    ctx.strokeStyle = item.color
    ctx.fillStyle = item.color
  }
  if (constantWidth) {
    ctx.lineWidth = item.size
    if (item.points.length === 1) {
      ctx.beginPath()
      ctx.arc(item.points[0].x, item.points[0].y, item.size / 2, 0, Math.PI * 2)
      ctx.fill()
    } else {
      tracePath(ctx, item.points)
      ctx.stroke()
    }
    ctx.restore()
    return
  }
  if (item.points.length === 1) {
    const radius = (item.size * pressureWidthFactor(item.tool, item.points[0].p)) / 2
    ctx.beginPath()
    ctx.arc(item.points[0].x, item.points[0].y, Math.max(0.5, radius), 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
    return
  }
  let startPoint: { x: number; y: number } = item.points[0]
  for (let i = 1; i < item.points.length; i += 1) {
    const previous = item.points[i - 1]
    const current = item.points[i]
    const next = item.points[i + 1]
    const endPoint = next
      ? { x: (current.x + next.x) / 2, y: (current.y + next.y) / 2 }
      : current
    ctx.beginPath()
    ctx.lineWidth = Math.max(
      0.45,
      (item.size * (pressureWidthFactor(item.tool, previous.p) + pressureWidthFactor(item.tool, current.p))) / 2
    )
    ctx.moveTo(startPoint.x, startPoint.y)
    ctx.quadraticCurveTo(current.x, current.y, endPoint.x, endPoint.y)
    ctx.stroke()
    startPoint = endPoint
  }
  ctx.restore()
}

function drawArrowHead(
  ctx: CanvasRenderingContext2D,
  fromX: number,
  fromY: number,
  tipX: number,
  tipY: number,
  size: number
): void {
  const angle = Math.atan2(tipY - fromY, tipX - fromX)
  const head = Math.max(10, size * 3.8)
  ctx.beginPath()
  ctx.moveTo(tipX, tipY)
  ctx.lineTo(tipX - head * Math.cos(angle - 0.48), tipY - head * Math.sin(angle - 0.48))
  ctx.moveTo(tipX, tipY)
  ctx.lineTo(tipX - head * Math.cos(angle + 0.48), tipY - head * Math.sin(angle + 0.48))
  ctx.stroke()
}

function drawShape(ctx: CanvasRenderingContext2D, item: ShapeItem): void {
  ctx.save()
  ctx.globalCompositeOperation = 'source-over'
  ctx.globalAlpha = 1
  ctx.strokeStyle = item.color
  ctx.fillStyle = item.color
  ctx.lineWidth = item.size
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  const left = Math.min(item.x1, item.x2)
  const right = Math.max(item.x1, item.x2)
  const top = Math.min(item.y1, item.y2)
  const bottom = Math.max(item.y1, item.y2)
  switch (item.shape) {
    case 'line':
      ctx.beginPath()
      ctx.moveTo(item.x1, item.y1)
      ctx.lineTo(item.x2, item.y2)
      ctx.stroke()
      break
    case 'arrow':
      ctx.beginPath()
      ctx.moveTo(item.x1, item.y1)
      ctx.lineTo(item.x2, item.y2)
      ctx.stroke()
      drawArrowHead(ctx, item.x1, item.y1, item.x2, item.y2, item.size)
      break
    case 'rect':
      ctx.strokeRect(left, top, right - left, bottom - top)
      break
    case 'circle':
      ctx.beginPath()
      ctx.ellipse((left + right) / 2, (top + bottom) / 2, (right - left) / 2, (bottom - top) / 2, 0, 0, Math.PI * 2)
      ctx.stroke()
      break
    case 'triangle':
      ctx.beginPath()
      ctx.moveTo((left + right) / 2, top)
      ctx.lineTo(right, bottom)
      ctx.lineTo(left, bottom)
      ctx.closePath()
      ctx.stroke()
      break
    case 'axes': {
      const originX = item.x1
      const originY = item.y1
      const xEnd = item.x2
      const yEnd = item.y2
      ctx.beginPath()
      ctx.moveTo(originX, originY)
      ctx.lineTo(xEnd, originY)
      ctx.moveTo(originX, originY)
      ctx.lineTo(originX, yEnd)
      ctx.stroke()
      drawArrowHead(ctx, originX, originY, xEnd, originY, item.size)
      drawArrowHead(ctx, originX, originY, originX, yEnd, item.size)
      // Light tick marks and axis labels.
      const tickSize = Math.max(5, item.size * 2.2)
      ctx.lineWidth = Math.max(1, item.size * 0.65)
      for (let step = 1; step <= 4; step += 1) {
        const ratio = step / 5
        const tx = originX + (xEnd - originX) * ratio
        const ty = originY + (yEnd - originY) * ratio
        ctx.beginPath()
        ctx.moveTo(tx, originY - tickSize / 2)
        ctx.lineTo(tx, originY + tickSize / 2)
        ctx.moveTo(originX - tickSize / 2, ty)
        ctx.lineTo(originX + tickSize / 2, ty)
        ctx.stroke()
      }
      ctx.font = 'italic 15px Georgia, "Times New Roman", serif'
      ctx.textBaseline = 'middle'
      ctx.textAlign = 'center'
      const xDir = Math.sign(xEnd - originX) || 1
      const yDir = Math.sign(yEnd - originY) || 1
      ctx.fillText('x', xEnd + 13 * xDir, originY + 10 * yDir)
      ctx.fillText('y', originX + 13 * xDir, yEnd - 11 * yDir)
      ctx.fillText('O', originX - 12 * xDir, originY + 12 * yDir)
      break
    }
    default:
      break
  }
  ctx.restore()
}

function drawText(ctx: CanvasRenderingContext2D, item: Extract<BoardItem, { type: 'text' }>): void {
  ctx.save()
  ctx.globalAlpha = 1
  ctx.fillStyle = item.color
  ctx.textAlign = 'left'
  ctx.textBaseline = 'top'
  ctx.font = `${item.fontSize}px "Microsoft YaHei UI", "Microsoft YaHei", "PingFang SC", "Noto Sans SC", sans-serif`
  item.text.split('\n').forEach((line, index) => {
    ctx.fillText(line, item.x, item.y + index * item.fontSize * 1.42)
  })
  ctx.restore()
}

function drawImageItem(
  ctx: CanvasRenderingContext2D,
  item: Extract<BoardItem, { type: 'image' }>,
  images: Map<string, HTMLImageElement>
): void {
  const image = images.get(item.src)
  if (image && image.complete && image.naturalWidth > 0) {
    ctx.drawImage(image, item.x, item.y, item.width, item.height)
    return
  }
  ctx.save()
  ctx.fillStyle = 'rgba(255, 253, 248, 0.9)'
  ctx.strokeStyle = '#cfc6b5'
  ctx.lineWidth = 1
  ctx.setLineDash([5, 4])
  ctx.fillRect(item.x, item.y, item.width, item.height)
  ctx.strokeRect(item.x, item.y, item.width, item.height)
  ctx.setLineDash([])
  ctx.fillStyle = '#7a7468'
  ctx.font = '14px "Microsoft YaHei UI", sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(item.kind === 'latex' ? '公式载入中…' : '图片载入中…', item.x + item.width / 2, item.y + item.height / 2)
  ctx.restore()
}

function drawItem(ctx: CanvasRenderingContext2D, item: BoardItem, images: Map<string, HTMLImageElement>): void {
  switch (item.type) {
    case 'stroke':
      drawStroke(ctx, item)
      break
    case 'shape':
      drawShape(ctx, item)
      break
    case 'text':
      drawText(ctx, item)
      break
    case 'image':
      drawImageItem(ctx, item, images)
      break
    default:
      break
  }
}

function drawSelectionOverlay(
  ctx: CanvasRenderingContext2D,
  items: BoardItem[],
  selectedIds: ReadonlySet<string>,
  zoom: number
): void {
  const bounds = getSelectionBounds(items, selectedIds)
  if (!bounds) return
  ctx.save()
  ctx.strokeStyle = INK_ACCENT
  ctx.lineWidth = 1.4 / zoom
  ctx.setLineDash([7 / zoom, 4 / zoom])
  ctx.strokeRect(bounds.x, bounds.y, bounds.width, bounds.height)
  ctx.setLineDash([])
  const handle = 6 / zoom
  ctx.fillStyle = '#ffffff'
  for (const [x, y] of [
    [bounds.x, bounds.y],
    [bounds.x + bounds.width, bounds.y],
    [bounds.x + bounds.width, bounds.y + bounds.height],
    [bounds.x, bounds.y + bounds.height]
  ]) {
    ctx.fillRect(x - handle / 2, y - handle / 2, handle, handle)
    ctx.strokeRect(x - handle / 2, y - handle / 2, handle, handle)
  }
  ctx.restore()
}

export function paintBoard(
  ctx: CanvasRenderingContext2D,
  doc: BoardDocument,
  width: number,
  height: number,
  pixelRatio: number,
  view: BoardView,
  images: Map<string, HTMLImageElement>,
  extras: BoardExtras = {}
): void {
  ctx.save()
  ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0)
  ctx.globalCompositeOperation = 'source-over'
  ctx.globalAlpha = 1
  ctx.fillStyle = PAPER_COLOR
  ctx.fillRect(0, 0, width, height)
  drawBackground(ctx, doc.background, width, height, view)

  ctx.setTransform(pixelRatio * view.zoom, 0, 0, pixelRatio * view.zoom, pixelRatio * view.panX, pixelRatio * view.panY)
  for (const item of doc.items) drawItem(ctx, item, images)
  if (extras.previewStroke) drawStroke(ctx, extras.previewStroke)
  if (extras.previewShape) drawShape(ctx, extras.previewShape)

  if (extras.lasso && extras.lasso.length > 1) {
    ctx.save()
    ctx.beginPath()
    ctx.moveTo(extras.lasso[0].x, extras.lasso[0].y)
    for (let i = 1; i < extras.lasso.length; i += 1) ctx.lineTo(extras.lasso[i].x, extras.lasso[i].y)
    ctx.closePath()
    ctx.fillStyle = 'rgba(27, 107, 99, 0.09)'
    ctx.fill()
    ctx.strokeStyle = INK_ACCENT
    ctx.lineWidth = 1.4 / view.zoom
    ctx.setLineDash([6 / view.zoom, 4 / view.zoom])
    ctx.stroke()
    ctx.restore()
  }
  if (extras.selectedIds && extras.selectedIds.size > 0) {
    drawSelectionOverlay(ctx, doc.items, extras.selectedIds, view.zoom)
  }
  ctx.restore()
}

export interface BoardExportLayout {
  width: number
  height: number
  panX: number
  panY: number
  pixelScale: number
}

export function getBoardExportLayout(doc: BoardDocument): BoardExportLayout {
  const content = getBoardContentBounds(doc.items)
  if (!content) {
    return { width: 1200, height: 800, panX: 36, panY: 36, pixelScale: 1.5 }
  }
  const padding = 48
  const rawWidth = Math.max(360, content.width + padding * 2)
  const rawHeight = Math.max(280, content.height + padding * 2)
  const maxSide = 8000
  const maxArea = 32_000_000
  const pixelScale = Math.min(2, maxSide / rawWidth, maxSide / rawHeight, Math.sqrt(maxArea / (rawWidth * rawHeight)))
  return {
    width: rawWidth,
    height: rawHeight,
    panX: -content.x + padding,
    panY: -content.y + padding,
    pixelScale: Math.max(0.2, pixelScale)
  }
}

export function exportBoardToPng(doc: BoardDocument, images: Map<string, HTMLImageElement>): { dataUrl: string; width: number; height: number } {
  const layout = getBoardExportLayout(doc)
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(layout.width * layout.pixelScale))
  canvas.height = Math.max(1, Math.round(layout.height * layout.pixelScale))
  const context = canvas.getContext('2d')
  if (!context) throw new Error('无法创建导出画布')
  paintBoard(
    context,
    doc,
    layout.width,
    layout.height,
    layout.pixelScale,
    { zoom: 1, panX: layout.panX, panY: layout.panY },
    images,
    {}
  )
  const dataUrl = canvas.toDataURL('image/png')
  return { dataUrl, width: canvas.width, height: canvas.height }
}

export function dummyMeasureBounds(items: BoardItem[]): ReturnType<typeof getBoardContentBounds> {
  return getBoardContentBounds(items)
}

export function boundsForItem(item: BoardItem): ReturnType<typeof getItemBounds> {
  return getItemBounds(item)
}
