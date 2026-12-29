export function relativeTime(timestamp: number, now: number = Date.now()): string {
  const deltaSeconds = Math.round((now - timestamp) / 1000);
  if (deltaSeconds < 45) {
    return "just now";
  }
  const minutes = Math.round(deltaSeconds / 60);
  if (minutes < 60) {
    return `${minutes} min ago`;
  }
  const hours = Math.round(minutes / 60);
  if (hours < 24) {
    return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  }
  const days = Math.round(hours / 24);
  return `${days} day${days === 1 ? "" : "s"} ago`;
}

export function availabilityLabel(
  availability: "available" | "requested" | "on_loan" | "overdue",
): string {
  switch (availability) {
    case "available":
      return "Available";
    case "requested":
      return "Requested";
    case "on_loan":
      return "On loan";
    case "overdue":
      return "Overdue";
  }
}
