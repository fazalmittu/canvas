// ============================================================================
// Tool Definitions for LLM Function Calling
// ============================================================================

export interface ToolParameter {
  name: string
  type: 'string' | 'number' | 'boolean' | 'object' | 'array'
  description: string
  required: boolean
  enum?: string[]
  properties?: Record<string, ToolParameter>
  items?: ToolParameter
}

export interface ToolDefinition {
  name: string
  description: string
  parameters: ToolParameter[]
}

// ============================================================================
// Shape Creation Tools
// ============================================================================

export const createRectTool: ToolDefinition = {
  name: 'createRect',
  description: 'Create a rectangle shape on the canvas',
  parameters: [
    { name: 'pageId', type: 'string', description: 'The page to add the shape to', required: true },
    { name: 'x', type: 'number', description: 'X coordinate of the rectangle', required: true },
    { name: 'y', type: 'number', description: 'Y coordinate of the rectangle', required: true },
    { name: 'w', type: 'number', description: 'Width of the rectangle', required: true },
    { name: 'h', type: 'number', description: 'Height of the rectangle', required: true },
    {
      name: 'style',
      type: 'object',
      description: 'Style properties (stroke, fill, strokeWidth, opacity)',
      required: false,
    },
  ],
}

export const createEllipseTool: ToolDefinition = {
  name: 'createEllipse',
  description: 'Create an ellipse/circle shape on the canvas',
  parameters: [
    { name: 'pageId', type: 'string', description: 'The page to add the shape to', required: true },
    { name: 'x', type: 'number', description: 'X coordinate of the ellipse center', required: true },
    { name: 'y', type: 'number', description: 'Y coordinate of the ellipse center', required: true },
    { name: 'w', type: 'number', description: 'Width of the ellipse', required: true },
    { name: 'h', type: 'number', description: 'Height of the ellipse', required: true },
    {
      name: 'style',
      type: 'object',
      description: 'Style properties (stroke, fill, strokeWidth, opacity)',
      required: false,
    },
  ],
}

export const createTextTool: ToolDefinition = {
  name: 'createText',
  description: 'Create a text element on the canvas',
  parameters: [
    { name: 'pageId', type: 'string', description: 'The page to add the text to', required: true },
    { name: 'x', type: 'number', description: 'X coordinate of the text', required: true },
    { name: 'y', type: 'number', description: 'Y coordinate of the text', required: true },
    { name: 'text', type: 'string', description: 'The text content', required: true },
    {
      name: 'style',
      type: 'object',
      description: 'Style properties (font, fontSize, fill)',
      required: false,
    },
    {
      name: 'box',
      type: 'object',
      description: 'Optional bounding box {w, h} for text wrapping',
      required: false,
    },
  ],
}

export const createPathTool: ToolDefinition = {
  name: 'createPath',
  description: 'Create a path/line from a series of points',
  parameters: [
    { name: 'pageId', type: 'string', description: 'The page to add the path to', required: true },
    {
      name: 'points',
      type: 'array',
      description: 'Array of {x, y} points defining the path',
      required: true,
      items: { name: 'point', type: 'object', description: 'A point with x and y coordinates', required: true },
    },
    { name: 'closed', type: 'boolean', description: 'Whether to close the path', required: false },
    {
      name: 'style',
      type: 'object',
      description: 'Style properties (stroke, strokeWidth)',
      required: false,
    },
  ],
}

export const createArrowTool: ToolDefinition = {
  name: 'createArrow',
  description: 'Create an arrow between two points',
  parameters: [
    { name: 'pageId', type: 'string', description: 'The page to add the arrow to', required: true },
    {
      name: 'start',
      type: 'object',
      description: 'Start point {x, y}',
      required: true,
    },
    {
      name: 'end',
      type: 'object',
      description: 'End point {x, y}',
      required: true,
    },
    { name: 'bend', type: 'number', description: 'Amount to bend the arrow', required: false },
    {
      name: 'arrowheadStart',
      type: 'string',
      description: 'Arrowhead style at start',
      required: false,
      enum: ['none', 'arrow', 'triangle', 'diamond'],
    },
    {
      name: 'arrowheadEnd',
      type: 'string',
      description: 'Arrowhead style at end',
      required: false,
      enum: ['none', 'arrow', 'triangle', 'diamond'],
    },
    {
      name: 'style',
      type: 'object',
      description: 'Style properties (stroke, strokeWidth)',
      required: false,
    },
  ],
}

