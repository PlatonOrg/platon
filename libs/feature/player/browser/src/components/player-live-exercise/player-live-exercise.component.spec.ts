import { CUSTOM_ELEMENTS_SCHEMA } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { MatCardModule } from '@angular/material/card'
import { MatDividerModule } from '@angular/material/divider'
import { ExercisePlayer } from '@platon/feature/player/common'
import { WebComponentService } from '@platon/feature/webcomponent'
import { PlayerLiveExerciseComponent } from './player-live-exercise.component'

const exerciseOf = (form: string, feedback = ''): ExercisePlayer =>
  ({
    type: 'exercise',
    sessionId: 'exercise',
    title: 'Boucles',
    statement: '',
    form,
    feedbacks: feedback ? [{ type: 'info', content: feedback }] : [],
  } as ExercisePlayer)

describe('PlayerLiveExerciseComponent', () => {
  let fixture: ComponentFixture<PlayerLiveExerciseComponent>
  let component: HTMLElement & { state?: unknown }

  /** What `nge-markdown` does with the form: puts its components on the page, then says so. */
  const render = () => {
    const form = fixture.nativeElement.querySelector('.form') as HTMLElement
    form.querySelector('[cid]')?.remove()
    component = document.createElement('wc-input-box')
    component.setAttribute('cid', 'c1')
    form.appendChild(component)
    ;(fixture.componentInstance as unknown as { onRender(): void }).onRender()
  }

  const setInputs = (exercise: ExercisePlayer, answers: Record<string, unknown>) => {
    fixture.componentRef.setInput('exercise', exercise)
    fixture.componentRef.setInput('answers', answers)
    fixture.detectChanges()
  }

  beforeEach(() => {
    TestBed.overrideComponent(PlayerLiveExerciseComponent, {
      set: { imports: [MatCardModule, MatDividerModule], schemas: [CUSTOM_ELEMENTS_SCHEMA] },
    })
    TestBed.configureTestingModule({
      imports: [PlayerLiveExerciseComponent],
      providers: [{ provide: WebComponentService, useValue: { setContext: jest.fn() } }],
    })
    fixture = TestBed.createComponent(PlayerLiveExerciseComponent)
    setInputs(exerciseOf('form'), {})
  })

  it('gives the components the session of the exercise before its form is rendered', () => {
    expect(TestBed.inject(WebComponentService).setContext).toHaveBeenCalledWith({ sessionId: 'exercise' })
  })

  it('cannot be used: the form only follows the student', () => {
    expect(fixture.nativeElement.querySelector('.form').hasAttribute('inert')).toBe(true)
  })

  it('gives each component the state the student typed once the form is rendered', () => {
    setInputs(exerciseOf('form'), { c1: { value: 'tapé' } })
    expect(fixture.nativeElement.querySelector('[cid]')).toBeNull()

    render()
    expect(component.state).toEqual({ value: 'tapé' })

    setInputs(exerciseOf('form'), { c1: { value: 'tapé encore' } })
    expect(component.state).toEqual({ value: 'tapé encore' })
  })

  it('keeps following when the exercise changes but not its form', () => {
    render()
    setInputs(exerciseOf('form', 'Bravo'), { c1: { value: 'après la validation' } })

    expect(component.state).toEqual({ value: 'après la validation' })
  })

  it('waits for a new form to be rendered before giving it the answers', () => {
    render()
    setInputs(exerciseOf('new form'), { c1: { value: 'nouvel exercice' } })
    expect(component.state).toBeUndefined()

    render()
    expect(component.state).toEqual({ value: 'nouvel exercice' })
  })
})
