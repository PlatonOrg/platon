import {
  CUSTOM_ELEMENTS_SCHEMA,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  effect,
  inject,
  input,
  untracked,
  viewChild,
} from '@angular/core'
import { MatCardModule } from '@angular/material/card'
import { MatDividerModule } from '@angular/material/divider'
import { NgeMarkdownModule } from '@cisstech/nge/markdown'
import { ExercisePlayer } from '@platon/feature/player/common'
import { WebComponentService } from '@platon/feature/webcomponent'

/** A web component of an exercise form, as the decorator `@WebComponent` defines it. */
interface FormComponent extends HTMLElement {
  state: unknown
}

/**
 * An exercise as a student's player shows it, with the answers the student is typing, for whoever
 * watches live. The form cannot be used: the view only follows the student.
 */
@Component({
  selector: 'player-live-exercise',
  templateUrl: './player-live-exercise.component.html',
  styleUrls: ['./player-live-exercise.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatCardModule, MatDividerModule, NgeMarkdownModule],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
})
export class PlayerLiveExerciseComponent {
  private readonly webComponentService = inject(WebComponentService)

  readonly exercise = input.required<ExercisePlayer>()
  /** The state of each component of the form, by its `cid`. */
  readonly answers = input<Record<string, unknown>>({})

  private readonly form = viewChild.required<ElementRef<HTMLElement>>('form')
  /** The form on the page, once rendered: a new exercise with the same form is not rendered again. */
  private renderedForm?: string
  /** The state last given to each component, so that an unchanged one is not set again. */
  private readonly applied = new Map<string, string>()

  constructor() {
    // The components read the context when they are created by the render of the form, so it comes first.
    effect(() => {
      const { sessionId } = this.exercise()
      untracked(() => {
        this.webComponentService.setContext({ sessionId })
        this.applied.clear()
      })
    })
    effect(() => {
      const answers = this.answers()
      untracked(() => this.apply(answers))
    })
  }

  protected onRender(): void {
    this.renderedForm = this.exercise().form
    this.applied.clear()
    this.apply(this.answers())
  }

  private apply(answers: Record<string, unknown>): void {
    // Until its new form is rendered, the components on the page belong to the previous exercise.
    if (this.renderedForm !== this.exercise().form) return
    this.form()
      .nativeElement.querySelectorAll<FormComponent>('[cid]')
      .forEach((component) => {
        const cid = component.getAttribute('cid')
        const state = cid ? answers[cid] : undefined
        if (!cid || !state || typeof state !== 'object') return
        const json = JSON.stringify(state)
        if (this.applied.get(cid) === json) return
        this.applied.set(cid, json)
        component.state = state
      })
  }
}
