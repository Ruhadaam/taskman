export interface User {
  id: string;
  name: string;
  surname?: string;
  email: string;
  uid?: string;
  createdAt?: string;
  update_flag?: boolean;
}

export type TaskStatus = "waiting" | "completed" | "past_due";

export interface Task {
  id?: string;
  title: string;
  status: TaskStatus;
  createdAt: Date;
  createdBy: string;
  isArchived?: boolean; // false: Active, true: Archived
  updatedAt?: string | Date;
  clientId?: string;
}

export interface RecurringTask {
  id?: string;
  title: string;
  createdBy: string;
  lastCompletedAt?: Date;
  createdAt?: Date;
  daysOfWeek?: number[];
  clientId?: string;
}
