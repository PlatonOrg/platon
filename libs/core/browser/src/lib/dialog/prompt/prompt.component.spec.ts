import { ComponentFixture, TestBed } from '@angular/core/testing'
import { PromptDialogComponent } from './prompt.component'

describe('PromptDialogComponent', () => {
  let fixture: ComponentFixture<PromptDialogComponent>

  const buttons = () => Array.from<HTMLButtonElement>(fixture.nativeElement.querySelectorAll('button'))

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [PromptDialogComponent] }).compileComponents()
    fixture = TestBed.createComponent(PromptDialogComponent)
    fixture.detectChanges()
  })

  it('styles its two buttons with ng-zorro', () => {
    expect(buttons()).toHaveLength(2)
    buttons().forEach((button) => expect(button.classList).toContain('ant-btn'))
  })

  it('gives the confirm button the primary style', () => {
    expect(buttons()[0].classList).toContain('ant-btn-primary')
  })

  it('confirms the typed value', () => {
    const confirmed = jest.fn()
    fixture.componentInstance.confirmEvent.subscribe(confirmed)
    fixture.componentInstance.value = 'new name'
    fixture.detectChanges()

    buttons()[0].click()

    expect(confirmed).toHaveBeenCalledWith('new name')
  })

  it('cancels without a value', () => {
    const confirmed = jest.fn()
    fixture.componentInstance.confirmEvent.subscribe(confirmed)

    buttons()[1].click()

    expect(confirmed).toHaveBeenCalledWith(undefined)
  })
})
