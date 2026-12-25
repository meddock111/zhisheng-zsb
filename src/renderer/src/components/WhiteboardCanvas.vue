<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import {
  ArrowUpRight,
  Camera,
  ChartNoAxesColumn,
  Check,
  Circle,
  Download,
  Eraser,
  FileText,
  Highlighter,
  ImagePlus,
  Lasso,
  LoaderCircle,
  Lock,
  Minus,
  Pencil,
  PenLine,
  Redo2,
  RotateCcw,
  Sigma,
  Square,
  Trash2,
  Triangle,
  Type,
  Undo2,
  X,
  ZoomIn,
  ZoomOut
} from 'lucide-vue-next'
import {
  BOARD_BACKGROUND_LABEL,
  STROKE_TOOL_LABEL
} from '@shared/catalog'
import { cloneBoard, emptyBoard, validateBoardDocument } from '@shared/board'
import type {
  BoardBackground,
  BoardDocument,
  BoardItem,
  BoardPoint,
  ShapeItem,
  ShapeKind,
  StrokeItem,
  StrokeTool
} from '@shared/types'
import {
  constrainShapeEndpoint,
  getItemBounds,
  getSelectionBounds,
  hitTestTopmost,
  itemsInLasso,
  translateItem,
  type Point
} from '@/lib/boardGeometry'
import {
  exportBoardToPng,
  paintBoard
} from '@/lib/boardRender'
import { pngToPdfDataUrl } from '@/lib/boardPdf'
import { fileToDataUrl, loadImage, normalizeImageDataUrl } from '@/lib/imageTools'
import { renderLatexToPng } from '@/lib/latexImage'
import { clamp, friendlyError, makeId } from '@/lib/format'
import MathContent from './MathContent.vue'

type EditTool = StrokeTool | 'lasso' | ShapeKind
type Gesture = 'none' | 'draw' | 'shape' | 'lasso' | 'move'

interface HistorySnapshot {
  background: BoardBackground
  items: BoardItem[]
}

interface SaveStatePayload {
  state: 'saving' | 'saved' | 'error'
  at?: string
  message?: string
}

interface ToastPayload {
  type: 'info' | 'success' | 'warning' | 'error'
  message: string
}

const props = withDefaults(
  defineProps<{
    itemId: string
    initialBoard: BoardDocument
    locked: boolean
    fileBase: string
    palmRejection?: boolean
    saveHandler?: (board: BoardDocument) => Promise<{ revision: number; updatedAt: string }>
  }>(),
  { palmRejection: true }
)

const emit = defineEmits<{
  'board-change': [board: BoardDocument]
  'save-state': [payload: SaveStatePayload]
  toast: [payload: ToastPayload]
}>()

const PAPER = '#fffdf8'
const PALETTE = ['#1f2b2a', '#b84c3c', '#235fa3', '#2b7a58', '#8c5b35', '#7a4ea3', '#efc84a']
const SIZE_PRESETS = [2, 4, 8, 14]
const BRUSH_TOOLS: StrokeTool[] = ['pencil', 'pen', 'highlighter', 'eraser']
const SHAPE_TOOLS: { key: ShapeKind; label: string; icon: typeof Minus }[] = [
  { key: 'line', label: '直线', icon: Minus },
  { key: 'arrow', label: '箭头', icon: ArrowUpRight },
  { key: 'rect', label: '矩形', icon: Square },
  { key: 'circle', label: '圆', icon: Circle },
  { key: 'triangle', label: '三角形', icon: Triangle },
  { key: 'axes', label: '坐标系', icon: ChartNoAxesColumn }
]

const doc = ref<BoardDocument>(cloneBoard(props.initialBoard))
const tool = ref<EditTool>('pen')
const color = ref('#1f2b2a')
const size = ref(4)
const mouseSmoothing = ref(true)
const view = ref({ zoom: 1, panX: 0, panY: 0 })
const viewportWidth = ref(800)
const viewportHeight = ref(600)
const selectedIds = ref<Set<string>>(new Set())
const undoStack = ref<HistorySnapshot[]>([])
const redoStack = ref<HistorySnapshot[]>([])
const previewStroke = ref<StrokeItem | null>(null)
const previewShape = ref<ShapeItem | null>(null)
const lassoPoints = ref<Point[]>([])
const saveError = ref<string | null>(null)
const exporting = ref<'png' | 'pdf' | null>(null)
const capturing = ref(false)
const insertMode = ref<'text' | 'latex' | null>(null)
const insertText = ref('')
const insertError = ref('')
const insertBusy = ref(false)
const insertInput = ref<HTMLTextAreaElement | HTMLInputElement | null>(null)
const fileInput = ref<HTMLInputElement | null>(null)
const stageRef = ref<HTMLDivElement | null>(null)
const canvasRef = ref<HTMLCanvasElement | null>(null)

const images = new Map<string, HTMLImageElement>()
let renderQueued = false
let resizeObserver: ResizeObserver | null = null
let activePointerId: number | null = null
let lastPenContactAt = 0
let gesture: Gesture = 'none'
let gestureStart: Point | null = null
let drawPoints: BoardPoint[] = []
let smoothedDrawPoint: Point | null = null
let moveOriginals = new Map<string, BoardItem>()
let moveDelta = { dx: 0, dy: 0 }
let moveHasChanged = false
let moveSnapshot: HistorySnapshot | null = null
let lastPointerEvent: PointerEvent | null = null
let disposed = false

let pendingSave = false
let saveInFlight: Promise<boolean> | null = null
let retryTimer: number | null = null
let lastSavedAtValue: string | null = null

const isLocked = computed(() => props.locked)
const canUndo = computed(() => !props.locked && undoStack.value.length > 0)
const canRedo = computed(() => !props.locked && redoStack.value.length > 0)
const selectedCount = computed(() => selectedIds.value.size)
const zoomPercent = computed(() => `${Math.round(view.value.zoom * 100)}%`)
const latexPreview = computed(() => (insertText.value.trim() ? `$$${insertText.value}$$` : ''))
const emptyHintVisible = computed(() => doc.value.items.length === 0 && !props.locked && !insertMode.value)
const activeShape = computed<ShapeKind | null>(() =>
  ['line', 'arrow', 'rect', 'circle', 'triangle', 'axes'].includes(tool.value) ? (tool.value as ShapeKind) : null
)

function snapshot(): HistorySnapshot {
  return { background: doc.value.background, items: cloneBoard(doc.value).items }
}

function pushHistory(historySnapshot: HistorySnapshot = snapshot()): void {
  undoStack.value.push(historySnapshot)
  if (undoStack.value.length > 60) undoStack.value.shift()
  redoStack.value = []
}

function emitBoard(): void {
  emit('board-change', cloneBoard(doc.value))
}

function syncImages(): void {
  let added = false
  for (const item of doc.value.items) {
    if (item.type !== 'image' || images.has(item.src)) continue
    const image = new Image()
    images.set(item.src, image)
    image.onload = () => requestRender()
    image.onerror = () => requestRender()
    image.src = item.src
    added = true
  }
  if (added) requestRender()
}

function requestRender(): void {
  if (renderQueued) return
  renderQueued = true
  requestAnimationFrame(() => {
    renderQueued = false
    renderNow()
  })
}

function renderNow(): void {
  const canvas = canvasRef.value
  if (!canvas) return
  const context = canvas.getContext('2d')
  if (!context) return
  const dpr = window.devicePixelRatio || 1
  paintBoard(
    context,
    doc.value,
    viewportWidth.value,
    viewportHeight.value,
    dpr,
    { zoom: view.value.zoom, panX: view.value.panX, panY: view.value.panY },
    images,
    {
      previewStroke: previewStroke.value,
      previewShape: previewShape.value,
      lasso: lassoPoints.value.length > 1 ? lassoPoints.value : null,
      selectedIds: selectedIds.value.size > 0 ? selectedIds.value : null
    }
  )
}

