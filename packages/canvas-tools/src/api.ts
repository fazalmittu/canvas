import {
  createShapeId,
  createId,
  type Result,
  ok,
  err,
  type BBox,
  type Style,
  type Point,
} from '@canvas/shared'
import {
  CanvasStore,
  type ShapeRecord,
  type CommentRecord,
  type TaskMarkerRecord,
  CURRENT_SCHEMA_VERSION,
  validateShapeProps,
} from '@canvas/core'
import type {
  CreateShapeInput,
  UpdateShapeInput,
  DeleteShapeInput,
  CreateTextInput,
  CreatePathInput,
  CreateRectInput,
  CreateEllipseInput,
  CreateArrowInput,
  GroupShapesInput,
  UngroupInput,
  AlignInput,
  DistributeInput,
  SetStyleInput,
  BringToFrontInput,
  SendToBackInput,
  AddCommentInput,
  ResolveCommentInput,
  SetTaskMarkerInput,
  SignalReadyInput,
  GetShapesQuery,
  RenderPreviewParams,
} from './validators.js'
import {
  validateWithinWorldBounds,
  validateShapeSize,
  validatePathPoints,
  validateTextLength,
  validateGroupSize,
  type ToolLimits,
  DEFAULT_TOOL_LIMITS,
} from './limits.js'

// ============================================================================
// Canvas Tools API
// ============================================================================

export class CanvasToolsAPI {
  private store: CanvasStore
  private limits: ToolLimits
  private readySignals: Map<string, boolean> = new Map()

  constructor(store: CanvasStore, limits: Partial<ToolLimits> = {}) {
    this.store = store
    this.limits = { ...DEFAULT_TOOL_LIMITS, ...limits }
  }

  // ============================================================================
  // Read Tools
  // ============================================================================

  getDocumentSummary(): Result<ReturnType<CanvasStore['getDocumentSummary']>> {
    return ok(this.store.getDocumentSummary(), this.store.getRevision())
  }

  getShapes(query?: GetShapesQuery): Result<ShapeRecord[]> {
    const shapes = this.store.getShapes(query)

    // Filter by bbox if provided
    if (query?.bbox) {
      const { x, y, w, h } = query.bbox
      const filtered = shapes.filter((s) => {
        return s.x >= x && s.x <= x + w && s.y >= y && s.y <= y + h
      })
      return ok(filtered, this.store.getRevision())
    }

    return ok(shapes, this.store.getRevision())
  }

  getShape(id: string): Result<ShapeRecord | null> {
    const shape = this.store.getShape(id)
    return ok(shape ?? null, this.store.getRevision())
  }

  getComments(): Result<CommentRecord[]> {
    return ok(this.store.getComments(), this.store.getRevision())
  }

  getUnresolvedComments(): Result<CommentRecord[]> {
    return ok(this.store.getUnresolvedComments(), this.store.getRevision())
  }

  getTaskMarkers(): Result<TaskMarkerRecord[]> {
    return ok(this.store.getTaskMarkers(), this.store.getRevision())
  }

  diffSince(revision: number): Result<ReturnType<CanvasStore['getTransactionsSince']>> {
    const transactions = this.store.getTransactionsSince(revision)
    return ok(transactions, this.store.getRevision())
  }

  // ============================================================================
  // Write Tools - Shapes
  // ============================================================================

  createShape(input: CreateShapeInput): Result<{ id: string }> {
    try {
      validateWithinWorldBounds(input.x, input.y, this.limits)
      validateShapeProps(input.shapeType, input.props)

      const id = createShapeId()
      const pageId = input.pageId
      const zIndex = input.zIndex ?? this.store.getNextZIndex(pageId)

      const shape: ShapeRecord = {
        id,
        typeName: 'shape',
        version: CURRENT_SCHEMA_VERSION,
        pageId,
        shapeType: input.shapeType,
        x: input.x,
        y: input.y,
        rotation: input.rotation ?? 0,
        props: input.props,
        style: input.style,
        zIndex,
        locked: false,
        provenance: {
          agentId: input.agentId,
          opId: input.opId,
          reason: input.reason,
          timestamp: new Date().toISOString(),
        },
      }

      this.store.applyTransaction({
        opId: input.opId,
        agentId: input.agentId,
        reason: input.reason,
        adds: [shape],
        updates: [],
        deletes: [],
      })

      return ok({ id }, this.store.getRevision())
    } catch (e) {
      return err(e instanceof Error ? e.message : String(e), this.store.getRevision())
    }
  }

