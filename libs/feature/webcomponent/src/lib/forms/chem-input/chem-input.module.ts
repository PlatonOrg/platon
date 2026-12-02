import { NgModule, Type } from '@angular/core'
import { IDynamicModule } from '@cisstech/nge/services'

import { ChemInputComponent } from './chem-input.component'

@NgModule({
  imports: [ChemInputComponent],
  exports: [ChemInputComponent],
})
export class ChemInputModule implements IDynamicModule {
  component: Type<unknown> = ChemInputComponent
}
