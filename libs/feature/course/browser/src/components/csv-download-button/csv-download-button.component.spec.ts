import { TestBed } from '@angular/core/testing'
import { ListResponse } from '@platon/core/common'
import { ResultService } from '@platon/feature/result/browser'
import { Activity, ActivityGroup, CourseGroup } from '@platon/feature/course/common'
import { of } from 'rxjs'
import { CourseService } from '../../api/course.service'
import { CsvDownloadButtonComponent } from './csv-download-button.component'

const list = <T>(resources: T[]): ListResponse<T> => new ListResponse({ total: resources.length, resources })

const courseGroup = (id: string, name: string): CourseGroup =>
  ({ id, name, groupId: `user-group-${id}`, courseId: 'course-1' } as CourseGroup)

const activity = (id: string): Activity => ({ id, courseId: 'course-1' } as Activity)

describe('CsvDownloadButtonComponent', () => {
  let courseService: {
    listGroups: jest.Mock
    searchActivityGroups: jest.Mock
  }

  const groupNamesFor = async (activities: Activity[]): Promise<string[]> => {
    const fixture = TestBed.createComponent(CsvDownloadButtonComponent)
    const component = fixture.componentInstance
    component.courseId = 'course-1'
    component.activities = activities
    component.type = 'activity'
    component.name = 'AP1'
    await component.ngOnInit()
    return component.groups.map((group) => group.name)
  }

  beforeEach(async () => {
    courseService = {
      listGroups: jest.fn(() => of(list([courseGroup('a', 'TD A'), courseGroup('b', 'TD B')]))),
      searchActivityGroups: jest.fn(() => of(list<ActivityGroup>([]))),
    }

    await TestBed.configureTestingModule({
      imports: [CsvDownloadButtonComponent],
      providers: [
        { provide: CourseService, useValue: courseService },
        { provide: ResultService, useValue: {} },
      ],
    }).compileComponents()
  })

  it('offers every course group and the other students for an activity open to the whole course', async () => {
    await expect(groupNamesFor([activity('activity-1')])).resolves.toEqual(['TD A', 'TD B', 'Autres étudiants'])
  })

  it('offers only the groups of an activity that has some', async () => {
    courseService.searchActivityGroups.mockReturnValue(
      of(list([{ id: 'ag-1', activityId: 'activity-1', groupId: 'a' } as unknown as ActivityGroup]))
    )

    await expect(groupNamesFor([activity('activity-1')])).resolves.toEqual(['TD A'])
  })

  it('leaves out the other students when the groups of an activity are all the course groups', async () => {
    courseService.searchActivityGroups.mockReturnValue(
      of(
        list([
          { id: 'ag-1', activityId: 'activity-1', groupId: 'a' } as unknown as ActivityGroup,
          { id: 'ag-2', activityId: 'activity-1', groupId: 'b' } as unknown as ActivityGroup,
        ])
      )
    )

    await expect(groupNamesFor([activity('activity-1')])).resolves.toEqual(['TD A', 'TD B'])
  })

  it('offers every course group and the other students for several activities', async () => {
    await expect(groupNamesFor([activity('activity-1'), activity('activity-2')])).resolves.toEqual([
      'TD A',
      'TD B',
      'Autres étudiants',
    ])
  })
})
