import { Component, Suspense, lazy, useEffect } from 'react'
import { Route, Routes, useLocation, Link } from 'react-router-dom'
import { Compass } from 'lucide-react'
import { useApp } from './context/AppContext'
import ProfileGate from './components/ProfileGate'
import Navbar from './components/Navbar'
import Footer from './components/Footer'
import ReportIssue from './components/ReportIssue'
import { DetailsProvider } from './components/DetailsModal'
import { HoverPreviewProvider } from './components/Cards'
import { EmptyState, ErrorState, PageLoader, Toasts } from './components/ui'
import Browse from './pages/Browse'

const Search = lazy(() => import('./pages/Search'))
const NewPopular = lazy(() => import('./pages/NewPopular'))
const MyNetgo = lazy(() => import('./pages/MyNetgo'))
const Favorites = lazy(() => import('./pages/Favorites'))
const Downloads = lazy(() => import('./pages/Downloads'))
const Account = lazy(() => import('./pages/Account'))
const Help = lazy(() => import('./pages/Help'))
const Games = lazy(() => import('./pages/Games'))
const GamePlay = lazy(() => import('./pages/GamePlay'))
const Watch = lazy(() => import('./pages/Watch'))
const Admin = lazy(() => import('./pages/Admin'))

class ErrorBoundary extends Component {
  state = { error: null }
  static getDerivedStateFromError(error) { return { error } }
  componentDidCatch(error, info) { console.error('[netgo] UI error', error, info) }
  componentDidUpdate(prev) { if (prev.resetKey !== this.props.resetKey && this.state.error) this.setState({ error: null }) }
  render() {
    if (this.state.error) return <div className="pt-24"><ErrorState message={this.state.error.message} onRetry={() => this.setState({ error: null })} /></div>
    return this.props.children
  }
}

function NotFound() {
  return (
    <div className="pt-28">
      <EmptyState icon={Compass} title="Lost your way?" action={<Link to="/" className="bg-white text-black font-semibold rounded px-6 py-2.5">NetGo Home</Link>}>
        Sorry, we can’t find that page. You’ll find lots to explore on the home page.
      </EmptyState>
    </div>
  )
}

export default function App() {
  const { profile, toast } = useApp()
  const location = useLocation()
  const isWatch = location.pathname.startsWith('/watch/')

  useEffect(() => {
    const h = (e) => toast(`TMDB unavailable (${e.detail}). Showing the demo catalog instead.`, { icon: 'error', duration: 6000 })
    window.addEventListener('netgo:tmdb-error', h)
    return () => window.removeEventListener('netgo:tmdb-error', h)
  }, [toast])

  useEffect(() => {
    if (!isWatch && !location.search.includes('title=')) window.scrollTo(0, 0)
  }, [location.pathname]) // eslint-disable-line

  if (!profile) return (<><ProfileGate /><Toasts /></>)

  return (
    <DetailsProvider>
      <HoverPreviewProvider>
        {!isWatch && <Navbar />}
        <main className="min-h-screen">
          <ErrorBoundary resetKey={location.pathname}>
            <Suspense fallback={<PageLoader />}>
              <Routes>
                <Route path="/" element={<Browse page="home" key="home" />} />
                <Route path="/shows" element={<Browse page="shows" key="shows" />} />
                <Route path="/movies" element={<Browse page="movies" key="movies" />} />
                <Route path="/anime" element={<Browse page="anime" key="anime" />} />
                <Route path="/games" element={<Games />} />
                <Route path="/games/:id" element={<GamePlay />} />
                <Route path="/latest" element={<NewPopular />} />
                <Route path="/my-netgo" element={<MyNetgo />} />
                <Route path="/favorites" element={<Favorites />} />
                <Route path="/downloads" element={<Downloads />} />
                <Route path="/account" element={<Account />} />
                <Route path="/help" element={<Help />} />
                <Route path="/search" element={<Search />} />
                <Route path="/watch/:id" element={<Watch />} />
                <Route path="/admin" element={<Admin />} />
                <Route path="*" element={<NotFound />} />
              </Routes>
            </Suspense>
          </ErrorBoundary>
        </main>
        {!isWatch && <Footer />}
        <ReportIssue />
        <Toasts />
      </HoverPreviewProvider>
    </DetailsProvider>
  )
}
