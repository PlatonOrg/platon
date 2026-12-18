import { DatePipe } from '@angular/common'
import { HttpErrorResponse } from '@angular/common/http'
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject, signal } from '@angular/core'
import { takeUntilDestroyed } from '@angular/core/rxjs-interop'
import { ActivatedRoute, RouterModule } from '@angular/router'
import { UserAvatarComponent } from '@platon/core/browser'
import { StreamMessage } from '@platon/core/browser/shared'
import { PlayerLiveExerciseComponent, PlayerLiveService } from '@platon/feature/player/browser'
import { ExercisePlayer, LiveSessionInfo, LiveSnapshot, LiveWatchEvent } from '@platon/feature/player/common'
import { NzButtonModule } from 'ng-zorro-antd/button'
import { NzIconModule } from 'ng-zorro-antd/icon'
import { EMPTY, Observable, catchError, filter, forkJoin, map, of, share, switchMap, tap, timer } from 'rxjs'

/** How long to wait for the student's player before saying that it is not open. */
const WAIT_FOR_PLAYER = 5_000

/**
 * How long a player that left may take to come back before the view says so: its stream reconnects
 * when its token is refreshed, and another tab of the student may still show the activity.
 */
const LEFT_DELAY = 5_000

export type LiveStatus = 'loading' | 'connecting' | 'waiting' | 'live' | 'left' | 'error'

/**
 * The live view of a student's activity session, opened from the monitor of the activity: the
 * exercises on the student's screen, with the answers as they are typed. Read only.
 */
@Component({
  selector: 'app-activity-live',
  templateUrl: './live.page.html',
  styleUrls: ['./live.page.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, RouterModule, NzButtonModule, NzIconModule, UserAvatarComponent, PlayerLiveExerciseComponent],
})
export class ActivityLivePage implements OnInit {
  private readonly live = inject(PlayerLiveService)
  private readonly route = inject(ActivatedRoute)
  private readonly destroyRef = inject(DestroyRef)

  protected readonly info = signal<LiveSessionInfo | undefined>(undefined)
  protected readonly status = signal<LiveStatus>('loading')
  protected readonly error = signal<string | undefined>(undefined)
  /** The exercises on the student's screen, in the order of the screen. */
  protected readonly exercises = signal<ExercisePlayer[]>([])
  /** The answers being typed, by exercise session then by component. */
  protected readonly answers = signal<Record<string, Record<string, unknown>>>({})
  protected readonly updatedAt = signal<Date | undefined>(undefined)

  /** Each exercise loaded, with the revision of the form it was loaded for. */
  private readonly loaded = new Map<string, { revision: string; player: ExercisePlayer }>()

  ngOnInit(): void {
    const params = this.route.snapshot.paramMap
    const activitySessionId = params.get('activitySessionId') as string

    const events = this.live.info(activitySessionId).pipe(
      tap((info) => {
        this.info.set(info)
        this.status.set('connecting')
      }),
      switchMap(() => this.live.watch(activitySessionId)),
      share()
    )

    events
      .pipe(
        filter((event) => event.kind === 'opened'),
        switchMap(() => timer(WAIT_FOR_PLAYER)),
        // The other subscription reports a failure.
        catchError(() => EMPTY),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe(() => {
        if (this.status() === 'connecting') this.status.set('waiting')
      })

    events
      .pipe(
        filter((event): event is StreamMessage<LiveWatchEvent> => event.kind === 'message'),
        map((event) => event.data),
        // The latest event wins: a departure counts once no snapshot followed it for a while.
        switchMap((event) =>
          event.kind === 'left'
            ? timer(LEFT_DELAY).pipe(map(() => ({ event, players: undefined })))
            : this.playersOf(activitySessionId, event.snapshot).pipe(map((players) => ({ event, players })))
        ),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe({
        next: ({ event, players }) => {
          if (event.kind === 'left') {
            this.status.set('left')
            return
          }
          this.exercises.set(players ?? [])
          this.answers.set(
            Object.fromEntries(event.snapshot.exercises.map((exercise) => [exercise.sessionId, exercise.answers]))
          )
          this.updatedAt.set(event.at)
          this.status.set('live')
        },
        error: (error: unknown) => {
          this.error.set(messageOf(error))
          this.status.set('error')
        },
      })
  }

  /** The exercises of a snapshot, each loaded again only when its form changed. */
  private playersOf(activitySessionId: string, snapshot: LiveSnapshot): Observable<ExercisePlayer[]> {
    if (!snapshot.exercises.length) return of([])
    return forkJoin(
      snapshot.exercises.map(({ sessionId, revision }) => {
        const known = this.loaded.get(sessionId)
        if (known?.revision === revision) return of(known.player)
        return this.live.exercise(activitySessionId, sessionId).pipe(
          tap((player) => this.loaded.set(sessionId, { revision, player })),
          catchError(() => of(known?.player))
        )
      })
    ).pipe(map((players) => players.filter((player): player is ExercisePlayer => !!player)))
  }
}

const messageOf = (error: unknown): string => {
  if (error instanceof HttpErrorResponse) {
    if (error.status === 403) return "Vous n'avez pas le droit de suivre cette activité."
    if (error.status === 404) return "Cette participation à l'activité n'existe pas."
  }
  return 'Le suivi en direct est indisponible pour le moment.'
}
