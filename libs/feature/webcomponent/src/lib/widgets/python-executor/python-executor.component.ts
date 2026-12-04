import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  ElementRef,
  Injector,
  Input,
  OnDestroy,
  inject,
} from '@angular/core'
import { FormsModule } from '@angular/forms'
import { MatButtonModule } from '@angular/material/button'
import { MatIconModule } from '@angular/material/icon'
import { BaseModule } from '../../shared/components/base/base.module'
import { WebComponent, WebComponentHooks } from '../../web-component'
import { PythonExecutorComponentDefinition, PythonExecutorState } from './python-executor'
import { PythonWorkerMessage, cleanTraceback, createPythonWorker } from './python-executor-worker'

const PYODIDE_URL = new URL('assets/vendors/pyodide/', document.baseURI).href

type Status = 'idle' | 'loading' | 'running'

@Component({
  selector: 'wc-python-executor',
  templateUrl: 'python-executor.component.html',
  styleUrls: ['python-executor.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, MatButtonModule, MatIconModule, BaseModule],
})
@WebComponent(PythonExecutorComponentDefinition)
export class PythonExecutorComponent implements WebComponentHooks<PythonExecutorState>, OnDestroy {
  readonly injector = inject(Injector)
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef)
  private readonly cdr = inject(ChangeDetectorRef)

  private worker?: Worker
  private timer?: ReturnType<typeof setTimeout>

  @Input() state!: PythonExecutorState

  protected status: Status = 'idle'
  protected output = ''
  protected error = ''
  protected truncated = false
  protected hasRun = false

  ngOnDestroy(): void {
    this.stopWorker()
  }

  protected run(): void {
    if (this.status !== 'idle' || this.state.disabled) return

    this.output = ''
    this.error = ''
    this.truncated = false
    this.hasRun = true

    const code = this.findCode()
    if (!code.trim()) {
      this.error = "Il n'y a aucun code à exécuter."
      return
    }

    if (!this.worker) {
      this.status = 'loading'
      this.worker = createPythonWorker(PYODIDE_URL)
      this.worker.onerror = () => {
        this.stopWorker()
        this.finish('Impossible de démarrer Python dans ce navigateur.')
      }
    }
    const worker = this.worker

    worker.onmessage = ({ data }: MessageEvent<PythonWorkerMessage>) => {
      if (data.type === 'ready') {
        this.status = 'running'
        this.startTimer()
      } else if (data.type === 'output') {
        this.output += data.text
      } else if (data.type === 'truncated') {
        this.truncated = true
      } else if (this.status === 'loading') {
        this.stopWorker()
        this.finish('Impossible de charger Python : vérifiez votre connexion puis réessayez.')
      } else {
        this.finish(data.error && cleanTraceback(data.error))
      }
      this.cdr.markForCheck()
    }

    if (this.status === 'idle') {
      this.status = 'running'
      this.startTimer()
    }
    worker.postMessage({ code, stdin: this.state.stdin })
  }

  protected stop(): void {
    this.stopWorker()
    this.finish('Exécution arrêtée.')
  }

  private startTimer(): void {
    clearTimeout(this.timer)
    this.timer = setTimeout(() => {
      this.stopWorker()
      this.finish(`Exécution interrompue : durée maximale de ${this.state.timeout / 1000} s dépassée.`)
      this.cdr.markForCheck()
    }, this.state.timeout)
  }

  private finish(error?: string): void {
    clearTimeout(this.timer)
    this.status = 'idle'
    this.error = error || ''
    this.cdr.markForCheck()
  }

  private stopWorker(): void {
    clearTimeout(this.timer)
    this.worker?.terminate()
    this.worker = undefined
  }

  private findCode(): string {
    const root = this.host.nativeElement.closest('#form') ?? document
    const { editorCid } = this.state
    const selector = editorCid ? `wc-code-editor[cid="${CSS.escape(editorCid)}"]` : 'wc-code-editor'
    const editor = root.querySelector<HTMLElement & { state?: { code?: string } }>(selector)
    return editor?.state?.code ?? this.state.code ?? ''
  }
}
