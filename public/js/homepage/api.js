export async function fetchHomeSummary() {
  const response = await fetch('/api/home/summary');
  const payload = await response.json();

  if (!response.ok) {
    throw new Error(payload?.error?.message || '首页摘要加载失败');
  }

  return payload;
}