import { LiveAnnouncer } from '@angular/cdk/a11y'
import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing'
import { LiveSnapshot } from '@platon/feature/player/common'
import { Subject, of, throwError } from 'rxjs'
import { PlayerLiveService } from '../../api/player-live.service'
import {
  LIVE_UNWATCHED_LABEL,
  LIVE_WATCHED_LABEL,
  PlayerLiveIndicatorComponent,
} from './player-live-indicator.component'

describe('PlayerLiveIndicatorComponent', () => {
  let fixture: ComponentFixture<PlayerLiveIndicatorComponent>
  let watched: Subject<boolean>
  let live: { watched: jest.Mock; sendSnapshot: jest.Mock }
  let announcer: { announce: jest.Mock }
  let snapshot: LiveSnapshot

  const indicator = () => fixture.nativeElement.querySelector('.live-indicator') as HTMLElement | null

  beforeEach(() => {
    watched = new Subject<boolean>()
    live = { watched: jest.fn(() => watched), sendSnapshot: jest.fn(() => of(undefined)) }
    announcer = { announce: jest.fn(() => Promise.resolve()) }
    snapshot = { exercises: [{ sessionId: 'exercise', revision: 'r1', answers: { c1: { value: 1 } } }] }

    TestBed.configureTestingModule({
      imports: [PlayerLiveIndicatorComponent],
      providers: [
        { provide: PlayerLiveService, useValue: live },
        { provide: LiveAnnouncer, useValue: announcer },
      ],
    })
    fixture = TestBed.createComponent(PlayerLiveIndicatorComponent)
    fixture.componentRef.setInput('activitySessionId', 'session')
    fixture.componentRef.setInput('snapshot', () => snapshot)
    fixture.detectChanges()
  })

  afterEach(() => fixture.destroy())

  it('shows nothing and sends nothing while nobody watches', fakeAsync(() => {
    watched.next(false)
    tick(10_000)
    fixture.detectChanges()

    expect(live.watched).toHaveBeenCalledWith('session')
    expect(indicator()).toBeNull()
    expect(announcer.announce).not.toHaveBeenCalled()
    expect(live.sendSnapshot).not.toHaveBeenCalled()
    fixture.destroy()
  }))

  it('opens the eyes, says so, and sends what the player shows', fakeAsync(() => {
    watched.next(true)
    tick(0)
    fixture.detectChanges()

    expect(indicator()?.getAttribute('aria-label')).toBe(LIVE_WATCHED_LABEL)
    expect(indicator()?.textContent?.trim()).toBe('Suivi en direct')
    expect(announcer.announce).toHaveBeenCalledWith(LIVE_WATCHED_LABEL)
    expect(live.sendSnapshot).toHaveBeenCalledWith('session', snapshot)
    fixture.destroy()
  }))

  it('sends only what changed, and again to each new watch', fakeAsync(() => {
    watched.next(true)
    tick(2_000)
    expect(live.sendSnapshot).toHaveBeenCalledTimes(1)

    snapshot = { exercises: [{ sessionId: 'exercise', revision: 'r1', answers: { c1: { value: 2 } } }] }
    document.dispatchEvent(new Event('input'))
    tick(300)
    expect(live.sendSnapshot).toHaveBeenCalledTimes(2)

    watched.next(true)
    tick(0)
    expect(live.sendSnapshot).toHaveBeenCalledTimes(3)
    fixture.destroy()
  }))

  it('sends one snapshot at a time, in the order they were taken', fakeAsync(() => {
    const first = new Subject<void>()
    live.sendSnapshot.mockReturnValueOnce(first)
    watched.next(true)
    tick(0)

    snapshot = { exercises: [{ sessionId: 'exercise', revision: 'r1', answers: { c1: { value: 2 } } }] }
    document.dispatchEvent(new Event('input'))
    tick(300)
    expect(live.sendSnapshot).toHaveBeenCalledTimes(1)

    first.complete()
    expect(live.sendSnapshot).toHaveBeenCalledTimes(2)
    expect(live.sendSnapshot).toHaveBeenLastCalledWith('session', snapshot)
    fixture.destroy()
  }))

  it('sends again what failed to be sent, though unchanged', fakeAsync(() => {
    live.sendSnapshot.mockReturnValueOnce(throwError(() => new Error('offline')))
    watched.next(true)
    tick(0)
    expect(live.sendSnapshot).toHaveBeenCalledTimes(1)

    tick(2_000)
    expect(live.sendSnapshot).toHaveBeenCalledTimes(2)
    expect(live.sendSnapshot).toHaveBeenLastCalledWith('session', snapshot)
    fixture.destroy()
  }))

  it('closes the eyes once nobody watches for a few seconds, and stops sending', fakeAsync(() => {
    watched.next(true)
    tick(0)
    watched.next(false)
    tick(1_000)
    fixture.detectChanges()
    expect(indicator()).not.toBeNull()

    tick(2_000)
    fixture.detectChanges()
    expect(indicator()).toBeNull()
    expect(announcer.announce).toHaveBeenLastCalledWith(LIVE_UNWATCHED_LABEL)

    live.sendSnapshot.mockClear()
    snapshot = { exercises: [] }
    tick(10_000)
    expect(live.sendSnapshot).not.toHaveBeenCalled()
    fixture.destroy()
  }))
})
