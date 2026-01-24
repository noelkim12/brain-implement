import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { PROVIDER_PARAMS } from '../constants'
import type { LLMProvider } from '@/types'

/** 모델별 파라미터 입력 필드 그리드 */
export function ParamFields({
  provider,
  params,
  onChange,
}: {
  provider: LLMProvider
  params: Record<string, number | undefined>
  onChange: (params: Record<string, number | undefined>) => void
}) {
  const paramDefs = PROVIDER_PARAMS[provider]

  return (
    <div className="grid grid-cols-2 gap-2">
      {paramDefs.map((def) => (
        <div key={def.key} className="flex flex-col gap-1">
          <Label className="text-xs text-muted-foreground">{def.label}</Label>
          <Input
            type="number"
            min={def.min}
            max={def.max}
            step={def.step}
            placeholder={`${def.min}~${def.max}`}
            value={params[def.key] ?? ''}
            onChange={(e) => {
              const val = e.target.value
              onChange({
                ...params,
                [def.key]: val === '' ? undefined : Number(val),
              })
            }}
            className="h-7 text-xs"
          />
        </div>
      ))}
    </div>
  )
}