  updateShape(input: UpdateShapeInput): Result<{ id: string }> {
    try {
      const existing = this.store.getShape(input.id)
      if (!existing) {
        return err(`Shape not found: ${input.id}`, this.store.getRevision())
      }

      this.store.applyTransaction({
        opId: input.opId,
        agentId: input.agentId,
        reason: input.reason,
        adds: [],
        updates: [{ id: input.id, patch: input.patch }],
        deletes: [],
      })

      return ok({ id: input.id }, this.store.getRevision())
    } catch (e) {
      return err(e instanceof Error ? e.message : String(e), this.store.getRevision())
    }
  }

  deleteShape(input: DeleteShapeInput): Result<{ id: string }> {
    try {
      const existing = this.store.getShape(input.id)
      if (!existing) {
        return err(`Shape not found: ${input.id}`, this.store.getRevision())
      }

      this.store.applyTransaction({
        opId: input.opId,
        agentId: input.agentId,
        reason: input.reason,
        adds: [],
        updates: [],
        deletes: [input.id],
      })

      return ok({ id: input.id }, this.store.getRevision())
    } catch (e) {
      return err(e instanceof Error ? e.message : String(e), this.store.getRevision())
    }
  }

  // ============================================================================
  // Convenience Shape Creators
  // ============================================================================

  createRect(input: CreateRectInput): Result<{ id: string }> {
    validateShapeSize(input.w, input.h, this.limits)
    return this.createShape({
      ...input,
      shapeType: 'rect',
      props: { w: input.w, h: input.h },
      style: input.style,
    })
  }

  createEllipse(input: CreateEllipseInput): Result<{ id: string }> {
    validateShapeSize(input.w, input.h, this.limits)
    return this.createShape({
      ...input,
      shapeType: 'ellipse',
      props: { w: input.w, h: input.h },
      style: input.style,
    })
  }

  createText(input: CreateTextInput): Result<{ id: string }> {
    validateTextLength(input.text, this.limits)
    return this.createShape({
      ...input,
      shapeType: 'text',
      props: {
        text: input.text,
        w: input.box?.w,
        h: input.box?.h,
        autoSize: !input.box,
      },
      style: input.style,
    })
  }

  createPath(input: CreatePathInput): Result<{ id: string }> {
    // Validate points exist
    if (!input.points || input.points.length < 2) {
      return err('Path requires at least 2 points', this.store.getRevision())
    }

    validatePathPoints(input.points, this.limits)

    // Use first point as origin
    const origin = input.points[0]!
    const relativePoints = input.points.map((p) => ({
      x: p.x - origin.x,
      y: p.y - origin.y,
    }))

    return this.createShape({
      ...input,
      shapeType: 'path',
      x: origin.x,
      y: origin.y,
      props: {
        points: relativePoints,
        closed: input.closed ?? false,
      },
      style: input.style,
    })
  }

  createArrow(input: CreateArrowInput): Result<{ id: string }> {
    return this.createShape({
      ...input,
      shapeType: 'arrow',
      x: input.start.x,
      y: input.start.y,
      props: {
        start: { x: 0, y: 0 },
        end: { x: input.end.x - input.start.x, y: input.end.y - input.start.y },
        bend: input.bend,
        arrowheadStart: input.arrowheadStart ?? 'none',
        arrowheadEnd: input.arrowheadEnd ?? 'arrow',
      },
      style: input.style,
    })
  }

