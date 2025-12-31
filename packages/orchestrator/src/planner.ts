import type { BBox, DecompositionStrategy, WorkerAssignment, CompletionCriteria } from '@canvas/shared'
import { createAgentId } from '@canvas/shared'
import type { LeadPlan } from './types.js'
import type { AgentLLM } from './llm/interface.js'

// ============================================================================
// Complexity Scoring
// ============================================================================

export interface ComplexityScore {
  objectCount: number
  varietyScore: number
  precisionScore: number
  referenceScore: number
  total: number
}

export function estimateComplexity(prompt: string): ComplexityScore {
  const words = prompt.toLowerCase().split(/\s+/)

  // Count indicators of object quantity
  const quantityWords = ['many', 'several', 'multiple', 'few', 'various', 'different']
  const objectCount = quantityWords.filter((w) => words.includes(w)).length * 10 + 5

  // Variety indicators
  const varietyWords = ['types', 'kinds', 'styles', 'colors', 'shapes']
  const varietyScore = varietyWords.filter((w) => words.includes(w)).length * 15

  // Precision indicators
  const precisionWords = ['exactly', 'precise', 'aligned', 'centered', 'symmetrical', 'proportional']
  const precisionScore = precisionWords.filter((w) => words.includes(w)).length * 10

  // Reference indicators (need to match something)
  const referenceWords = ['like', 'similar', 'match', 'based', 'style']
  const referenceScore = referenceWords.filter((w) => words.includes(w)).length * 10

  return {
    objectCount,
    varietyScore,
    precisionScore,
    referenceScore,
    total: objectCount + varietyScore + precisionScore + referenceScore,
  }
}

// ============================================================================
// Worker Count Selection
// ============================================================================

export function selectWorkerCount(complexity: ComplexityScore, maxWorkers: number): number {
  if (complexity.total < 20) return 1
  if (complexity.total < 40) return 2
  if (complexity.total < 60) return Math.min(3, maxWorkers)
  return Math.min(4, maxWorkers)
}

// ============================================================================
// Decomposition Strategies
// ============================================================================

export function selectDecompositionStrategy(prompt: string): DecompositionStrategy {
  const lower = prompt.toLowerCase()

  // Layer-based if mentions foreground/background/layers
  if (
    lower.includes('background') ||
    lower.includes('foreground') ||
    lower.includes('layer') ||
    lower.includes('behind') ||
    lower.includes('front')
  ) {
    return 'layer'
  }

  // Semantic if mentions distinct objects/characters/elements
  if (
    lower.includes('character') ||
    lower.includes('icon') ||
    lower.includes('object') ||
    lower.includes('element') ||
    lower.includes('component')
  ) {
    return 'semantic'
  }

  // Default to spatial
  return 'spatial'
}

// ============================================================================
// Spatial Partitioning
// ============================================================================

export function createSpatialPartitions(
  targetBBox: BBox,
  workerCount: number,
  overlapMargin: number = 0.1
): BBox[] {
  const partitions: BBox[] = []

  if (workerCount === 1) {
    return [targetBBox]
  }

  // Calculate grid dimensions
  const cols = workerCount <= 2 ? workerCount : 2
  const rows = Math.ceil(workerCount / cols)

  const cellWidth = targetBBox.w / cols
  const cellHeight = targetBBox.h / rows
  const marginX = cellWidth * overlapMargin
  const marginY = cellHeight * overlapMargin

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      if (partitions.length >= workerCount) break

      partitions.push({
        x: targetBBox.x + col * cellWidth - (col > 0 ? marginX / 2 : 0),
        y: targetBBox.y + row * cellHeight - (row > 0 ? marginY / 2 : 0),
        w: cellWidth + (col > 0 && col < cols - 1 ? marginX : marginX / 2),
        h: cellHeight + (row > 0 && row < rows - 1 ? marginY : marginY / 2),
      })
    }
  }

  return partitions
}

// ============================================================================
// Layer Partitioning
// ============================================================================

export function createLayerPartitions(workerCount: number): string[] {
  const layers = ['background', 'midground', 'foreground', 'labels']
  return layers.slice(0, workerCount)
}

// ============================================================================
// Semantic Partitioning (requires LLM)
// ============================================================================

