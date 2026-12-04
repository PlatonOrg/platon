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
import { TileGridComponentDefinition, type TileGridState } from './tile-grid'
import { TileGridPatch, TileGridView } from './tile-grid-view'
import { countFilled } from './tile-grid.utils'

@Component({
  selector: 'wc-tile-grid',
  templateUrl: 'tile-grid.component.html',
  styleUrls: ['tile-grid.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  // les cases sont créées par TileGridView : leurs styles ne doivent pas être encapsulés
  encapsulation: ViewEncapsulation.None,
  imports: [BaseModule],
})
@WebComponent(TileGridComponentDefinition)
export class TileGridComponent implements OnInit, OnDestroy, WebComponentHooks<TileGridState> {
  readonly injector = inject(Injector)
  readonly changeDetector = inject(WebComponentChangeDetectorService)

  @Input() state!: TileGridState
  @Output() stateChange = new EventEmitter<TileGridState>()

  @ViewChild('host', { static: true }) host!: ElementRef<HTMLElement>

  private view?: TileGridView

  ngOnInit(): void {
    this.view = new TileGridView(this.host.nativeElement, (patch) => this.onUserChange(patch))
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
      values: s.values,
      colors: s.colors,
      labels: s.labels,
      fixed: s.fixed,
      maxSelected: s.maxSelected,
      cellSize: s.cellSize,
      disabled: !!s.disabled,
    })
  }

  private onUserChange(patch: TileGridPatch): void {
    // copie : on n'affecte jamais un tableau partagé avec la vue
    const values = patch.values.map((row) => [...row])
    this.changeDetector.ignore(this, () => {
      this.state.values = values
      this.state.isFilled = countFilled(values) > 0
    })
  }
}