function resizeCanvas(): void {
  const canvas = canvasRef.value
  const stage = stageRef.value
  if (!canvas || !stage) return
  const width = Math.max(120, stage.clientWidth)
  const height = Math.max(120, stage.clientHeight)
  const dpr = window.devicePixelRatio || 1
  viewportWidth.value = width
  viewportHeight.value = height
  const pixelWidth = Math.max(1, Math.round(width * dpr))
  const pixelHeight = Math.max(1, Math.round(height * dpr))
  if (canvas.width !== pixelWidth) canvas.width = pixelWidth
  if (canvas.height !== pixelHeight) canvas.height = pixelHeight
  renderNow()
}

function clearPreviews(): void {
  previewStroke.value = null
  previewShape.value = null
  lassoPoints.value = []
}

function restoreFromHistory(historySnapshot: HistorySnapshot): void {
  doc.value = {
    schemaVersion: 1,
    background: historySnapshot.background,
    items: JSON.parse(JSON.stringify(historySnapshot.items)) as BoardItem[]
  }
  selectedIds.value = new Set()
  clearPreviews()
  syncImages()
  emitBoard()
  requestRender()
  void requestSave()
}

function undo(): void {
  if (props.locked || undoStack.value.length === 0) return
  redoStack.value.push(snapshot())
  const previous = undoStack.value.pop() as HistorySnapshot
  restoreFromHistory(previous)
}

function redo(): void {
  if (props.locked || redoStack.value.length === 0) return
  undoStack.value.push(snapshot())
  const next = redoStack.value.pop() as HistorySnapshot
  restoreFromHistory(next)
}

function emitSaveState(payload: SaveStatePayload): void {
  emit('save-state', payload)
}

async function requestSave(): Promise<boolean> {
  pendingSave = true
  if (props.locked || disposed) return true
  if (saveInFlight) return saveInFlight
  const flight = (async (): Promise<boolean> => {
    let ok = true
    emitSaveState({ state: 'saving' })
    while (pendingSave && !props.locked && !disposed) {
      pendingSave = false
      const candidate = cloneBoard(doc.value)
      const validationError = validateBoardDocument(candidate)
      if (validationError) {
        saveError.value = validationError
        pendingSave = true
        emitSaveState({ state: 'error', message: validationError })
        return false
      }
      try {
        if (props.saveHandler) await props.saveHandler(candidate)
        else await window.studyApi.saveBoard(props.itemId, candidate)
        saveError.value = null
        lastSavedAtValue = new Date().toISOString()
        emitSaveState({ state: 'saved', at: lastSavedAtValue })
        ok = true
      } catch (error) {
        saveError.value = friendlyError(error)
        pendingSave = true
        emitSaveState({ state: 'error', message: saveError.value })
        ok = false
        break
      }
    }
    return ok
  })()
  saveInFlight = flight
  try {
    return await flight
  } finally {
    if (saveInFlight === flight) saveInFlight = null
    if (!saveError.value && pendingSave && !props.locked && !disposed) {
      void requestSave()
    } else if (saveError.value && pendingSave && !props.locked && !disposed) {
      scheduleRetry()
    }
  }
}

function scheduleRetry(): void {
  if (retryTimer !== null) window.clearTimeout(retryTimer)
  retryTimer = window.setTimeout(() => {
    retryTimer = null
    if (!props.locked && !disposed) void requestSave()
  }, 2500)
}

async function flush(): Promise<boolean> {
  if (retryTimer !== null) {
    window.clearTimeout(retryTimer)
    retryTimer = null
  }
  if (saveInFlight) {
    try {
      await saveInFlight
    } catch {
      // The error is reflected through saveError.
    }
  }
  if (props.locked) return true
  if (pendingSave) {
    try {
      await requestSave()
    } catch {
      // The error is reflected through saveError.
    }
  }
  return !pendingSave && !saveInFlight && !saveError.value
}

async function retrySave(): Promise<void> {
  if (props.locked) return
  if (retryTimer !== null) {
    window.clearTimeout(retryTimer)
    retryTimer = null
  }
  const ok = await flush()
  if (ok) emit('toast', { type: 'success', message: '画板已保存到本地' })
}

function markChanged(): void {
  emitBoard()
  requestRender()
  if (!props.locked) void requestSave()
}

function clearAll(): void {
  if (props.locked || doc.value.items.length === 0) return
  pushHistory()
  doc.value.items = []
  selectedIds.value = new Set()
  clearPreviews()
  markChanged()
}

function deleteSelected(): void {
  if (props.locked || selectedIds.value.size === 0) return
  pushHistory()
  doc.value.items = doc.value.items.filter((item) => !selectedIds.value.has(item.id))
  selectedIds.value = new Set()
  markChanged()
}

function clearSelection(): void {
  selectedIds.value = new Set()
  requestRender()
}

function selectTool(next: EditTool): void {
  if (props.locked) return
  if (gesture !== 'none') cancelGesture()
  tool.value = next
  if (next !== 'lasso') clearSelection()
  insertMode.value = null
  requestRender()
}

function setColor(next: string): void {
  if (props.locked) return
  color.value = next
}

function onCustomColor(event: Event): void {
  setColor((event.target as HTMLInputElement).value)
}

function setSizePreset(value: number): void {
  if (props.locked) return
  size.value = value
}

function toggleMouseSmoothing(): void {
  mouseSmoothing.value = !mouseSmoothing.value
}

function onSizeInput(event: Event): void {
  size.value = clamp(Number((event.target as HTMLInputElement).value) || 4, 1, 24)
}

function setBackground(event: Event): void {
  if (props.locked) return
  const next = (event.target as HTMLSelectElement).value as BoardBackground
  if (next === doc.value.background) return
  pushHistory()
  doc.value.background = next
  markChanged()
}

function strokeSizeFor(toolValue: StrokeTool): number {
  if (toolValue === 'highlighter' || toolValue === 'eraser') return clamp(size.value * 3.2, 2, 96)
  return clamp(size.value, 0.5, 96)
}

function strokeOpacityFor(toolValue: StrokeTool): number {
  if (toolValue === 'highlighter') return 0.32
  if (toolValue === 'pencil') return 0.92
  return 1
}

function pointerPressure(event: PointerEvent): number {
  if (event.pointerType === 'pen') return clamp(event.pressure > 0 ? event.pressure : 0.5, 0.05, 1)
  if (event.pointerType === 'touch') return clamp(event.pressure > 0 ? event.pressure : 0.5, 0.1, 1)
  return 1
}

function toWorld(event: PointerEvent): Point {
  const canvas = canvasRef.value
  if (!canvas) return { x: 0, y: 0 }
  const rect = canvas.getBoundingClientRect()
  const screenX = event.clientX - rect.left
  const screenY = event.clientY - rect.top
  return {
    x: (screenX - view.value.panX) / view.value.zoom,
    y: (screenY - view.value.panY) / view.value.zoom
  }
}

function toWorldPoint(point: Point): Point {
  return { x: point.x, y: point.y }
}

function eventSamples(event: PointerEvent): PointerEvent[] {
  if (event.type === 'pointermove' && typeof event.getCoalescedEvents === 'function') {
    const samples = event.getCoalescedEvents()
    if (samples.length > 0) return samples
  }
  return [event]
}

