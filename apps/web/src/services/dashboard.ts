import 'server-only';

import { inventoryRequest } from './inventory-transport';
import { readIdentityJson } from './session-transport';

export type Metric = 'clients' | 'equipment' | 'quotes' | 'reservations';
export type Quantity = number | string;
export type UpcomingRental = {
  id: string;
  client: string;
  venue: string | null;
  event: string;
  startDate: string;
  endDate: string;
  atRisk: boolean;
};

export type AlertCategory =
  'quotes' | 'returns' | 'maintenance' | 'deliveries' | 'incidents' | 'risk';
export type DashboardAlert = {
  category: AlertCategory;
  count: number;
  description: string;
};

export type DashboardData = {
  status: 'ready';
  referenceAt: string;
  month: string;
  start: string;
  end: string;
  counts: Record<Metric, number>;
  reservationStatus: Record<
    'CONFIRMADA' | 'EM_ANDAMENTO' | 'FINALIZADA' | 'CANCELADA',
    number
  >;
  stock: Record<
    | 'registered'
    | 'available'
    | 'external'
    | 'damaged'
    | 'lost'
    | 'maintenance'
    | 'unrecoverable',
    Quantity
  >;
  pending: Record<
    | 'missedDeliveries'
    | 'overdueReturns'
    | 'preliminaryIncidents'
    | 'pendingIncidents'
    | 'ongoingMaintenance'
    | 'reservationsAtRisk',
    number
  >;
  upcomingRentals: UpcomingRental[];
  reservationsCreated: { date: string; count: number }[];
  moneyCents: {
    contracted: string;
    activeCharges: string;
    cancelledCharges: string;
    operationsTotal: string;
    estimatedMaintenance: string | null;
    actualMaintenance: string | null;
  };
};

export type DashboardResult =
  | DashboardData
  | {
      status:
        | 'unavailable'
        | 'error'
        | 'invalid'
        | 'expired'
        | 'signed-out'
        | 'forbidden';
    };

export async function readDashboard(month?: string): Promise<DashboardResult> {
  const query = month === undefined ? '' : '?' + new URLSearchParams({ month });
  const result = await inventoryRequest('dashboard' + query);
  if (result.status === 'ok') {
    return (
      (await readIdentityJson<DashboardData>(result.response)) ?? {
        status: 'error',
      }
    );
  }
  if (result.status === 'not-found' || result.status === 'conflict') {
    return { status: 'error' };
  }
  return { status: result.status };
}
