import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, RotateCcw, Trophy, Timer } from 'lucide-react'
import { GAMES } from '../lib/games'
import { getRows } from '../lib/catalog'
import { load, save } from '../lib/storage'
import { useApp } from '../context/AppContext'
import { Artwork, EmptyState, Spinner, cx } from '../components/ui'

function useBest(gameId, lowerIsBetter) {
  const { profile } = useApp()
  const key = `games:${profile.id}`
  const [best, setBest] = useState(() => load(key, {})[gameId])
  const submit = useCallback((score) => {
    const all = load(key, {})
    const prev = all[gameId]
    if (prev == null || (lowerIsBetter ? score < prev : score > prev)) {
      all[gameId] = score
      save(key, all)
      setBest(score)
      return true
    }
    return false
  }, [key, gameId, lowerIsBetter])
  return [best, submit]
}

function usePool() {
  const { profile } = useApp()
  const [pool, setPool] = useState(null)
  useEffect(() => {
    getRows('home', profile).then((rows) => {
      const seen = new Set()
      setPool(rows.flatMap((r) => r.items).filter((i) => i.backdrop && i.poster && !seen.has(i.id) && seen.add(i.id)))
    }).catch(() => setPool([]))
  }, [profile])
  return pool
}
const shuffle = (a) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]] } return b }

// ── Poster Match ────────────────────────────────────────────────────────────
function PosterMatch({ pool }) {
  const [best, submit] = useBest('poster-match', true)
  const [deck, setDeck] = useState([])
  const [flipped, setFlipped] = useState([])
  const [matched, setMatched] = useState(new Set())
  const [moves, setMoves] = useState(0)
  const [newBest, setNewBest] = useState(false)

  const start = useCallback(() => {
    const picks = shuffle(pool).slice(0, 8)
    setDeck(shuffle([...picks, ...picks].map((item, i) => ({ key: i, item }))))
    setFlipped([]); setMatched(new Set()); setMoves(0); setNewBest(false)
  }, [pool])
  useEffect(start, [start])

  const flip = (idx) => {
    if (flipped.length === 2 || flipped.includes(idx) || matched.has(deck[idx].item.id)) return
    const next = [...flipped, idx]
    setFlipped(next)
    if (next.length === 2) {
      setMoves((m) => m + 1)
      const [a, b] = next
      if (deck[a].item.id === deck[b].item.id) {
        const m = new Set(matched).add(deck[a].item.id)
        setTimeout(() => { setMatched(m); setFlipped([]); if (m.size === deck.length / 2) setNewBest(submit(moves + 1)) }, 400)
      } else setTimeout(() => setFlipped([]), 850)
    }
  }
  const won = deck.length > 0 && matched.size === deck.length / 2

  return (
    <div>
      <div className="flex items-center gap-6 mb-5 text-sm">
        <span>Moves: <b>{moves}</b></span>
        <span>Pairs: <b>{matched.size}/{deck.length / 2}</b></span>
        {best != null && <span className="flex items-center gap-1 text-[#f5c518]"><Trophy className="size-4" /> Best: {best} moves</span>}
        <button onClick={start} className="ml-auto flex items-center gap-1.5 border border-white/30 rounded-full px-3 py-1 hover:border-white"><RotateCcw className="size-4" /> Restart</button>
      </div>
      {won && (
        <div className="mb-5 bg-[#46d369]/10 border border-[#46d369]/40 rounded-lg p-4 animate-pop-in">
          <b>You matched them all in {moves} moves!</b> {newBest && <span className="text-[#f5c518]">New personal best 🏆</span>}
        </div>
      )}
      <div className="grid grid-cols-4 md:grid-cols-8 gap-2 md:gap-3 max-w-5xl">
        {deck.map((c, i) => {
          const up = flipped.includes(i) || matched.has(c.item.id)
          return (
            <button key={c.key} onClick={() => flip(i)} aria-label={up ? c.item.title : 'Hidden card'} className="aspect-[2/3] [perspective:800px]">
              <div className={cx('relative size-full transition-transform duration-500 [transform-style:preserve-3d]', up && '[transform:rotateY(180deg)]')}>
                <div className="absolute inset-0 rounded-md bg-gradient-to-br from-brand to-[#5a0005] grid place-items-center [backface-visibility:hidden] border border-white/10">
                  <span className="font-display text-2xl md:text-4xl text-white/90">G</span>
                </div>
                <div className={cx('absolute inset-0 rounded-md overflow-hidden [backface-visibility:hidden] [transform:rotateY(180deg)]', matched.has(c.item.id) && 'ring-2 ring-[#46d369]')}>
                  <Artwork item={c.item} kind="poster" className="size-full" titleSize="text-xs" />
                </div>
              </div>
            </button>
          )
        })}
      </div>
    </div>
  )
}

