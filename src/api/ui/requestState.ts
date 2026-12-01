import type { NormalizedApiError } from '@/api/types';

/**
 * Reusable async request UI state for screens (loading / error / empty / offline).
 * Does not fetch data itself — screens map API results into this shape.
 */

export type DriverRequestStatus =
  | 'idle'
  | 'loading'
  | 'success'
  | 'empty'
  | 'error'
  | 'offline';

export type DriverRequestState<T> = {
  status: DriverRequestStatus;
  data: T | null;
  error: NormalizedApiError | null;
  /** True while a mutation/submit is in flight — use to disable buttons. */
  submitting: boolean;
};

export function createIdleRequestState<T>(data: T | null = null): DriverRequestState<T> {
  return {
    status: 'idle',
    data,
    error: null,
    submitting: false,
  };
}

export function toLoadingState<T>(prev: DriverRequestState<T>): DriverRequestState<T> {
  return {
    ...prev,
    status: 'loading',
    error: null,
  };
}

export function toSubmittingState<T>(prev: DriverRequestState<T>): DriverRequestState<T> {
  return {
    ...prev,
    submitting: true,
    error: null,
  };
}

export function toSuccessState<T>(data: T): DriverRequestState<T> {
  return {
    status: 'success',
    data,
    error: null,
    submitting: false,
  };
}

export function toEmptyState<T>(data: T | null = null): DriverRequestState<T> {
  return {
    status: 'empty',
    data,
    error: null,
    submitting: false,
  };
}

export function toErrorState<T>(
  prev: DriverRequestState<T>,
  error: NormalizedApiError,
): DriverRequestState<T> {
  return {
    ...prev,
    status: error.code === 'offline' || error.code === 'network' ? 'offline' : 'error',
    error,
    submitting: false,
  };
}

export function clearRequestError<T>(prev: DriverRequestState<T>): DriverRequestState<T> {
  return {
    ...prev,
    error: null,
    status: prev.data == null ? 'idle' : 'success',
  };
}
