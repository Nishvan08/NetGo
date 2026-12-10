import { Link } from 'react-router-dom'
import { Gamepad2, Play, Trophy } from 'lucide-react'
import { GAMES } from '../lib/games'
import { load } from '../lib/storage'
import { useApp } from '../context/AppContext'
import { cx } from '../components/ui'

export default function Games() {
  const { profile } = useApp()
  const best = load(`games:${profile.id}`, {})
  const [feature, ...rest] = GAMES
  return (
    <div className="pt-16 md:pt-[76px] min-h-screen">
      <section className={cx('relative mx-3 md:mx-8 rounded-xl md:rounded-2xl overflow-hidden h-[52vh] min-h-[360px] bg-gradient-to-br', feature.color)}>
        <img src={feature.art.replace('600/600', '1600/900')} alt="" className="absolute inset-0 size-full object-cover mix-blend-overlay opacity-60" />
        <div className="absolute inset-0 bg-gradient-to-r from-black/80 via-black/30 to-transparent" />
        <div className="absolute left-5 md:left-10 bottom-8 md:bottom-12 max-w-lg">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold bg-black/50 rounded px-2 py-1 mb-3"><Gamepad2 className="size-4" /> NETGO GAME</span>
          <h1 className="font-display text-6xl md:text-8xl leading-none title-shadow">{feature.title}</h1>
          <p className="text-white/90 mt-3 mb-5">{feature.description}</p>
          <Link to={`/games/${feature.id}`} className="inline-flex items-center gap-2 bg-white text-black font-semibold rounded-full pl-4 pr-6 h-11 hover:bg-white/80"><Play className="size-6 fill-black" /> Play now</Link>
        </div>
      </section>

      <div className="px-4 md:px-8 mt-10">
        <h2 className="text-lg md:text-[22px] font-bold mb-4">All Games</h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[feature, ...rest].map((g) => (
            <Link key={g.id} to={`/games/${g.id}`} className="group bg-panel rounded-xl overflow-hidden hover:bg-panel-2 transition-colors">
              <div className={cx('relative aspect-[16/9] bg-gradient-to-br overflow-hidden', g.color)}>
                <img src={g.art.replace('600/600', '800/450')} alt="" loading="lazy" className="absolute inset-0 size-full object-cover mix-blend-overlay opacity-70 group-hover:scale-105 transition-transform duration-500" />
                <span className="absolute bottom-3 left-4 font-display text-4xl title-shadow">{g.title}</span>
              </div>
              <div className="p-4">
                <div className="flex items-center justify-between">
                  <span className="text-sm text-muted">{g.genre} · {g.tagline}</span>
                  {best[g.id] != null && <span className="text-xs flex items-center gap-1 text-[#f5c518]"><Trophy className="size-3.5" /> Best: {best[g.id]}</span>}
                </div>
                <p className="text-sm text-white/80 mt-2">{g.description}</p>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </div>
  )
}
