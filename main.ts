/// <reference path="./types/jsx-custom.d.ts" />
import { retiredAppRoute } from "./lib/app-discovery.ts";
import { App, staticFiles } from "fresh";
import type { State } from "./utils.ts";
import { localeMiddleware } from "./i18n/mod.ts";
import { wellKnownMiddleware } from "./lib/wellknown.ts";
import { standardSiteVerificationMiddleware } from "./lib/standard-site-verification.ts";
import { trailingSlashRedirectMiddleware } from "./lib/trailing-slash-redirect.ts";
import { sessionMiddleware } from "./lib/session.ts";
import { csrfMiddleware, securityHeadersMiddleware } from "./lib/security.ts";
import { canonicalOriginMiddleware } from "./lib/canonical-origin.ts";
import {
  runtimeMemoryLoggingMiddleware,
  slowRequestLoggingMiddleware,
} from "./lib/request-observability.ts";
import { loginDomainMiddleware } from "./lib/login-domain.ts";
import { pageLimitMiddleware } from "./lib/page-limit.ts";
import { sdkAssetMiddleware } from "./lib/sdk-assets.ts";
import { staticAssetMiddleware } from "./lib/static-assets.ts";
import {
  appviewAssetProxyMiddleware,
  appviewEarlyProxyMiddleware,
} from "./lib/appview-client.ts";
import {
  edgeCachePolicyMiddleware,
  responseCompressionMiddleware,
} from "./lib/edge-response.ts";
import { BEHIND_RAILWAY_EDGE } from "./lib/env.ts";
import {
  countRequestsMiddleware,
  finishRequestsBeforeStopping,
} from "./lib/shutdown.ts";

export const app = new App<State>();

if (BEHIND_RAILWAY_EDGE) finishRequestsBeforeStopping();

app.use(countRequestsMiddleware);
app.use(securityHeadersMiddleware);
app.use(responseCompressionMiddleware);
app.use(canonicalOriginMiddleware);
app.use(csrfMiddleware);
app.use(slowRequestLoggingMiddleware);
app.use(runtimeMemoryLoggingMiddleware);
app.use(loginDomainMiddleware);
app.use((ctx) =>
  retiredAppRoute(ctx.req.method, ctx.url.pathname) ?? ctx.next()
);
app.use(sdkAssetMiddleware);
app.use(appviewAssetProxyMiddleware);
app.use(staticAssetMiddleware);
app.use(staticFiles());
// Without the edge, there's no telling one visitor from another.
if (BEHIND_RAILWAY_EDGE) app.use(pageLimitMiddleware);
app.use(trailingSlashRedirectMiddleware);
app.use(wellKnownMiddleware);
app.use(localeMiddleware);
app.use(edgeCachePolicyMiddleware);
app.use(appviewEarlyProxyMiddleware);
app.use(standardSiteVerificationMiddleware);
app.use(sessionMiddleware);

app.fsRoutes();
