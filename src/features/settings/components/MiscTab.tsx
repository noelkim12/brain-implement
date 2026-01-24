import { BellIcon } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useNotification } from '@/hooks/useNotification'

export function MiscTab() {
  const { requestPermission } = useNotification()

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">알림 설정</CardTitle>
        <CardDescription className="text-xs">
          LLM 응답 완료 시 OS 알림을 받으려면 권한을 허용해주세요.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Button
          variant="outline"
          size="sm"
          onClick={async () => {
            const granted = await requestPermission()
            if (granted) {
              toast.success('알림 권한이 허용되었습니다')
            } else {
              toast.error('알림 권한이 거부되었습니다. 브라우저 설정에서 변경할 수 있습니다.')
            }
          }}
        >
          <BellIcon className="size-3.5 mr-1.5" />
          알림 권한 요청
        </Button>
      </CardContent>
    </Card>
  )
}
