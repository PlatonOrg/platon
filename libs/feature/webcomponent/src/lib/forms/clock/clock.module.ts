import { NgModule, Type } from '@angular/core'
import { IDynamicModule } from '@cisstech/nge/services'

import { ClockComponent } from './clock.component'

@NgModule({
  declarations: [],
  imports: [ClockComponent],
  exports: [ClockComponent],
})
export class ClockModule implements IDynamicModule {
  component: Type<unknown> = ClockComponent
}
