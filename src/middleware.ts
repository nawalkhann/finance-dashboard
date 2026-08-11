import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";

// Everything except the marketing/landing page and Clerk's own auth
// pages requires a signed-in user — the dashboard and all /api/plaid/*
// routes are financial data, so they should never be reachable
// unauthenticated.
const isPublicRoute = createRouteMatcher(["/", "/sign-in(.*)", "/sign-up(.*)"]);

export default clerkMiddleware(async (auth, req) => {
  if (!isPublicRoute(req)) {
    await auth.protect();
  }
});

export const config = {
  matcher: [
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
  ],
};
