import { ComponentFixture, TestBed } from '@angular/core/testing';

import { BayView } from './bay-view';

describe('BayView', () => {
  let component: BayView;
  let fixture: ComponentFixture<BayView>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [BayView]
    })
    .compileComponents();

    fixture = TestBed.createComponent(BayView);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
