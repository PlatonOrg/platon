import { NgModule, Type } from '@angular/core'
import { IDynamicModule } from '@cisstech/nge/services'

import { chemistryInputComponent } from './chemistry-input.component'

@NgModule({
  imports: [chemistryInputComponent],
  exports: [chemistryInputComponent],
})
export class chemistryInputModule implements IDynamicModule {
  component: Type<unknown> = chemistryInputComponent
}