  // ============================================================================
  // Group Operations
  // ============================================================================

  groupShapes(input: GroupShapesInput): Result<{ groupId: string; childIds: string[] }> {
    try {
      validateGroupSize(input.ids.length, this.limits)

      const shapes = input.ids
        .map((id) => this.store.getShape(id))
        .filter((s): s is ShapeRecord => s !== undefined)

      if (shapes.length !== input.ids.length) {
        return err('Some shapes not found', this.store.getRevision())
      }

      // Check all shapes are on same page
      const pageIds = new Set(shapes.map((s) => s.pageId))
      if (pageIds.size !== 1) {
        return err('Cannot group shapes from different pages', this.store.getRevision())
      }

      const pageId = shapes[0]!.pageId
      const groupId = createShapeId()

      // Calculate group bounding box
      let minX = Infinity,
        minY = Infinity,
        maxX = -Infinity,
        maxY = -Infinity
      for (const shape of shapes) {
        minX = Math.min(minX, shape.x)
        minY = Math.min(minY, shape.y)
        maxX = Math.max(maxX, shape.x)
        maxY = Math.max(maxY, shape.y)
      }

      const group: ShapeRecord = {
        id: groupId,
        typeName: 'shape',
        version: CURRENT_SCHEMA_VERSION,
        pageId,
        shapeType: 'group',
        x: minX,
        y: minY,
        rotation: 0,
        props: { childIds: input.ids },
        zIndex: this.store.getNextZIndex(pageId),
        provenance: {
          agentId: input.agentId,
          opId: input.opId,
          reason: input.reason,
          timestamp: new Date().toISOString(),
        },
      }

      // Update children to reference parent
      const updates = input.ids.map((id) => ({
        id,
        patch: { parentId: groupId },
      }))

      this.store.applyTransaction({
        opId: input.opId,
        agentId: input.agentId,
        reason: input.reason,
        adds: [group],
        updates,
        deletes: [],
      })

      return ok({ groupId, childIds: input.ids }, this.store.getRevision())
    } catch (e) {
      return err(e instanceof Error ? e.message : String(e), this.store.getRevision())
    }
  }

  ungroup(input: UngroupInput): Result<{ childIds: string[] }> {
    try {
      const group = this.store.getShape(input.groupId)
      if (!group || group.shapeType !== 'group') {
        return err(`Group not found: ${input.groupId}`, this.store.getRevision())
      }

      const childIds = (group.props as { childIds: string[] }).childIds

      // Remove parentId from children
      const updates = childIds.map((id) => ({
        id,
        patch: { parentId: undefined },
      }))

      this.store.applyTransaction({
        opId: input.opId,
        agentId: input.agentId,
        reason: input.reason,
        adds: [],
        updates,
        deletes: [input.groupId],
      })

      return ok({ childIds }, this.store.getRevision())
    } catch (e) {
      return err(e instanceof Error ? e.message : String(e), this.store.getRevision())
    }
  }

  // ============================================================================
  // Alignment & Distribution
  // ============================================================================

