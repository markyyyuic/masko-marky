import { useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  ArrowLeft, Bell, Check, Gift, Music2, RotateCcw,
  Settings, Sparkles, Trophy, Volume2, VolumeX, X,
} from 'lucide-react'
import { supabase } from './lib/supabase'
import { mediaManager } from './lib/mediaManager'
import './App.css'

type Screen = 'welcome' | 'name' | 'choice' | 'declined' | 'roulette' | 'ampaw' | 'qr' | 'thanks' | 'leaderboard' | 'admin'
type Song = { id: string; title: string; enabled: boolean; color: string; emoji: string; videoUrl?: string; videoName?: string }
type Submission = { id: string; name: string; amount: number; provider: string; date: string; status: 'PENDING' | 'CONFIRMED' | 'REJECTED' }
type BackgroundTrack = { id: string; file_name: string; public_url: string; is_active: boolean }
type AdminClaim = { id: string; display_name: string; amount: number | string; provider: string; status: Submission['status']; created_at: string }

const defaultSongs: Song[] = [
  { id: '1', title: 'Ang Pasko ay Sumapit', enabled: true, color: '#cc2732', emoji: '🎄' },
  { id: '2', title: 'Kumukuti-kutitap', enabled: true, color: '#176b45', emoji: '✨' },
  { id: '3', title: 'Pasko Na Naman', enabled: true, color: '#d39a2b', emoji: '🎁' },
  { id: '4', title: 'Namamasko', enabled: true, color: '#8e2030', emoji: '🔔' },
  { id: '5', title: 'Sa Maybahay ang Aming Bati', enabled: true, color: '#247c5a', emoji: '🏠' },
  { id: '6', title: 'Jingle Bells', enabled: true, color: '#c95c32', emoji: '🛎️' },
]

const sampleSubmissions: Submission[] = [
]

function load<T>(key: string, fallback: T): T {
  try {
    const value = localStorage.getItem(key)
    return value ? JSON.parse(value) : fallback
  } catch {
    return fallback
  }
}

function save<T>(key: string, value: T) {
  localStorage.setItem(key, JSON.stringify(value))
}

function Snow() {
  return (
    <div className="snow" aria-hidden="true">
      {Array.from({ length: 22 }, (_, i) => (
        <span key={i} style={{
          left: `${(i * 37) % 100}%`,
          animationDelay: `${-(i % 8)}s`,
          animationDuration: `${7 + (i % 6)}s`,
          fontSize: `${8 + (i % 4) * 3}px`,
        }}>•</span>
      ))}
    </div>
  )
}

function Lights() {
  const colors = ['#ffe56d', '#d54a55', '#58a66d', '#6aaed6']
  return (
    <div className="lights" aria-hidden="true">
      {Array.from({ length: 18 }, (_, i) => (
        <span key={i} style={{ background: colors[i % colors.length] }} />
      ))}
    </div>
  )
}

