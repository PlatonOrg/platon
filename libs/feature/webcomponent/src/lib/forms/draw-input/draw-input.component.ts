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
import { DrawInputComponentDefinition, type DrawInputState } from './draw-input'
import { DrawInputChange, DrawInputView } from './draw-input-view'

@Component({
  selector: 'wc-draw-input',
  templateUrl: 'draw-input.component.html',
  styleUrls: ['draw-input.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  // le SVG et la barre d'outils sont créés par DrawInputView : styles non encapsulés
  encapsulation: ViewEncapsulation.None,
  imports: [BaseModule],
})
@WebComponent(DrawInputComponentDefinition)
export class DrawInputComponent implements OnInit, OnDestroy, WebComponentHooks<DrawInputState> {
  readonly injector = inject(Injector)
  readonly changeDetector = inject(WebComponentChangeDetectorService)

  @Input() state!: DrawInputState
  @Output() stateChange = new EventEmitter<DrawInputState>()

  @ViewChild('host', { static: true }) host!: ElementRef<HTMLElement>

  private view?: DrawInputView

  ngOnInit(): void {
    this.view = new DrawInputView(this.host.nativeElement, (change) => this.onUserChange(change))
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
      xmin: s.xmin,
      xmax: s.xmax,
      ymin: s.ymin,
      ymax: s.ymax,
      width: s.width,
      height: s.height,
      grid: s.grid,
      snap: s.snap,
      axes: s.axes !== false,
      background: s.background || '',
      tools: s.tools || [],
      tool: s.tool || '',
      objects: s.objects || [],
      fixedObjects: s.fixedObjects || [],
      maxObjects: s.maxObjects,
      disabled: !!s.disabled,
    })
  }

  private onUserChange(change: DrawInputChange): void {
    this.changeDetector.ignore(this, () => {
      if (change.tool !== undefined) {
        this.state.tool = change.tool
      }
      if (change.objects !== undefined) {
        this.state.objects = change.objects
        this.state.isFilled = change.objects.length > 0
      }
    })
  }
}
