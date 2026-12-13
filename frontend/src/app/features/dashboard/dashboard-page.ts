import { Component, ElementRef, OnDestroy, ViewChild, inject } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Chart, DoughnutController, ArcElement, LineController, LineElement, PointElement, LinearScale, CategoryScale, Filler, Tooltip, Legend } from 'chart.js';
import { ApiService } from '../../core/api.service';
import { Budget, DashboardSummary, Goal } from '../../core/models';
import { EgpPipe } from '../../shared/money.pipe';
import { forkJoin } from 'rxjs';

Chart.register(DoughnutController, ArcElement, LineController, LineElement, PointElement, LinearScale, CategoryScale, Filler, Tooltip, Legend);

@Component({
  selector: 'app-dashboard-page',
  standalone: true,
  imports: [EgpPipe, DatePipe, FormsModule, RouterLink],
  templateUrl: './dashboard-page.html',
})
export class DashboardPage implements OnDestroy {
  private api = inject(ApiService);
  private trendCanvas?: ElementRef<HTMLCanvasElement>;
  private spendCanvas?: ElementRef<HTMLCanvasElement>;
  @ViewChild('trendCanvas') set trendCanvasRef(ref: ElementRef<HTMLCanvasElement> | undefined) {
    this.trendCanvas = ref;
    if (ref && this.pendingTrend) this.drawTrend(this.pendingTrend);
  }
  @ViewChild('spendCanvas') set spendCanvasRef(ref: ElementRef<HTMLCanvasElement> | undefined) {
    this.spendCanvas = ref;
    if (ref && this.pendingSpend) this.drawSpend(this.pendingSpend);
  }
  month = new Date().getMonth() + 1;
  year = new Date().getFullYear();
  loading = true;
  error = '';
  summary: DashboardSummary | null = null;
  recent: any[] = [];
  budgets: Budget[] = [];
  goals: Goal[] = [];
  private trend?: Chart;
  private spend?: Chart;
  private pendingTrend?: { month: number; year: number; income: number; expenses: number }[];
  private pendingSpend?: { category: string; amount: number }[];

  constructor() {
    this.load();
  }

  load() {
    this.loading = true;
    this.error = '';
    this.api.summary(this.month, this.year).subscribe({
      next: (s) => {
        this.summary = s;
        this.loading = false;
      },
      error: (e) => {
        this.error = e.error?.message || 'Could not load dashboard.';
        this.loading = false;
      },
    });
    this.api.trends(this.month, this.year).subscribe({ next: (rows) => this.drawTrend(rows), error: () => undefined });
    this.api.spending(this.month, this.year).subscribe({ next: (rows) => this.drawSpend(rows), error: () => undefined });
    this.api.recent().subscribe({ next: (r) => (this.recent = r), error: () => undefined });
    this.api.budgets(this.month, this.year).subscribe({ next: (b) => (this.budgets = b), error: () => undefined });
    this.api.goals().subscribe({ next: (g) => (this.goals = g.filter((x) => x.status !== 'COMPLETED')), error: () => undefined });
  }

  pct(spent: number, limit: number) {
    return limit ? Math.min(100, (spent / limit) * 100) : 0;
  }

  ngAfterViewInit() {
    if (this.pendingTrend) this.drawTrend(this.pendingTrend);
    if (this.pendingSpend) this.drawSpend(this.pendingSpend);
  }

  private drawTrend(rows: { month: number; year: number; income: number; expenses: number }[]) {
    const labels = rows.map((r) => `${r.month}/${r.year}`);
    this.trend?.destroy();
    if (!this.trendCanvas) {
      this.pendingTrend = rows;
      return;
    }
    this.trend = new Chart(this.trendCanvas.nativeElement, {
      type: 'line',
      data: {
        labels,
        datasets: [
          { label: 'Income', data: rows.map((r) => r.income), borderColor: '#39aa89', backgroundColor: '#39aa8922', fill: true, tension: 0.35 },
          { label: 'Expenses', data: rows.map((r) => r.expenses), borderColor: '#343b4d', backgroundColor: '#343b4d11', fill: true, tension: 0.35 },
        ],
      },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } } },
    });
  }

  private drawSpend(rows: { category: string; amount: number }[]) {
    this.spend?.destroy();
    if (!this.spendCanvas) {
      this.pendingSpend = rows;
      return;
    }
    const colors = ['#254ab7', '#6687e9', '#9cb8f8', '#303746', '#dce3f4', '#39aa89'];
    this.spend = new Chart(this.spendCanvas.nativeElement, {
      type: 'doughnut',
      data: {
        labels: rows.map((r) => r.category),
        datasets: [{ data: rows.map((r) => r.amount), backgroundColor: colors }],
      },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, cutout: '62%' },
    });
  }

  ngOnDestroy() {
    this.trend?.destroy();
    this.spend?.destroy();
  }
}
