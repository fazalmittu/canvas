import { useEffect, useState, useCallback } from 'react'
import { Tldraw, Editor, createShapeId, TLShapePartial } from '@tldraw/tldraw'
import '@tldraw/tldraw/tldraw.css'
import { useCanvasStore } from '../store/canvas'

interface ShapeRecord {
  id: string
  shapeType: string
  x: number
  y: number
  rotation?: number
  props: Record<string, unknown>
  style?: {
    fill?: string
    stroke?: string
    strokeWidth?: number
    opacity?: number
  }
}

interface Snapshot {
  records: {
    shapes: Record<string, ShapeRecord>
  }
}

export function CanvasEditor() {
  const [editor, setEditor] = useState<Editor | null>(null)
  const { snapshot, revision } = useCanvasStore()
  const [lastSyncedRevision, setLastSyncedRevision] = useState(-1)

  // Map hex colors to tldraw color names
  const mapHexToTldrawColor = useCallback((hex?: string): 'black' | 'grey' | 'light-violet' | 'violet' | 'blue' | 'light-blue' | 'yellow' | 'orange' | 'green' | 'light-green' | 'light-red' | 'red' | 'white' => {
    if (!hex) return 'blue'
    
    const h = hex.toLowerCase().replace('#', '')
    
    // Simple mapping based on hex color
    if (h.startsWith('ff') && parseInt(h.substring(2, 4), 16) < 128) return 'red'
    if (h.startsWith('ff') || h.includes('ffa') || h.includes('ff8')) return 'orange'
    if (h.startsWith('ff') && parseInt(h.substring(4, 6), 16) > 200) return 'yellow'
    if (h.startsWith('00') || h.includes('0000ff') || h.includes('87ce')) return 'light-blue'
    if (h.includes('00ff') || h.startsWith('0f') || h.startsWith('2e')) return 'green'
    if (h.includes('ff00ff') || h.includes('c0cb') || h.includes('ffc')) return 'light-red'
    if (h.includes('800') || h.includes('9400')) return 'violet'
    if (h === '000000' || h === '1a1a1a' || h === '2d2d2d') return 'black'
    if (h === 'ffffff' || h.startsWith('fff')) return 'white'
    if (parseInt(h, 16) < 0x333333) return 'black'
    if (parseInt(h, 16) > 0xcccccc) return 'grey'
    
    return 'orange' // Default for sunset-ish colors
  }, [])

  // Convert our shape to tldraw shape
  const convertShape = useCallback((shape: ShapeRecord): TLShapePartial | null => {
    const baseProps = {
      id: createShapeId(shape.id.replace('shape:', '')),
      x: shape.x,
      y: shape.y,
      rotation: shape.rotation ?? 0,
    }

    const fillColor = shape.style?.fill
    const strokeColor = shape.style?.stroke
    const color = mapHexToTldrawColor(fillColor || strokeColor)

    switch (shape.shapeType) {
      case 'rect': {
        const props = shape.props as { w: number; h: number }
        return {
          ...baseProps,
          type: 'geo',
          props: {
            geo: 'rectangle',
            w: props.w,
            h: props.h,
            fill: 'solid',
            color: color,
          },
        }
      }
      case 'ellipse': {
        const props = shape.props as { w: number; h: number }
        return {
          ...baseProps,
          type: 'geo',
          props: {
            geo: 'ellipse',
            w: props.w,
            h: props.h,
            fill: 'solid',
            color: color,
          },
        }
      }
      case 'text': {
        const props = shape.props as { text: string; w?: number; h?: number }
        return {
          ...baseProps,
          type: 'text',
          props: {
            text: props.text,
            w: props.w ?? 200,
            color: color,
            size: 'm',
            font: 'draw',
          },
        }
      }
      default:
        console.log(`Unsupported shape type: ${shape.shapeType}`)
        return null
    }
  }, [mapHexToTldrawColor])

  // Sync snapshot to tldraw when it changes
  useEffect(() => {
    if (!editor || !snapshot || revision === lastSyncedRevision) return

    const snap = snapshot as Snapshot
    if (!snap.records?.shapes) return

    console.log('[CanvasEditor] Syncing shapes to tldraw', {
      revision,
      shapeCount: Object.keys(snap.records.shapes).length,
      shapes: Object.values(snap.records.shapes).map((s: ShapeRecord) => ({
        id: s.id,
        type: s.shapeType,
        x: s.x,
        y: s.y,
      })),
    })

    const shapes = Object.values(snap.records.shapes)
    const tldrawShapes: TLShapePartial[] = []

    for (const shape of shapes) {
      const converted = convertShape(shape)
      if (converted) {
        tldrawShapes.push(converted)
      }
    }

    if (tldrawShapes.length > 0) {
      // Clear existing shapes and add new ones
      editor.selectAll()
      editor.deleteShapes(editor.getSelectedShapeIds())
      editor.createShapes(tldrawShapes)
      
      // Center the view on the shapes
      editor.zoomToFit()
    }

    setLastSyncedRevision(revision)
  }, [editor, snapshot, revision, lastSyncedRevision, convertShape])

  return (
    <div className="w-full h-full">
      <Tldraw
        onMount={(editor) => {
          setEditor(editor)
          editor.updateInstanceState({
            isDebugMode: false,
          })
        }}
        inferDarkMode
      />
    </div>
  )
}

