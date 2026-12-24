/** Whether the app's server answers. Drawing a page again without a connection would throw it away for an error screen. */
export const reachable = () =>
  fetch("/api/health", { cache: "no-store", signal: AbortSignal.timeout(4000) }).then(
    (res) => res.ok,
    () => false,
  );
