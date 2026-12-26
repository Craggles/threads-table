// Keeps one room's state in sync through Supabase.
// Actions are applied locally straight away (so the table feels instant), then saved with a version check.
// If someone else saved first, we reload their state and re-apply our action on top.
import { createClient, type RealtimeChannel } from '@supabase/supabase-js'
import type { CardLibrary } from './game/cards'
import { apply, initialState, type Action } from './game/reducer'
import type { GameState } from './game/state'

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL ?? 'https://gzbmktpeebbmrrbxunoj.supabase.co'
const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_KEY ?? 'sb_publishable_GESg-8IkpjMBIy07untA3w_ZMQ0zwbJ'

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: false },
})

const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789'
export function makeId(n = 6) {
  const bytes = crypto.getRandomValues(new Uint8Array(n))
  return Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join('')
}

export async function createRoom(lib: CardLibrary): Promise<string> {
  for (let i = 0; i < 5; i++) {
    const id = makeId()
    const state = initialState(lib)
    state.log.push({ t: Date.now(), pid: null, text: 'Room created' })
    const { error } = await supabase.rpc('create_room', { p_id: id, p_state: state })
    if (!error) return id
    if (!/duplicate/i.test(error.message)) throw new Error(error.message)
  }
  throw new Error('Could not create a room')
}

type Job = { kind: 'action'; action: Action; pid: string | null } | { kind: 'undo'; pid: string | null }

export type RoomStatus = 'loading' | 'ready' | 'missing' | 'error'

export interface RoomSnapshot {
  status: RoomStatus
  state: GameState | null
  version: number
  undoLabel: string | null
  online: string[]
  error: string | null
  syncing: boolean
}

export class RoomSync {
  private confirmed: { state: GameState; version: number } | null = null
  private queue: Job[] = []
  private busy = false
  private channel: RealtimeChannel | null = null
  private listeners = new Set<() => void>()
  private poll: ReturnType<typeof setInterval> | null = null
  private trackedPid: string | null = null
  private stopped = false
  snap: RoomSnapshot = { status: 'loading', state: null, version: 0, undoLabel: null, online: [], error: null, syncing: false }

  constructor(
    readonly roomId: string,
    private lib: CardLibrary,
  ) {}

  subscribe = (fn: () => void) => {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }
  getSnapshot = () => this.snap

  private emit(patch: Partial<RoomSnapshot>) {
    this.snap = { ...this.snap, ...patch }
    this.listeners.forEach((l) => l())
  }

