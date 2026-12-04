import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  EventEmitter,
  Injector,
  Input,
  OnDestroy,
  OnInit,
  Output,
  ViewChild,
  ViewEncapsulation,
  inject,
} from '@angular/core'
import { WebComponent, WebComponentHooks } from '../../web-component'
import { WebComponentChangeDetectorService } from '../../web-component-change-detector.service'
import { BaseModule } from '../../shared/components/base/base.module'
import { PuzzleComponentDefinition, type PuzzleState } from './puzzle'
import { PuzzleView, PuzzleViewPatch } from './puzzle-view'

@Component({
  selector: 'wc-puzzle',
  templateUrl: 'puzzle.component.html',
  styleUrls: ['puzzle.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  // les cases sont créées par PuzzleView : leurs styles ne doivent pas être encapsulés
  encapsulation: ViewEncapsulation.None,
  imports: [BaseModule],
})
@WebComponent(PuzzleComponentDefinition)
export class PuzzleComponent implements OnInit, OnDestroy, WebComponentHooks<PuzzleState> {
  readonly injector = inject(Injector)
  readonly changeDetector = inject(WebComponentChangeDetectorService)

  @Input() state!: PuzzleState
  @Output() stateChange = new EventEmitter<PuzzleState>()

  @ViewChild('host', { static: true }) host!: ElementRef<HTMLElement>

  private view?: PuzzleView

  ngOnInit(): void {
    this.view = new PuzzleView(this.host.nativeElement, (patch) => this.onUserChange(patch))
    this.render()
  }

  ngOnDestroy(): void {
    this.view?.destroy()
  }

  onChangeState(): void {
    this.render()
  }

  private render(): void {
    const s = this.state
    this.view?.render({
      rows: s.rows,
      cols: s.cols,
      imageUrl: typeof s.imageUrl === 'string' ? s.imageUrl : '',
      pieces: Array.isArray(s.pieces) ? s.pieces.map((p) => (p == null ? '' : String(p))) : [],
      order: Array.isArray(s.order) ? [...s.order] : [],
      showNumbers: !!s.showNumbers,
      width: s.width,
      height: s.height,
      disabled: !!s.disabled,
    })
  }

  private onUserChange(patch: PuzzleViewPatch): void {
    this.changeDetector.ignore(this, () => {
      const order = [...patch.order]
      this.state.order = order
      this.state.isFilled = true
    })
  }
}
