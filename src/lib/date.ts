export function getDayIndex(startDateISO: string): number {
  const start = new Date(`${startDateISO}T00:00:00`);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.floor((today.getTime() - start.getTime()) / 86400000);
}
