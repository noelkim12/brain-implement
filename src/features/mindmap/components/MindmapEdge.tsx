import { memo } from 'react'
import {
  BaseEdge,
  EdgeLabelRenderer,
  getSmoothStepPath,
  type EdgeProps,
} from '@xyflow/react'
import { X } from 'lucide-react'

// ============================================================
// MindmapEdge — 마인드맵 커스텀 엣지
// ============================================================

export const MindmapEdgeComponent = memo(function MindmapEdgeComponent({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  selected,
  data,
}: EdgeProps) {
  const [edgePath, labelX, labelY] = getSmoothStepPath({
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
    borderRadius: 0,
  })

  const handleDelete = () => {
    const event = new CustomEvent('mindmap:edge-delete', {
      detail: { edgeId: id },
    })
    window.dispatchEvent(event)
  }

  return (
    <>
      <BaseEdge
        id={id}
        path={edgePath}
        style={{
          stroke: selected ? 'var(--primary)' : 'color-mix(in srgb, var(--muted-foreground) 25%, transparent)',
          strokeWidth: selected ? 2.5 : 1.5,
          strokeLinecap: 'round',
        }}
      />
      {selected && (
        <EdgeLabelRenderer>
          <button
            className="nodrag nopan absolute flex h-5 w-5 items-center justify-center rounded-full bg-destructive text-destructive-foreground shadow-sm hover:scale-110 transition-transform"
            style={{
              transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
              pointerEvents: 'all',
            }}
            onClick={handleDelete}
          >
            <X className="h-3 w-3" />
          </button>
        </EdgeLabelRenderer>
      )}
      {data?.label && (
        <EdgeLabelRenderer>
          <div
            className="absolute px-1 py-0.5 text-xs text-muted-foreground bg-background rounded"
            style={{
              transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY - 12}px)`,
            }}
          >
            {String(data.label)}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  )
})