function beginGesture(event: PointerEvent): void {
  if (props.locked || insertMode.value) return
  if (activePointerId !== null) return
  if (event.pointerType === 'mouse' && event.button !== 0) return
  const now = performance.now()
  if (event.pointerType === 'pen') lastPenContactAt = now
  if (props.palmRejection && event.pointerType === 'touch') {
    const largeContact = event.width > 48 || event.height > 48
    const nearPen = now - lastPenContactAt < 1200
    if (largeContact || nearPen) {
      event.preventDefault()
      return
    }
  }
  event.preventDefault()
  const canvas = canvasRef.value
  if (!canvas) return
  canvas.focus({ preventScroll: true })
  activePointerId = event.pointerId
  try {
    canvas.setPointerCapture(event.pointerId)
  } catch {
    // Pointer capture is best-effort; window-level pointerup still settles the gesture.
  }
  gestureStart = toWorld(event)
  gesture = 'none'
  clearPreviews()

  if (tool.value === 'lasso') {
    if (selectedIds.value.size > 0) {
      const bounds = getSelectionBounds(doc.value.items, selectedIds.value)
      if (bounds && gestureStart.x >= bounds.x && gestureStart.x <= bounds.x + bounds.width && gestureStart.y >= bounds.y && gestureStart.y <= bounds.y + bounds.height) {
        gesture = 'move'
        moveOriginals = new Map(
          doc.value.items
            .filter((item) => selectedIds.value.has(item.id))
            .map((item) => [item.id, cloneBoard({ ...emptyBoard(), items: [item] }).items[0]])
        )
        moveDelta = { dx: 0, dy: 0 }
        moveHasChanged = false
        moveSnapshot = snapshot()
        return
      }
    }
    gesture = 'lasso'
    selectedIds.value = new Set()
    lassoPoints.value = [gestureStart]
    requestRender()
    return
  }

  if (activeShape.value) {
    gesture = 'shape'
    previewShape.value = {
      id: 'preview',
      type: 'shape',
      shape: activeShape.value,
      x1: gestureStart.x,
      y1: gestureStart.y,
      x2: gestureStart.x,
      y2: gestureStart.y,
      color: color.value,
      size: clamp(size.value, 1.5, 24)
    }
    requestRender()
    return
  }

  gesture = 'draw'
  const strokeTool = tool.value as StrokeTool
  drawPoints = [{ x: gestureStart.x, y: gestureStart.y, p: pointerPressure(event) }]
  smoothedDrawPoint = event.pointerType === 'mouse' && mouseSmoothing.value ? { ...gestureStart } : null
  previewStroke.value = {
    id: 'preview',
    type: 'stroke',
    tool: strokeTool,
    points: drawPoints,
    color: strokeTool === 'eraser' ? '#000000' : color.value,
    size: strokeSizeFor(strokeTool),
    opacity: strokeOpacityFor(strokeTool)
  }
  requestRender()
}

function moveGesture(event: PointerEvent): void {
  if (activePointerId !== event.pointerId || gesture === 'none' || !gestureStart) return
  event.preventDefault()
  if (event.pointerType === 'pen') lastPenContactAt = performance.now()
  lastPointerEvent = event

  if (gesture === 'draw' && previewStroke.value) {
    for (const sample of eventSamples(event)) {
      const world = toWorld(sample)
      const useMouseSmoothing = sample.pointerType === 'mouse' && mouseSmoothing.value
      let point: Point = world
      if (useMouseSmoothing) {
        // 鼠标采样点较稀、容易写成一折一折的“火柴棍”：按移动速度自适应做指数防抖，
        // 慢写更稳、快写跟手；笔/触屏保持原始采样。
        if (!smoothedDrawPoint) smoothedDrawPoint = { ...world }
        const dx = world.x - smoothedDrawPoint.x
        const dy = world.y - smoothedDrawPoint.y
        const speed = Math.hypot(dx, dy)
        const alpha = clamp(0.24 + (speed / (24 / view.value.zoom)) * 0.5, 0.24, 0.78)
        smoothedDrawPoint.x += dx * alpha
        smoothedDrawPoint.y += dy * alpha
        point = smoothedDrawPoint
      }
      const last = drawPoints[drawPoints.length - 1]
      const minDistance = (useMouseSmoothing ? 0.34 : 0.55) / view.value.zoom
      if (!last || Math.hypot(point.x - last.x, point.y - last.y) >= minDistance) {
        drawPoints.push({ x: point.x, y: point.y, p: pointerPressure(sample) })
      }
    }
    previewStroke.value.points = drawPoints
    requestRender()
    return
  }

  if (gesture === 'shape' && previewShape.value && activeShape.value) {
    const world = toWorld(event)
    const constrained = constrainShapeEndpoint(
      activeShape.value,
      gestureStart.x,
      gestureStart.y,
      world.x,
      world.y,
      event.shiftKey
    )
    previewShape.value.x2 = constrained.x
    previewShape.value.y2 = constrained.y
    requestRender()
    return
  }

  if (gesture === 'lasso') {
    const world = toWorld(event)
    const last = lassoPoints.value[lassoPoints.value.length - 1]
    if (!last || Math.hypot(world.x - last.x, world.y - last.y) >= 2 / view.value.zoom) {
      lassoPoints.value.push(world)
      requestRender()
    }
    return
  }

  if (gesture === 'move') {
    const world = toWorld(event)
    const dx = world.x - gestureStart.x
    const dy = world.y - gestureStart.y
    if (!moveHasChanged && Math.hypot(dx, dy) < 0.5 / view.value.zoom) return
    if (!moveHasChanged) {
      moveHasChanged = true
      pushHistory(moveSnapshot ?? snapshot())
    }
    moveDelta = { dx, dy }
    doc.value.items = doc.value.items.map((item) => {
      const original = moveOriginals.get(item.id)
      return original ? translateItem(original, dx, dy) : item
    })
    requestRender()
  }
}

function settleGesture(event?: PointerEvent, canceled = false): void {
  if (activePointerId === null) return
  if (event && event.pointerId !== activePointerId) return
  const activeGesture = gesture
  const start = gestureStart
  const canvas = canvasRef.value
  if (event && activeGesture === 'shape' && activeShape.value && previewShape.value && !canceled) {
    const world = toWorld(event)
    const constrained = constrainShapeEndpoint(
      activeShape.value,
      previewShape.value.x1,
      previewShape.value.y1,
      world.x,
      world.y,
      event.shiftKey
    )
    previewShape.value.x2 = constrained.x
    previewShape.value.y2 = constrained.y
  }

  if (activeGesture === 'draw' && previewStroke.value) {
    if (event && !canceled && event.pointerType === 'mouse' && mouseSmoothing.value) {
      const world = toWorld(event)
      const last = drawPoints[drawPoints.length - 1]
      if (!last || Math.hypot(world.x - last.x, world.y - last.y) >= 0.2 / view.value.zoom) {
        drawPoints.push({ x: world.x, y: world.y, p: 1 })
      }
    }
    const points = drawPoints
    const toolValue = previewStroke.value.tool
    if (!canceled && points.length > 0) {
      pushHistory()
      const finalStroke: StrokeItem = {
        id: makeId('stroke'),
        type: 'stroke',
        tool: toolValue,
        points: points.map((point) => ({ ...point })),
        color: toolValue === 'eraser' ? '#000000' : color.value,
        size: strokeSizeFor(toolValue),
        opacity: strokeOpacityFor(toolValue)
      }
      doc.value.items.push(finalStroke)
      markChanged()
    }
    drawPoints = []
    smoothedDrawPoint = null
    previewStroke.value = null
  } else if (activeGesture === 'shape' && previewShape.value) {
    const shape = previewShape.value
    const distance = Math.hypot(shape.x2 - shape.x1, shape.y2 - shape.y1)
    const minDistance = shape.shape === 'axes' ? 12 : 3
    if (!canceled && distance >= minDistance / view.value.zoom) {
      pushHistory()
      doc.value.items.push({
        ...shape,
        id: makeId('shape')
      })
      markChanged()
    }
    previewShape.value = null
  } else if (activeGesture === 'lasso') {
    if (!canceled) {
      const polygon = lassoPoints.value
      if (polygon.length >= 3 && start) {
        const ids = itemsInLasso(doc.value.items, polygon)
        selectedIds.value = new Set(ids)
      } else if (start) {
        const hit = hitTestTopmost(doc.value.items, start, 4 / view.value.zoom)
        selectedIds.value = new Set(hit ? [hit] : [])
      }
    }
    lassoPoints.value = []
    requestRender()
  } else if (activeGesture === 'move') {
    if (canceled && moveHasChanged && moveSnapshot) {
      doc.value = {
        schemaVersion: 1,
        background: moveSnapshot.background,
        items: JSON.parse(JSON.stringify(moveSnapshot.items)) as BoardItem[]
      }
    } else if (moveHasChanged) {
      markChanged()
    } else if (moveSnapshot) {
      // Nothing actually moved: do not leave an unused undo step or dirty document.
      void moveSnapshot
    }
    moveOriginals = new Map()
    moveSnapshot = null
    moveHasChanged = false
  }

  if (canvas && activePointerId !== null) {
    try {
      if (canvas.hasPointerCapture(activePointerId)) canvas.releasePointerCapture(activePointerId)
    } catch {
      // Ignore pointer already released by the browser.
    }
  }
  activePointerId = null
  gesture = 'none'
  gestureStart = null
  requestRender()
}

