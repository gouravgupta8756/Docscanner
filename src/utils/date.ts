export function formatDateTime(input: string | number | Date) {
  return new Date(input).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}