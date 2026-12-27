export function steamCoverUrls(appid: string | number) {
  const id = String(appid).trim();
  if (!/^\d+$/.test(id)) return { primary: "", fallback: "" };
  const base = `https://shared.cloudflare.steamstatic.com/store_item_assets/steam/apps/${id}`;
  return {
    primary: `${base}/library_600x900.jpg`,
    fallback: `${base}/header.jpg`,
  };
}

export function formatPlaytime(minutes?: number | null) {
  if (!minutes || minutes <= 0) return "";
  if (minutes < 60) return `${minutes} 分钟`;
  const hours = minutes / 60;
  return `${hours >= 100 ? Math.round(hours) : hours.toFixed(1).replace(/\.0$/, "")} 小时`;
}
