import { useEffect, useState } from "react";

/**
 * D21's debounce: long enough that a burst of keystrokes is one URL write,
 * short enough that the result still feels live.
 */
export function useDebouncedValue<T>(value: T, delayMs = 300): T {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);

  return debounced;
}
