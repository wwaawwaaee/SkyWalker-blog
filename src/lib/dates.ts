export function dateLabels(date: Date) {
  const options = { year: 'numeric', day: 'numeric', timeZone: 'UTC' } as const;
  return {
    en: date.toLocaleDateString('en-US', { ...options, month: 'short' }),
    zh: date.toLocaleDateString('zh-CN', { ...options, month: 'long' }),
  };
}