function cancelGesture(): void {
  if (activePointerId === null) {
    clearPreviews()
    gesture = 'none'
    return
  }
  settleGesture(undefined, true)
}

function onPointerUp(event: PointerEvent): void {
  settleGesture(event, false)
}

function onPointerCancel(event: PointerEvent): void {
  settleGesture(event, true)
}

function onWheel(event: WheelEvent): void {
  event.preventDefault()
  const canvas = canvasRef.value
  if (!canvas) return
  if (event.ctrlKey || event.metaKey) {
    const rect = canvas.getBoundingClientRect()
    const anchorX = event.clientX - rect.left
    const anchorY = event.clientY - rect.top
    setZoom(view.value.zoom * (event.deltaY < 0 ? 1.1 : 0.9), anchorX, anchorY)
  } else {
    view.value.panX -= event.deltaX
    view.value.panY -= event.deltaY
    requestRender()
  }
}

function setZoom(nextZoom: number, anchorX = viewportWidth.value / 2, anchorY = viewportHeight.value / 2): void {
  const zoom = clamp(nextZoom, 0.5, 3)
  const worldX = (anchorX - view.value.panX) / view.value.zoom
  const worldY = (anchorY - view.value.panY) / view.value.zoom
  view.value.zoom = zoom
  view.value.panX = anchorX - worldX * zoom
  view.value.panY = anchorY - worldY * zoom
  requestRender()
}

function zoomIn(): void {
  setZoom(view.value.zoom + 0.15)
}

function zoomOut(): void {
  setZoom(view.value.zoom - 0.15)
}

function resetView(): void {
  view.value = { zoom: 1, panX: 0, panY: 0 }
  requestRender()
}

function onCanvasKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape') {
    if (insertMode.value) {
      closeInsert()
    } else if (activePointerId !== null) {
      cancelGesture()
    } else if (selectedIds.value.size > 0) {
      clearSelection()
    }
    return
  }
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
    event.preventDefault()
    if (event.shiftKey) redo()
    else undo()
    return
  }
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'y') {
    event.preventDefault()
    redo()
    return
  }
  if ((event.key === 'Delete' || event.key === 'Backspace') && selectedIds.value.size > 0) {
    event.preventDefault()
    deleteSelected()
  }
}

function centerPoint(): Point {
  const x = (viewportWidth.value / 2 - view.value.panX) / view.value.zoom
  const y = (Math.min(viewportHeight.value * 0.42, viewportHeight.value - 120) - view.value.panY) / view.value.zoom
  return { x, y }
}

function openInsert(mode: 'text' | 'latex'): void {
  if (props.locked) return
  cancelGesture()
  clearSelection()
  insertMode.value = mode
  insertText.value = ''
  insertError.value = ''
  void nextTick(() => insertInput.value?.focus())
}

function closeInsert(): void {
  insertMode.value = null
  insertText.value = ''
  insertError.value = ''
  insertBusy.value = false
}

async function confirmInsert(): Promise<void> {
  if (props.locked || insertBusy.value || !insertMode.value) return
  const text = insertText.value.trim()
  if (!text) {
    insertError.value = insertMode.value === 'latex' ? '请输入 LaTeX 公式' : '请输入要插入的文字'
    return
  }
  if (insertMode.value === 'text') {
    if (text.length > 1200) {
      insertError.value = '文字过长，请控制在 1200 字以内'
      return
    }
    const center = centerPoint()
    pushHistory()
    doc.value.items.push({
      id: makeId('text'),
      type: 'text',
      x: center.x - 110,
      y: center.y - 12,
      text,
      color: color.value,
      fontSize: 18
    })
    closeInsert()
    markChanged()
    return
  }
  insertBusy.value = true
  insertError.value = ''
  try {
    const rendered = await renderLatexToPng(text, color.value)
    if (props.locked) return
    const center = centerPoint()
    const targetHeight = Math.min(150, Math.max(34, (rendered.height / 2) * 0.78))
    const targetWidth = (rendered.width / rendered.height) * targetHeight
    pushHistory()
    doc.value.items.push({
      id: makeId('latex'),
      type: 'image',
      x: center.x - targetWidth / 2,
      y: center.y - targetHeight / 2,
      width: targetWidth,
      height: targetHeight,
      src: rendered.dataUrl,
      kind: 'latex',
      alt: text.slice(0, 160)
    })
    closeInsert()
    syncImages()
    markChanged()
  } catch (error) {
    insertError.value = friendlyError(error)
  } finally {
    insertBusy.value = false
  }
}

function addNormalizedImage(
  image: { dataUrl: string; width: number; height: number },
  kind: 'upload' | 'screenshot',
  alt: string
): void {
  const center = centerPoint()
  const maxWidth = Math.min(380, (viewportWidth.value * 0.68) / view.value.zoom)
  const maxHeight = Math.min(420, (viewportHeight.value * 0.62) / view.value.zoom)
  const desiredWidth = Math.min(360, Math.max(170, image.width * 0.45))
  const scale = Math.min(desiredWidth / image.width, maxWidth / image.width, maxHeight / image.height)
  const width = Math.max(40, image.width * scale)
  const height = Math.max(40, image.height * scale)
  pushHistory()
  doc.value.items.push({
    id: makeId('image'),
    type: 'image',
    x: center.x - width / 2,
    y: center.y - height / 2,
    width,
    height,
    src: image.dataUrl,
    kind,
    alt: alt.slice(0, 160)
  })
  syncImages()
  markChanged()
}

function pickImage(): void {
  if (props.locked) return
  fileInput.value?.click()
}

async function onFilePicked(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file || props.locked) return
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
    emit('toast', { type: 'error', message: '仅支持 PNG、JPG、WebP 图片' })
    return
  }
  if (file.size > 20 * 1024 * 1024) {
    emit('toast', { type: 'error', message: '图片超过 20MB，请先压缩后再插入' })
    return
  }
  try {
    const raw = await fileToDataUrl(file)
    const normalized = await normalizeImageDataUrl(raw, 1600, 0.86)
    addNormalizedImage(normalized, 'upload', file.name.replace(/\.[^.]+$/, ''))
  } catch (error) {
    emit('toast', { type: 'error', message: friendlyError(error) })
  }
}

