class MediaManager {
  private background: HTMLAudioElement
  private backgroundUrl: string | null = null
  private blocked = false

  constructor() {
    this.background = new Audio()
    this.background.loop = true
    this.background.preload = 'auto'
  }

  setTrack(url: string, volume = 0.35) {
    if (this.backgroundUrl === url) {
      this.background.volume = volume
      return
    }
    const wasPlaying = !this.background.paused
    this.background.pause()
    this.backgroundUrl = url
    this.background.src = url
    this.background.volume = volume
    this.background.load()
    if (wasPlaying) void this.play()
  }

  async play() {
    if (!this.backgroundUrl) return false
    try {
      await this.background.play()
      this.blocked = false
      return true
    } catch {
      this.blocked = true
      return false
    }
  }

  pause() {
    this.background.pause()
  }

  resume() {
    return this.play()
  }

  setVolume(volume: number) {
    this.background.volume = Math.max(0, Math.min(1, volume))
  }

  isPlaying() {
    return !this.background.paused
  }

  isBlocked() {
    return this.blocked
  }
}

export const mediaManager = new MediaManager()
