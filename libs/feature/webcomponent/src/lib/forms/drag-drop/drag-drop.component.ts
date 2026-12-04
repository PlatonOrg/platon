import {
  ChangeDetectionStrategy,
  Component,
  EventEmitter,
  Injector,
  Input,
  OnDestroy,
  OnInit,
  Output,
  ViewChild,
  inject,
} from '@angular/core'
import { WebComponent, WebComponentHooks } from '../../web-component'
import { DragDropComponentDefinition, type DragDropState } from './drag-drop'
import { DragDropDirective, DragDropEvent } from './drag-drop.directive'
import { DragDropService } from './drag-drop.service'
import { computeDrop, type DropSide } from './drag-drop.utils'
import { BaseModule } from '../../shared/components/base/base.module'
import { CssPipeModule } from '../../shared/pipes/css.pipe'
import { NgeMarkdownModule } from '@cisstech/nge/markdown'

@Component({
  selector: 'wc-drag-drop',
  templateUrl: 'drag-drop.component.html',
  styleUrls: ['drag-drop.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [BaseModule, CssPipeModule, NgeMarkdownModule, DragDropDirective],
})
@WebComponent(DragDropComponentDefinition)
export class DragDropComponent implements OnInit, OnDestroy, WebComponentHooks<DragDropState> {
  readonly injector = inject(Injector)
  readonly dragdrop = inject(DragDropService)

  @Input() state!: DragDropState
  @Output() stateChange = new EventEmitter<DragDropState>()

  @ViewChild(DragDropDirective, { static: true })
  directive!: DragDropDirective

  ngOnInit(): void {
    this.dragdrop.register(this.directive.id, this)
    this.state.isFilled = false
  }

  ngOnDestroy(): void {
    if (this.directive) {
      this.dragdrop.unregister(this.directive.id)
    }
  }

  dropped(event: DragDropEvent): void {
    const { source, destination, item } = event
    if (source === destination) return

    const src = this.dragdrop.get(source) as DragDropComponent | undefined
    const dst = this.dragdrop.get(destination) as DragDropComponent | undefined
    if (!src || !dst || src === dst) return
    if (src.state.disabled || dst.state.disabled) return

    const patch = computeDrop(src.side(), dst.side(), item)
    if (!patch) return
    if (patch.src) src.apply(patch.src)
    if (patch.dst) dst.apply(patch.dst)
  }

  /** Début du glisser d'un élément d'une zone multiple. */
  itemDragStart(event: DragEvent, item: string): void {
    event.stopPropagation()
    if (this.state.disabled || !event.dataTransfer) {
      event.preventDefault()
      return
    }
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('dnd-id', this.directive.id)
    event.dataTransfer.setData('dnd-item', item)
  }

  removeItem(index: number): void {
    if (this.state.disabled) return
    const items = (this.state.items || []).slice()
    items.splice(index, 1)
    this.apply({ items })
  }

  clear() {
    if (!this.state.draggable) {
      if (this.state.multiple) {
        this.apply({ items: [] })
      } else {
        this.apply({ content: '' })
      }
    }
  }

  /** Vue du composant pour la logique de dépôt. */
  side(): DropSide {
    return {
      group: this.state.group,
      content: this.state.content,
      draggable: this.state.draggable,
      multiple: !!this.state.multiple,
      items: (this.state.items || []).slice(),
      maxItems: this.state.maxItems || 0,
    }
  }

  /** Applique une modification venant d'un dépôt (une affectation par propriété). */
  apply(patch: Partial<Pick<DragDropState, 'content' | 'items'>>): void {
    if (patch.content !== undefined) {
      this.state.content = patch.content
    }
    if (patch.items !== undefined) {
      this.state.items = patch.items
    }
    this.state.isFilled =
      this.state.multiple && !this.state.draggable ? !!this.state.items?.length : !!this.state.content
  }
}