export async function createSemanticPartitions(
  prompt: string,
  workerCount: number,
  llm: AgentLLM
): Promise<string[]> {
  const response = await llm.call({
    systemPrompt: `You are a task decomposition expert. Break down drawing tasks into distinct semantic components.`,
    userPrompt: `Break this drawing task into ${workerCount} distinct semantic components. Return a JSON array of component descriptions.

Task: ${prompt}

Return format: ["component 1 description", "component 2 description", ...]`,
    responseFormat: 'json',
  })

  if (response.content) {
    try {
      const parsed = JSON.parse(response.content)
      if (Array.isArray(parsed)) {
        return parsed.slice(0, workerCount)
      }
    } catch {
      // Fall back to generic partitions
    }
  }

  // Fallback
  return Array.from({ length: workerCount }, (_, i) => `Component ${i + 1}`)
}

// ============================================================================
// Create Worker Assignments
// ============================================================================

export async function createWorkerAssignments(
  prompt: string,
  strategy: DecompositionStrategy,
  workerCount: number,
  targetBBox: BBox,
  llm: AgentLLM
): Promise<WorkerAssignment[]> {
  const assignments: WorkerAssignment[] = []

  switch (strategy) {
    case 'spatial': {
      const partitions = createSpatialPartitions(targetBBox, workerCount)
      for (let i = 0; i < workerCount; i++) {
        assignments.push({
          workerId: createAgentId(),
          goal: `Draw your assigned region of the overall scene: ${prompt}`,
          constraints: [
            `Stay within your assigned bounding box`,
            `Coordinate with adjacent regions for continuity`,
          ],
          bbox: partitions[i],
        })
      }
      break
    }

    case 'layer': {
      const layers = createLayerPartitions(workerCount)
      for (let i = 0; i < workerCount; i++) {
        assignments.push({
          workerId: createAgentId(),
          goal: `Draw the ${layers[i]} layer of: ${prompt}`,
          constraints: [
            `Focus only on ${layers[i]} elements`,
            `Use appropriate z-ordering for your layer`,
          ],
          layer: layers[i],
          bbox: targetBBox,
        })
      }
      break
    }

    case 'semantic': {
      const components = await createSemanticPartitions(prompt, workerCount, llm)
      for (let i = 0; i < workerCount; i++) {
        assignments.push({
          workerId: createAgentId(),
          goal: `Draw: ${components[i]}`,
          constraints: [
            `Focus on your assigned component`,
            `Maintain consistency with the overall scene`,
          ],
          bbox: targetBBox,
        })
      }
      break
    }
  }

  return assignments
}

// ============================================================================
// Generate Completion Criteria
// ============================================================================

export function generateCompletionCriteria(prompt: string): CompletionCriteria {
  // Extract required elements from prompt (simplified heuristic)
  const requiredElements: string[] = []

  // Look for explicit "must have" or "include" phrases
  const mustHaveMatch = prompt.match(/must (?:have|include) (.+?)(?:\.|,|$)/gi)
  if (mustHaveMatch) {
    requiredElements.push(...mustHaveMatch)
  }

  // Look for numbered items
  const numberedItems = prompt.match(/\d+\.\s*([^.\n]+)/g)
  if (numberedItems) {
    requiredElements.push(...numberedItems)
  }

  return {
    requiredElements: requiredElements.length > 0 ? requiredElements : ['main subject'],
    minFontSize: 12,
  }
}

// ============================================================================
// Main Planning Function
// ============================================================================

export async function createLeadPlan(
  prompt: string,
  targetBBox: BBox,
  maxWorkers: number,
  llm: AgentLLM
): Promise<LeadPlan> {
  const complexity = estimateComplexity(prompt)
  const workerCount = selectWorkerCount(complexity, maxWorkers)
  const strategy = selectDecompositionStrategy(prompt)
  const assignments = await createWorkerAssignments(prompt, strategy, workerCount, targetBBox, llm)
  const completionCriteria = generateCompletionCriteria(prompt)

  return {
    strategy,
    workerCount,
    assignments,
    completionCriteria,
    styleGuidance: {
      primaryColors: ['#000000', '#333333', '#666666', '#999999', '#ffffff'],
      strokeWidths: [1, 2, 3, 4],
      fonts: ['sans-serif', 'serif'],
    },
  }
}

