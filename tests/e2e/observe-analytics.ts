import type {Page} from "@playwright/test";

type EventRecord = {name: string; params: Record<string, unknown>};

type ObservedWindow = Window & {
  dataLayer?: IArguments[];
  observedEvents?: EventRecord[];
};

// Listen before navigation. Local and preview builds expose sanitized events
// without loading the Google tag. Production-like tests read Firebase's queue.
export async function observeAnalytics(page: Page) {
  const install = () => {
    const records: EventRecord[] = [];
    (window as ObservedWindow).observedEvents = records;
    window.addEventListener("clickbattle:analytics", (event) => {
      records.push((event as CustomEvent<EventRecord>).detail);
    });
  };
  await page.addInitScript(install);
  await page.evaluate(install);
}

export async function readAnalytics(page: Page) {
  return page.evaluate(() => {
    const {dataLayer, observedEvents} = window as ObservedWindow;
    if (!dataLayer) return observedEvents ?? [];
    return dataLayer
      .map((entry) => Array.from(entry))
      .filter((entry) => entry[0] === "event")
      .map((entry) => ({
        name: String(entry[1]),
        params: entry[2] as Record<string, unknown>
      }));
  });
}