  async start() {
    await this.fetchLatest()
    if (this.stopped) return
    // A channel with this topic may linger from a previous mount; realtime allows only one per topic.
    for (const ch of supabase.getChannels()) if (ch.topic === `realtime:room:${this.roomId}`) await supabase.removeChannel(ch)
    if (this.stopped) return
    this.channel = supabase
      .channel(`room:${this.roomId}`, { config: { presence: { key: makeId(10) } } })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'rooms', filter: `id=eq.${this.roomId}` }, (payload) => {
        const row = payload.new as { version?: number; state?: GameState }
        if (typeof row.version !== 'number') return void this.fetchLatest()
        if (row.state && typeof row.state === 'object' && 'cards' in row.state) this.receive(row.state, row.version)
        else void this.fetchLatest()
      })
      .on('presence', { event: 'sync' }, () => {
        const st = this.channel!.presenceState<{ pid: string | null }>()
        const online = new Set<string>()
        for (const metas of Object.values(st)) for (const m of metas) if (m.pid) online.add(m.pid)
        this.emit({ online: [...online] })
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          void this.fetchLatest()
          if (this.trackedPid) void this.channel?.track({ pid: this.trackedPid })
        }
      })
    // Safety net in case a realtime message is missed.
    this.poll = setInterval(() => void this.fetchLatest(), 15000)
    window.addEventListener('focus', this.onFocus)
  }

  stop() {
    this.stopped = true
    if (this.channel) void supabase.removeChannel(this.channel)
    if (this.poll) clearInterval(this.poll)
    window.removeEventListener('focus', this.onFocus)
  }

  private onFocus = () => void this.fetchLatest()

  setPresence(pid: string | null) {
    this.trackedPid = pid
    if (this.channel) void this.channel.track({ pid })
  }

  private async fetchLatest() {
    const { data, error } = await supabase.from('rooms').select('state, version').eq('id', this.roomId).maybeSingle()
    if (error) {
      if (!this.confirmed) this.emit({ status: 'error', error: error.message })
      return
    }
    if (!data) {
      this.emit({ status: 'missing' })
      return
    }
    this.receive(data.state as GameState, data.version as number)
  }

  private receive(state: GameState, version: number) {
    if (this.confirmed && version <= this.confirmed.version) return
    this.confirmed = { state, version }
    void this.refreshUndoLabel()
    this.render()
  }

  /** What the table shows: the confirmed state with our not-yet-saved actions applied on top. */
  private render() {
    if (!this.confirmed) return
    let view = this.confirmed.state
    for (const job of this.queue) {
      if (job.kind !== 'action') continue
      const r = apply(view, job.action, { pid: job.pid, lib: this.lib })
      if (r) view = r.state
    }
    this.emit({ status: 'ready', state: view, version: this.confirmed.version, syncing: this.queue.length > 0 })
  }

  private async refreshUndoLabel() {
    const { data } = await supabase.rpc('peek_undo', { p_id: this.roomId })
    this.emit({ undoLabel: (data as string | null) ?? null })
  }

  dispatch(action: Action, pid: string | null) {
    this.queue.push({ kind: 'action', action, pid })
    this.render()
    void this.process()
  }

  undo(pid: string | null) {
    this.queue.push({ kind: 'undo', pid })
    this.emit({ syncing: true })
    void this.process()
  }

  private async process() {
    if (this.busy) return
    this.busy = true
    try {
      while (this.queue.length) {
        const job = this.queue[0]
        let done = false
        for (let attempt = 0; attempt < 6 && !done; attempt++) {
          if (!this.confirmed) await this.fetchLatest()
          const base = this.confirmed!
          if (job.kind === 'action') {
            const r = apply(base.state, job.action, { pid: job.pid, lib: this.lib })
            if (!r) {
              done = true
              break
            }
            const { data, error } = await supabase.rpc('save_room', {
              p_id: this.roomId,
              p_expected: base.version,
              p_state: r.state,
              p_label: r.label,
              p_undoable: true,
            })
            if (error) throw new Error(error.message)
            const v = data as number
            if (v > 0) {
              this.confirmed = { state: r.state, version: v }
              done = true
            } else await this.fetchLatest()
          } else {
            const { data, error } = await supabase.rpc('undo_room', { p_id: this.roomId, p_expected: base.version, p_pid: job.pid })
            if (error) throw new Error(error.message)
            const v = data as number
            if (v === 0) done = true
            else if (v > 0) {
              await this.fetchLatest()
              done = true
            } else await this.fetchLatest()
          }
        }
        if (!done) this.emit({ error: 'Could not save a change because the table was busy. Please try again.' })
        this.queue.shift()
        this.render()
      }
    } catch (e) {
      this.queue = []
      this.emit({ error: `Sync problem: ${(e as Error).message}. Reloading the table…` })
      await this.fetchLatest()
      this.render()
    } finally {
      this.busy = false
      this.emit({ syncing: false })
      void this.refreshUndoLabel()
    }
  }

  clearError() {
    this.emit({ error: null })
  }
}

// ---------- who am I in this room (no accounts) ----------

export function getMyPid(roomId: string): string | null {
  try {
    return sessionStorage.getItem(`threads.pid.${roomId}`) ?? localStorage.getItem(`threads.pid.${roomId}`)
  } catch {
    return null
  }
}

export function setMyPid(roomId: string, pid: string | null) {
  try {
    if (pid) {
      sessionStorage.setItem(`threads.pid.${roomId}`, pid)
      localStorage.setItem(`threads.pid.${roomId}`, pid)
    } else {
      sessionStorage.removeItem(`threads.pid.${roomId}`)
      localStorage.removeItem(`threads.pid.${roomId}`)
    }
  } catch {
    /* storage unavailable: you'll just be asked to pick your seat again */
  }
}
