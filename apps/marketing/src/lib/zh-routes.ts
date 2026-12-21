/**
 * Which marketing pages have a Chinese copy under `/zh/`.
 *
 * The Chinese pages are written at build time by `zh-site.ts` from the
 * translated dictionary, so a page only gets a `/zh/` copy once its copy is in
 * the dictionary: add the route here after its strings are translated.
 */
export const ZH_ROUTES = ['/', '/code-review/', '/sem-jiff/', '/tui-annotate/', '/plugin-update/'] as const;

/** Whether a page path (with its trailing slash) is served in Chinese too. */
export function isZhRoute(pathname: string): boolean {
  const path = pathname.startsWith('/') ? pathname : `/${pathname}`;
  return ZH_ROUTES.some((route) =>
    route === '/' ? path === '/' : path === route || path === route.slice(0, -1) || path.startsWith(route),
  );
}

/** The `/zh` address of an English page, or null when the page has no Chinese copy. */
export function zhPathFor(pathname: string): string | null {
  if (!isZhRoute(pathname)) return null;
  return `/zh${pathname.startsWith('/') ? pathname : `/${pathname}`}`;
}
