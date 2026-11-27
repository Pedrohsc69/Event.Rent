import type {
  ReturnDetailsResult,
  ReturnQuery,
  ReturnReference,
  ReturnsResult,
} from './return-types';
import { handoffQuery, readHandoff } from './handoffs';
import { inventoryRead } from './inventory-transport';

export async function readReturns(query: ReturnQuery): Promise<ReturnsResult> {
  const params = handoffQuery(query);
  if (!params) return { status: 'error' };
  const result = await inventoryRead<
    Extract<ReturnsResult, { status: 'ready' }>
  >('returns?' + params);
  return result.status === 'ready'
    ? result
    : { status: result.status === 'conflict' ? 'error' : result.status };
}
export async function readReturnDetails(
  reference: ReturnReference,
): Promise<ReturnDetailsResult> {
  const result = await readHandoff<
    Extract<ReturnDetailsResult, { status: 'ready' }>
  >('returns', reference);
  return result.status === 'ready'
    ? result
    : { status: result.status === 'conflict' ? 'error' : result.status };
}
