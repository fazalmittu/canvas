// ============================================================================
// Canvas Tools Limits
// ============================================================================

export interface ToolLimits {
  maxShapesPerOp: number
  maxPointsPerPath: number
  maxTextLength: number
  maxGroupSize: number
  minShapeSize: number
  maxShapeSize: number
  worldBounds: {
    minX: number
    maxX: number
    minY: number
    maxY: number
  }
}

export const DEFAULT_TOOL_LIMITS: ToolLimits = {
  maxShapesPerOp: 200,
  maxPointsPerPath: 5000,
  maxTextLength: 10000,
  maxGroupSize: 100,
  minShapeSize: 1,
  maxShapeSize: 10000,
  worldBounds: {
    minX: -50000,
    maxX: 50000,
    minY: -50000,
    maxY: 50000,
  },
}

export function validateWithinWorldBounds(
  x: number,
  y: number,
  limits: ToolLimits = DEFAULT_TOOL_LIMITS
): void {
  if (
    x < limits.worldBounds.minX ||
    x > limits.worldBounds.maxX ||
    y < limits.worldBounds.minY ||
    y > limits.worldBounds.maxY
  ) {
    throw new Error(
      `Position (${x}, ${y}) is outside world bounds [${limits.worldBounds.minX}, ${limits.worldBounds.maxX}] x [${limits.worldBounds.minY}, ${limits.worldBounds.maxY}]`
    )
  }
}

export function validateShapeSize(
  w: number,
  h: number,
  limits: ToolLimits = DEFAULT_TOOL_LIMITS
): void {
  if (w < limits.minShapeSize || h < limits.minShapeSize) {
    throw new Error(
      `Shape size (${w} x ${h}) is smaller than minimum (${limits.minShapeSize})`
    )
  }
  if (w > limits.maxShapeSize || h > limits.maxShapeSize) {
    throw new Error(
      `Shape size (${w} x ${h}) exceeds maximum (${limits.maxShapeSize})`
    )
  }
}

export function validatePathPoints(
  points: unknown[],
  limits: ToolLimits = DEFAULT_TOOL_LIMITS
): void {
  if (points.length > limits.maxPointsPerPath) {
    throw new Error(
      `Path has ${points.length} points, exceeds maximum of ${limits.maxPointsPerPath}`
    )
  }
}

export function validateTextLength(
  text: string,
  limits: ToolLimits = DEFAULT_TOOL_LIMITS
): void {
  if (text.length > limits.maxTextLength) {
    throw new Error(
      `Text length ${text.length} exceeds maximum of ${limits.maxTextLength}`
    )
  }
}

export function validateGroupSize(
  count: number,
  limits: ToolLimits = DEFAULT_TOOL_LIMITS
): void {
  if (count > limits.maxGroupSize) {
    throw new Error(
      `Cannot group ${count} shapes, exceeds maximum of ${limits.maxGroupSize}`
    )
  }
}

