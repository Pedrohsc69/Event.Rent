'use server';

import { isCalendarDate } from '@/lib/calendar-date';
import {
  readMaintenance,
  readMaintenanceDetails,
} from '@/services/maintenance';
import {
  maintenancePageSizes,
  type MaintenanceQuery,
} from '@/services/maintenance-types';

export async function queryMaintenance(query: MaintenanceQuery) {
  if (!query) return { status: 'error' } as const;
  const { search, status, period, page, pageSize } = query;
  if (
    typeof search !== 'string' ||
    typeof status !== 'string' ||
    !Number.isSafeInteger(page) ||
    page < 1 ||
    !maintenancePageSizes.includes(pageSize)
  ) {
    return { status: 'error' } as const;
  }
  const dates = period && {
    startDate: period.startDate,
    endDate: period.endDate,
  };
  if (
    dates &&
    (!isCalendarDate(dates.startDate) ||
      !isCalendarDate(dates.endDate) ||
      dates.endDate < dates.startDate)
  ) {
    return { status: 'error' } as const;
  }
  return readMaintenance({
    search: search.trim(),
    status,
    period: dates,
    page,
    pageSize,
  });
}

export async function queryMaintenanceDetails(id: string) {
  if (typeof id !== 'string' || !id.trim())
    return { status: 'not-found' } as const;
  return readMaintenanceDetails(id);
}
