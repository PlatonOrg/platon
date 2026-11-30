import { HttpClient } from '@angular/common/http'
import { Injectable, inject } from '@angular/core'
import { ItemResponse, ListResponse } from '@platon/core/common'
import { Activity, ActivityMember, ActivityMemberView, CreateActivityMember } from '@platon/feature/course/common'
import { Observable, map } from 'rxjs'
import { ActivityMemberProvider } from '../models/activity-member.provider'

@Injectable()
export class RemoteActivityMemberProvider extends ActivityMemberProvider {
  private readonly http = inject(HttpClient)

  search(activity: Activity): Observable<ListResponse<ActivityMemberView>> {
    return this.http.get<ListResponse<ActivityMemberView>>(`/api/v1/activities/${activity.id}/members`)
  }
}
