import { NgModule, Type } from '@angular/core'
import { IDynamicModule } from '@cisstech/nge/services'

import { MoleculeEditorComponent } from './molecule-editor.component'

@NgModule({
  imports: [MoleculeEditorComponent],
  exports: [MoleculeEditorComponent],
})
export class MoleculeEditorModule implements IDynamicModule {
  component: Type<unknown> = MoleculeEditorComponent
}