async function insertScreenshot(): Promise<void> {
  if (props.locked || capturing.value) return
  capturing.value = true
  try {
    const shot = await window.studyApi.captureScreen()
    const normalized = await normalizeImageDataUrl(shot.dataUrl, 1600, 0.86)
    addNormalizedImage(normalized, 'screenshot', '屏幕截图')
    emit('toast', { type: 'success', message: '已插入当前屏幕截图，可继续批注' })
  } catch (error) {
    emit('toast', { type: 'error', message: friendlyError(error) })
  } finally {
    capturing.value = false
  }
}

async function waitForImages(): Promise<void> {
  syncImages()
  await Promise.all(
    doc.value.items
      .filter((item): item is Extract<BoardItem, { type: 'image' }> => item.type === 'image')
      .map(async (item) => {
        const image = images.get(item.src)
        if (!image) return
        try {
          await image.decode()
        } catch {
          // Export keeps the placeholder for an image that cannot be decoded.
        }
      })
  )
}

async function exportPng(): Promise<void> {
  if (exporting.value) return
  exporting.value = 'png'
  try {
    await waitForImages()
    const result = exportBoardToPng(doc.value, images)
    const saved = await window.studyApi.saveExport(`${props.fileBase}.png`, result.dataUrl)
    if (!saved.canceled) emit('toast', { type: 'success', message: `PNG 已导出：${saved.path}` })
  } catch (error) {
    emit('toast', { type: 'error', message: `导出 PNG 失败：${friendlyError(error)}` })
  } finally {
    exporting.value = null
  }
}

async function captureAnswerImage(maxSide = 1400): Promise<{ dataUrl: string; width: number; height: number }> {
  if (doc.value.items.length === 0) throw new Error('画板还是空的，请先写出你的式子或步骤，再提交画板答案')
  await waitForImages()
  const source = exportBoardToPng(doc.value, images)
  const ratio = Math.min(1, maxSide / Math.max(source.width, source.height))
  const width = Math.max(1, Math.round(source.width * ratio))
  const height = Math.max(1, Math.round(source.height * ratio))
  const image = await loadImage(source.dataUrl)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) throw new Error('无法创建画板答案图片')
  context.fillStyle = '#ffffff'
  context.fillRect(0, 0, width, height)
  context.drawImage(image, 0, 0, width, height)
  return { dataUrl: canvas.toDataURL('image/jpeg', 0.88), width, height }
}

async function exportPdf(): Promise<void> {
  if (exporting.value) return
  exporting.value = 'pdf'
  try {
    await waitForImages()
    const png = exportBoardToPng(doc.value, images)
    const pdf = pngToPdfDataUrl(png.dataUrl, png.width, png.height)
    const saved = await window.studyApi.saveExport(`${props.fileBase}.pdf`, pdf)
    if (!saved.canceled) emit('toast', { type: 'success', message: `PDF 已导出：${saved.path}` })
  } catch (error) {
    emit('toast', { type: 'error', message: `导出 PDF 失败：${friendlyError(error)}` })
  } finally {
    exporting.value = null
  }
}

function onVisibilityChange(): void {
  if (document.visibilityState === 'hidden') void flush()
}

watch(
  () => props.locked,
  (locked) => {
    if (!locked) return
    if (retryTimer !== null) {
      window.clearTimeout(retryTimer)
      retryTimer = null
    }
    if (activePointerId !== null) cancelGesture()
    clearPreviews()
    clearSelection()
    closeInsert()
    requestRender()
  }
)

onMounted(() => {
  const stage = stageRef.value
  if (stage) {
    resizeObserver = new ResizeObserver(() => resizeCanvas())
    resizeObserver.observe(stage)
  }
  resizeCanvas()
  syncImages()
  window.addEventListener('beforeunload', onBeforeUnload)
  document.addEventListener('visibilitychange', onVisibilityChange)
})

onBeforeUnmount(() => {
  disposed = true
  if (retryTimer !== null) window.clearTimeout(retryTimer)
  if (activePointerId !== null) cancelGesture()
  resizeObserver?.disconnect()
  window.removeEventListener('beforeunload', onBeforeUnload)
  document.removeEventListener('visibilitychange', onVisibilityChange)
  if (!props.locked && pendingSave) void requestSave()
})

function onBeforeUnload(): void {
  void flush()
}

defineExpose({ flush, captureAnswerImage })
</script>