  align(input: AlignInput): Result<{ ids: string[] }> {
    try {
      const shapes = input.ids
        .map((id) => this.store.getShape(id))
        .filter((s): s is ShapeRecord => s !== undefined)

      if (shapes.length < 2) {
        return err('Need at least 2 shapes to align', this.store.getRevision())
      }

      let targetValue: number
      const updates: { id: string; patch: Record<string, unknown> }[] = []

      switch (input.mode) {
        case 'left':
          targetValue = Math.min(...shapes.map((s) => s.x))
          updates.push(...shapes.map((s) => ({ id: s.id, patch: { x: targetValue } })))
          break
        case 'right':
          targetValue = Math.max(...shapes.map((s) => s.x))
          updates.push(...shapes.map((s) => ({ id: s.id, patch: { x: targetValue } })))
          break
        case 'top':
          targetValue = Math.min(...shapes.map((s) => s.y))
          updates.push(...shapes.map((s) => ({ id: s.id, patch: { y: targetValue } })))
          break
        case 'bottom':
          targetValue = Math.max(...shapes.map((s) => s.y))
          updates.push(...shapes.map((s) => ({ id: s.id, patch: { y: targetValue } })))
          break
        case 'centerX':
          targetValue = shapes.reduce((sum, s) => sum + s.x, 0) / shapes.length
          updates.push(...shapes.map((s) => ({ id: s.id, patch: { x: targetValue } })))
          break
        case 'centerY':
          targetValue = shapes.reduce((sum, s) => sum + s.y, 0) / shapes.length
          updates.push(...shapes.map((s) => ({ id: s.id, patch: { y: targetValue } })))
          break
      }

      this.store.applyTransaction({
        opId: input.opId,
        agentId: input.agentId,
        reason: input.reason,
        adds: [],
        updates,
        deletes: [],
      })

      return ok({ ids: input.ids }, this.store.getRevision())
    } catch (e) {
      return err(e instanceof Error ? e.message : String(e), this.store.getRevision())
    }
  }

  distribute(input: DistributeInput): Result<{ ids: string[] }> {
    try {
      const shapes = input.ids
        .map((id) => this.store.getShape(id))
        .filter((s): s is ShapeRecord => s !== undefined)

      if (shapes.length < 3) {
        return err('Need at least 3 shapes to distribute', this.store.getRevision())
      }

      const axis = input.axis
      const sorted = [...shapes].sort((a, b) => (axis === 'x' ? a.x - b.x : a.y - b.y))

      const first = sorted[0]!
      const last = sorted[sorted.length - 1]!
      const total = axis === 'x' ? last.x - first.x : last.y - first.y
      const gap = total / (sorted.length - 1)

      const updates = sorted.map((shape, i) => ({
        id: shape.id,
        patch: {
          [axis]: (axis === 'x' ? first.x : first.y) + gap * i,
        },
      }))

      this.store.applyTransaction({
        opId: input.opId,
        agentId: input.agentId,
        reason: input.reason,
        adds: [],
        updates,
        deletes: [],
      })

      return ok({ ids: input.ids }, this.store.getRevision())
    } catch (e) {
      return err(e instanceof Error ? e.message : String(e), this.store.getRevision())
    }
  }

  // ============================================================================
  // Style Operations
  // ============================================================================

  setStyle(input: SetStyleInput): Result<{ ids: string[] }> {
    try {
      const updates = input.ids.map((id) => ({
        id,
        patch: { style: input.stylePatch },
      }))

      this.store.applyTransaction({
        opId: input.opId,
        agentId: input.agentId,
        reason: input.reason,
        adds: [],
        updates,
        deletes: [],
      })

      return ok({ ids: input.ids }, this.store.getRevision())
    } catch (e) {
      return err(e instanceof Error ? e.message : String(e), this.store.getRevision())
    }
  }

  // ============================================================================
  // Z-Index Operations
  // ============================================================================

  bringToFront(input: BringToFrontInput): Result<{ ids: string[] }> {
    try {
      const shapes = input.ids
        .map((id) => this.store.getShape(id))
        .filter((s): s is ShapeRecord => s !== undefined)

      if (shapes.length === 0) {
        return err('No shapes found', this.store.getRevision())
      }

      const pageId = shapes[0]!.pageId
      let maxZ = this.store.getNextZIndex(pageId)

      const updates = shapes.map((shape) => ({
        id: shape.id,
        patch: { zIndex: maxZ++ },
      }))

      this.store.applyTransaction({
        opId: input.opId,
        agentId: input.agentId,
        reason: input.reason,
        adds: [],
        updates,
        deletes: [],
      })

      return ok({ ids: input.ids }, this.store.getRevision())
    } catch (e) {
      return err(e instanceof Error ? e.message : String(e), this.store.getRevision())
    }
  }

