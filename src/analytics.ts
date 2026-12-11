declare global {
  interface Window {
    pvuv?: {
      track?: (event: string, properties?: Record<string, string | number | boolean>) => void;
    };
  }
}

export function trackEvent(event: string, properties?: Record<string, string | number | boolean>) {
  try {
    if (typeof window === "undefined") return;
    window.pvuv?.track?.(event, properties);
  } catch {
    // Ignore analytics errors when scripts are blocked or unavailable.
  }
}