<template>
  <div class="whiteboard" :class="{ 'is-locked': isLocked }">
    <div class="board-toolbar" aria-label="画板工具栏">
      <div class="toolbar-row primary-row">
        <div class="tool-group brush-tools" aria-label="画笔工具">
          <button
            v-for="brush in BRUSH_TOOLS"
            :key="brush"
            type="button"
            class="tool-btn"
            :class="{ active: tool === brush }"
            :disabled="isLocked"
            :aria-label="STROKE_TOOL_LABEL[brush]"
            :aria-pressed="tool === brush"
            :title="STROKE_TOOL_LABEL[brush]"
            :data-tool="brush"
            @click="selectTool(brush)"
          >
            <Pencil v-if="brush === 'pencil'" :size="15" />
            <PenLine v-else-if="brush === 'pen'" :size="15" />
            <Highlighter v-else-if="brush === 'highlighter'" :size="15" />
            <Eraser v-else :size="15" />
            <span>{{ STROKE_TOOL_LABEL[brush] }}</span>
          </button>
        </div>
        <span class="bar-divider" />
        <div class="tool-group icon-tools" aria-label="编辑工具">
          <button
            type="button"
            class="tool-icon"
            :class="{ active: tool === 'lasso' }"
            :disabled="isLocked"
            aria-label="套索选择与移动"
            title="套索：圈选后拖动移动，Delete 删除"
            data-tool="lasso"
            @click="selectTool('lasso')"
          >
            <Lasso :size="17" />
          </button>
          <button type="button" class="tool-icon" :disabled="!canUndo" aria-label="撤销" title="撤销 (Ctrl+Z)" @click="undo">
            <Undo2 :size="17" />
          </button>
          <button type="button" class="tool-icon" :disabled="!canRedo" aria-label="重做" title="重做 (Ctrl+Y)" @click="redo">
            <Redo2 :size="17" />
          </button>
          <button
            type="button"
            class="tool-icon danger-hover"
            :disabled="isLocked || doc.items.length === 0"
            aria-label="清空画板"
            title="清空画板（可撤销）"
            @click="clearAll"
          >
            <Trash2 :size="16" />
          </button>
        </div>
      </div>

      <div class="toolbar-row shapes-row">
        <span class="row-label">形状</span>
        <div class="tool-group shape-tools">
          <button
            v-for="shape in SHAPE_TOOLS"
            :key="shape.key"
            type="button"
            class="shape-btn"
            :class="{ active: tool === shape.key }"
            :disabled="isLocked"
            :aria-label="shape.label"
            :aria-pressed="tool === shape.key"
            :title="shape.label"
            :data-tool="shape.key"
            @click="selectTool(shape.key)"
          >
            <component :is="shape.icon" :size="16" />
          </button>
        </div>
        <span class="bar-divider" />
        <div class="tool-group insert-tools">
          <button type="button" class="mini-btn" :disabled="isLocked" aria-label="插入文字" title="插入文字" @click="openInsert('text')">
            <Type :size="15" />
            <span>文字</span>
          </button>
          <button type="button" class="mini-btn" :disabled="isLocked" aria-label="插入 LaTeX 公式" title="插入 LaTeX 公式" @click="openInsert('latex')">
            <Sigma :size="16" />
            <span>公式</span>
          </button>
          <button type="button" class="mini-btn" :disabled="isLocked" aria-label="插入图片" title="插入 PNG / JPG / WebP 图片" @click="pickImage">
            <ImagePlus :size="16" />
            <span>图片</span>
          </button>
          <button
            type="button"
            class="mini-btn"
            :disabled="isLocked || capturing"
            aria-label="插入屏幕截图"
            title="截取当前屏幕并插入画板"
            @click="insertScreenshot"
          >
            <LoaderCircle v-if="capturing" :size="16" class="spin" />
            <Camera v-else :size="16" />
            <span>截图</span>
          </button>
        </div>
      </div>

      <div class="toolbar-row style-row">
        <div class="color-group" aria-label="画笔颜色">
          <button
            v-for="swatch in PALETTE"
            :key="swatch"
            type="button"
            class="swatch"
            :class="{ active: color.toLowerCase() === swatch.toLowerCase() }"
            :style="{ backgroundColor: swatch }"
            :disabled="isLocked"
            :aria-label="`颜色 ${swatch}`"
            :title="swatch"
            @click="setColor(swatch)"
          />
          <label class="color-picker" title="自定义颜色">
            <input type="color" :value="color" :disabled="isLocked" aria-label="自定义画笔颜色" @input="onCustomColor" />
            <span>+</span>
          </label>
        </div>
        <span class="bar-divider" />
        <div class="size-group">
          <span class="row-label">笔粗</span>
          <input
            class="size-slider"
            type="range"
            min="1"
            max="24"
            step="1"
            :value="size"
            :disabled="isLocked"
            aria-label="笔粗滑块"
            @input="onSizeInput"
          />
          <span class="size-value mono">{{ size }}</span>
          <div class="size-presets">
            <button
              v-for="preset in SIZE_PRESETS"
              :key="preset"
              type="button"
              class="preset-btn"
              :class="{ active: size === preset }"
              :disabled="isLocked"
              :aria-label="`笔粗预设 ${preset}`"
              @click="setSizePreset(preset)"
            >
              {{ preset }}
            </button>
          </div>
        </div>
      </div>

      <div class="toolbar-row bottom-row">
        <button
          type="button"
          class="mini-btn mouse-smooth-btn"
          :class="{ active: mouseSmoothing }"
          :aria-pressed="mouseSmoothing"
          aria-label="鼠标书写平滑"
          :title="mouseSmoothing ? '鼠标书写平滑已开启：自动防抖，慢写更稳；点一下可关闭为完全跟手' : '鼠标书写平滑已关闭：完全跟手；点一下开启防抖（推荐鼠标写字时开启）'"
          data-testid="mouse-smoothing-toggle"
          @click="toggleMouseSmoothing"
        >
          <PenLine :size="13" />
          <span>鼠标平滑{{ mouseSmoothing ? '·开' : '·关' }}</span>
        </button>
        <span class="bar-divider" />
        <label class="bg-select">
          <span class="row-label">底纹</span>
          <select :value="doc.background" :disabled="isLocked" aria-label="画板底纹" @change="setBackground">
            <option v-for="(label, value) in BOARD_BACKGROUND_LABEL" :key="value" :value="value">{{ label }}</option>
          </select>
        </label>
        <span class="bar-divider" />
        <div class="export-group">
          <span class="row-label">导出</span>
          <button type="button" class="export-btn" :disabled="exporting !== null" aria-label="导出 PNG" title="导出当前画板为 PNG" @click="exportPng">
            <LoaderCircle v-if="exporting === 'png'" :size="13" class="spin" />
            <Download v-else :size="13" />
            PNG
          </button>
          <button type="button" class="export-btn" :disabled="exporting !== null" aria-label="导出 PDF" title="导出当前画板为 A4 PDF" @click="exportPdf">
            <LoaderCircle v-if="exporting === 'pdf'" :size="13" class="spin" />
            <FileText v-else :size="13" />
            PDF
          </button>
        </div>
        <div class="lock-state-note" v-if="isLocked">
          <Lock :size="12" />
          已锁定
        </div>
      </div>

      <div v-if="saveError" class="save-error-bar" role="alert">
        <span>画板保存失败：{{ saveError }}</span>
        <button type="button" @click="retrySave">重试保存</button>
      </div>
    </div>

    <div
      ref="stageRef"
      class="canvas-stage"
      :class="[`tool-${tool}`, { locked: isLocked }]"
    >
      <canvas
        ref="canvasRef"
        class="board-canvas"
        tabindex="0"
        aria-label="手绘画板，可用鼠标、触控笔和手指书写；按住 Ctrl 滚轮缩放"
        @pointerdown="beginGesture"
        @pointermove="moveGesture"
        @pointerup="onPointerUp"
        @pointercancel="onPointerCancel"
        @wheel="onWheel"
        @contextmenu.prevent
        @keydown="onCanvasKeydown"
      />

      <div v-if="isLocked" class="lock-ribbon">
        <Lock :size="13" />
        已提交 · 原过程已锁定，仅可查看与导出
      </div>

      <div v-if="emptyHintVisible" class="canvas-empty-hint" aria-hidden="true">
        <div class="hint-line" />
        <span>在留白处写步骤、画图、打草稿</span>
        <small>支持鼠标、数位板与触屏笔 · 鼠标平滑{{ mouseSmoothing ? '已开启' : '已关闭' }} · Ctrl + 滚轮缩放</small>
        <div class="hint-line" />
      </div>

      <div v-if="insertMode" class="insert-panel" role="dialog" aria-label="插入内容" @pointerdown.stop>
        <div class="insert-head">
          <div>
            <span class="insert-kicker">{{ insertMode === 'latex' ? 'LATEX FORMULA' : 'TEXT NOTE' }}</span>
            <strong>{{ insertMode === 'latex' ? '插入 LaTeX 公式' : '插入文字' }}</strong>
          </div>
          <button type="button" class="insert-close" aria-label="关闭插入面板" @click="closeInsert">
            <X :size="15" />
          </button>
        </div>
        <form class="insert-form" @submit.prevent="confirmInsert">
          <textarea
            v-if="insertMode === 'text'"
            ref="insertInput"
            v-model="insertText"
            class="insert-textarea"
            rows="3"
            maxlength="1200"
            placeholder="输入要放在画板上的文字…"
            @keydown.esc.stop="closeInsert"
            @keydown.ctrl.enter.prevent="confirmInsert"
          />
          <input
            v-else
            ref="insertInput"
            v-model="insertText"
            class="insert-input mono"
            type="text"
            maxlength="1500"
            placeholder="例：\frac{a}{b}，\int_0^1 x^2\,dx"
            autocomplete="off"
            spellcheck="false"
            @keydown.esc.stop="closeInsert"
          />
          <div v-if="insertMode === 'latex' && latexPreview" class="latex-preview">
            <MathContent :text="latexPreview" />
          </div>
          <p v-if="insertError" class="insert-error">{{ insertError }}</p>
          <div class="insert-actions">
            <span v-if="insertMode === 'latex'" class="insert-hint">将转为透明 PNG 固定到画板</span>
            <button type="button" class="btn btn-sm" @click="closeInsert">取消</button>
            <button type="submit" class="btn btn-sm btn-primary" :disabled="insertBusy || !insertText.trim()">
              <LoaderCircle v-if="insertBusy" :size="14" class="spin" />
              <Check v-else :size="14" />
              插入画板
            </button>
          </div>
        </form>
      </div>

      <div v-if="selectedCount > 0 && !isLocked" class="selection-bar">
        <span>已选 <strong>{{ selectedCount }}</strong> 项 · 拖动可移动</span>
        <button type="button" class="selection-delete" @click="deleteSelected">删除所选</button>
        <button type="button" class="selection-clear" aria-label="取消选择" @click="clearSelection">
          <X :size="13" />
        </button>
      </div>

      <div class="zoom-cluster" aria-label="画板缩放">
        <button type="button" aria-label="缩小画板" title="缩小" @click="zoomOut">
          <ZoomOut :size="15" />
        </button>
        <span class="zoom-value mono">{{ zoomPercent }}</span>
        <button type="button" aria-label="放大画板" title="放大" @click="zoomIn">
          <ZoomIn :size="15" />
        </button>
        <span class="zoom-sep" />
        <button type="button" aria-label="重置画板缩放" title="重置缩放与平移" @click="resetView">
          <RotateCcw :size="14" />
        </button>
      </div>
    </div>

    <input
      ref="fileInput"
      class="sr-only"
      type="file"
      accept="image/png,image/jpeg,image/webp"
      tabindex="-1"
      @change="onFilePicked"
    />
  </div>
