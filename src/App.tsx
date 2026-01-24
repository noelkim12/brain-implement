import { BrowserRouter, Routes, Route } from "react-router"
import { Toaster } from "@/components/ui/sonner"
import { RootLayout } from "@/components/layout/RootLayout"
import { SettingsPage } from "@/features/settings/SettingsPage"
import { MindmapPage } from "@/features/mindmap/MindmapPage"

function App() {
  return (
    <BrowserRouter>
      <Routes>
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
