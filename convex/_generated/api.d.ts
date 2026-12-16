/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as access from "../access.js";
import type * as accessControl from "../accessControl.js";
import type * as analytics from "../analytics.js";
import type * as approvals from "../approvals.js";
import type * as auth from "../auth.js";
import type * as calendar from "../calendar.js";
import type * as coverage from "../coverage.js";
import type * as dateTimeFormat from "../dateTimeFormat.js";
import type * as demoAccounts from "../demoAccounts.js";
import type * as e2e from "../e2e.js";
import type * as errorTracking from "../errorTracking.js";
import type * as eventCapacity from "../eventCapacity.js";
import type * as events from "../events.js";
import type * as fileOwnership from "../fileOwnership.js";
import type * as grantLifecycle from "../grantLifecycle.js";
import type * as http from "../http.js";
import type * as icsFeed from "../icsFeed.js";
import type * as inbox from "../inbox.js";
import type * as permissions from "../permissions.js";
import type * as previewGoogle from "../previewGoogle.js";
import type * as previewOAuthState from "../previewOAuthState.js";
import type * as previewSeed from "../previewSeed.js";
import type * as push from "../push.js";
import type * as pushNode from "../pushNode.js";
import type * as schedule_coverage from "../schedule/coverage.js";
import type * as schedule_drafts from "../schedule/drafts.js";
import type * as schedule_migrate from "../schedule/migrate.js";
import type * as schedule_parse from "../schedule/parse.js";
import type * as schedule_roster from "../schedule/roster.js";
import type * as schedule_schedule from "../schedule/schedule.js";
import type * as schedule_shifts from "../schedule/shifts.js";
import type * as schedule_state from "../schedule/state.js";
import type * as schedule_status from "../schedule/status.js";
import type * as schedule_upload from "../schedule/upload.js";
import type * as signupDecision from "../signupDecision.js";
import type * as signups from "../signups.js";
import type * as upcomingWork from "../upcomingWork.js";
import type * as users from "../users.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  access: typeof access;
  accessControl: typeof accessControl;
  analytics: typeof analytics;
  approvals: typeof approvals;
  auth: typeof auth;
  calendar: typeof calendar;
  coverage: typeof coverage;
  dateTimeFormat: typeof dateTimeFormat;
  demoAccounts: typeof demoAccounts;
  e2e: typeof e2e;
  errorTracking: typeof errorTracking;
  eventCapacity: typeof eventCapacity;
  events: typeof events;
  fileOwnership: typeof fileOwnership;
  grantLifecycle: typeof grantLifecycle;
  http: typeof http;
  icsFeed: typeof icsFeed;
  inbox: typeof inbox;
  permissions: typeof permissions;
  previewGoogle: typeof previewGoogle;
  previewOAuthState: typeof previewOAuthState;
  previewSeed: typeof previewSeed;
  push: typeof push;
  pushNode: typeof pushNode;
  "schedule/coverage": typeof schedule_coverage;
  "schedule/drafts": typeof schedule_drafts;
  "schedule/migrate": typeof schedule_migrate;
  "schedule/parse": typeof schedule_parse;
  "schedule/roster": typeof schedule_roster;
  "schedule/schedule": typeof schedule_schedule;
  "schedule/shifts": typeof schedule_shifts;
  "schedule/state": typeof schedule_state;
  "schedule/status": typeof schedule_status;
  "schedule/upload": typeof schedule_upload;
  signupDecision: typeof signupDecision;
  signups: typeof signups;
  upcomingWork: typeof upcomingWork;
  users: typeof users;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {
  posthog: import("@posthog/convex/events-only/_generated/component.js").ComponentApi<"posthog">;
};