function Header({ muted, onMute, onLeaderboard }: { muted: boolean; onMute: () => void; onLeaderboard: () => void }) {
  return (
    <header className="topbar">
      <button className="brand" onClick={() => window.location.reload()} aria-label="Sugdi pag-usab ang MAMASKO SI MARKY">
        <span className="brand-bell"><Bell size={18} /></span>
        <span>MAMASKO SI MARKY!</span>
      </button>
      <nav>
        <button onClick={onLeaderboard} aria-label="Tan-awon ang ranggo"><Trophy size={18} /><span>LISTAHAN SA SANTA NI MARKY</span></button>
        <button onClick={onMute} aria-label={muted ? 'Ipaandar ang background music' : 'I-mute ang background music'}>
          {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
        </button>
      </nav>
    </header>
  )
}

function App() {
  const [screen, setScreen] = useState<Screen>('welcome')
  const [isPanelRoute] = useState(() => window.location.pathname === '/panel')
  const [name, setName] = useState(() => load('carol-name', ''))
  const [nameDraft, setNameDraft] = useState('')
  const [songs, setSongs] = useState<Song[]>(() => load('carol-songs', defaultSongs))
  const [submissions, setSubmissions] = useState<Submission[]>(() => load('carol-submissions', sampleSubmissions))
  const [contributor, setContributor] = useState(false)
  const [toast, setToast] = useState('')
  const [audioBlocked, setAudioBlocked] = useState(false)
  const [muted, setMuted] = useState(false)

  useEffect(() => save('carol-songs', songs), [songs])
  useEffect(() => save('carol-submissions', submissions), [submissions])
  useEffect(() => save('carol-name', name), [name])
  useEffect(() => {
    if (!supabase) return
    supabase
      .from('background_tracks')
      .select('public_url')
      .eq('is_active', true)
      .maybeSingle()
      .then(({ data }) => {
        if (!data) return
        mediaManager.setTrack(data.public_url)
        void mediaManager.play().then((started) => setAudioBlocked(!started))
      })
  }, [])
  useEffect(() => {
    const resumeOnInteraction = () => {
      if (!mediaManager.isPlaying()) {
        void mediaManager.resume().then((started) => setAudioBlocked(!started))
      }
    }
    window.addEventListener('pointerdown', resumeOnInteraction, { capture: true })
    window.addEventListener('keydown', resumeOnInteraction, { capture: true })
    return () => {
      window.removeEventListener('pointerdown', resumeOnInteraction, { capture: true })
      window.removeEventListener('keydown', resumeOnInteraction, { capture: true })
    }
  }, [])
  useEffect(() => {
    const client = supabase
    if (!client) return
    const loadSharedSongs = async () => {
      const [songsResult, videosResult] = await Promise.all([
        client.from('roulette_songs').select('id, title, enabled, color, emoji').order('sort_order'),
        client.from('roulette_videos').select('song_id, public_url, file_name'),
      ])
      if (songsResult.error) console.error('Unable to load shared roulette songs:', songsResult.error.message)
      if (videosResult.error) console.error('Unable to load roulette videos:', videosResult.error.message)

      const sharedSongs = songsResult.data?.length ? songsResult.data : null
      const videos = videosResult.data ?? []
      setSongs((items) => (sharedSongs ?? items).map((item) => {
        const video = videos.find((entry) => entry.song_id === item.id)
        return video ? { ...item, videoUrl: video.public_url, videoName: video.file_name } : item
      }))
    }
    void loadSharedSongs()
  }, [])
  useEffect(() => {
    if (!supabase) return
    supabase
      .from('contribution_claims')
      .select('id, display_name, amount, provider, status, created_at')
      .eq('status', 'CONFIRMED')
      .order('amount', { ascending: false })
      .then(({ data }) => {
        if (!data) return
        setSubmissions(data.map((item) => ({
          id: item.id,
          name: item.display_name,
          amount: Number(item.amount),
          provider: item.provider,
          date: item.created_at.slice(0, 10),
          status: 'CONFIRMED',
        })))
      })
  }, [])
  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(''), 2600)
    return () => window.clearTimeout(timer)
  }, [toast])

  const submitName = (event: React.FormEvent) => {
    event.preventDefault()
    const clean = nameDraft.trim()
    if (!clean) return
    setName(clean)
    setScreen('choice')
    void supabase?.from('visitor_sessions').insert({
      visitor_name: clean,
      listened: false,
      choice: 'pending',
    })
  }

  const restart = () => {
    setName('')
    setNameDraft('')
    setContributor(false)
    setScreen('welcome')
  }

  return (
    <div className="app-shell">
      <Snow />
      {isPanelRoute ? (
        <Admin
          songs={songs}
          setSongs={setSongs}
          submissions={submissions}
          setSubmissions={setSubmissions}
          onClose={() => {
            window.history.pushState({}, '', '/')
            window.location.reload()
          }}
        />
      ) : (
        <>
      {screen !== 'admin' && (
        <Header
          muted={muted}
          onMute={() => {
            const nextMuted = !muted
            setMuted(nextMuted)
            if (nextMuted) {
              mediaManager.pause()
              setAudioBlocked(false)
            } else {
              mediaManager.setVolume(0.35)
              void mediaManager.resume().then((started) => setAudioBlocked(!started))
            }
          }}
          onLeaderboard={() => setScreen('leaderboard')}
        />
      )}
      <Lights />
      <main className={`screen screen-${screen}`}>
        <AnimatePresence mode="wait">
          {screen === 'welcome' && (
            <motion.section key="welcome" className="welcome hero-card" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <div className="welcome-art" aria-hidden="true">
                <div className="parol"><span /><span /><span /><span /><i /></div>
                <img className="tree" src="/christmas-santa_no_bg.png" alt="" />
                <img className="reindeer" src="/christmas-reindeer_no_bg.png" alt="" />
              </div>
              <p className="eyebrow"><span>●</span> AYOOO MAMASKO SI MARKYY!!</p>
              <h1>ATAYA GIPIT KO RON BA</h1>
              <p className="lead">Karon kay pasko, mamasko kos inyo akoy mag boot</p>
              <div className="warning"> <span>Bantay kay ug dili ka muhatag ipabarang man tika</span></div>
              <button className="primary" onClick={() => setScreen('name')}>PISLITA NANI! <Music2 size={20} /></button>
            </motion.section>
          )}

          {screen === 'name' && (
            <motion.section key="name" className="panel name-panel" initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -30 }}>
              <div className="panel-icon"><img src="/christmas-hat_no_bg.png" alt="" /></div>
              <p className="eyebrow">SYMPREE SI KINSA NGA SANTA SA KA!</p>
              <h2>Isulat dira para ma shut up tika sa leaaderboard! waa ka</h2>
              <p className="muted">Para kabalo kos kinsa akong gi pangarolingan ayp na!</p>
              <form onSubmit={submitName}>
                <label htmlFor="visitor-name">Imong ngalan</label>
                <input id="visitor-name" value={nameDraft} onChange={(e) => setNameDraft(e.target.value)} placeholder="Pananglit: Maria" maxLength={40} autoFocus />
                <button className="primary" disabled={!nameDraft.trim()} type="submit">PADAYON <Sparkles size={18} /></button>
              </form>
            </motion.section>
          )}

          {screen === 'choice' && (
            <motion.section key="choice" className="panel choice-panel" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
              <div className="choice-icon"><img src="/christmas-penguin_no_bg.png" alt="" /></div>
              <p className="eyebrow">BOOTAN MAN KO DIMAN KO MAMUGOS KAY DIMAN NATO MAPUGOS ANG TAWO NGA DILI PARA SATO</p>
              <h2>Salaamt daan, {name}! 🎄</h2>
              <p className="muted">Sympre bago ka muhatag papaminawon sa tikag christmas song alangan</p>
              <div className="choice-actions">
                <button className="primary" onClick={() => setScreen('roulette')}>Pero palita sa! <Music2 size={20} /></button>
                <button className="secondary" onClick={() => setScreen('declined')}>Edi wag, duh</button>
              </div>
            </motion.section>
          )}

          {screen === 'declined' && (
            <motion.section key="declined" className="panel" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
              <div className="panel-icon"><img src="/christmas-angel_no_bg.png" alt="" /></div>
              <h2>Sige lang, kinsa raman sad ko</h2>
              <p className="muted">Pero sige lang, {name}. Ginoo ray maasayud nimo.</p>
              <button className="primary" onClick={() => setScreen('thanks')}>Merry Christmasa {name} HAHA, HAAWA NA!</button>
            </motion.section>
          )}

          {screen === 'roulette' && (
            <Roulette
              songs={songs.filter((song) => song.enabled)}
              onSelected={() => undefined}
              onDone={() => setScreen('ampaw')}
              onBack={() => setScreen('choice')}
            />
          )}

          {screen === 'ampaw' && (
            <motion.section key="ampaw" className="panel ampaw-panel" initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }}>
              <div className="ampaw-art"><span></span><div><b>AGUI<br />NALDO</b></div></div>
              <p className="eyebrow">PERO SYMPRE DILI MAN NATO MAPUGOS ANG ISA KA TAO</p>
              <h2>ITS EITHER MUHATAG KA OR DIKA MO HATAG AW KINSA RAMAN TA </h2>
              <p className="muted">HAHAHAHAH anyways Merry christmas  <strong>{name}</strong>!</p>
              <p className="muted">I hope you have a Merry merry Christmas! Wish you all the best in life! waa ka!</p>
              <div className="choice-actions">
                <button className="primary" onClick={() => setScreen('qr')}>MAGHATAG <Gift size={20} /></button>
                <button className="secondary" onClick={() => { setContributor(false); setScreen('thanks') }}>SA SUNOD NA LANG (ayaaw pud oi)</button>
              </div>
            </motion.section>
          )}

          {screen === 'qr' && (
            <QrScreen name={name} onDone={() => { setContributor(true); setScreen('thanks') }} onSubmit={async (submission) => {
              if (!supabase) {
                setToast('Ang Supabase wala naka-configure.')
                return
              }
              const submit = supabase.from('contribution_claims').insert({
                display_name: submission.name,
                amount: submission.amount,
                provider: 'GoTyme Bank',
                status: 'PENDING',
              })

              const { error } = await submit
              if (error) {
                setToast(error.code === '42501'
                  ? 'Wala kay permiso nga magsumite karon.'
                  : `Dili nahimo ang pagsumite: ${error.message}`)
                return
              }
              setContributor(true)
              setToast('Salamat! Ang imong giangkon nga kontribusyon gisumite alang sa pagsusi.')
              setScreen('thanks')
            }} />
          )}

          {screen === 'thanks' && (
            <Thanks name={name} contributor={contributor} onLeaderboard={() => setScreen('leaderboard')} onRestart={restart} />
          )}

          {screen === 'leaderboard' && (
            <Leaderboard submissions={submissions} onBack={() => setScreen('welcome')} onSubmit={() => setScreen('qr')} />
          )}

        </AnimatePresence>
      </main>
      <AnimatePresence>{toast && <motion.div className="toast" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>{toast}</motion.div>}</AnimatePresence>
      <AnimatePresence>
        {audioBlocked && (
          <motion.button
            className="audio-enable"
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            onClick={async () => {
              const started = await mediaManager.resume()
              setAudioBlocked(!started)
            }}
          >
            <Volume2 size={18} /> Ipaandar ang Christmas music
          </motion.button>
        )}
      </AnimatePresence>
        </>
      )}
    </div>
  )
}