// ── Frame Quiz ──────────────────────────────────────────────────────────────
const ROUNDS = 8, SECONDS = 15
function FrameQuiz({ pool }) {
  const [best, submit] = useBest('frame-quiz', false)
  const [rounds, setRounds] = useState([])
  const [i, setI] = useState(0)
  const [score, setScore] = useState(0)
  const [picked, setPicked] = useState(null)
  const [left, setLeft] = useState(SECONDS)
  const [over, setOver] = useState(false)
  const [newBest, setNewBest] = useState(false)

  const start = useCallback(() => {
    const qs = shuffle(pool).slice(0, ROUNDS).map((answer) => ({ answer, options: shuffle([answer, ...shuffle(pool.filter((p) => p.id !== answer.id)).slice(0, 3)]) }))
    setRounds(qs); setI(0); setScore(0); setPicked(null); setLeft(SECONDS); setOver(false); setNewBest(false)
  }, [pool])
  useEffect(start, [start])

  const next = useCallback((gained) => {
    setTimeout(() => {
      if (i + 1 >= rounds.length) { setOver(true); setNewBest(submit(score + gained)) }
      else { setI((x) => x + 1); setPicked(null); setLeft(SECONDS) }
    }, 1100)
  }, [i, rounds.length, score, submit])

  useEffect(() => {
    if (over || picked || !rounds.length) return
    if (left <= 0) { setPicked('timeout'); next(0); return }
    const t = setTimeout(() => setLeft((l) => l - 1), 1000)
    return () => clearTimeout(t)
  }, [left, over, picked, rounds.length, next])

  if (!rounds.length) return null
  if (over) return (
    <div className="text-center py-10 animate-pop-in">
      <Trophy className="size-14 mx-auto text-[#f5c518] mb-3" />
      <p className="text-3xl font-bold">{score} points</p>
      <p className="text-muted mt-1">{newBest ? 'New personal best!' : best != null ? `Best: ${best}` : ''}</p>
      <button onClick={start} className="mt-6 bg-white text-black font-semibold rounded px-6 py-2.5">Play again</button>
    </div>
  )
  const { answer, options } = rounds[i]
  const masked = answer.overview.replace(new RegExp(answer.title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), '█████')
  const choose = (o) => {
    if (picked) return
    setPicked(o.id)
    const gained = o.id === answer.id ? 100 + left * 10 : 0
    setScore((s) => s + gained)
    next(gained)
  }
  return (
    <div className="max-w-3xl">
      <div className="flex items-center gap-6 mb-4 text-sm">
        <span>Round <b>{i + 1}/{rounds.length}</b></span>
        <span>Score: <b>{score}</b></span>
        <span className={cx('flex items-center gap-1', left <= 5 && 'text-brand')}><Timer className="size-4" /> {left}s</span>
        {best != null && <span className="ml-auto flex items-center gap-1 text-[#f5c518]"><Trophy className="size-4" /> {best}</span>}
      </div>
      <div className="h-1 bg-white/10 rounded mb-4 overflow-hidden"><div className="h-full bg-brand transition-all duration-1000 ease-linear" style={{ width: `${(left / SECONDS) * 100}%` }} /></div>
      <div className="relative aspect-video rounded-lg overflow-hidden mb-4 bg-panel-2">
        <img src={answer.backdrop} alt="Mystery frame" className={cx('size-full object-cover transition-all duration-700', !picked && 'blur-[6px] scale-105')} />
      </div>
      <p className="text-sm text-white/80 mb-4 line-clamp-3">{masked || 'Which title is this?'}</p>
      <div className="grid sm:grid-cols-2 gap-2">
        {options.map((o) => (
          <button key={o.id} onClick={() => choose(o)} disabled={!!picked}
            className={cx('text-left px-4 py-3 rounded-md border transition-colors font-medium',
              picked && o.id === answer.id ? 'bg-[#46d369]/20 border-[#46d369]' : picked === o.id ? 'bg-brand/20 border-brand' : 'border-white/20 hover:border-white bg-white/5')}>
            {o.title}
          </button>
        ))}
      </div>
    </div>
  )
}

