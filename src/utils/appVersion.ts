/** Short, human-readable build stamp, e.g. "12 Dec 09:41" (viewer's local time). */
export function getAppVersionLabel(): string {
  const ms = Date.parse(__APP_BUILD_TIME__)
  if (Number.isNaN(ms)) return 'dev'
  return new Date(ms).toLocaleString(undefined, {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  })
}
