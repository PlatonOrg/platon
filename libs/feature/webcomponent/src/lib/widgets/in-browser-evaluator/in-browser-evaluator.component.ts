import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  ElementRef,
  Injector,
  Input,
  inject,
} from '@angular/core'
import { MatButtonModule } from '@angular/material/button'
import { MatIconModule } from '@angular/material/icon'
import { NgeMarkdownModule } from '@cisstech/nge/markdown'
import { NzAlertModule } from 'ng-zorro-antd/alert'
import { BaseModule } from '../../shared/components/base/base.module'
import { WebComponent, WebComponentHooks } from '../../web-component'
import { InBrowserEvaluatorComponentDefinition, InBrowserEvaluatorState } from './in-browser-evaluator'
import { EvaluationFeedback, evaluateInWorker } from './in-browser-evaluator-worker'

/** Components of a form that do not hold an answer of the student. */
const NOT_ANSWERS = ['WC-IN-BROWSER-EVALUATOR', 'WC-PYTHON-EXECUTOR']

@Component({
  selector: 'wc-in-browser-evaluator',
  templateUrl: 'in-browser-evaluator.component.html',
  styleUrls: ['in-browser-evaluator.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, MatIconModule, NgeMarkdownModule, NzAlertModule, BaseModule],
})
@WebComponent(InBrowserEvaluatorComponentDefinition)
export class InBrowserEvaluatorComponent implements WebComponentHooks<InBrowserEvaluatorState> {
  readonly injector = inject(Injector)
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef)
  private readonly cdr = inject(ChangeDetectorRef)

  @Input() state!: InBrowserEvaluatorState

  protected running = false
  protected feedbacks: EvaluationFeedback[] = []

  protected async evaluate(): Promise<void> {
    if (this.running || this.state.disabled) return

    this.running = true
    this.feedbacks = []
    try {
      const { grade, feedbacks } = await evaluateInWorker(
        { grader: this.state.grader, answers: this.findAnswers(), data: this.state.data },
        this.state.timeout
      )
      this.feedbacks = feedbacks.length ? feedbacks : [this.defaultFeedback(grade)]
    } catch (error) {
      console.error(error)
      this.feedbacks = [
        { type: 'warning', content: "La vérification n'a pas pu aboutir. Vous pouvez valider votre réponse." },
      ]
    } finally {
      this.running = false
      this.cdr.markForCheck()
    }
  }

  private defaultFeedback(grade: number): EvaluationFeedback {
    return grade >= 100
      ? { type: 'success', content: 'Bonne réponse.' }
      : { type: 'error', content: `Réponse incorrecte ou incomplète (${Math.max(grade, 0)} %).` }
  }

  private findAnswers(): unknown[] {
    const root = this.host.nativeElement.closest('#form') ?? document
    return Array.from(root.querySelectorAll<HTMLElement & { state?: unknown }>('[cid]'))
      .filter((node) => !NOT_ANSWERS.includes(node.tagName))
      .map((node) => JSON.parse(JSON.stringify(node.state ?? null)))
  }
}
