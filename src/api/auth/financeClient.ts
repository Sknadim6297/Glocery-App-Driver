/**
 * Earnings / COD / finance clients.
 * Bodies & query shapes follow proposed Postman/audit until live Success confirms.
 */

import { resolveDriverEndpointPath } from '@/api/endpoints';
import { driverHttpRequest } from '@/api/httpClient';
import {
  isDriverSuccessStatus,
  readDriverErrorCode,
  readDriverMessage,
  readDriverStatus,
} from '@/api/driverEnvelope';
import type { DriverAuthCallResult } from '@/api/auth/driverAuthClient';
import type { DriverHttpResult, DriverQueryParams } from '@/api/types';

export type EarningsPeriodParam = 'today' | 'week' | 'month';

export type CodSettlementCreatePayload = {
  storeId: string;
  collectionIds: string[];
  idempotencyKey: string;
};

export type CodLedgerQuery = {
  limit?: number;
  cursor?: string;
};

export type FinanceTransactionsQuery = {
  from?: string;
  to?: string;
  limit?: number;
};

function mapResult<T>(result: DriverHttpResult): DriverAuthCallResult<T> {
  const message = readDriverMessage(result.body);
  const errorCode = readDriverErrorCode(result.body);
  const status = readDriverStatus(result.body);
  const envelopeOk =
    isDriverSuccessStatus(result.body) || (result.ok && (status == null || status === 'Success'));
  const ok = result.ok && envelopeOk && status !== 'Failed';
  return {
    ok,
    status: result.status,
    body: result.body,
    data: ok ? ((result.body as T) ?? null) : null,
    message,
    errorCode,
    cancelled: result.cancelled,
  };
}

function mapMutationResult<T>(result: DriverHttpResult): DriverAuthCallResult<T> {
  const message = readDriverMessage(result.body);
  const errorCode = readDriverErrorCode(result.body);
  const envelopeOk = isDriverSuccessStatus(result.body);
  const ok = result.ok && envelopeOk;
  return {
    ok,
    status: result.status,
    body: result.body,
    data: ok ? ((result.body as T) ?? null) : null,
    message,
    errorCode,
    cancelled: result.cancelled,
  };
}

/** GET /api/driver/v1/earnings/summary?period= — PROPOSED. */
export async function fetchEarningsSummary(
  period: EarningsPeriodParam,
  options?: { signal?: AbortSignal },
): Promise<DriverAuthCallResult<unknown>> {
  const result = await driverHttpRequest({
    method: 'GET',
    path: resolveDriverEndpointPath('earnings.summary'),
    query: { period },
    authenticated: true,
    endpointId: 'earnings.summary',
    signal: options?.signal,
  });
  return mapResult(result);
}

/** GET /api/driver/v1/cod/ledger?limit=&cursor= — PROPOSED (cursor documented in audit matrix). */
export async function fetchCodLedger(
  query?: CodLedgerQuery,
  options?: { signal?: AbortSignal },
): Promise<DriverAuthCallResult<unknown>> {
  const params: DriverQueryParams = {
    limit: query?.limit,
    cursor: query?.cursor,
  };
  const result = await driverHttpRequest({
    method: 'GET',
    path: resolveDriverEndpointPath('cod.ledger'),
    query: params,
    authenticated: true,
    endpointId: 'cod.ledger',
    signal: options?.signal,
  });
  return mapResult(result);
}

/** POST /api/driver/v1/cod/settlements — PROPOSED body. */
export async function createCodSettlement(
  payload: CodSettlementCreatePayload,
  options?: { signal?: AbortSignal },
): Promise<DriverAuthCallResult<Record<string, unknown>>> {
  const result = await driverHttpRequest({
    method: 'POST',
    path: resolveDriverEndpointPath('cod.settlementsCreate'),
    body: {
      storeId: payload.storeId,
      collectionIds: payload.collectionIds,
      idempotencyKey: payload.idempotencyKey,
    },
    headers: {
      'Idempotency-Key': payload.idempotencyKey,
    },
    authenticated: true,
    endpointId: 'cod.settlementsCreate',
    signal: options?.signal,
  });
  return mapMutationResult<Record<string, unknown>>(result);
}

/** GET /api/driver/v1/finance/transactions?from=&to=&limit= — PROPOSED. */
export async function fetchFinanceTransactions(
  query?: FinanceTransactionsQuery,
  options?: { signal?: AbortSignal },
): Promise<DriverAuthCallResult<unknown>> {
  const result = await driverHttpRequest({
    method: 'GET',
    path: resolveDriverEndpointPath('finance.transactions'),
    query: {
      from: query?.from,
      to: query?.to,
      limit: query?.limit,
    },
    authenticated: true,
    endpointId: 'finance.transactions',
    signal: options?.signal,
  });
  return mapResult(result);
}