// ============================================================================
// Shape Modification Tools
// ============================================================================

export const updateShapeTool: ToolDefinition = {
  name: 'updateShape',
  description: 'Update properties of an existing shape',
  parameters: [
    { name: 'id', type: 'string', description: 'ID of the shape to update', required: true },
    {
      name: 'patch',
      type: 'object',
      description: 'Properties to update (x, y, rotation, style, props)',
      required: true,
    },
  ],
}

export const deleteShapeTool: ToolDefinition = {
  name: 'deleteShape',
  description: 'Delete a shape from the canvas',
  parameters: [
    { name: 'id', type: 'string', description: 'ID of the shape to delete', required: true },
  ],
}

export const setStyleTool: ToolDefinition = {
  name: 'setStyle',
  description: 'Set style properties on one or more shapes',
  parameters: [
    {
      name: 'ids',
      type: 'array',
      description: 'IDs of shapes to style',
      required: true,
      items: { name: 'id', type: 'string', description: 'Shape ID', required: true },
    },
    {
      name: 'stylePatch',
      type: 'object',
      description: 'Style properties to apply (stroke, fill, strokeWidth, opacity, font, fontSize)',
      required: true,
    },
  ],
}

// ============================================================================
// Layout Tools
// ============================================================================

export const groupShapesTool: ToolDefinition = {
  name: 'groupShapes',
  description: 'Group multiple shapes together',
  parameters: [
    {
      name: 'ids',
      type: 'array',
      description: 'IDs of shapes to group',
      required: true,
      items: { name: 'id', type: 'string', description: 'Shape ID', required: true },
    },
  ],
}

export const ungroupTool: ToolDefinition = {
  name: 'ungroup',
  description: 'Ungroup a group shape',
  parameters: [
    { name: 'groupId', type: 'string', description: 'ID of the group to ungroup', required: true },
  ],
}

export const alignTool: ToolDefinition = {
  name: 'align',
  description: 'Align multiple shapes',
  parameters: [
    {
      name: 'ids',
      type: 'array',
      description: 'IDs of shapes to align',
      required: true,
      items: { name: 'id', type: 'string', description: 'Shape ID', required: true },
    },
    {
      name: 'mode',
      type: 'string',
      description: 'Alignment mode',
      required: true,
      enum: ['left', 'right', 'top', 'bottom', 'centerX', 'centerY'],
    },
  ],
}

export const distributeTool: ToolDefinition = {
  name: 'distribute',
  description: 'Distribute shapes evenly along an axis',
  parameters: [
    {
      name: 'ids',
      type: 'array',
      description: 'IDs of shapes to distribute (min 3)',
      required: true,
      items: { name: 'id', type: 'string', description: 'Shape ID', required: true },
    },
    {
      name: 'axis',
      type: 'string',
      description: 'Axis to distribute along',
      required: true,
      enum: ['x', 'y'],
    },
  ],
}

export const bringToFrontTool: ToolDefinition = {
  name: 'bringToFront',
  description: 'Bring shapes to the front (top z-order)',
  parameters: [
    {
      name: 'ids',
      type: 'array',
      description: 'IDs of shapes to bring forward',
      required: true,
      items: { name: 'id', type: 'string', description: 'Shape ID', required: true },
    },
  ],
}

export const sendToBackTool: ToolDefinition = {
  name: 'sendToBack',
  description: 'Send shapes to the back (bottom z-order)',
  parameters: [
    {
      name: 'ids',
      type: 'array',
      description: 'IDs of shapes to send back',
      required: true,
      items: { name: 'id', type: 'string', description: 'Shape ID', required: true },
    },
  ],
}

// ============================================================================
// Coordination Tools
// ============================================================================

export const addCommentTool: ToolDefinition = {
  name: 'addComment',
  description: 'Add a comment/critique to the canvas',
  parameters: [
    { name: 'text', type: 'string', description: 'Comment text', required: true },
    {
      name: 'severity',
      type: 'string',
      description: 'Comment severity',
      required: true,
      enum: ['note', 'warn', 'blocker'],
    },
    { name: 'targetShapeId', type: 'string', description: 'ID of shape to attach comment to', required: false },
    {
      name: 'targetBBox',
      type: 'object',
      description: 'Bounding box area for the comment {x, y, w, h}',
      required: false,
    },
  ],
}

