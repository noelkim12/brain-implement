import { BrowserRouter, Routes, Route } from "react-router"
import { Toaster } from "@/components/ui/sonner"
import { RootLayout } from "@/components/layout/RootLayout"
import { SettingsPage } from "@/features/settings/SettingsPage"
import { MindmapPage } from "@/features/mindmap/MindmapPage"
import { AntigravityCallback } from "@/features/settings/components/AntigravityCallback"
import { CodexCallback } from "@/features/settings/components/CodexCallback"

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="auth/callback/antigravity" element={<AntigravityCallback />} />
        <Route path="auth/callback/codex" element={<CodexCallback />} />
        <Route element={<RootLayout />}>
          <Route index element={<MindmapPage />} />
          <Route path="settings" element={<SettingsPage />} />
        </Route>
      </Routes>
      <Toaster />
    </BrowserRouter>
  )
}

export default App
