import { LiveAnnouncer } from '@angular/cdk/a11y'
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject, input, signal } from '@angular/core'
import { takeUntilDestroyed } from '@angular/core/rxjs-interop'
import { MatTooltipModule } from '@angular/material/tooltip'
import { LiveSnapshot } from '@platon/feature/player/common'
import {
  EMPTY,
  catchError,
  concatMap,
  debounce,
  debounceTime,
  distinctUntilChanged,
  filter,
  fromEvent,
  interval,
  map,
  merge,
  share,
  skipWhile,
  switchMap,
  tap,
  timer,
} from 'rxjs'
import { PlayerLiveService } from '../../api/player-live.service'

/** An end of watch shorter than this is a reconnection: the eyes stay open. */
const CLOSE_DELAY = 3_000

/** The wait after the last keystroke or click before sending what the player shows. */
const TYPING_PAUSE = 300

/** Some components change their state without an event of the page: a slower check catches them. */
const CHECK_INTERVAL = 2_000

/** The events of the page after which an answer may have changed. */
const CHANGE_EVENTS = ['input', 'change', 'keyup', 'pointerup', 'drop']

export const LIVE_WATCHED_LABEL = "Un membre de l'équipe enseignante regarde votre exercice en direct."
export const LIVE_UNWATCHED_LABEL = 'Plus personne ne regarde votre exercice.'

/**
 * For the student's player of an activity: tells whether someone of the teaching staff watches, with
 * eyes that open at the top right of the screen, and while someone watches, sends them what the
 * player shows each time it changes. Nothing is sent while nobody watches.
 */
@Component({
  selector: 'player-live-indicator',
  templateUrl: './player-live-indicator.component.html',
  styleUrls: ['./player-live-indicator.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatTooltipModule],
})
export class PlayerLiveIndicatorComponent implements OnInit {
  private readonly live = inject(PlayerLiveService)
  private readonly announcer = inject(LiveAnnouncer)
  private readonly destroyRef = inject(DestroyRef)

  readonly activitySessionId = input.required<string>()
  /** What the player shows now. */
  readonly snapshot = input.required<() => LiveSnapshot>()

  protected readonly watched = signal(false)
  protected readonly label = LIVE_WATCHED_LABEL
  /** What was last sent, or is being sent, to the current watches. */
  private sent?: string

  ngOnInit(): void {
    const activitySessionId = this.activitySessionId()
    // Each `true` is a watch that opens: the player sends it what it shows, even unchanged.
    const watches = this.live.watched(activitySessionId).pipe(
      debounce((watched) => (watched ? timer(0) : timer(CLOSE_DELAY))),
      share()
    )

    // Nobody watched before: the first `false` is not news.
    watches
      .pipe(
        skipWhile((watched) => !watched),
        distinctUntilChanged(),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe((watched) => {
        this.watched.set(watched)
        this.announcer.announce(watched ? LIVE_WATCHED_LABEL : LIVE_UNWATCHED_LABEL).catch(console.error)
      })

    watches
      .pipe(
        switchMap((watched) => (watched ? this.snapshots() : EMPTY)),
        // One send at a time, so that the watchers receive them in order.
        concatMap(({ snapshot, json }) =>
          this.live.sendSnapshot(activitySessionId, snapshot).pipe(
            catchError(() => {
              // Sent again at the next check, though unchanged.
              if (this.sent === json) this.sent = undefined
              return EMPTY
            })
          )
        ),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe()
  }

  /** What the player shows, at once for a new watch, then each time it differs from the last one sent. */
  private snapshots() {
    this.sent = undefined
    const changes = merge(...CHANGE_EVENTS.map((name) => fromEvent(document, name, { capture: true }))).pipe(
      debounceTime(TYPING_PAUSE)
    )
    return merge(timer(0), interval(CHECK_INTERVAL), changes).pipe(
      map(() => {
        const snapshot = this.snapshot()()
        return { snapshot, json: JSON.stringify(snapshot) }
      }),
      filter(({ json }) => json !== this.sent),
      tap(({ json }) => (this.sent = json))
    )
  }
}
