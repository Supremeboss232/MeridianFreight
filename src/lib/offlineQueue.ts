import type { OfflineMutation } from './types.ts';

export function enqueueOfflineMutation(
  queue: OfflineMutation[],
  mutation: OfflineMutation,
): OfflineMutation[] {
  const exists = queue.some((item) => item.clientMutationId === mutation.clientMutationId);
  if (exists) {
    return queue;
  }
  return [...queue, mutation];
}

export function removeSyncedMutation(
  queue: OfflineMutation[],
  clientMutationId: string,
): OfflineMutation[] {
  return queue.filter((item) => item.clientMutationId !== clientMutationId);
}

export function getPendingMutationCount(queue: OfflineMutation[]): number {
  return queue.length;
}
