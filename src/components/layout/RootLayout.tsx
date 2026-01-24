import { Outlet, useNavigate } from "react-router"
import { SettingsIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { NotificationBell } from "@/components/layout/NotificationBell"

export function RootLayout() {
  const navigate = useNavigate()

  return (
    <div className="flex h-screen flex-col overflow-hidden">
      <header className="border-b px-4 py-3">
        <div className="flex items-center justify-between">
          <h1 className="text-lg font-semibold">Brain Implement</h1>
          <div className="flex items-center gap-1">
            <NotificationBell />
            <Button
              variant="ghost"
              size="sm"
              className="h-8 w-8 p-0"
              onClick={() => navigate('/settings')}
            >
              <SettingsIcon className="size-4" />
            </Button>
          </div>
        </div>
      </header>
      <main className="flex flex-1 overflow-hidden">
        <Outlet />
      </main>
    </div>
  )
}
