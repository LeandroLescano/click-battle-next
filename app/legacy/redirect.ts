export function temporaryRedirect(path: string) {
  return new Response(null, {
    status: 307,
    headers: {
      Location: path,
      "Cache-Control": "private, no-store",
      "Referrer-Policy": "no-referrer",
      "X-Robots-Tag": "noindex"
    }
  });
}
