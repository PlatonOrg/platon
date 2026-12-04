import { NgModule, Type } from '@angular/core'
import { IDynamicModule } from '@cisstech/nge/services'

import { TileGridComponent } from './tile-grid.component'

@NgModule({
  declarations: [],
  imports: [TileGridComponent],
  exports: [TileGridComponent],
})
export class TileGridModule implements IDynamicModule {
  component: Type<unknown> = TileGridComponent
}
