import type {Breadcrumb, Event, getClient} from "@sentry/nextjs";

type SpanJSON = NonNullable<Event["spans"]>[number];

// Keep operation names, timing and counts. Player names, request bodies,
// credentials and per-room dimensions do not belong in diagnostics.
export const diagnosticText = (value: string) =>
  value
    .replace(/([a-z]+:\/\/)[^/\s@]+@/gi, "$1")
    .replace(/\/(games?|rooms|listUsers|users)\/[^\s?#]*/gi, "/$1/[id]")
    .replace(/[?#][^\s]*/g, "")
    .replace(/\b[\w.+-]+@[\w.-]+\.[a-z]{2,}\b/gi, "[email]");

const privateKeys =
  /(?:^|[._-])(?:user(?:id|name)?|uid|room|gameid|sessionid|password|pwd|invite|cookie|token|email|ip_address|authorization|headers?|body|query|search|fragment|hash|params|key|request|args|error)(?:$|[._-])/i;
export function diagnosticFields(source: Record<string, unknown> = {}) {
  const safe: Record<string, string | number | boolean> = {};
  for (const [key, value] of Object.entries(source)) {
    if (privateKeys.test(key) || /^(?:room|user|game|session)_?id$/i.test(key))
      continue;
    if (typeof value === "string") safe[key] = diagnosticText(value);
    if (typeof value === "number" || typeof value === "boolean")
      safe[key] = value;
  }
  return safe;
}

export function filterBreadcrumb(item: Breadcrumb) {
  if (item.category === "console" || item.category?.startsWith("ui."))
    return null;
  return {
    ...item,
    message: item.message && diagnosticText(item.message),
    data: diagnosticFields(item.data)
  };
}

export function filterSpan(span: SpanJSON): SpanJSON {
  return {
    ...span,
    description: span.description && diagnosticText(span.description),
    data: diagnosticFields(span.data)
  };
}

export function filterEvent<T extends Event>(item: T): T {
  const result = {...item};
  delete result.user;
  delete result.extra;
  if (item.request)
    result.request = {
      method: item.request.method,
      url: item.request.url && diagnosticText(item.request.url)
    };
  if (item.breadcrumbs)
    result.breadcrumbs = item.breadcrumbs
      .map(filterBreadcrumb)
      .filter((crumb) => crumb !== null);
  if (item.contexts) {
    result.contexts = {};
    for (const [name, context] of Object.entries(item.contexts)) {
      if (!context || privateKeys.test(name)) continue;
      const fields = diagnosticFields(context);
      result.contexts[name] =
        name === "trace" && context.data && typeof context.data === "object"
          ? {...fields, data: diagnosticFields({...context.data})}
          : fields;
    }
  }
  if (item.message) result.message = diagnosticText(item.message);
  if (item.transaction) result.transaction = diagnosticText(item.transaction);
  if (item.tags) result.tags = diagnosticFields(item.tags);
  if (item.spans) result.spans = item.spans.map(filterSpan);
  if (item.exception?.values)
    result.exception = {
      ...item.exception,
      values: item.exception.values.map((error) => ({
        ...error,
        value: error.value && diagnosticText(error.value)
      }))
    };
  return result;
}

// Sampling metadata travels outside the event. In particular, navigation
// transactions may still contain an invitation URL even after beforeSend.
export function filterSamplingContext(context: unknown) {
  if (
    context &&
    typeof context === "object" &&
    "transaction" in context &&
    typeof context.transaction === "string"
  ) {
    context.transaction = diagnosticText(context.transaction);
  }
}

const tracePrivacy = {
  name: "ClickBattleTracePrivacy",
  setup(client: NonNullable<ReturnType<typeof getClient>>) {
    client.on("createDsc", filterSamplingContext);
    client.on("beforeEnvelope", ([headers]) =>
      filterSamplingContext(headers.trace)
    );
  }
};

export const privacyFilters = {
  integrations: [tracePrivacy],
  traceLifecycle: "static" as const,
  dataCollection: {
    userInfo: false,
    cookies: false,
    httpHeaders: false,
    httpBodies: [],
    urlQueryParams: false,
    databaseQueryData: false,
    stackFrameVariables: false,
    frameContextLines: 0,
    genAI: {inputs: false, outputs: false}
  },
  beforeBreadcrumb: filterBreadcrumb,
  beforeSend: filterEvent,
  beforeSendTransaction: filterEvent,
  beforeSendMetric: <T extends {attributes?: Record<string, unknown>}>(
    metric: T
  ) => ({...metric, attributes: diagnosticFields(metric.attributes)})
};
