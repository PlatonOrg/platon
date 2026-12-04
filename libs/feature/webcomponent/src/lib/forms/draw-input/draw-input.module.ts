import { NgModule, Type } from '@angular/core'
import { IDynamicModule } from '@cisstech/nge/services'

import { DrawInputComponent } from './draw-input.component'

@NgModule({
  declarations: [],
  imports: [DrawInputComponent],
  exports: [DrawInputComponent],
})
export class DrawInputModule implements IDynamicModule {
  component: Type<unknown> = DrawInputComponent
}
