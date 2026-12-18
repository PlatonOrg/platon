import { HttpClient } from '@angular/common/http'
import { Injectable, inject } from '@angular/core'
import { EventStreamClient, StreamEvent, StreamMessage } from '@platon/core/browser/shared'
import { ItemResponse } from '@platon/core/common'
import {
  ExercisePlayer,
  LiveSessionInfo,
  LiveSnapshot,
  LiveStudentEvent,
  LiveWatchEvent,
} from '@platon/feature/player/common'
import { Observable, filter, map } from 'rxjs'

const API = '/api/v1/player/live'

const isMessage = <T>(event: StreamEvent<T>): event is StreamMessage<T> =>
  event.kind === 'message' && event.type === 'message'

/** The live view of an activity session: the student's side and the watcher's side. */
@Injectable({ providedIn: 'root' })
export class PlayerLiveService {
  private readonly http = inject(HttpClient)
  private readonly events = inject(EventStreamClient)

  /** For the student's player: whether someone watches, at once then at each change. */
  watched(activitySessionId: string): Observable<boolean> {
    return this.events.open<LiveStudentEvent>(`${API}/${activitySessionId}/student/stream`).pipe(
      filter(isMessage),
      map((event) => event.data.watched)
    )
  }

  /** From the student's player, while someone watches: what it shows. */
  sendSnapshot(activitySessionId: string, snapshot: LiveSnapshot): Observable<void> {
    return this.http.post<void>(`${API}/${activitySessionId}/snapshot`, snapshot)
  }

  info(activitySessionId: string): Observable<LiveSessionInfo> {
    return this.http
      .get<ItemResponse<LiveSessionInfo>>(`${API}/${activitySessionId}`)
      .pipe(map((response) => response.resource))
  }

  exercise(activitySessionId: string, exerciseSessionId: string): Observable<ExercisePlayer> {
    return this.http
      .get<ItemResponse<ExercisePlayer>>(`${API}/${activitySessionId}/exercises/${exerciseSessionId}`)
      .pipe(map((response) => response.resource))
  }

  /**
   * For a watcher: each opening of the stream, then what the student's player shows and when it leaves.
   * The answers keep their strings as typed: only the time of the snapshot becomes a date.
   */
  watch(activitySessionId: string): Observable<StreamEvent<LiveWatchEvent>> {
    return this.events
      .open<LiveWatchEvent>(`${API}/${activitySessionId}/watch/stream`, { dates: false })
      .pipe(
        map((event) =>
          event.kind === 'message' && event.data.kind === 'snapshot'
            ? { ...event, data: { ...event.data, at: new Date(event.data.at) } }
            : event
        )
      )
  }
}
