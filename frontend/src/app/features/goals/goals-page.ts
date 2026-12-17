import { ChangeDetectorRef, Component, inject } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ApiService } from '../../core/api.service';
import { PeriodService } from '../../core/period.service';
import { Goal } from '../../core/models';
import { EgpPipe } from '../../shared/money.pipe';

@Component({
  selector: 'app-goals-page',
  standalone: true,
  imports: [ReactiveFormsModule, EgpPipe, DatePipe, DecimalPipe],
  templateUrl: './goals-page.html',
})
export class GoalsPage {
  private api = inject(ApiService);
  private cdr = inject(ChangeDetectorRef);
  private fb = inject(FormBuilder);
  periodService = inject(PeriodService);
  goals: Goal[] = [];
  history: any[] = [];
  error = '';
  loading = true;
  toast = '';
  modal = false;
  contributeOpen = false;
  historyOpen = false;
  editing: Goal | null = null;
  active: Goal | null = null;
  busy = false;
  form = this.fb.nonNullable.group({
    name: ['', Validators.required],
    target: [0, [Validators.required, Validators.min(0.01)]],
    deadline: [''],
    description: [''],
  });
  contrib = this.fb.nonNullable.group({
    amount: [0, [Validators.required, Validators.min(0.01)]],
    date: [new Date().toISOString().slice(0, 10)],
    note: [''],
  });

  constructor() {
    this.load();
  }

  load() {
    this.loading = true;
    this.error = '';
    this.api.goals().subscribe({
      next: (g) => {
        this.goals = g;
        this.loading = false;
        this.cdr.markForCheck();
      },
      error: (e) => {
        this.loading = false;
        this.cdr.markForCheck();
        this.error = e.error?.message || 'Could not load goals.';
      },
    });
  }

  get activeGoals() {
    return this.goals.filter(g => (g.status || 'ACTIVE').toUpperCase() === 'ACTIVE');
  }
  get totalSaved() {

    return this.activeGoals.reduce((s, x) => s + Number(x.saved), 0);
  }
  get totalTarget() {
    return this.activeGoals.reduce((s, x) => s + Number(x.target), 0);
  }
  pct(g: Goal) {
    return g.target ? Math.min(100, (Number(g.saved) / Number(g.target)) * 100) : 0;
  }

  open(g?: Goal) {
    this.editing = g || null;
    this.form.reset({ name: g?.name || '', target: g?.target || 0, deadline: g?.deadline ? String(g.deadline).slice(0, 10) : '', description: g?.description || '' });
    this.modal = true;
  }

  save() {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.busy = true;
    this.api.saveGoal(this.form.getRawValue(), this.editing?.id).subscribe({
      next: () => {
        this.busy = false;
        this.modal = false;
        this.load();
      },
      error: (e) => {
        this.busy = false;
        this.error = e.error?.message || 'Could not save goal.';
      },
    });
  }

  archive(g: Goal) {
    this.error = '';
    this.api.saveGoal({ name: g.name, target: g.target, deadline: g.deadline, description: g.description, status: 'PAUSED' }, g.id).subscribe({
      next: () => {
        this.goals = this.goals.filter(x => x.id !== g.id);
        this.toast = 'Goal archived successfully.';
        this.cdr.markForCheck();
        this.load();
      },
      error: (e) => {
        this.error = e.error?.message || 'Could not archive goal.';
      },
    });
  }

  remove(id: number) {
    if (!confirm('Delete this goal and its contributions?')) return;
    this.error = '';
    this.api.deleteRecord('goals', id).subscribe({
      next: () => {
        this.toast = 'Goal deleted successfully.';
        this.load();
      },
      error: (e) => {
        this.error = e.error?.message || 'Could not delete goal.';
      },
    });
  }

  openContribute(g: Goal) {
    this.active = g;
    this.contrib.reset({ amount: 0, date: this.periodService.defaultDate(), note: '' });
    this.contributeOpen = true;
  }

  saveContribute() {
    if (!this.active || this.contrib.invalid) return;
    this.busy = true;
    this.api.contribute(this.active.id, this.contrib.getRawValue()).subscribe({
      next: () => {
        this.busy = false;
        this.contributeOpen = false;
        this.load();
      },
      error: (e) => {
        this.busy = false;
        this.error = e.error?.message || 'Contribution failed.';
      },
    });
  }

  showHistory(g: Goal) {
    this.active = g;
    this.error = '';
    this.api.contributions(g.id, this.periodService.params()).subscribe({
      next: (rows) => {
        this.history = rows;
        this.historyOpen = true;
      },
      error: (e) => {
        this.error = e.error?.message || 'Could not load contribution history.';
      },
    });
  }
}

