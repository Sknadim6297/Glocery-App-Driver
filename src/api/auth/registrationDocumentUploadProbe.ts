/** Legacy single-file probes are disabled; registration uploads require user-selected batches. */
export async function runRegistrationDocumentUploadProbeOnce(): Promise<void> {
  if (typeof __DEV__ === 'undefined' || !__DEV__) return;
  console.info('[driver-doc-upload-probe]', {
    phase: 'skip',
    reason: 'single-file probe disabled; use the registration batch flow',
  });
}