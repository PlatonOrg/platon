import { ListResponse } from '@platon/core/common'
import { Activity, ActivityMember, ActivityMemberView, CreateActivityMember } from '@platon/feature/course/common'
import { Observable } from 'rxjs'

export abstract class ActivityMemberProvider {
  abstract search(activity: Activity): Observable<ListResponse<ActivityMemberView>>
}
