type ActiveRequest = { userId: string; controller: AbortController };
const activeRequests = new Map<string, ActiveRequest>();

export function registerGeneration(requestId: string, userId: string, controller: AbortController) {
  activeRequests.set(requestId, { userId, controller });
}

export function stopGeneration(requestId: string, userId: string) {
  const active = activeRequests.get(requestId);
  if (!active || active.userId !== userId) return false;
  active.controller.abort();
  return true;
}

export function clearGeneration(requestId: string) {
  activeRequests.delete(requestId);
}