</template>

<style scoped>
.whiteboard {
  display: flex;
  min-height: 0;
  height: 100%;
  flex-direction: column;
  background: #f6f1e8;
}

.board-toolbar {
  display: flex;
  flex: 0 0 auto;
  flex-direction: column;
  gap: 6px;
  padding: 10px 12px 8px;
  border-bottom: 1px solid #dbd3c4;
  background: linear-gradient(180deg, #fbf8f2 0%, #f5f0e6 100%);
}

.toolbar-row {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 7px;
  flex-wrap: wrap;
}

.primary-row {
  flex-wrap: nowrap;
  justify-content: space-between;
}

.tool-group,
.color-group,
.size-group,
.export-group,
.bg-select {
  display: flex;
  align-items: center;
}

.brush-tools {
  gap: 2px;
  padding: 2px;
  border: 1px solid #e1d9cb;
  border-radius: 9px;
  background: #f7f2e9;
}

.tool-btn {
  display: inline-flex;
  height: 29px;
  align-items: center;
  gap: 4px;
  padding: 0 7px;
  border-radius: 6px;
  color: #5f665e;
  font-size: 11px;
  font-weight: 600;
  white-space: nowrap;
  transition: background 0.14s ease, color 0.14s ease, box-shadow 0.14s ease;
}

.tool-btn:hover:not(:disabled) {
  background: #fffdf8;
  color: var(--ink);
}

.tool-btn.active {
  background: var(--teal);
  color: #fff9e9;
  box-shadow: 0 3px 8px rgba(23, 100, 92, 0.2);
}

.tool-btn:disabled,
.tool-icon:disabled,
.shape-btn:disabled,
.mini-btn:disabled,
.swatch:disabled,
.preset-btn:disabled,
.export-btn:disabled {
  opacity: 0.35;
}

.icon-tools {
  gap: 1px;
}

.tool-icon,
.shape-btn {
  display: inline-flex;
  width: 28px;
  height: 28px;
  align-items: center;
  justify-content: center;
  border: 1px solid transparent;
  border-radius: 7px;
  color: #5d665f;
  transition: background 0.14s ease, color 0.14s ease, border-color 0.14s ease;
}

.tool-icon:hover:not(:disabled),
.shape-btn:hover:not(:disabled) {
  border-color: #dfd7c9;
  background: #fffdf8;
  color: var(--teal-dark);
}

.tool-icon.active,
.shape-btn.active {
  border-color: #b9d3ce;
  background: #e5f1ef;
  color: var(--teal-dark);
  box-shadow: inset 0 0 0 1px rgba(23, 100, 92, 0.08);
}

.tool-icon.danger-hover:hover:not(:disabled) {
  color: var(--danger);
}

.bar-divider {
  display: inline-block;
  width: 1px;
  height: 20px;
  flex: 0 0 auto;
  background: #dcd4c6;
}

.row-label {
  flex: 0 0 auto;
  color: #918b7e;
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.02em;
  white-space: nowrap;
}

.shapes-row {
  flex-wrap: nowrap;
  gap: 6px;
}

.shape-tools {
  gap: 2px;
}

.insert-tools {
  min-width: 0;
  gap: 4px;
  flex: 1;
}

.mini-btn {
  display: inline-flex;
  height: 27px;
  align-items: center;
  gap: 3px;
  padding: 0 6px;
  border: 1px solid #ddd5c7;
  border-radius: 7px;
  background: #fbf8f2;
  color: #5e655e;
  font-size: 10.5px;
  font-weight: 600;
  white-space: nowrap;
  transition: background 0.14s ease, border-color 0.14s ease, color 0.14s ease;
}

.mini-btn:hover:not(:disabled) {
  border-color: #b9cec7;
  background: #fffefa;
  color: var(--teal-dark);
}

.mouse-smooth-btn.active {
  border-color: #4f8c78;
  background: #e4f3eb;
  color: #225a48;
}

.style-row {
  flex-wrap: nowrap;
  gap: 7px;
}

.color-group {
  flex: 0 0 auto;
  gap: 4px;
}

.swatch {
  width: 17px;
  height: 17px;
  flex: 0 0 auto;
  border: 2px solid #fffdf8;
  border-radius: 50%;
  box-shadow: 0 0 0 1px #d4cdbf;
  transition: transform 0.12s ease, box-shadow 0.12s ease;
}

.swatch:hover:not(:disabled) {
  transform: scale(1.13);
}

.swatch.active {
  box-shadow: 0 0 0 2px var(--teal), 0 0 0 3px #fffdf8;
}

.color-picker {
  position: relative;
  display: inline-flex;
  width: 19px;
  height: 19px;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  overflow: hidden;
  border: 1px dashed #bdb3a2;
  border-radius: 50%;
  background: conic-gradient(#e16c62, #e8ca62, #63b68c, #5f9ed6, #a07cd3, #e16c62);
  color: #fffdf8;
  font-size: 14px;
  font-weight: 700;
  line-height: 1;
  cursor: pointer;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.45);
}

.color-picker input {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  opacity: 0;
  cursor: pointer;
}

.color-picker input:disabled + span {
  opacity: 0.4;
}

.size-group {
  min-width: 0;
  flex: 1;
  gap: 5px;
}

.size-slider {
  width: 70px;
  min-width: 40px;
  height: 4px;
  flex: 1;
  accent-color: var(--teal);
  cursor: pointer;
}

.size-value {
  width: 17px;
  color: var(--ink-soft);
  font-size: 10px;
  text-align: right;
}

.size-presets {
  display: flex;
  gap: 2px;
}

.preset-btn {
  width: 22px;
  height: 22px;
  padding: 0;
  border: 1px solid #dcd4c6;
  border-radius: 5px;
  background: #fbf8f2;
  color: #7c776d;
  font-family: var(--mono);
  font-size: 9.5px;
  font-weight: 600;
  transition: background 0.14s ease, border-color 0.14s ease, color 0.14s ease;
}

.preset-btn:hover:not(:disabled),
.preset-btn.active {
  border-color: #b6d0c8;
  background: #e6f1ef;
  color: var(--teal-dark);
}

.bottom-row {
  flex-wrap: nowrap;
  gap: 10px;
  padding-top: 1px;
}

.bg-select {
  gap: 5px;
  flex: 0 0 auto;
}

.bg-select select {
  height: 26px;
  padding: 0 20px 0 7px;
  border: 1px solid #dcd4c6;
  border-radius: 6px;
  background: #fbf8f2;
  color: var(--ink-soft);
  font-size: 10.5px;
  outline: none;
}

.export-group {
  gap: 5px;
  flex: 0 0 auto;
}

.export-btn {
  display: inline-flex;
  height: 26px;
  align-items: center;
  gap: 3px;
  padding: 0 7px;
  border: 1px solid #d7d1c4;
  border-radius: 6px;
  background: #fbf8f2;
  color: #52605a;
  font-family: var(--mono);
  font-size: 9.5px;
  font-weight: 700;
  transition: background 0.14s ease, border-color 0.14s ease, color 0.14s ease;
}

.export-btn:hover:not(:disabled) {
  border-color: #b9cfc9;
  background: #eef6f4;
  color: var(--teal-dark);
}

.lock-state-note {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin-left: auto;
  padding: 3px 7px;
  border: 1px solid #d2c7b5;
  border-radius: 99px;
  background: #eee7db;
  color: #7c715f;
  font-size: 9.5px;
  white-space: nowrap;
}

.save-error-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 6px 8px 6px 10px;
  border: 1px solid #e6b9af;
  border-radius: 7px;
  background: var(--danger-soft);
  color: #8d3528;
  font-size: 11px;
  line-height: 1.5;
}