export const resolveCommentTool: ToolDefinition = {
  name: 'resolveComment',
  description: 'Mark a comment as resolved',
  parameters: [
    { name: 'commentId', type: 'string', description: 'ID of comment to resolve', required: true },
  ],
}

export const setTaskMarkerTool: ToolDefinition = {
  name: 'setTaskMarker',
  description: 'Set a task marker on the canvas',
  parameters: [
    {
      name: 'bbox',
      type: 'object',
      description: 'Bounding box for the task region {x, y, w, h}',
      required: true,
    },
    {
      name: 'status',
      type: 'string',
      description: 'Task status',
      required: true,
      enum: ['todo', 'doing', 'review', 'done'],
    },
    { name: 'description', type: 'string', description: 'Task description', required: false },
  ],
}

export const signalReadyTool: ToolDefinition = {
  name: 'signalReady',
  description: 'Signal that the agent has completed its current task and is ready for review',
  parameters: [],
}

// ============================================================================
// Read Tools
// ============================================================================

export const getDocumentSummaryTool: ToolDefinition = {
  name: 'getDocumentSummary',
  description: 'Get a summary of the document including shape counts and bounding box',
  parameters: [],
}

export const getShapesTool: ToolDefinition = {
  name: 'getShapes',
  description: 'Get shapes from the canvas with optional filtering',
  parameters: [
    {
      name: 'ids',
      type: 'array',
      description: 'Specific shape IDs to retrieve',
      required: false,
      items: { name: 'id', type: 'string', description: 'Shape ID', required: true },
    },
    {
      name: 'shapeTypes',
      type: 'array',
      description: 'Filter by shape types',
      required: false,
      items: { name: 'type', type: 'string', description: 'Shape type', required: true },
    },
    { name: 'pageId', type: 'string', description: 'Filter by page', required: false },
    {
      name: 'bbox',
      type: 'object',
      description: 'Filter by bounding box {x, y, w, h}',
      required: false,
    },
    { name: 'limit', type: 'number', description: 'Maximum number of shapes to return', required: false },
  ],
}

export const getUnresolvedCommentsTool: ToolDefinition = {
  name: 'getUnresolvedComments',
  description: 'Get all unresolved comments/critiques',
  parameters: [],
}

// ============================================================================
// All Tools Export
// ============================================================================

export const ALL_TOOLS: ToolDefinition[] = [
  // Creation
  createRectTool,
  createEllipseTool,
  createTextTool,
  createPathTool,
  createArrowTool,
  // Modification
  updateShapeTool,
  deleteShapeTool,
  setStyleTool,
  // Layout
  groupShapesTool,
  ungroupTool,
  alignTool,
  distributeTool,
  bringToFrontTool,
  sendToBackTool,
  // Coordination
  addCommentTool,
  resolveCommentTool,
  setTaskMarkerTool,
  signalReadyTool,
  // Read
  getDocumentSummaryTool,
  getShapesTool,
  getUnresolvedCommentsTool,
]

// ============================================================================
// Convert to OpenAI Function format
// ============================================================================

function convertParameter(param: ToolParameter): object {
  const base: Record<string, unknown> = {
    type: param.type,
    description: param.description,
  }

  if (param.enum) {
    base.enum = param.enum
  }

  // Handle array types - OpenAI requires items
  if (param.type === 'array' && param.items) {
    base.items = {
      type: param.items.type,
      description: param.items.description,
    }
  } else if (param.type === 'array') {
    // Default to string items if not specified
    base.items = { type: 'string' }
  }

  // Handle object types with properties
  if (param.type === 'object' && param.properties) {
    base.properties = Object.fromEntries(
      Object.entries(param.properties).map(([key, prop]) => [key, convertParameter(prop)])
    )
  }

  return base
}

export function toOpenAIFunctions(tools: ToolDefinition[]): object[] {
  return tools.map((tool) => ({
    type: 'function',
    function: {
      name: tool.name,
      description: tool.description,
      parameters: {
        type: 'object',
        properties: Object.fromEntries(
          tool.parameters.map((param) => [param.name, convertParameter(param)])
        ),
        required: tool.parameters.filter((p) => p.required).map((p) => p.name),
      },
    },
  }))
}

