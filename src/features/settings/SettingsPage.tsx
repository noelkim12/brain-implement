import { useNavigate } from 'react-router'
import {
  ArrowLeftIcon,
  KeyIcon,
  SlidersHorizontalIcon,
  LinkIcon,
  BellIcon,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { KeysTab } from './components/KeysTab'
import { PresetsTab } from './components/PresetsTab'
import { MappingTab } from './components/MappingTab'
import { MiscTab } from './components/MiscTab'

// ============================================================
// SettingsPage — 탭 기반 설정 UI (레이아웃 셸)
// ============================================================

export function SettingsPage() {
  const navigate = useNavigate()

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="mx-auto max-w-2xl px-4 py-6 space-y-5">
        {/* Header */}
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="sm" className="h-8 w-8 p-0" onClick={() => navigate('/')}>
            <ArrowLeftIcon className="size-4" />
          </Button>
          <h2 className="text-xl font-semibold">설정</h2>
        </div>

        {/* Tabs */}
        <Tabs defaultValue="keys" className="w-full">
          <TabsList className="w-full grid grid-cols-4">
            <TabsTrigger value="keys" className="gap-1.5 text-xs">
              <KeyIcon className="size-3.5" />
              인증
            </TabsTrigger>
            <TabsTrigger value="presets" className="gap-1.5 text-xs">
              <SlidersHorizontalIcon className="size-3.5" />
              프리셋
            </TabsTrigger>
            <TabsTrigger value="mapping" className="gap-1.5 text-xs">
              <LinkIcon className="size-3.5" />
              매핑
            </TabsTrigger>
            <TabsTrigger value="misc" className="gap-1.5 text-xs">
              <BellIcon className="size-3.5" />
              기타
            </TabsTrigger>
          </TabsList>

          <TabsContent value="keys">
            <KeysTab />
          </TabsContent>

          <TabsContent value="presets">
            <PresetsTab />
          </TabsContent>

          <TabsContent value="mapping">
            <MappingTab />
          </TabsContent>

          <TabsContent value="misc">
            <MiscTab />
          </TabsContent>
        </Tabs>
      </div>
    </div>
  )
}