.save-error-bar button {
  flex: 0 0 auto;
  padding: 2px 7px;
  border: 1px solid currentColor;
  border-radius: 5px;
  font-size: 10px;
  font-weight: 700;
}

.canvas-stage {
  position: relative;
  min-height: 0;
  flex: 1;
  overflow: hidden;
  background: #fffdf8;
}

.board-canvas {
  display: block;
  width: 100%;
  height: 100%;
  cursor: crosshair;
  outline: none;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
}

.canvas-stage.tool-lasso .board-canvas {
  cursor: default;
}

.canvas-stage.tool-eraser .board-canvas {
  cursor: cell;
}

.canvas-stage.locked .board-canvas {
  cursor: default;
}

.lock-ribbon {
  position: absolute;
  z-index: 10;
  top: 11px;
  left: 50%;
  display: flex;
  align-items: center;
  gap: 5px;
  padding: 6px 11px;
  border: 1px solid #cfc4b2;
  border-radius: 99px;
  background: rgba(247, 240, 228, 0.94);
  color: #6f6555;
  box-shadow: 0 4px 16px rgba(48, 39, 25, 0.1);
  font-size: 10.5px;
  font-weight: 600;
  white-space: nowrap;
  transform: translateX(-50%);
  pointer-events: none;
  backdrop-filter: blur(6px);
}

.canvas-empty-hint {
  position: absolute;
  top: 50%;
  left: 50%;
  display: flex;
  align-items: center;
  flex-direction: column;
  gap: 7px;
  color: #b0a797;
  font-size: 12px;
  letter-spacing: 0.03em;
  text-align: center;
  transform: translate(-50%, -50%);
  pointer-events: none;
  white-space: nowrap;
}

.canvas-empty-hint small {
  color: #beb6a8;
  font-size: 10px;
  letter-spacing: 0;
}

.hint-line {
  width: 34px;
  height: 1px;
  background: #d5ccbd;
}

.insert-panel {
  position: absolute;
  z-index: 20;
  top: 13px;
  left: 50%;
  width: min(400px, calc(100% - 26px));
  padding: 13px 14px 12px;
  border: 1px solid #cfc7b8;
  border-radius: 12px;
  background: rgba(255, 253, 247, 0.98);
  box-shadow: 0 14px 40px rgba(42, 34, 22, 0.2);
  transform: translateX(-50%);
  backdrop-filter: blur(10px);
}

.insert-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.insert-head > div {
  display: flex;
  flex-direction: column;
}

.insert-kicker {
  color: var(--teal);
  font-family: var(--mono);
  font-size: 8.5px;
  font-weight: 700;
  letter-spacing: 0.12em;
}

.insert-head strong {
  margin-top: 2px;
  font-family: var(--serif);
  font-size: 16px;
}

.insert-close {
  display: inline-flex;
  width: 25px;
  height: 25px;
  align-items: center;
  justify-content: center;
  border-radius: 6px;
  color: var(--muted);
}

.insert-close:hover {
  background: #eee7da;
  color: var(--ink);
}

.insert-form {
  margin-top: 9px;
}

.insert-textarea,
.insert-input {
  width: 100%;
  border: 1px solid #d5ccbd;
  border-radius: 8px;
  background: #fffefa;
  color: var(--ink);
  font-size: 13px;
  outline: none;
}

.insert-textarea {
  padding: 8px 9px;
  line-height: 1.7;
  resize: vertical;
}

.insert-input {
  height: 36px;
  padding: 6px 9px;
}

.insert-textarea:focus,
.insert-input:focus {
  border-color: #7ca59c;
  box-shadow: 0 0 0 3px rgba(23, 100, 92, 0.09);
}

.latex-preview {
  max-height: 100px;
  margin-top: 8px;
  overflow: auto;
  padding: 6px 8px;
  border: 1px dashed #d4caba;
  border-radius: 7px;
  background: #fbf8f1;
  color: var(--ink);
  font-size: 13px;
  text-align: center;
}

.insert-error {
  margin: 7px 0 0;
  color: var(--danger);
  font-size: 11px;
  line-height: 1.6;
}

.insert-actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 7px;
  margin-top: 9px;
}

.insert-hint {
  margin-right: auto;
  color: var(--muted);
  font-size: 9.5px;
}

.selection-bar {
  position: absolute;
  z-index: 11;
  bottom: 12px;
  left: 12px;
  display: flex;
  max-width: calc(100% - 24px);
  align-items: center;
  gap: 8px;
  padding: 5px 7px 5px 10px;
  border: 1px solid #b8d1cb;
  border-radius: 99px;
  background: rgba(240, 249, 246, 0.95);
  color: #28534c;
  box-shadow: 0 5px 18px rgba(28, 69, 61, 0.12);
  font-size: 10px;
  white-space: nowrap;
}

.selection-bar strong {
  font-family: var(--mono);
}

.selection-delete {
  padding: 2px 6px;
  border-radius: 5px;
  background: var(--teal);
  color: #fff9e9;
  font-size: 9.5px;
  font-weight: 700;
}

.selection-delete:hover {
  background: var(--teal-dark);
}

.selection-clear {
  display: inline-flex;
  width: 19px;
  height: 19px;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  color: #58746f;
}

.selection-clear:hover {
  background: rgba(23, 100, 92, 0.11);
}

.zoom-cluster {
  position: absolute;
  z-index: 11;
  right: 12px;
  bottom: 12px;
  display: flex;
  height: 30px;
  align-items: center;
  gap: 1px;
  padding: 2px;
  border: 1px solid #d8d0c2;
  border-radius: 8px;
  background: rgba(255, 252, 246, 0.93);
  color: #5e665f;
  box-shadow: 0 4px 14px rgba(51, 42, 28, 0.08);
  backdrop-filter: blur(8px);
}

.zoom-cluster button {
  display: inline-flex;
  width: 25px;
  height: 24px;
  align-items: center;
  justify-content: center;
  border-radius: 5px;
}

.zoom-cluster button:hover {
  background: #ede7dc;
  color: var(--teal-dark);
}

.zoom-value {
  width: 39px;
  font-size: 9.5px;
  text-align: center;
}

.zoom-sep {
  width: 1px;
  height: 15px;
  margin: 0 2px;
  background: #d9d1c3;
}

@media (max-width: 1260px) {
  .board-toolbar {
    gap: 5px;
    padding: 8px 9px 7px;
  }
  .tool-btn {
    padding: 0 5px;
  }
  .tool-btn span {
    display: none;
  }
  .tool-btn {
    width: 27px;
    justify-content: center;
    padding: 0;
  }
  .shape-btn {
    width: 25px;
  }
  .mini-btn {
    padding: 0 4px;
  }
  .mini-btn span {
    display: none;
  }
  .size-slider {
    width: 52px;
  }
  .swatch {
    width: 15px;
    height: 15px;
  }
}
</style>
