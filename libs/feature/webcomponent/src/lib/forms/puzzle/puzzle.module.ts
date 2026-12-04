import { NgModule, Type } from '@angular/core'
import { IDynamicModule } from '@cisstech/nge/services'

import { PuzzleComponent } from './puzzle.component'

@NgModule({
  declarations: [],
  imports: [PuzzleComponent],
  exports: [PuzzleComponent],
})
export class PuzzleModule implements IDynamicModule {
  component: Type<unknown> = PuzzleComponent
}
