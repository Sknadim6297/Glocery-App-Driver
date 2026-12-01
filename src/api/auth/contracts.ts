/**
 * Driver auth contracts confirmed by authorized live probing (validation + successful send-otp).
 * Success payload for verify-otp / refresh / me remains partially unknown until a valid OTP session.
 */

/** Confirmed send-otp request (lowercase `mobile`, 10 digits). */
export type DriverSendOtpRequest = {
  mobile: string;
};

/** Confirmed send-otp success fields. */
export type DriverSendOtpSuccess = {
  Status: 'Success';
  Message: string;
  otpExpiresInSeconds: number;
  resendAvailableInSeconds: number;
};

/** Confirmed verify-otp request (lowercase `mobile` + `otp`). */
export type DriverVerifyOtpRequest = {
  mobile: string;
  otp: string;
};

/**
 * Candidate verify-otp success fields from proposed OpenAPI + common JWT APIs.
 * Only persist tokens after runtime validation that string token fields exist.
 */
export type DriverVerifyOtpSuccessCandidate = {
  Status?: string;
  Message?: string;
  accessToken?: string;
  refreshToken?: string;
  expiresInSeconds?: number;
  driver?: unknown;
};

/** Confirmed refresh request. */
export type DriverRefreshRequest = {
  refreshToken: string;
};

/** Envelope error confirmed on live failures. */
export type DriverAuthErrorBody = {
  Status: 'Failed';
  Message: string;
  ErrorCode: string;
};

export const DRIVER_AUTH_ERROR_CODES = {
  BAD_REQUEST: 'BAD_REQUEST',
  OTP_COOLDOWN: 'OTP_COOLDOWN',
  OTP_INVALID: 'OTP_INVALID',
  TOKEN_INVALID: 'TOKEN_INVALID',
} as const;
