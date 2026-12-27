/** Serializes mutations and reconciles optimistic UI with storage after failures. */
export function createCanvasPersistence(
  reload: () => Promise<() => void>,
  report: (message: string) => void,
) {
  let tail: Promise<void> = Promise.resolve();
  let revision = 0;
  let needsReload = false;
  return (description: string, mutation: () => Promise<unknown>, success?: () => void) => {
    const current = ++revision;
    tail = tail.then(async () => {
      try {
        await mutation();
        success?.();
      } catch (error) {
        needsReload = true;
        report(`${description} failed: ${String(error)}. Restoring saved canvas state.`);
      }
      if (needsReload && current === revision) {
        try {
          const apply = await reload();
          if (current === revision) {
            apply();
            needsReload = false;
          }
        } catch (error) {
          report(`Could not reload saved canvas: ${String(error)}. Reopen the canvas to reconcile changes.`);
        }
      }
    });
    return tail;
  };
}
