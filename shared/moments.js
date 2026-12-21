// A preference only. Every candidate still comes from an authenticated tool.
export function moment(now = new Date()) {
  const hour = Number(
    new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      hour: "2-digit",
      hourCycle: "h23",
    }).format(now),
  );
  if (hour >= 5 && hour < 11)
    return { label: "Breakfast", cuisine: "South Indian", dish: "Idli" };
  if (hour >= 11 && hour < 16)
    return { label: "Lunch", cuisine: "Healthy", dish: "Khichdi" };
  if (hour >= 16 && hour < 19)
    return { label: "Evening snack", cuisine: "Street Food", dish: "Chaat" };
  if (hour >= 19 && hour < 23)
    return { label: "Dinner", cuisine: "North Indian", dish: "Dal" };
  return { label: "Late snack", cuisine: "Street Food", dish: "Pav" };
}
