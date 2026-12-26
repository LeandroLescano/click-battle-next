export const minutesBetween = (startDate: Date, endDate: Date): number => {
  const delta = endDate.getTime() - startDate.getTime();
  return Math.round(delta / 1000 / 60);
};
