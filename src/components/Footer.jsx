import { Link } from 'react-router-dom'
import { useApp } from '../context/AppContext'
import { sourceLabel, usingTmdb } from '../lib/catalog'

export default function Footer() {
  const { openReport } = useApp()
  const links = [
    ['Help Center', '/help'], ['Account', '/account'], ['Downloads', '/downloads'], ['Favorites', '/favorites'],
    ['New & Popular', '/latest'], ['Games', '/games'], ['My NetGo', '/my-netgo'], ['Manage Profiles', '/account#profiles'],
  ]
  return (
    <footer className="max-w-[980px] mx-auto px-6 md:px-8 pt-10 pb-28 sm:pb-12 text-[13px] text-[#808080]">
      <ul className="grid grid-cols-2 md:grid-cols-4 gap-y-3 gap-x-6 mb-6">
        {links.map(([l, to]) => <li key={l}><Link to={to} className="hover:underline">{l}</Link></li>)}
        <li><button onClick={() => openReport({ context: 'General' })} className="hover:underline">Report an Issue</button></li>
      </ul>
      <p className="mb-2">Content source: <span className="text-white/70">{sourceLabel()}</span></p>
      {usingTmdb() ? (
        <p className="flex items-center gap-2 mb-2">
          <img src="https://www.themoviedb.org/assets/2/v4/logos/v2/blue_short-8e7b30f73a4020692ccca9c88bafe5dcb6f8a62a4c6bc55cd9ba82bb2cd95f6c.svg" alt="TMDB" className="h-3" />
          This product uses the TMDB API but is not endorsed or certified by TMDB.
        </p>
      ) : (
        <p className="mb-2">Demo catalogue artwork from picsum.photos (Unsplash license). Demo titles are fictional and cannot be played.</p>
      )}
      <p className="mb-2">Streaming library: public-domain and openly licensed films from the Internet Archive, Wikimedia Commons and the Blender Foundation. Licence and attribution are shown on each title.</p>
      <p>© {new Date().getFullYear()} NetGo. An original streaming interface.</p>
    </footer>
  )
}
