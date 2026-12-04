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
import { ClockComponentDefinition, type ClockState } from './clock'
import { ClockView } from './clock-view'
import { ClockTime } from './clock.utils'

@Component({
  selector: 'wc-clock',
  templateUrl: 'clock.component.html',
  styleUrls: ['clock.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  // le SVG est créé par ClockView : ses styles ne doivent pas être encapsulés
  encapsulation: ViewEncapsulation.None,
  imports: [BaseModule],
})
@WebComponent(ClockComponentDefinition)
export class ClockComponent implements OnInit, OnDestroy, WebComponentHooks<ClockState> {
  readonly injector = inject(Injector)
  readonly changeDetector = inject(WebComponentChangeDetectorService)

  @Input() state!: ClockState
  @Output() stateChange = new EventEmitter<ClockState>()

  @ViewChild('host', { static: true }) host!: ElementRef<HTMLElement>

  private view?: ClockView

  ngOnInit(): void {
    this.view = new ClockView(this.host.nativeElement, (time) => this.onUserChange(time))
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
      hours: s.hours,
      minutes: s.minutes,
      mode: s.mode === 'read' ? 'read' : 'set',
      step: s.step,
      linked: s.linked !== false,
      showNumbers: s.showNumbers !== false,
      size: s.size,
      disabled: !!s.disabled,
    })
  }

  private onUserChange(time: ClockTime): void {
    this.changeDetector.ignore(this, () => {
      this.state.hours = time.hours
      this.state.minutes = time.minutes
      this.state.isFilled = true
    })
  }
}