  sendToBack(input: SendToBackInput): Result<{ ids: string[] }> {
    try {
      const shapes = input.ids
        .map((id) => this.store.getShape(id))
        .filter((s): s is ShapeRecord => s !== undefined)

      if (shapes.length === 0) {
        return err('No shapes found', this.store.getRevision())
      }

      const pageId = shapes[0]!.pageId
      const allShapes = this.store.getShapes({ pageId })
      const minZ = Math.min(...allShapes.map((s) => s.zIndex))

      let z = minZ - shapes.length
      const updates = shapes.map((shape) => ({
        id: shape.id,
        patch: { zIndex: z++ },
      }))

      this.store.applyTransaction({
        opId: input.opId,
        agentId: input.agentId,
        reason: input.reason,
        adds: [],
        updates,
        deletes: [],
      })

      return ok({ ids: input.ids }, this.store.getRevision())
    } catch (e) {
      return err(e instanceof Error ? e.message : String(e), this.store.getRevision())
    }
  }

  // ============================================================================
  // Coordination Tools
  // ============================================================================

  addComment(input: AddCommentInput): Result<{ id: string }> {
    try {
      const id = createId('comment')

      const comment: CommentRecord = {
        id,
        typeName: 'comment',
        version: CURRENT_SCHEMA_VERSION,
        targetShapeId: input.targetShapeId,
        targetBBox: input.targetBBox,
        severity: input.severity,
        text: input.text,
        authorAgentId: input.agentId,
        resolved: false,
        provenance: {
          agentId: input.agentId,
          opId: input.opId,
          reason: input.reason,
          timestamp: new Date().toISOString(),
        },
      }

      this.store.applyTransaction({
        opId: input.opId,
        agentId: input.agentId,
        reason: input.reason,
        adds: [comment],
        updates: [],
        deletes: [],
      })

      return ok({ id }, this.store.getRevision())
    } catch (e) {
      return err(e instanceof Error ? e.message : String(e), this.store.getRevision())
    }
  }

  resolveComment(input: ResolveCommentInput): Result<{ id: string }> {
    try {
      this.store.applyTransaction({
        opId: input.opId,
        agentId: input.agentId,
        reason: input.reason,
        adds: [],
        updates: [
          {
            id: input.commentId,
            patch: { resolved: true, resolvedBy: input.agentId },
          },
        ],
        deletes: [],
      })

      return ok({ id: input.commentId }, this.store.getRevision())
    } catch (e) {
      return err(e instanceof Error ? e.message : String(e), this.store.getRevision())
    }
  }

  setTaskMarker(input: SetTaskMarkerInput): Result<{ id: string }> {
    try {
      const id = createId('task')

      const marker: TaskMarkerRecord = {
        id,
        typeName: 'taskMarker',
        version: CURRENT_SCHEMA_VERSION,
        bbox: input.bbox,
        ownerAgentId: input.agentId,
        status: input.status,
        description: input.description,
        provenance: {
          agentId: input.agentId,
          opId: input.opId,
          reason: input.reason,
          timestamp: new Date().toISOString(),
        },
      }

      this.store.applyTransaction({
        opId: input.opId,
        agentId: input.agentId,
        reason: input.reason,
        adds: [marker],
        updates: [],
        deletes: [],
      })

      return ok({ id }, this.store.getRevision())
    } catch (e) {
      return err(e instanceof Error ? e.message : String(e), this.store.getRevision())
    }
  }

  signalReady(input: SignalReadyInput): Result<{ agentId: string }> {
    this.readySignals.set(input.agentId, true)
    return ok({ agentId: input.agentId }, this.store.getRevision())
  }

  isAgentReady(agentId: string): boolean {
    return this.readySignals.get(agentId) ?? false
  }

  clearReadySignals(): void {
    this.readySignals.clear()
  }

  getReadyAgents(): string[] {
    return [...this.readySignals.entries()]
      .filter(([, ready]) => ready)
      .map(([agentId]) => agentId)
  }
}

