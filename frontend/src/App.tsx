import { useState } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { SplashScreen } from './components/common/SplashScreen'
import { AppShell } from './components/layout/AppShell'
import { AiTutorDrawer } from './components/tutor/AiTutorDrawer'
import { AuthProvider, useAuth } from './context/AuthContext'
import { ThemeProvider } from './context/ThemeContext'
import { TutorProvider } from './context/TutorContext'
import { AuthPage } from './pages/AuthPage'
import { CommunityPage } from './pages/CommunityPage'
import { ConceptPage } from './pages/ConceptPage'
import { CreatorProfilePage } from './pages/CreatorProfilePage'
import { DiscoverPage } from './pages/DiscoverPage'
import { FocusPage } from './pages/FocusPage'
import { LibraryPage } from './pages/LibraryPage'
import { ProfilePage } from './pages/ProfilePage'

function AppContent() {
  const { user, loading } = useAuth()
  const [showSplash, setShowSplash] = useState<boolean>(() => {
    const seen = sessionStorage.getItem('curio_splash_seen')
    return !seen
  })

  const handleSplashDone = () => {
    sessionStorage.setItem('curio_splash_seen', '1')
    setShowSplash(false)
  }

  if (showSplash || loading) {
    return <SplashScreen onDone={handleSplashDone} />
  }

  if (!user) {
    return <AuthPage />
  }

  return (
    <AppShell>
      <Routes>
        <Route path="/" element={<DiscoverPage />} />
        <Route path="/library" element={<LibraryPage />} />
        <Route path="/focus" element={<FocusPage />} />
        <Route path="/community" element={<CommunityPage />} />
        <Route path="/profile" element={<ProfilePage />} />
        <Route path="/creators/:username" element={<CreatorProfilePage />} />
        <Route path="/concepts/:slug" element={<ConceptPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <AiTutorDrawer />
    </AppShell>
  )
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <TutorProvider>
          <BrowserRouter>
            <AppContent />
          </BrowserRouter>
        </TutorProvider>
      </AuthProvider>
    </ThemeProvider>
  )
}