// ── Reel Runner (canvas arcade) ─────────────────────────────────────────────
function ReelRunner() {
  const [best, submit] = useBest('reel-runner', false)
  const canvas = useRef(null)
  const [status, setStatus] = useState('ready') // ready | playing | over
  const [score, setScore] = useState(0)
  const [newBest, setNewBest] = useState(false)
  const keys = useRef({})
  const touch = useRef(0)

  useEffect(() => {
    const d = (e) => { if (['ArrowLeft', 'ArrowRight', 'a', 'd'].includes(e.key)) { keys.current[e.key] = e.type === 'keydown'; e.preventDefault() } if (e.key === ' ' && e.type === 'keydown' && status !== 'playing') { e.preventDefault(); setStatus('playing') } }
    window.addEventListener('keydown', d); window.addEventListener('keyup', d)
    return () => { window.removeEventListener('keydown', d); window.removeEventListener('keyup', d) }
  }, [status])

  useEffect(() => {
    if (status !== 'playing') return
    const c = canvas.current, ctx = c.getContext('2d')
    const W = c.width, H = c.height
    const player = { x: W / 2, w: 54, h: 18 }
    let objs = [], s = 0, t = 0, raf, last = performance.now(), alive = true
    const loop = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now; t += dt
      const speed = 360
      const dir = (keys.current.ArrowLeft || keys.current.a ? -1 : 0) + (keys.current.ArrowRight || keys.current.d ? 1 : 0) + touch.current
      player.x = Math.max(player.w / 2, Math.min(W - player.w / 2, player.x + dir * speed * dt))
      if (Math.random() < dt * (1.4 + t * 0.08)) objs.push({ x: 20 + Math.random() * (W - 40), y: -20, r: 14 + Math.random() * 6, v: 140 + Math.random() * 80 + t * 6, kind: Math.random() < 0.25 ? 'pop' : 'reel', a: 0 })
      s += dt * 10
      objs.forEach((o) => { o.y += o.v * dt; o.a += dt * 4 })
      for (const o of objs) {
        const py = H - 30
        if (Math.abs(o.x - player.x) < o.r + player.w / 2 - 6 && Math.abs(o.y - py) < o.r + player.h / 2) {
          if (o.kind === 'pop') { s += 50; o.y = H + 100 } else { alive = false }
        }
      }
      objs = objs.filter((o) => o.y < H + 40)
      // draw
      ctx.fillStyle = '#0d0d0d'; ctx.fillRect(0, 0, W, H)
      ctx.strokeStyle = 'rgba(255,255,255,.04)'
      for (let y = (t * 120) % 40; y < H; y += 40) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke() }
      objs.forEach((o) => {
        ctx.save(); ctx.translate(o.x, o.y); ctx.rotate(o.a)
        if (o.kind === 'reel') {
          ctx.fillStyle = '#9ca3af'; ctx.beginPath(); ctx.arc(0, 0, o.r, 0, Math.PI * 2); ctx.fill()
          ctx.fillStyle = '#0d0d0d'
          for (let k = 0; k < 5; k++) { const ang = (k / 5) * Math.PI * 2; ctx.beginPath(); ctx.arc(Math.cos(ang) * o.r * 0.55, Math.sin(ang) * o.r * 0.55, o.r * 0.2, 0, Math.PI * 2); ctx.fill() }
        } else {
          ctx.fillStyle = '#e50914'; ctx.fillRect(-9, -4, 18, 16)
          ctx.fillStyle = '#fff8dc'; [[-6, -6], [0, -9], [6, -6], [-3, -11], [3, -11]].forEach(([x, y]) => { ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2); ctx.fill() })
        }
        ctx.restore()
      })
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.roundRect(player.x - player.w / 2, H - 30 - player.h / 2, player.w, player.h, 6); ctx.fill()
      ctx.fillStyle = '#e50914'; ctx.fillRect(player.x - player.w / 2 + 6, H - 30 - 2, player.w - 12, 4)
      ctx.fillStyle = '#fff'; ctx.font = '600 16px Inter, sans-serif'; ctx.fillText(`Score ${Math.floor(s)}`, 14, 26)
      if (!alive) {
        const final = Math.floor(s)
        setScore(final); setNewBest(submit(final)); setStatus('over'); return
      }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [status, submit])

  return (
    <div className="max-w-xl">
      <div className="flex items-center gap-4 mb-3 text-sm">
        <span className="text-muted">← → or A/D to move · tap left/right on touch</span>
        {best != null && <span className="ml-auto flex items-center gap-1 text-[#f5c518]"><Trophy className="size-4" /> {best}</span>}
      </div>
      <div className="relative rounded-lg overflow-hidden border border-white/10 select-none touch-none"
        onPointerDown={(e) => { const r = e.currentTarget.getBoundingClientRect(); touch.current = e.clientX - r.left < r.width / 2 ? -1 : 1 }}
        onPointerUp={() => { touch.current = 0 }} onPointerLeave={() => { touch.current = 0 }}>
        <canvas ref={canvas} width={560} height={640} className="w-full h-auto block bg-[#0d0d0d]" />
        {status !== 'playing' && (
          <div className="absolute inset-0 bg-black/70 grid place-items-center text-center p-6 animate-fade-in">
            <div>
              {status === 'over' && <><p className="text-4xl font-bold">{score}</p><p className="text-muted mb-4">{newBest ? 'New personal best! 🏆' : 'Game over'}</p></>}
              {status === 'ready' && <p className="text-muted mb-4 max-w-xs">Dodge falling film reels. Catch popcorn for +50. It gets faster!</p>}
              <button onClick={() => setStatus('playing')} className="bg-white text-black font-semibold rounded px-6 py-2.5">{status === 'over' ? 'Play again' : 'Start'}</button>
              <p className="text-xs text-muted mt-3">or press Space</p>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

export default function GamePlay() {
  const { id } = useParams()
  const game = GAMES.find((g) => g.id === id)
  const pool = usePool()
  if (!game) return <div className="pt-28"><EmptyState title="Game not found" action={<Link to="/games" className="underline">All games</Link>} /></div>
  const needsPool = id !== 'reel-runner'
  return (
    <div className="pt-20 md:pt-28 px-4 md:px-8 min-h-screen pb-10">
      <Link to="/games" className="inline-flex items-center gap-2 text-sm text-muted hover:text-white mb-4"><ArrowLeft className="size-4" /> All games</Link>
      <h1 className="font-display text-5xl md:text-6xl leading-none mb-1">{game.title}</h1>
      <p className="text-muted mb-6">{game.description}</p>
      {needsPool && !pool && <div className="py-20 grid place-items-center"><Spinner /></div>}
      {needsPool && pool && pool.length < 8 && <EmptyState title="Not enough titles to play">Try again once the catalog has loaded.</EmptyState>}
      {id === 'poster-match' && pool?.length >= 8 && <PosterMatch pool={pool} />}
      {id === 'frame-quiz' && pool?.length >= 8 && <FrameQuiz pool={pool} />}
      {id === 'reel-runner' && <ReelRunner />}
    </div>
  )
}