function Roulette({ songs, onSelected, onDone, onBack }: {
  songs: Song[]
  onSelected: (song: Song) => void
  onDone: () => void
  onBack: () => void
}) {
  const [spinning, setSpinning] = useState(false)
  const [winner, setWinner] = useState<Song | null>(null)
  const [rotation, setRotation] = useState(0)
  const [videoLoading, setVideoLoading] = useState(false)
  const [videoError, setVideoError] = useState('')
  const [videoModalOpen, setVideoModalOpen] = useState(false)
  const timer = useRef<number | undefined>(undefined)
  const videoRef = useRef<HTMLVideoElement | null>(null)

  useEffect(() => () => {
    if (timer.current) window.clearInterval(timer.current)
    videoRef.current?.pause()
    mediaManager.resume()
  }, [])

  const spin = () => {
    if (spinning || !songs.length) return
    setSpinning(true)
    setWinner(null)
    setVideoError('')
    setVideoModalOpen(false)
    const index = Math.floor(Math.random() * songs.length)
    const next = songs[index]
    const segment = 360 / songs.length
    const extra = 360 * 5 + (360 - index * segment - segment / 2)
    setRotation((value) => value + extra)
    window.setTimeout(() => {
      setWinner(next)
      onSelected(next)
      setSpinning(false)
      if (next.videoUrl) {
        mediaManager.pause()
        setVideoLoading(true)
        setVideoModalOpen(true)
      }
    }, 3900)
  }

  return (
    <motion.section key="roulette" className="panel roulette-panel" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
      <button className="back-button" onClick={onBack}><ArrowLeft size={17} /> Balik</button>
      <p className="eyebrow">AW SYMPREEE PILI SAATAG KAROL PARA SAIMO!</p>
      <h2>{winner ? 'ANG PARA NIMO AYYY!!!!' : 'ITUYOK MURAG IKAW GIPATUYOK NIYA'}</h2>
      <div className="roulette-wrap">
        <div className="wheel-pointer">▼</div>
        <div
          className="wheel"
          style={{
            transform: `rotate(${rotation}deg)`,
            background: `conic-gradient(${songs.map((song, i) => `${song.color} ${i * (100 / songs.length)}% ${(i + 1) * (100 / songs.length)}%`).join(', ')})`,
          }}
        >
          <div className="wheel-center"><img src="/christmas-wreath_no_bg.png" alt="" /></div>
          {songs.map((song, i) => (
            <span key={song.id} style={{ transform: `rotate(${i * (360 / songs.length) + 180 / songs.length}deg) translateY(-112px)` }}>{song.emoji}</span>
          ))}
        </div>
      </div>
      {!winner ? (
        <button className="primary spin-button" onClick={spin} disabled={spinning}>{spinning ? 'GAPILI...' : 'ITUYOK'} </button>
      ) : (
        <motion.div className="winner-card" initial={{ scale: 0.7, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}>
          <p className="winner-label">KANII ANG PARA NIMO!</p>
          <h3>{winner.emoji} {winner.title}</h3>
          {winner.videoUrl ? (
            <button className="video-replay" onClick={() => {
              setVideoError('')
              setVideoLoading(true)
              setVideoModalOpen(true)
              mediaManager.pause()
            }}>TAN-AWA ANG MP4 PAG-USAB</button>
          ) : (
            <div className="video-missing">
              <Gift size={28} />
              <p>Wala pay MP4 nga nakabutang alang niini nga awit.</p>
            </div>
          )}
          <button className="primary" onClick={onDone}>PADAYON <Gift size={18} /></button>
        </motion.div>
      )}
      <AnimatePresence>
        {videoModalOpen && winner?.videoUrl && (
          <motion.div
            className="roulette-video-modal"
            role="dialog"
            aria-modal="true"
            aria-label={`Video sa awit: ${winner.title}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => {
              videoRef.current?.pause()
              setVideoModalOpen(false)
              mediaManager.resume()
            }}
          >
            <motion.div
              className="roulette-video-dialog"
              initial={{ opacity: 0, scale: 0.94, y: 18 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              onClick={(event) => event.stopPropagation()}
            >
              <button
                className="roulette-video-close"
                aria-label="Isira ang video"
                onClick={() => {
                  videoRef.current?.pause()
                  setVideoModalOpen(false)
                  mediaManager.resume()
                }}
              ><X size={20} /></button>
              <p className="winner-label">{winner.emoji} {winner.title}</p>
              <div className="roulette-video-shell">
                {videoLoading && <div className="video-loading">Nag-load sa MP4...</div>}
                {videoError && <div className="video-error">{videoError}</div>}
                <video
                  key={winner.videoUrl}
                  ref={videoRef}
                  src={winner.videoUrl}
                  controls
                  autoPlay
                  playsInline
                  preload="auto"
                  onLoadStart={() => setVideoLoading(true)}
                  onCanPlay={() => {
                    setVideoLoading(false)
                    void videoRef.current?.play().catch(() => {
                      setVideoError('Pislita ang play aron sugdan ang video.')
                    })
                  }}
                  onPlay={() => { setVideoLoading(false); setVideoError(''); mediaManager.pause() }}
                  onError={() => {
                    setVideoLoading(false)
                    setVideoError('Dili ma-load ang video. Isira kini ug padayon.')
                  }}
                  onEnded={() => mediaManager.resume()}
                />
              </div>
              <p className="video-caption">Paminaw ug tan-awa ang napiling awit!</p>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.section>
  )
}

function QrScreen({ name, onDone, onSubmit }: {
  name: string
  onDone: () => void
  onSubmit: (submission: Omit<Submission, 'id' | 'status'>) => Promise<void>
}) {
  const [selected, setSelected] = useState<string | null>(null)
  const [amount, setAmount] = useState('')
  const [displayName, setDisplayName] = useState(name)
  const [anonymous, setAnonymous] = useState(false)
  const [qrExpanded, setQrExpanded] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const options = [
    { id: 'GoTyme Bank', logo: 'G', color: '#1c1c72', qr: '/gotyme-qr.jpg' },
  ]

  const submitClaim = async () => {
    const value = Number(amount)
    if (!selected || !value || value <= 0 || submitting) return
    setSubmitting(true)
    await onSubmit({
      name: anonymous ? 'Dili Kilalang Santa' : displayName.trim() || 'Dili Kilalang Santa',
      amount: value,
      provider: selected,
      date: new Date().toISOString().slice(0, 10),
    })
    setSubmitting(false)
  }

  return (
    <motion.section key="qr" className="panel qr-panel" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
      <p className="eyebrow">YESS!! KANAAAA TAGAAEE KO HEHE</p>
      <h2>ISULOD NA SA AMPAO IMONG IHATAG SAKOA DALIA! DAYUN! <span>🎁</span></h2>
      <p className="muted">I-scan ang GoTyme QR. Pag ma resib nanako matik! Kaluy-an kas Ginoo</p>
      <div className="qr-grid">
        {options.map((option) => (
          <button key={option.id} className={`qr-card ${selected === option.id ? 'selected' : ''}`} onClick={() => {
            setSelected(option.id)
            setQrExpanded(true)
          }}>
            <div className="provider-logo" style={{ background: option.color }}>{option.logo}</div>
            <strong>{option.id}</strong>
            <div className="gotyme-qr" aria-label={`${option.id} QR code`}>
              <img src={option.qr} alt="GoTyme Bank QR code" />
            </div>
            <small>{selected === option.id ? 'NAPILI' : 'PILI-A ANG QR'}</small>
          </button>
        ))}
      </div>
      {qrExpanded && (
        <motion.div className="qr-modal" role="dialog" aria-modal="true" aria-label="GoTyme Bank QR code" initial={{ opacity: 0 }} animate={{ opacity: 1 }} onClick={() => setQrExpanded(false)}>
          <div className="qr-modal-card" onClick={(event) => event.stopPropagation()}>
            <button className="qr-modal-close" onClick={() => setQrExpanded(false)} aria-label="Close QR view"><X size={20} /></button>
            <img src="/gotyme-qr.jpg" alt="GoTyme Bank QR code for Mark Anthony Nisnea" />
            <strong>GoTyme Bank</strong>
            <p>I-scan gamit ang imong preferred payment app.</p>
            <button className="primary" onClick={() => setQrExpanded(false)}>ISARA <Check size={18} /></button>
          </div>
        </motion.div>
      )}
      {selected && (
        <motion.div className="claim-form" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
          <p>I-scan ang QR code gamit ang imong gusto nga payment application.</p>
          <div className="claim-fields">
            <label>PILA DAKOA HA(₱)<input type="number" min="1" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="250" /></label>
            <label>unsay ibutang didto sa board waa kaa<input value={displayName} onChange={(e) => setDisplayName(e.target.value)} disabled={anonymous} /></label>
          </div>
          <label className="checkbox"><input type="checkbox" checked={anonymous} onChange={(e) => setAnonymous(e.target.checked)} /> ANANIMUS? ARON IGNON?</label>
          <button className="primary" disabled={!amount || Number(amount) <= 0 || submitting} onClick={() => void submitClaim()}>{submitting ? 'NAGSUMITE...' : 'ISUMITE ANG GIANGKON & PADAYON'} <Check size={18} /></button>
          <button className="text-button" onClick={onDone}>LAKTAWI KAY BADJAKAN TIKA</button>
        </motion.div>
      )}
    </motion.section>
  )
}

function Thanks({ name, contributor, onLeaderboard, onRestart }: {
  name: string
  contributor: boolean
  onLeaderboard: () => void
  onRestart: () => void
}) {
  return (
    <motion.section key="thanks" className="thanks-panel" initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }}>
      <div className="confetti" aria-hidden="true">
        {Array.from({ length: 24 }, (_, i) => (
          <span
            key={i}
            style={{ left: `${(i * 41) % 100}%`, animationDelay: `${-(i % 7)}s` }}
          >
            ✦
          </span>
        ))}
      </div>
      <div className="thanks-content">
        
        <p className="eyebrow">HAHAHAH JOKE LAANG!!!</p>
        <h1>SALAMAT, {name}!</h1>
        <p className="lead">Salamat kay nipislit ka ani misan napugos ka</p>
        <div className={`thanks-note ${contributor ? 'contributor-note' : ''}`}>
          <p>
            {contributor
              ? 'WOHOOOOOOOOOOOOOOO LAMAT LAMAT LABYO MERRY CHRISTMAS'
              : 'Sa sunod nalang, pero diko ni kalimtan '}
          </p>
        </div>
        <div className="thanks-actions">
          <button className="primary" onClick={onLeaderboard}>
            <Trophy size={18} /> MAABOT RANA IMONG NGALAN SA LEADERBOARD HUWAT DIRA
          </button>
          <button className="secondary" onClick={onRestart}>
            <RotateCcw size={18} /> HATAGI KOG USAB
          </button>
        </div>
      </div>
    </motion.section>
  )
}

function Leaderboard({ submissions, onBack, onSubmit }: {
  submissions: Submission[]
  onBack: () => void
  onSubmit: () => void
}) {
  const confirmed = submissions.filter((item) => item.status === 'CONFIRMED').sort((a, b) => b.amount - a.amount)
  const total = confirmed.reduce((sum, item) => sum + item.amount, 0)
  return (
    <motion.section key="leaderboard" className="panel leaderboard-panel" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
      <button className="back-button" onClick={onBack}><ArrowLeft size={17} /> Balik</button>
      <p className="eyebrow">LISTA SA MGA MAAYO</p>
      <h2>MGA SANTA!</h2>
      <div className="stats">
        <div><strong>₱{total.toLocaleString()}</strong><span>Kabuuang gikumpirma</span></div>
        <div><strong>{confirmed.length}</strong><span>Mga Maabtik nga Santa</span></div>
      </div>
      {confirmed.length ? (
        <>
          <div className="podium">
            {[confirmed[1], confirmed[0], confirmed[2]].filter(Boolean).map((item) => {
              const rank = item.id === confirmed[0]?.id ? 1 : item.id === confirmed[1]?.id ? 2 : 3
              return (
                <div className={`podium-place place-${rank}`} key={item.id}>
                  <span className="podium-avatar">
                    <img src={rank === 1 ? '/christmas-santa_no_bg.png' : rank === 2 ? '/christmas-penguin_no_bg.png' : '/christmas-angel_no_bg.png'} alt="" />
                  </span>
                  <strong>{item.name}</strong>
                  <b>₱{item.amount.toLocaleString()}</b>
                  <div className="podium-block">{rank}</div>
                </div>
              )
            })}
          </div>
          <div className="ranking-list">
            {confirmed.map((item, i) => (
              <div className="ranking-row" key={item.id}>
                <span className="rank">{i + 1}</span>
                <span className="avatar">{i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : '🎄'}</span>
                <div><strong>{item.name}</strong><small>{item.date}</small></div>
                <b>₱{item.amount.toLocaleString()}</b>
              </div>
            ))}
          </div>
        </>
      ) : (
        <div className="empty-state"><Gift size={38} /><h3>WAPAY NIHATAG ANIMAALAA</h3><p>Ang gikumpirmang mga kontribusyon makita dinhi.</p></div>
      )}
      <button className="secondary" onClick={onSubmit}>HATAG USAB</button>
    </motion.section>
  )
}

function Admin({ songs, setSongs, submissions, setSubmissions, onClose }: {
  songs: Song[]
  setSongs: React.Dispatch<React.SetStateAction<Song[]>>
  submissions: Submission[]
  setSubmissions: React.Dispatch<React.SetStateAction<Submission[]>>
  onClose: () => void
}) {
  const [tab, setTab] = useState<'overview' | 'songs' | 'music' | 'contributions'>('overview')
  const [authorized, setAuthorized] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loginError, setLoginError] = useState('')
  const [backgroundTracks, setBackgroundTracks] = useState<BackgroundTrack[]>([])
  const [mediaError, setMediaError] = useState('')
  const [uploading, setUploading] = useState(false)
  const [visitorCount, setVisitorCount] = useState(0)
  const [claimsLoading, setClaimsLoading] = useState(true)
  const [claimsError, setClaimsError] = useState('')
  const pending = submissions.filter((item) => item.status === 'PENDING').length
  const confirmed = submissions.filter((item) => item.status === 'CONFIRMED')
  const total = confirmed.reduce((sum, item) => sum + item.amount, 0)

  const loadClaims = useCallback(async () => {
    if (!supabase) {
      setClaimsError('Supabase is not configured.')
      setClaimsLoading(false)
      return false
    }
    setClaimsLoading(true)
    setClaimsError('')
    const { data, error } = await supabase.rpc('list_contribution_claims_for_admin')
    if (error) {
      setClaimsError(error.message)
      setLoginError(error.message)
      setClaimsLoading(false)
      return false
    }
    setLoginError('')
    setSubmissions(((data ?? []) as AdminClaim[]).map((item) => ({
      id: item.id,
      name: item.display_name,
      amount: Number(item.amount),
      provider: item.provider,
      date: item.created_at.slice(0, 10),
      status: item.status,
    })))
    setClaimsLoading(false)
    return true
  }, [setSubmissions])

  useEffect(() => {
    const client = supabase
    if (!client) return
    const checkSession = async () => {
      const { data, error } = await client.auth.getSession()
      if (error) {
        setLoginError(error.message)
        setClaimsLoading(false)
        return
      }
      if (data.session && await loadClaims()) setAuthorized(true)
      else if (!data.session) setClaimsLoading(false)
    }
    void checkSession()
  }, [loadClaims])

  useEffect(() => {
    if (!authorized || !supabase) return
    supabase
      .from('background_tracks')
      .select('id, file_name, public_url, is_active')
      .order('created_at', { ascending: false })
      .then(({ data }) => setBackgroundTracks(data ?? []))
    supabase
      .from('visitor_sessions')
      .select('*', { count: 'exact', head: true })
      .then(({ count }) => setVisitorCount(count ?? 0))
  }, [authorized])

  useEffect(() => {
    const client = supabase
    if (!authorized || !client) return
    const timer = window.setTimeout(() => {
      const syncSongs = async () => {
        const { data: existingSongs, error: existingError } = await client
          .from('roulette_songs')
          .select('id')
        if (existingError) {
          console.error('Unable to load shared songs for saving:', existingError.message)
          return
        }

        const currentIds = new Set(songs.map((song) => song.id))
        const removedIds = (existingSongs ?? [])
          .map((song) => song.id)
          .filter((id) => !currentIds.has(id))
        if (removedIds.length) {
          const { error } = await client.from('roulette_songs').delete().in('id', removedIds)
          if (error) {
            console.error('Unable to remove deleted shared songs:', error.message)
            return
          }
        }

        const rows = songs.map(({ id, title, enabled, color, emoji }, sort_order) => ({
          id, title, enabled, color, emoji, sort_order,
        }))
        if (rows.length) {
          const { error } = await client.from('roulette_songs').upsert(rows)
          if (error) console.error('Unable to save shared roulette songs:', error.message)
        }
      }
      void syncSongs()
    }, 350)
    return () => window.clearTimeout(timer)
  }, [authorized, songs])

  const signIn = async () => {
    setLoginError('')
    if (!supabase) {
      setLoginError('Supabase is not configured.')
      return
    }
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) {
      setLoginError(error.message)
      return
    }
    if (await loadClaims()) setAuthorized(true)
    else await supabase.auth.signOut()
  }

  const uploadSongVideo = async (song: Song, file: File) => {
    if (!supabase) return
    setMediaError('')
    if (file.type !== 'video/mp4') {
      setMediaError('Pakisulod ang MP4 nga video lang.')
      return
    }
    if (file.size > 100 * 1024 * 1024) {
      setMediaError('Ang MP4 dili molapas sa 100 MB.')
      return
    }
    setUploading(true)
    const path = `roulette/${song.id}/${Date.now()}-${file.name}`
    const uploaded = await supabase.storage.from('carol-media').upload(path, file, {
      contentType: 'video/mp4',
      upsert: true,
      cacheControl: '3600',
    })
    if (uploaded.error) {
      setMediaError(uploaded.error.message)
      setUploading(false)
      return
    }
    const publicUrl = supabase.storage.from('carol-media').getPublicUrl(path).data.publicUrl
    const saved = await supabase.from('roulette_videos').upsert({
      song_id: song.id,
      file_name: file.name,
      storage_path: path,
      public_url: publicUrl,
    })
    if (saved.error) setMediaError(saved.error.message)
    else setSongs((items) => items.map((item) => item.id === song.id
      ? { ...item, videoUrl: publicUrl, videoName: file.name }
      : item))
    setUploading(false)
  }

  const deleteSongVideo = async (song: Song) => {
    if (!supabase) return
    const existing = await supabase.from('roulette_videos').select('storage_path').eq('song_id', song.id).maybeSingle()
    if (existing.data?.storage_path) await supabase.storage.from('carol-media').remove([existing.data.storage_path])
    await supabase.from('roulette_videos').delete().eq('song_id', song.id)
    setSongs((items) => items.map((item) => item.id === song.id
      ? { ...item, videoUrl: undefined, videoName: undefined }
      : item))
  }

  const uploadBackgroundTrack = async (file: File) => {
    if (!supabase) return
    setMediaError('')
    if (!['audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/ogg'].includes(file.type)) {
      setMediaError('Pakisulod ang MP3, WAV, o OGG nga musika.')
      return
    }
    if (file.size > 100 * 1024 * 1024) {
      setMediaError('Ang background music dili molapas sa 100 MB.')
      return
    }
    setUploading(true)
    const path = `background/${Date.now()}-${file.name}`
    const uploaded = await supabase.storage.from('carol-media').upload(path, file, {
      contentType: file.type,
      upsert: true,
      cacheControl: '3600',
    })
    if (uploaded.error) {
      setMediaError(uploaded.error.message)
      setUploading(false)
      return
    }
    const publicUrl = supabase.storage.from('carol-media').getPublicUrl(path).data.publicUrl
    const saved = await supabase.from('background_tracks').insert({
      file_name: file.name,
      storage_path: path,
      public_url: publicUrl,
      is_active: false,
    }).select().single()
    if (saved.error) setMediaError(saved.error.message)
    else setBackgroundTracks((items) => [saved.data as BackgroundTrack, ...items])
    setUploading(false)
  }

  const activateTrack = async (track: BackgroundTrack) => {
    if (!supabase) return
    mediaManager.setTrack(track.public_url)
    const playback = mediaManager.play()
    const { error } = await supabase.rpc('activate_background_track', { track_id: track.id })
    if (error) {
      setMediaError(`Dili ma-activate ang track: ${error.message}`)
      return
    }
    setBackgroundTracks((items) => items.map((item) => ({ ...item, is_active: item.id === track.id })))
    if (!(await playback)) {
      setMediaError('Na-activate ang track, pero gi-block sa browser ang playback. Sulayi ang play button sa ibabaw sa app.')
    }
  }

  const deleteBackgroundTrack = async (track: BackgroundTrack) => {
    if (!supabase) return
    const existing = await supabase.from('background_tracks').select('storage_path').eq('id', track.id).maybeSingle()
    if (existing.data?.storage_path) await supabase.storage.from('carol-media').remove([existing.data.storage_path])
    await supabase.from('background_tracks').delete().eq('id', track.id)
    setBackgroundTracks((items) => items.filter((item) => item.id !== track.id))
  }

  if (!authorized) {
    return (
      <motion.section className="panel admin-login" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
        <div className="panel-icon"><Settings /></div>
        <h2>Panel sa Admin</h2>
        <p className="muted">Preview sa kalamboan. I-configure ang Supabase Auth ug server-side PIN para sa live nga app.</p>
        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Admin email" />
        <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password" />
        {loginError && <p className="muted">{loginError}</p>}
        <button className="primary" onClick={() => void signIn()} disabled={!email || !password}>MOSULOD</button>
        <button className="text-button" onClick={onClose}>Balik sa MAMASKO SI MARKY</button>
      </motion.section>
    )
  }

  const updateStatus = async (id: string, status: Submission['status']) => {
    if (!supabase) return
    const { error } = await supabase.from('contribution_claims').update({ status }).eq('id', id)
    if (error) {
      setClaimsError(error.message)
      return
    }
    setSubmissions((items) => items.map((item) => item.id === id ? { ...item, status } : item))
  }

  return (
    <motion.section key="admin" className="admin-shell" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
      <aside>
        <div className="admin-brand"><img src="/christmas-hat_no_bg.png" alt="" /> <b>MAMASKO SI MARKY!</b></div>
        <button className={tab === 'overview' ? 'active' : ''} onClick={() => setTab('overview')}>Kinatibuk-an</button>
        <button className={tab === 'songs' ? 'active' : ''} onClick={() => setTab('songs')}>Mga Awit</button>
        <button className={tab === 'music' ? 'active' : ''} onClick={() => setTab('music')}>Background Music</button>
        <button className={tab === 'contributions' ? 'active' : ''} onClick={() => setTab('contributions')}>Mga Kontribusyon</button>
        <button onClick={onClose}>Gawas sa panel</button>
      </aside>
      <div className="admin-content">
        {tab === 'overview' && (
          <>
            <h1>Maayong gabii, Admin 🎄</h1>
            <div className="admin-stats">
              <div><span>Mga Bisita</span><strong>{visitorCount}</strong></div>
              <div><span>Mga Sesyon</span><strong>{visitorCount}</strong></div>
              <div><span>Naghuwat nga giangkon</span><strong>{pending}</strong></div>
              <div><span>Gikumpirma</span><strong>₱{total.toLocaleString()}</strong></div>
            </div>
            <div className="admin-card"><h3>Bag-ong kalihokan</h3><p>Ang datos sa admin preview anaa sa local browser storage. I-konek ang Supabase para sa live nga pagtipig ug awtorisasyon.</p></div>
          </>
        )}
        {tab === 'songs' && (
          <>
            <h1>Pagdumala sa mga awit</h1>
            <div className="admin-card song-table">
              {songs.map((song) => (
                <div className="song-row" key={song.id}>
                  <span>{song.emoji}</span>
                  <input value={song.title} onChange={(e) => setSongs((items) => items.map((item) => item.id === song.id ? { ...item, title: e.target.value } : item))} />
                  <button onClick={() => setSongs((items) => items.map((item) => item.id === song.id ? { ...item, enabled: !item.enabled } : item))}>{song.enabled ? 'Aktibo' : 'Wala Aktibo'}</button>
                  <button onClick={() => setSongs((items) => items.filter((item) => item.id !== song.id))}><X size={16} /></button>
                  <div className="song-media">
                    {song.videoName && <span className="media-name">{song.videoName}</span>}
                    {song.videoUrl && <video src={song.videoUrl} controls preload="metadata" />}
                    <label className="upload-button">
                      {song.videoUrl ? 'ILISAN ANG MP4' : 'ISULOD ANG MP4'}
                      <input
                        type="file"
                        accept="video/mp4,.mp4"
                        disabled={uploading}
                        onChange={(event) => {
                          const file = event.target.files?.[0]
                          if (file) void uploadSongVideo(song, file)
                        }}
                      />
                    </label>
                    {song.videoUrl && <button className="delete-media" onClick={() => void deleteSongVideo(song)}>I-delete ang MP4</button>}
                  </div>
                </div>
              ))}
              <button className="secondary" onClick={() => setSongs((items) => [...items, { id: crypto.randomUUID(), title: 'Bag-ong Awit sa Pasko', enabled: true, color: '#d39a2b', emoji: '🎵' }])}>+ DAGDAGI OG AWIT</button>
            </div>
          </>
        )}
        {tab === 'music' && (
          <>
            <h1>Background Music</h1>
            <div className="admin-card music-manager">
              {mediaError && <p className="media-error">{mediaError}</p>}
              <label className="upload-button wide">
                {uploading ? 'NAGSULOD...' : '+ ISULOD NGA MUSIKA'}
                <input
                  type="file"
                  accept="audio/mpeg,audio/mp3,audio/wav,audio/ogg,.mp3,.wav,.ogg"
                  disabled={uploading}
                  onChange={(event) => {
                    const file = event.target.files?.[0]
                    if (file) void uploadBackgroundTrack(file)
                  }}
                />
              </label>
              {backgroundTracks.length === 0 ? (
                <div className="empty-state"><Music2 size={32} /><h3>Wala pa tay music</h3></div>
              ) : (
                <div className="music-list">
                  {backgroundTracks.map((track) => (
                    <div className="music-row" key={track.id}>
                      <div>
                        <strong>{track.file_name}</strong>
                        <audio src={track.public_url} controls preload="metadata" />
                      </div>
                      <button className={track.is_active ? 'active-track' : ''} onClick={() => void activateTrack(track)}>
                        {track.is_active ? 'Aktibo' : 'Gamita'}
                      </button>
                      <button onClick={() => void deleteBackgroundTrack(track)}><X size={16} /></button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
        {tab === 'contributions' && (
          <>
            <div className="contribution-heading">
              <h1>Pagsusi sa mga kontribusyon</h1>
              <button className="secondary" onClick={() => void loadClaims()} disabled={claimsLoading}>
                {claimsLoading ? 'NAG-LOAD...' : 'I-REFRESH'}
              </button>
            </div>
            {claimsError && <p className="media-error">{claimsError}</p>}
            <div className="admin-card contribution-table">
              {claimsLoading ? (
                <p className="empty-state">Nag-load sa mga kontribusyon...</p>
              ) : submissions.length === 0 ? (
                <p className="empty-state">Wala pay gisumite nga kontribusyon.</p>
              ) : submissions.map((item) => (
                <div className="contribution-row" key={item.id}>
                  <div><strong>{item.name}</strong><small>{item.provider} · {item.date}</small></div>
                  <b>₱{item.amount.toLocaleString()}</b>
                  <span className={`status ${item.status.toLowerCase()}`}>
                    {item.status === 'CONFIRMED' ? 'GIKUMPIRMA' : item.status === 'REJECTED' ? 'GISUKLI' : 'NAGHUWAT'}
                  </span>
                  <div className="row-actions">
                    <button onClick={() => void updateStatus(item.id, 'CONFIRMED')} title="Kumpirmaha"><Check /></button>
                    <button onClick={() => void updateStatus(item.id, 'REJECTED')} title="Balibara"><X /></button>
                    <button onClick={async () => {
                      if (!supabase) return
                      const { error } = await supabase.from('contribution_claims').delete().eq('id', item.id)
                      if (error) {
                        setClaimsError(error.message)
                        return
                      }
                      setSubmissions((items) => items.filter((row) => row.id !== item.id))
                    }} title="I-delete"><TrashIcon /></button>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </motion.section>
  )
}

function TrashIcon() {
  return <span aria-hidden="true">⌫</span>
}

export default App
