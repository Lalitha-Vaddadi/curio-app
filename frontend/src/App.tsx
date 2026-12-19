import { useState } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { SplashScreen } from './components/common/SplashScreen'
import { AppShell } from './components/layout/AppShell'
import { AiTutorDrawer } from './components/tutor/AiTutorDrawer'
import { AuthProvider } from './context/AuthContext'
import { ThemeProvider } from './context/ThemeContext'
import { TutorProvider } from './context/TutorContext'
import { CommunityPage } from './pages/CommunityPage'
import { ConceptPage } from './pages/ConceptPage'
import { CreatorProfilePage } from './pages/CreatorProfilePage'
import { DiscoverPage } from './pages/DiscoverPage'
import { FocusPage } from './pages/FocusPage'
import { LibraryPage } from './pages/LibraryPage'
import { ProfilePage } from './pages/ProfilePage'

export default function App() {
  const [showSplash, setShowSplash] = useState<boolean>(() => {
    const seen = sessionStorage.getItem('curio_splash_seen')
    return !seen
  })

  const handleSplashDone = () => {
    sessionStorage.setItem('curio_splash_seen', '1')
    setShowSplash(false)
  }

  return (
    <ThemeProvider>
      <AuthProvider>
        <TutorProvider>
          <BrowserRouter>
            {showSplash && <SplashScreen onDone={handleSplashDone} />}
            <AppShell>
              <Routes>
                <Route path="/" element={<DiscoverPage />} />
                <Route path="/library" element={<LibraryPage />} />
                <Route path="/focus" element={<FocusPage />} />
                <Route path="/community" element={<CommunityPage />} />
                <Route path="/profile" element={<ProfilePage />} />
                <Route path="/creators/:username" element={<CreatorProfilePage />} />
                <Route path="/concepts/:slug" element={<ConceptPage />} />
              </Routes>
            </AppShell>
            <AiTutorDrawer />
          </BrowserRouter>
        </TutorProvider>
      </AuthProvider>
    </ThemeProvider>
  )
}
