import {useCallback, useEffect, useRef} from "react";

export const useDebouncedCallback = <T>(
  callback: (...args: T[]) => void,
  delay: number
) => {
  const timeoutRef = useRef<number | undefined>();

  const debouncedCallback = useCallback(
    (...args: T[]) => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
      timeoutRef.current = window.setTimeout(() => {
        callback(...args);
      }, delay);
    },
    [callback, delay]
  );

  useEffect(() => {
    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
    };
  }, []);

  return debouncedCallback;
};
