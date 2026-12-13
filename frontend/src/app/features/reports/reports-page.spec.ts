import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { ReportsPage } from './reports-page';

describe('ReportsPage', () => {
  function setup() {
    const api = {
      reportOverview: () => of({ income: 1000, expenses: 250, net: 750, savingsRate: 75 }),
      cashFlow: () => of([]),
      reportCategories: () => of([{ category: '<img src=x>', amount: 250 }]),
      budgetPerformance: () => of([]),
      reportSavings: () => of([]),
    };
    TestBed.configureTestingModule({ providers: [{ provide: ApiService, useValue: api }] });
    return TestBed.runInInjectionContext(() => new ReportsPage());
  }

  it('loads report data from the API', () => {
    const page = setup();
    expect(page.loading).toBe(false);
    expect(page.overview.net).toBe(750);
    expect(page.error).toBe('');
  });

  it('escapes HTML and neutralizes spreadsheet formulas', () => {
    const page = setup() as any;
    expect(page.htmlCell('<img src=x>')).toBe('&lt;img src=x&gt;');
    expect(page.csvCell('=HYPERLINK("bad")')).toBe('"\'=HYPERLINK(""bad"")"');
    expect(page.csvCell('Food, rent')).toBe('"Food, rent"');
  });
});
