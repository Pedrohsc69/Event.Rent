import type {
  DeliveriesResult,
  DeliveryDetailsResult,
  DeliveryQuery,
  DeliveryReference,
} from './delivery-types';
import { handoffQuery, readHandoff } from './handoffs';
import { inventoryRead } from './inventory-transport';

export async function readDeliveries(
  query: DeliveryQuery,
): Promise<DeliveriesResult> {
  const params = handoffQuery(query);
  if (!params) return { status: 'error' };
  const result = await inventoryRead<
    Extract<DeliveriesResult, { status: 'ready' }>
  >('deliveries?' + params);
  return result.status === 'ready'
    ? result
    : { status: result.status === 'conflict' ? 'error' : result.status };
}
export async function readDeliveryDetails(
  reference: DeliveryReference,
): Promise<DeliveryDetailsResult> {
  const result = await readHandoff<
    Extract<DeliveryDetailsResult, { status: 'ready' }>
  >('deliveries', reference);
  return result.status === 'ready'
    ? result
    : { status: result.status === 'conflict' ? 'error' : result.status };
}
