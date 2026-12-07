import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Link, NavLink, Outlet, Route, Routes, useLocation } from 'react-router-dom'
import { BookOpen, House, LibraryBig, MessageCircleMore, Trophy, UserRound, WifiOff } from 'lucide-react'
import { Dashboard } from './dashboard.js'
import { LessonPage, LessonsPage } from './lessons.js'
import { VocabularyPage, WordPage } from './vocabulary.js'
import { ChallengePage } from './quiz.js'
import { AuthPage, ProfilePage } from './profile.js'
import { AdminPage } from './admin.js'
import { SessionProvider, useSession } from './state.js'
import { AccentSelect, Heading, Problem } from './ui.js'
import './style.css'

const links = [
  { path: '/', name: '首頁', icon: House },
  { path: '/lessons', name: '情境課程', icon: BookOpen },
  { path: '/vocabulary', name: '詞庫', icon: LibraryBig },
  { path: '/challenge', name: '每日闖關', icon: Trophy },
  { path: '/profile', name: '我的學習', icon: UserRound },
]

function Brand() {
  return <Link className="brand" to="/" aria-label="講客啦 HakkaGo 首頁">
    <span className="brand-icon"><MessageCircleMore strokeWidth={2.25} size={25} /></span>
    <span><strong>講客啦</strong><small>HakkaGo</small></span>
  </Link>
}

function Navigation({ mobile = false }: { mobile?: boolean }) {
  return <nav className={mobile ? 'mobile-nav' : 'side-nav'} aria-label={mobile ? '底部導覽' : '主要導覽'}>
    {links.map(({ path, name, icon: Icon }) => <NavLink key={path} to={path} end={path === '/'}>
      <Icon size={20} strokeWidth={1.85} /><span>{name}</span></NavLink>)}
  </nav>
}

function Shell() {
  const { user, userError, retryUser } = useSession()
  const location = useLocation()
  const [online, setOnline] = useState(navigator.onLine)
  useEffect(() => { window.scrollTo(0, 0) }, [location.pathname])
  useEffect(() => {
    const sync = () => setOnline(navigator.onLine)
    window.addEventListener('online', sync)
    window.addEventListener('offline', sync)
    return () => { window.removeEventListener('online', sync); window.removeEventListener('offline', sync) }
  }, [])

  return <div className="layout">
    <a href="#main" className="skip-link">跳至主要內容</a>
    <aside className="sidebar">
      <Brand />
      <Navigation />
      <div className="sidebar-foot"><div className="sidebar-line" />
        <span>講客啦 HakkaGo</span><small>上班族的客語練習</small></div>
    </aside>
    <div className="workspace">
      <header className="topbar">
        <div className="topbar-inner">
          <div className="mobile-brand"><Brand /></div>
          <span className="breadcrumb">{links.find((link) => link.path !== '/' && location.pathname.startsWith(link.path))?.name
            ?? (location.pathname === '/' ? '學習首頁' : '帳號與設定')}</span>
          <div className="top-actions"><AccentSelect />
            <Link className="account-link" to={user ? '/profile' : '/auth'} aria-label={user ? '我的帳號' : '登入或註冊'}>
              <UserRound size={17} /><span>{user ? user.name : '登入'}</span>
            </Link>
          </div>
        </div>
      </header>
      <main className="main" id="main" tabIndex={-1}>
        {!online && <div className="offline" role="status"><WifiOff size={17} />目前離線，重新連線後即可載入教材和同步進度。</div>}
        {userError && location.pathname !== '/profile' && <Problem error={userError} retry={retryUser} />}
        <Outlet />
      </main>
    </div>
    <Navigation mobile />
  </div>
}

createRoot(document.getElementById('root')!).render(<BrowserRouter><SessionProvider><Routes>
  <Route element={<Shell />}>
    <Route index element={<Dashboard />} />
    <Route path="lessons" element={<LessonsPage />} />
    <Route path="lessons/:id" element={<LessonPage />} />
    <Route path="vocabulary" element={<VocabularyPage />} />
    <Route path="vocabulary/:id" element={<WordPage />} />
    <Route path="challenge" element={<ChallengePage />} />
    <Route path="profile" element={<ProfilePage />} />
    <Route path="auth" element={<AuthPage />} />
    <Route path="admin" element={<AdminPage />} />
    <Route path="*" element={<><Heading title="找不到這個頁面" /><Link className="button primary" to="/">返回首頁</Link></>} />
  </Route>
</Routes></SessionProvider></BrowserRouter>)

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => undefined))
}
