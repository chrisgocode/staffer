# Web Push for installed PWAs: iOS, Android and desktop

Research for the push half of the spike in [#132](https://github.com/chrisgocode/staffer/issues/132), feeding the notification inbox in [#232](https://github.com/chrisgocode/staffer/issues/232). Researched on 2026-12-13 from primary sources. Claims marked **unverified** could not be confirmed from a primary source, and the prototype should check them.

## Summary

- **Push works for us on every platform, but on iPhone it only works from the Home Screen app.** iOS and iPadOS 16.4+ allow Web Push only for Home Screen web apps ([Apple](https://developer.apple.com/documentation/usernotifications/sending-web-push-notifications-in-web-apps-and-browsers.md)). Since iOS 26, any site added to the Home Screen opens as a web app ([Safari 26 notes](https://developer.apple.com/documentation/safari-release-notes/safari-26-release-notes.md)). Android Chrome and desktop browsers don't need an install.
- **Every push must show a notification.** Safari "doesn't support invisible push notifications", and if a push shows nothing, "Safari revokes the push notification permission for your site" ([Apple](https://developer.apple.com/documentation/usernotifications/sending-web-push-notifications-in-web-apps-and-browsers.md)). Chrome also requires a visible notification ([Chrome](https://developer.chrome.com/docs/capabilities/web-apis/badging-api)). Push can't be used to sync data in the background.
- **Make push an optional nudge, and keep the #232 inbox as the source of truth.** Write the inbox row first, then send a push that points to it. Tag-based replacement is unreliable on iOS ([WebKit bug 258922](https://bugs.webkit.org/show_bug.cgi?id=258922), [319860](https://bugs.webkit.org/show_bug.cgi?id=319860)), and pushes can be lost, revoked or rate-limited. Read state and deduplication therefore belong in the inbox, not in the notification tray.
- **Send pushes from a Convex `"use node"` action using `web-push` 4.0.0.** It needs `node:crypto` (`createECDH`) and `node:https` ([source](https://github.com/web-push-libs/web-push/tree/master/src)), so it can't run in the default Convex runtime. Our `convex.json` already marks every package as external for Node. Schedule the action from the mutation that writes the inbox row, so the push is queued atomically with the row. Actions run at most once and are not retried ([Convex](https://docs.convex.dev/scheduling/scheduled-functions)), so retry 429 and 5xx responses ourselves, and delete the subscription on 404 or 410.
- **A WebCrypto library such as `@block65/webcrypto-web-push` is the fallback.** It runs on Workers, Node, Bun and Deno ([repo](https://github.com/block65/webcrypto-web-push)). It might also run in the default Convex runtime, which lists `crypto.subtle` ([Convex](https://docs.convex.dev/functions/runtimes)), but whether that runtime supports P-256 ECDH and ECDSA is **unverified**.
- **Write the service worker by hand as `public/sw.js`, push and click only, with no Serwist and no offline caching yet.** Cloudflare serves files that match static assets without invoking the Worker, which also means without OpenNext or our middleware. Asset requests are free ([Cloudflare](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/), [OpenNext](https://opennext.js.org/cloudflare/howtos/assets)). The default `Cache-Control: public, max-age=0, must-revalidate` already suits a service worker ([Cloudflare](https://developers.cloudflare.com/workers/static-assets/headers/)). At `/sw.js` the default scope is `/`, so no `Service-Worker-Allowed` header is needed ([MDN](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Service-Worker-Allowed)).
- **Ask for permission only from a tap**, behind an in-app explainer such as "Get told when your signup is approved". Safari wants the subscribe call made directly from the gesture handler ([Apple](https://developer.apple.com/documentation/usernotifications/sending-web-push-notifications-in-web-apps-and-browsers.md)). Firefox has required a gesture since version 72 ([Mozilla](https://blog.mozilla.org/futurereleases/2019/11/04/restricting-notification-permission-prompts-in-firefox/)). Chrome moves sites with low acceptance rates to a quieter prompt ([Google](https://blog.google/chromium/automatic-notification-permission/)).
- **Recent changes to know about:**
  - Declarative Web Push shipped in iOS 18.4 and macOS Safari 18.5. It lets the browser show a notification from a JSON payload with no service worker ([WebKit](https://webkit.org/blog/16535/meet-declarative-web-push/)).
  - Chrome added `pushsubscriptionchange` in version 138, while iOS Safari still lacks it ([BCD](https://github.com/mdn/browser-compat-data/blob/main/api/ServiceWorkerGlobalScope.json)).
  - In January 2026 Chrome began rate-limiting "disruptive" senders to 1,000 messages a minute ([Chrome](https://developer.chrome.com/blog/web-push-rate-limits)).
  - In October 2025 Chrome began revoking permission automatically from sites with low engagement. Installed web apps are excluded ([Google](https://blog.google/chromium/automatic-notification-permission/)).
- **The surprise for the server:** Apple asks senders not to refresh the VAPID JWT more often than once an hour ([Apple](https://developer.apple.com/documentation/usernotifications/sending-web-push-notifications-in-web-apps-and-browsers.md)). By default `web-push` signs a new JWT on every send (**unverified** for 4.0.0), so we should cache one JWT per push-service origin for about 12 hours.
- **Recommendation: go for push only, as an opt-in layer on top of #232.** The first triggers should be "signup approved/rejected" for students and "new pending signup" for admins. Leave offline caching out of this work.

## Support matrix

The minimum version for each capability. "No" means not supported. Versions come from MDN browser-compat-data (BCD) unless another source is linked.

| Capability | iOS / iPadOS Safari | Android Chrome | Desktop Chrome / Edge | Firefox (desktop / Android) | macOS Safari |
|---|---|---|---|---|---|
| Push API ([BCD](https://github.com/mdn/browser-compat-data/blob/main/api/PushManager.json)) | 16.4 | 42 | 42 / 17 | 44 / 48 | 16 (macOS 13+) |
| Install required | Yes, Home Screen web app ([Apple](https://developer.apple.com/documentation/usernotifications/sending-web-push-notifications-in-web-apps-and-browsers.md)) | No (see Android section) | No | No | No |
| Permission needs a user gesture | Yes | No; quiet UI can apply | Recommended ([Edge](https://learn.microsoft.com/en-us/microsoft-edge/progressive-web-apps/how-to/notifications-badges)) | Yes, 72 / 79 ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/PushManager)) | Yes |
| Badging API (`setAppBadge`) | 16.4, Home Screen only ([WebKit](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/)) | No; Android shows its own dot ([Chrome](https://developer.chrome.com/docs/capabilities/web-apis/badging-api)) | 81, installed apps on Windows and macOS | No | 17 |
| Notification `actions` | No | 48 | 48 / 18 | 152 / 152 | No |
| Notification `image` | No | 56 | 56 | No | No |
| `requireInteraction` | No | 47 (no effect; Android notifications persist) | 47 | No | No |
| `renotify` | No | 50 | 50 | No | No |
| `tag` replacement | Unreliable ([258922](https://bugs.webkit.org/show_bug.cgi?id=258922)) | Yes | Yes | Yes | **Unverified** |
| Silent push (no notification) | No; permission revoked | No | No | Quota, exempt if a notification is shown ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/Push_API)) | No |
| Declarative Web Push | 18.4, Home Screen ([Safari 18.4](https://developer.apple.com/documentation/safari-release-notes/safari-18_4-release-notes.md)) | No shipped support found | No shipped support found | No shipped support found | 18.5 ([Safari 18.5](https://developer.apple.com/documentation/safari-release-notes/safari-18_5-release-notes.md)) |
| `pushsubscriptionchange` ([BCD](https://github.com/mdn/browser-compat-data/blob/main/api/ServiceWorkerGlobalScope.json)) | No | 138 | 138 / not listed for Edge | 44 / 48, partial (no `old/newSubscription`) | 16 |
| Push service | APNs (`*.push.apple.com`) | FCM (`fcm.googleapis.com`) | FCM; Edge uses WNS ([Edge](https://learn.microsoft.com/en-us/deployedge/microsoft-edge-policies/ForceBuiltInPushMessagingClient)) | Mozilla autopush ([docs](https://mozilla-services.github.io/autopush-rs/)) | APNs |

Samsung Internet follows Chromium for most of these rows ([BCD](https://github.com/mdn/browser-compat-data/blob/main/api/ServiceWorkerRegistration.json)). Samsung documents Push API support from version 4.0 ([Samsung](https://developer.samsung.com/internet/android/overview.html)).

## iOS and iPadOS

**Home Screen requirement and minimum version.** Web Push came to "Home Screen web apps in iOS 16.4 or later", and to webpages in Safari 16 on macOS 13 and later ([Apple](https://developer.apple.com/documentation/usernotifications/sending-web-push-notifications-in-web-apps-and-browsers.md), [WebKit, Feb 2023](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/)). In Safari tabs on iOS, `PushManager` does nothing useful, so the UI should only offer push when `display-mode: standalone` matches. Our manifest already sets `"display": "standalone"`, and `app/layout.tsx` sets `appleWebApp.capable`. Since iOS and iPadOS 26, "by default, every website added to the Home Screen opens as a web app" ([WebKit, Sep 2025](https://webkit.org/blog/17333/webkit-features-in-safari-26-0/)). Before iOS 26, a site opened as a web app only if it was configured as one.

**Permission.** Request it "in response to direct user interaction — such as tapping on a 'subscribe' button" ([WebKit](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/)). Apple's docs say to "call the push subscription method immediately from the gesture's event handler code" ([Apple](https://developer.apple.com/documentation/usernotifications/sending-web-push-notifications-in-web-apps-and-browsers.md)). Don't put an `await` on a network call between the tap and `subscribe()`. Fetch the VAPID public key before the tap.

Once the permission is granted, "the user can manage those permissions per web app in Notifications Settings" ([WebKit](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/)). If the user denies it, the Notifications spec says `requestPermission()` returns `"denied"` without prompting again. The only way back is iOS Settings > Notifications > the app. That re-enable path on iOS is **unverified**, so the prototype should confirm it.

**Silent push and revocation.** "The Web Push API is not an invitation for silent background runtime" ([WebKit, Jun 2022](https://webkit.org/blog/12945/meet-web-push/)). `userVisibleOnly: true` is required, and "violations of the `userVisibleOnly` promise will result in a push subscription being revoked" ([WebKit](https://webkit.org/blog/12945/meet-web-push/)). Apple says: "Present push notifications to the user immediately after your service worker receives them. If you don't, Safari revokes the push notification permission" ([Apple](https://developer.apple.com/documentation/usernotifications/sending-web-push-notifications-in-web-apps-and-browsers.md)). The often-quoted "three strikes" count is **unverified**. Our `push` handler should therefore always call `showNotification`, with a generic fallback, even when the payload fails to parse.

**EU and the Digital Markets Act.** In the iOS 17.4 betas (February 2024), Apple removed Home Screen web apps in the EU and then reversed the change on 1 March 2024. The press reported this at the time ([MacRumors](https://www.macrumors.com/2024/03/01/apple-walks-back-decision-to-disable-eu-web-apps/), a secondary source). Apple's statement has since been taken off its developer site. The current [DMA page](https://developer.apple.com/support/dma-and-apps-in-the-eu/) no longer mentions Home Screen web apps, and the archived statement could not be fetched. That the reversal is still in effect is **unverified from a primary source**, but no Apple source says web apps are restricted in the EU today. Staffer's users are US students, so the practical risk is low.

**Badging.** Home Screen web apps have supported `setAppBadge` and `clearAppBadge` since 16.4. The badge can change "while the user has the web app open in the foreground or while the web app is handling push events in the background — even before permission to display the count has been granted" ([WebKit](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/)). The user controls whether the badge shows in Notification settings. The unread count from #232 is a natural fit.

**Notification options.** For Safari and Safari iOS, BCD lists `actions`, `image`, `badge`, `renotify`, `requireInteraction` and `vibrate` as not supported ([BCD](https://github.com/mdn/browser-compat-data/blob/main/api/ServiceWorkerRegistration.json)). Support for `silent` and `tag` could not be read from BCD. `tag` replacement is reported broken: notifications with the same tag stack instead of replacing each other ([WebKit bug 258922](https://bugs.webkit.org/show_bug.cgi?id=258922), still NEW), including with Declarative Web Push ([319860](https://bugs.webkit.org/show_bug.cgi?id=319860), filed July 2026). The `navigate` option in `showNotification` is listed from Safari 18.5 ([BCD](https://github.com/mdn/browser-compat-data/blob/main/api/ServiceWorkerRegistration.json)). In practice, iOS notifications can use a title, a body, an icon from the manifest, and a click target.

**Declarative Web Push (iOS/iPadOS 18.4, macOS Safari 18.5).** It "allows web developers to request a Web Push subscription and display user visible notifications without requiring an installed service worker" ([WebKit, Mar 2025](https://webkit.org/blog/16535/meet-declarative-web-push/); shipped in [18.4](https://developer.apple.com/documentation/safari-release-notes/safari-18_4-release-notes.md) for Home Screen apps and in [18.5](https://developer.apple.com/documentation/safari-release-notes/safari-18_5-release-notes.md) for macOS). The payload is JSON with the magic key `"web_push": 8030`:

```json
{
  "web_push": 8030,
  "notification": {
    "title": "Signup approved",
    "body": "You're on for Open House, Sat 10:00",
    "navigate": "https://nc-staffer.com/student/inbox/abc",
    "tag": "signup-abc"
  },
  "mutable": false
}
```

Subscriptions go through `window.pushManager` with no service worker needed ([WebKit](https://webkit.org/blog/16535/meet-declarative-web-push/)). If a service worker exists and `mutable` is true, it gets a `push` event and can replace the notification. If it fails to show one "in time, the fallback is used" ([WebKit](https://webkit.org/blog/16535/meet-declarative-web-push/), [Push API spec](https://w3c.github.io/push-api/)). WebKit first read `mutable` from inside `notification`. Safari 26.2 fixed this to read it from the top level, as the spec does ([26.2 notes](https://developer.apple.com/documentation/safari-release-notes/safari-26_2-release-notes.md)). The spec change landed in Push API [PR #385](https://github.com/w3c/push-api/pull/385) in August 2025. App badges were dropped from the spec version, although WebKit's example uses `app_badge`.

Does it remove our service worker dependency? Only on Apple platforms. Chrome and Firefox still need a service worker, and no primary source says they have shipped Declarative Web Push. The payload stays backward compatible: older browsers deliver it to the `push` handler as ordinary JSON. The plan is to send declarative-shaped payloads everywhere and have the service worker read the same fields. Then iOS 18.4+ shows the notification even if the service worker is evicted or slow, and other browsers keep working. A known gap: `pushsubscriptionchange` under Declarative Web Push still needs a service worker ([WebKit bug 294421](https://bugs.webkit.org/show_bug.cgi?id=294421)).

**Focus modes.** "Notifications for Home Screen web apps on iPhone and iPad integrate with Focus" ([WebKit](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/)). iOS uses the manifest `id` "for the purpose of syncing Focus settings across multiple devices" ([WebKit](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/)). Our manifest has no `id`. Add `"id": "/"` before launching push, because changing it later would make iOS treat the app as a different one (**unverified** consequence).

**Subscription survival.** iOS allows several installs of the same site, each with its own identity ([WebKit](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/)). Whether a subscription survives deleting and re-adding the app, clearing website data, or an iOS update is **unverified**. Apple doesn't document it, and open WebKit bugs report subscriptions that go invalid or get "forgotten" ([273063](https://bugs.webkit.org/show_bug.cgi?id=273063), [284111](https://bugs.webkit.org/show_bug.cgi?id=284111), [279277](https://bugs.webkit.org/show_bug.cgi?id=279277)). iOS Safari doesn't fire `pushsubscriptionchange` ([BCD](https://github.com/mdn/browser-compat-data/blob/main/api/ServiceWorkerGlobalScope.json)), so the client should re-check `getSubscription()` on every app open and re-register the endpoint with Convex if it changed.

**Endpoint, limits and headers.** Allow `https://*.push.apple.com`. An Apple Developer account isn't needed ([Apple](https://developer.apple.com/documentation/usernotifications/sending-web-push-notifications-in-web-apps-and-browsers.md)). The endpoints we've seen are on `web.push.apple.com`, but no Apple page names that host (**unverified**), so don't hard-code it. Apple's limits and rules:

- The payload limit is "4 KB".
- `TTL` is required, and APNs stores messages "for 30 days or fewer".
- `Urgency` (`very-low`, `low`, `normal`, `high`) and `Topic` (up to 32 base64url characters) are supported.
- The VAPID `sub` must be a URL or `mailto:`, and `exp` must be no more than a day ahead. "Don't refresh your JWT more frequently than once per hour."

Apple's documented status codes are 201, 400, 403 (authentication), 404 (bad path), 405, 410 ("The device token has expired"), 413, 429 (too many requests to the same device token), 500 and 503. Errors carry a JSON `reason` such as `BadJwtToken`, `VapidPkHashMismatch` or `PayloadTooLarge` ([Apple](https://developer.apple.com/documentation/usernotifications/sending-web-push-notifications-in-web-apps-and-browsers.md)).

**Reliability and known bugs.** These are all open WebKit bugs:

- `tag` coalescing doesn't work ([258922](https://bugs.webkit.org/show_bug.cgi?id=258922), [319860](https://bugs.webkit.org/show_bug.cgi?id=319860)).
- Push stops working, or the endpoint is "forgotten" ([279277](https://bugs.webkit.org/show_bug.cgi?id=279277), [284111](https://bugs.webkit.org/show_bug.cgi?id=284111)).
- Subscriptions go invalid for some users ([273063](https://bugs.webkit.org/show_bug.cgi?id=273063)).
- `notificationclick` doesn't fire ([268797](https://bugs.webkit.org/show_bug.cgi?id=268797)).
- Declarative close and persistence behave inconsistently ([291484](https://bugs.webkit.org/show_bug.cgi?id=291484), [291673](https://bugs.webkit.org/show_bug.cgi?id=291673)).
- Revocations give developers no explanation ([264320](https://bugs.webkit.org/show_bug.cgi?id=264320)).

Delivery latency on APNs isn't documented. The prototype should measure it.

## Android Chrome

**No install needed.** No Chrome source we read limits push to installed apps. BCD lists Chrome Android from version 42 with no install note, while the iOS entry carries a Home Screen note ([BCD](https://github.com/mdn/browser-compat-data/blob/main/api/PushManager.json)). Chrome's docs say "users must grant your site notification permission in order to receive push messages" ([Chrome](https://developer.chrome.com/docs/capabilities/web-apis/badging-api)), and they mention a permission, not an install. That push works in a plain Chrome tab is well established, but we found no single primary sentence stating it (**unverified wording**).

**Android 13+ `POST_NOTIFICATIONS`.** Android 13 added the runtime permission, and new apps' notifications are "off by default" ([Android](https://developer.android.com/develop/ui/views/notifications/notification-permission)). For an installed PWA, Chrome mints a WebAPK, and the notification permission granted to the WebAPK shell "can be delegated to the web origin inside Chrome". On Android T+, Chrome registers the delegation at launch and can query and request notification permission through the WebAPK. "Chrome hands over notifications to the WebAPK to display, so they look like they come from the WebAPK" ([Chromium WebAPK architecture](https://chromium.googlesource.com/chromium/src/+/HEAD/components/webapps/docs/android_architecture.md)). As a result, an installed staffer gets its own entry in Android's app notification settings. In a tab, notifications belong to Chrome. Whether the Android system prompt appears in place of Chrome's site prompt on the first request is **unverified**, so check it on the test phone.

**Channels and categories.** Chrome creates per-site notification channels on Android O and later (**unverified**; no primary source found). The web has no API for choosing a channel or category.

**Quieter UI and abuse enforcement.** Chrome 80 added a quieter prompt for sites with low acceptance rates and for users who often deny. Since Chrome 84, sites with abusive permission requests or notifications are enrolled in it automatically ([New in Chrome 84](https://developer.chrome.com/blog/new-in-chrome-84)). Sites that fail Google's Abusive Notifications report have all notifications blocked ([Google](https://support.google.com/webtools/answer/9799427)). In October 2025 Chrome began revoking permission from sites with "very low user engagement and a high volume of notifications", and installed web apps are excluded ([Google](https://blog.google/chromium/automatic-notification-permission/)). In January 2026 Chrome began rate-limiting disruptive senders to at least 1,000 messages a minute, returning 429 above that ([Chrome](https://developer.chrome.com/blog/web-push-rate-limits), [Google, Aug 2026](https://blog.google/security/the-multi-layered-defenses-that-harden-chrome-against-abusive-notifications/)). At our volume none of this matters if prompts only come from taps.

**Actions, images and badge.** Actions work on Chrome Android, but "on Android 7 and later, the action icons aren't shown". Image guidance is "a width of 450dp". The `badge` icon "is only used in Chrome on Android" ([web.dev](https://web.dev/articles/push-notifications-display-a-notification)), as a monochrome silhouette of about 96×96 px ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/ServiceWorkerRegistration/showNotification)). `requireInteraction` has no effect because Android notifications already stay until dismissed ([web.dev](https://web.dev/articles/push-notifications-notification-behaviour)). We need a monochrome badge PNG, which we don't have yet.

**Badging API.** "On Android, the Badging API is not supported." Android instead shows a badge on the installed app's icon when a notification is unread ([Chrome](https://developer.chrome.com/docs/capabilities/web-apis/badging-api)).

**FCM.** Chrome's endpoints are on `fcm.googleapis.com` ([web.dev](https://web.dev/articles/push-notifications-overview)). We call it with standard VAPID Web Push and need no Firebase project.

**Doze and battery.** For native FCM, normal-priority messages "may be delayed to conserve battery until the device exits doze". High-priority messages can wake the device, but they can be "deprioritized to normal priority" based on 7 days of behaviour, and always when notifications are blocked ([Firebase](https://firebase.google.com/docs/cloud-messaging/android/message-priority)). How the Web Push `Urgency` header maps to FCM priority is **unverified**. Send `Urgency: high` for time-sensitive items such as approvals and shift reminders, and `normal` for the rest.

**Samsung Internet and Firefox Android.** Samsung Internet supports the Push API from 4.0 ([Samsung](https://developer.samsung.com/internet/android/overview.html)) and otherwise follows Chromium in BCD. Its push service is **unverified**. Firefox Android has supported push since 48 and requires a user gesture from 79. It goes through Mozilla's autopush, its `pushsubscriptionchange` is partial ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/PushManager), [BCD](https://github.com/mdn/browser-compat-data/blob/main/api/ServiceWorkerGlobalScope.json)), and it has supported `actions` since 152.

## Desktop

- **Chrome:** push since 42. Badging works for installed apps on Windows and macOS since 81 ([Chrome](https://developer.chrome.com/docs/capabilities/web-apis/badging-api)). "System notifications on macOS don't support images and actions" ([web.dev](https://web.dev/articles/push-notifications-display-a-notification)).
- **Edge:** push since 17. On Windows it delivers through the Windows Push Notification Service ([Edge policy](https://learn.microsoft.com/en-us/deployedge/microsoft-edge-policies/ForceBuiltInPushMessagingClient)), so endpoints aren't FCM. That doesn't matter to a standard VAPID sender, as long as the endpoint isn't hard-coded. Edge recommends asking only "in response to a user action" ([Edge](https://learn.microsoft.com/en-us/microsoft-edge/progressive-web-apps/how-to/notifications-badges)).
- **Firefox:** push since 44, using autopush at `updates.push.services.mozilla.com`. Since 72 the prompt needs "a tap, click, or press a key". Without one, Firefox shows only an icon in the address bar ([Mozilla](https://blog.mozilla.org/futurereleases/2019/11/04/restricting-notification-permission-prompts-in-firefox/)). Autopush accepts a TTL of up to 2,592,000 s (30 days) ([autopush](https://autopush.readthedocs.io/en/latest/http.html), marked obsolete in favour of [autopush-rs](https://mozilla-services.github.io/autopush-rs/)).
- **Safari on macOS:** push since Safari 16 on macOS 13 and works in ordinary tabs, with no install needed. Declarative Web Push arrived in 18.5, and badging since 17 ([BCD](https://github.com/mdn/browser-compat-data/blob/main/api/Navigator.json)). It has the same rules as iOS for silent push and revocation.

## Protocol

**VAPID (RFC 8292).** The server signs an ES256 JWT with `aud` set to the push service origin, `exp` no more than 24 hours ahead, and `sub` as a `mailto:` or `https:` URI. It sends `Authorization: vapid t=<jwt>, k=<public key>` ([RFC 8292](https://www.rfc-editor.org/rfc/rfc8292)). The public key passed to `subscribe()` must match the signing key ([Apple](https://developer.apple.com/documentation/usernotifications/sending-web-push-notifications-in-web-apps-and-browsers.md)). Rotating the key therefore invalidates every subscription, so treat the keys as long-lived. Generate one key pair per Convex deployment, as #132 requires, and store the private key in Convex environment variables. Keep a `vapidPublicKey` column next to each subscription so that a preview key never signs for a production subscription.

**Encryption (RFC 8291).** Use `aes128gcm` with P-256 ECDH against the subscription's `p256dh` key and its 16-byte `auth` secret. "A push service is not required to support more than 4096 octets of payload body", which is at most 3,993 octets of plaintext ([RFC 8291](https://www.rfc-editor.org/rfc/rfc8291)). The older `aesgcm` encoding isn't accepted by Apple ([block65](https://github.com/block65/webcrypto-web-push/blob/master/packages/web-push/README.md)). Keep payloads small: a title, a body, a URL and an inbox item ID.

**Headers (RFC 8030).**

- `TTL` is mandatory, and a missing `TTL` gets a 400.
- `Urgency` is one of `very-low`, `low`, `normal` or `high`, with `normal` as the default.
- `Topic` is up to 32 base64url characters. A new message "replaces any outstanding push message with an identical topic" while it is still undelivered ([RFC 8030](https://www.rfc-editor.org/rfc/rfc8030)).

Topic is the server-side tool for deduplication: use the inbox item ID, so that a schedule changed twice while the phone is offline delivers once. Suggested TTLs are 1 day for approvals and the time until the shift starts for reminders.

**Status codes.**

| Code | Meaning | Action |
|---|---|---|
| 201 | Accepted, not yet delivered ([RFC 8030](https://www.rfc-editor.org/rfc/rfc8030)) | Done |
| 400 | Bad headers or TTL | Log it; this is a bug in our code |
| 401/403 | VAPID JWT missing, invalid, or the key doesn't match ([RFC 8292](https://www.rfc-editor.org/rfc/rfc8292), [Apple](https://developer.apple.com/documentation/usernotifications/sending-web-push-notifications-in-web-apps-and-browsers.md)) | Alert us. Delete the subscription on Apple `VapidPkHashMismatch` |
| 404 | Expired subscription ([RFC 8030 §7.3](https://www.rfc-editor.org/rfc/rfc8030)), or an invalid path on Apple | Delete the subscription |
| 410 | Expired token (Apple, Mozilla autopush, WNS) | Delete the subscription |
| 413 | Payload too large | Bug: shrink the payload |
| 429 | Rate limited; `Retry-After` SHOULD be sent | Retry later with backoff |
| 5xx | Push service error | Retry with backoff |

**Subscription lifecycle.** `pushsubscriptionchange` fires when the browser rotates a subscription. Chrome supports it from 138 (2025), Firefox partially, and macOS Safari from 16. iOS doesn't support it ([BCD](https://github.com/mdn/browser-compat-data/blob/main/api/ServiceWorkerGlobalScope.json)). MDN warns that `fetch()` in the handler fails while offline ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/ServiceWorkerGlobalScope/pushsubscriptionchange_event)). Because of that, and because a Convex mutation needs an auth token the service worker doesn't have, the reliable approach is to reconcile on app open. Call `registration.pushManager.getSubscription()`, compare the endpoint with what Convex has for this device, and upsert it. A `pushsubscriptionchange` handler can POST the new endpoint to an unauthenticated Convex HTTP action as a bonus. That action should match on the old endpoint plus a per-subscription secret.

`PushSubscription.expirationTime` exists ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/PushSubscription/expirationTime)), but it is usually `null`. Treat 404 and 410 responses as the real signal that a subscription has expired.

## Our stack

**A static service worker on the Cloudflare assets binding.** Yes, this works. With `run_worker_first` left at its default of `false`, Cloudflare serves any request that matches a static asset directly. OpenNext says these requests "are intercepted before reaching the worker and are not billed", and `_headers` rules still apply ([Cloudflare](https://developers.cloudflare.com/workers/static-assets/binding/), [OpenNext](https://opennext.js.org/cloudflare/howtos/assets), [billing](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/)). Our `wrangler.jsonc` doesn't set `run_worker_first`. `middleware.ts` only matches `/`, `/admin/*`, `/student/*` and `/api/auth`, so `/sw.js` never reaches it either.

Put the file at `public/sw.js`; OpenNext copies `public/` into `.open-next/assets`, which is **unverified** and should be checked in the build output. Register it with `navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" })`:

- **Scope:** the default scope is the script's directory, so `/sw.js` controls `/` without needing `Service-Worker-Allowed` ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/ServiceWorkerContainer/register)).
- **Caching:** Cloudflare's default `Cache-Control: public, max-age=0, must-revalidate` plus an ETag ([Cloudflare](https://developers.cloudflare.com/workers/static-assets/headers/)) already makes updates prompt. A `public/_headers` file isn't needed unless we want to add `Content-Type` or security headers.

The service worker can't call Convex as the signed-in user, so it shouldn't try. It only shows notifications and handles clicks.

**Sending from Convex.**

| Option | Works? | Notes |
|---|---|---|
| `"use node"` action + `web-push` 4.0.0 | Yes | Imports `node:crypto` (`createECDH('prime256v1')`), `node:https`, `http_ece`, `jws` and `asn1.js`, and sends with `https.request` ([source](https://github.com/web-push-libs/web-push/tree/master/src), [npm](https://registry.npmjs.org/web-push/latest)). Node actions run on Node 24 by default ([Convex](https://docs.convex.dev/functions/runtimes)). `convex.json` already has `externalPackages: ["*"]`, and `convex/schedule/parse.ts` is already a Node action. |
| Default-runtime action + WebCrypto library | **Unverified** | Convex lists `crypto`, `SubtleCrypto` and `fetch` (actions only) ([Convex](https://docs.convex.dev/functions/runtimes)), but whether it supports ECDH and ECDSA on P-256 isn't documented. Worth a 10-minute test in the prototype, because default-runtime actions start faster. |

Flow: the mutation that approves a signup inserts an inbox row and calls `ctx.scheduler.runAfter(0, internal.push.send, { notificationId })`. That scheduling is atomic with the mutation ([Convex](https://docs.convex.dev/scheduling/scheduled-functions)). The action loads the user's subscriptions and sends to each. On 404 or 410 it runs a mutation to delete the subscription. On 429 or 5xx it reschedules itself with backoff, because "actions will be executed at most once" and Convex doesn't retry them ([Convex](https://docs.convex.dev/functions/actions)). The Node action timeout is 10 minutes and memory is 512 MB, both well above what we need.

**Sending from a Cloudflare Worker.** This works too. Workers WebCrypto supports ECDH `deriveBits`, ECDSA on P-256, HKDF and AES-GCM ([Cloudflare](https://developers.cloudflare.com/workers/runtime-apis/web-crypto/)), which is everything RFC 8291 and RFC 8292 need. `@block65/webcrypto-web-push` explicitly supports Workers ([repo](https://github.com/block65/webcrypto-web-push)). But Convex would then have to call the Worker through an authenticated endpoint. That adds a hop and a shared secret, and it moves code into the Next.js Worker bundle that #132 asks us to keep small. There's no reason to do this while Convex can send directly.

**Third-party providers.**

- **FCM used directly** is free ([Firebase pricing](https://firebase.google.com/pricing)). Its web SDK "requires a `firebase-messaging-sw.js` file" and a Firebase project ([Firebase](https://firebase.google.com/docs/cloud-messaging/js/client)). It still routes iOS through APNs, and it adds a Google SDK to the client. Standard Web Push already reaches FCM without any of that.
- **OneSignal** is free up to 10,000 web push subscribers per send. After that it costs $0.004 per web push subscriber on Growth (from $19 a month) ([OneSignal](https://onesignal.com/pricing)). It needs its own service worker ([OneSignal](https://documentation.onesignal.com/docs/web-push-setup)) and doesn't avoid the iOS Home Screen requirement.

Both put student identifiers and notification content on a third party's servers, and both add client SDK weight. Neither solves a problem we have, so stay self-hosted.

**A hand-written service worker or Serwist.** A push-only worker needs about 40 to 60 lines (`push`, `notificationclick`, optionally `pushsubscriptionchange`), has no dependencies, needs no build step, and adds nothing to the app bundle. The client side is a small registration hook.

Serwist is a Workbox fork whose value is precaching and runtime caching, which is the offline half of #132. Its classic `@serwist/next` integration "tied Serwist to webpack's lifecycle". Turbopack, which our dev scripts use and which builds Next 16, needs `@serwist/turbopack` or the newer "configurator" mode. Configurator mode runs `serwist build` with esbuild after `next build` ([Serwist](https://serwist.pages.dev/docs/next/config), [Turbopack guide](https://serwist.pages.dev/docs/next/turbo)). That means new dev dependencies (`@serwist/cli`, `esbuild` and others), a second build step, and caching behaviour to reason about alongside Convex auth. Serwist's runtime size wasn't measured (**unverified**). Revisit it only if the offline work goes ahead.

## UX guidance from the platforms

- **Ask after a user action, never on load.** Apple requires it, Firefox enforces it, Edge recommends it, and Chrome punishes low acceptance with the quiet UI (sources above). #132 already makes this a rule.
- **Show a pre-permission explainer.** Show it in context, for example after a student signs up for an event ("Want a heads-up when an admin approves this?") or in a settings panel inside the #232 inbox. Call `Notification.requestPermission()` and then `subscribe()` only when the user taps "Turn on". A "Not now" answer costs nothing, but a real denial on iOS can only be undone in Settings. This pattern is our synthesis of the gesture rules and the quiet-UI criteria. No platform page we read prescribes a two-step prompt by name.
- **On iOS in a Safari tab, show "Add to Home Screen" instructions** instead of a push toggle, because push can't work there.
- **The inbox is the source of truth.** Pushes can be lost, delivered late, revoked or rate-limited, and the user can turn them off. Every push mirrors an inbox row, and opening the app shows the same item. Set the app badge from the unread count where the Badging API exists.
- **Deduplicate in three layers.** First the inbox, which holds one row per event. Then `Topic` on the server, which collapses undelivered messages. Then `tag` on the device, which replaces notifications already shown, except on iOS, where tag replacement is broken (see the iOS section).
- **Deep-link from the notification.** In `notificationclick`, call `event.notification.close()`, then `clients.matchAll({ type: "window", includeUncontrolled: true })`. If a client exists, call `focus()` and then `navigate(url)` on it (navigate works on Safari 16+). Otherwise call `clients.openWindow(url)` ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/Clients/openWindow), [BCD](https://github.com/mdn/browser-compat-data/blob/main/api/WindowClient.json)). Platform behaviour:
  - **Chrome Android:** `openWindow` may open in the existing standalone window ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/Clients/openWindow)).
  - **iOS:** how a standalone app reacts isn't documented (**unverified**, and see [bug 268797](https://bugs.webkit.org/show_bug.cgi?id=268797)). For Declarative Web Push the `navigate` URL handles this without our code.
  - **All platforms:** deep links must go through `middleware.ts` access checks, so a signed-out tap lands on sign-in.
  - **Clicking a notification doesn't mark its inbox row as read.** It only opens the app. Mark the row read when its screen renders.

## Risks and unknowns to verify in the prototype

The prototype must subscribe on a real iPhone Home Screen app and on Android Chrome, both installed and in a tab. It must then trigger "signup approved" from the admin side, and record latency and anything that breaks behind Cloudflare Access or the preview sign-in forwarder.

1. Does `/sw.js` come straight from assets, without a Worker invocation, on a preview deployment? Check the Workers analytics and `.open-next/assets/sw.js`. Does Cloudflare Access on previews block the service worker fetch or the push click-through?
2. On iOS, does `subscribe()` succeed when called inside a React click handler after `requestPermission()`, or must `subscribe()` come first? Measure latency from the admin click to the banner.
3. On iOS 18.4+, does a declarative payload show correctly with and without the service worker? Does `navigate` open the right route in the standalone app? Does `tag` replace an earlier notification or stack?
4. On iOS, do subscriptions survive an app relaunch, a phone reboot, an iOS point update, and deleting and re-adding the app? What happens to the old endpoint after a reinstall (404, 410 or still 201)?
5. On iOS, what does a denial look like, and how does a user turn notifications back on from Settings?
6. On Android 13+, is the installed WebAPK's prompt the system dialog or Chrome's? Does staffer get its own entry in app notification settings?
7. Does Doze delay delivery with `Urgency: normal` compared with `high`? Test with the screen off for 30 minutes or more.
8. Does a WebCrypto Web Push library run in the default Convex runtime (P-256 ECDH `deriveBits`, ECDSA `sign`)? If not, confirm `web-push` 4.0.0 bundles cleanly as a Node action.
9. Does caching one VAPID JWT per audience, per Apple's once-an-hour guidance, work with `web-push`'s API? It may need hand-built headers through `generateRequestDetails` (**unverified**).
10. Do preview deployments with their own VAPID keys ever see production subscriptions? Check that the per-deployment key column prevents it.
11. Measure the OpenNext upload size with and without the push client code, against #59. The service worker itself is an asset and doesn't count towards the Worker size limit ([OpenNext](https://opennext.js.org/cloudflare)).
12. Is the EU Home Screen web app status still the post-March-2024 one? This is low priority for staffer.

## Prototype results

Throwaway prototype in [#246](https://github.com/chrisgocode/staffer/pull/246), tested on 2026-12-13 on a real iPhone. The app was installed to the Home Screen from the `pr-246` preview, behind Cloudflare Access. Android was not tested because no device was available.

| Check | Result |
|---|---|
| Subscribe from a tap in the Home Screen app | Worked. `subscribe()` was called straight from the click handler, with the VAPID key loaded beforehand. |
| Service worker behind Cloudflare Access | Registered and received pushes after signing in to Access in Safari before installing. |
| Test push from Me → Notifications | Delivered. |
| "Signup approved" with the app closed | Delivered. Two runs took **4.3 s** and **0.7 s** from approval to display, measured from the Convex mutation time to the device clock. |
| Worker upload size | 6,783 → 6,788 KiB (gzip 1,458 → 1,460 KiB), so **+5.4 KiB (+1.6 KiB gzip)**. That's under the 7,670 KiB recorded in #59. `sw.js` is a static asset and doesn't count. |

What the prototype taught us:

- **Trigger from the domain change, not from one mutation.** Approval has two paths: `approvals.approveSignups` for bulk approval and Today's single-request `signups.confirmSignup`. The first build hooked only one, so approving a single request sent nothing. The real feature should queue notifications from one helper per domain change, such as "signup approved", and every path should call it. Seam A tests should cover each path.
- **Undo needs a delayed push.** Today's approve offers Undo, but the push went out straight away, so a student could be told "approved" about a signup that was then undone. Schedule the push to send after the undo window, and cancel the scheduled function (`ctx.scheduler.cancel`) when Undo runs. Alternatively, send only once the inbox row is still valid at send time.
- **Per-deployment keys stored in Convex** made previews work without any setup. Production should keep the VAPID private key in an environment variable instead.

Still unverified, so check these during the follow-up:
- tapping a notification after the Access session expires;
- whether a subscription survives deleting and re-adding the app;
- recovering from a denied permission;
- `tag` stacking;
- Declarative Web Push;
- Android and Doze.

## Follow-up spec outline

**Recommendation: go, push only.** Leave offline mode for later.

- **Architecture:**
  - the #232 inbox table is the source of truth;
  - a `notify(ctx, userId, kind, target)` helper writes the inbox row and schedules a Convex `"use node"` action that sends with `web-push`;
  - a hand-written `public/sw.js` handles only push and click.
- **Schema:**
  - `notifications` for the inbox, with user, kind, target, read time and created time;
  - `pushSubscriptions`, with user, endpoint, keys, created time and last success;
  - per-user notification preferences, by kind.
- **Triggers, in order:**
  1. signup approved or rejected, to the student, sent after the undo window;
  2. new pending signup, to event managers, batched;
  3. schedule published or changed, to affected students;
  4. coverage offers from #232;
  5. shift reminders, later and only if wanted, because they need projected shift dates and a scheduler.
- **Client:**
  - a pre-permission explainer in Me → Notifications, shown only in the Home Screen app on iOS;
  - re-sync the subscription on every app open;
  - an unread badge with `setAppBadge`.
- **Size:** about 5 KiB of Worker code. Expect a medium-sized change: one schema migration, two Convex modules, the service worker, one settings section, and hooks into four to five mutations.

## Sources

Apple and WebKit
- [Sending web push notifications in web apps and browsers](https://developer.apple.com/documentation/usernotifications/sending-web-push-notifications-in-web-apps-and-browsers.md)
- [Web Push for Web Apps on iOS and iPadOS (Feb 2023)](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/)
- [Meet Web Push (Jun 2022)](https://webkit.org/blog/12945/meet-web-push/)
- [Meet Declarative Web Push (Mar 2025)](https://webkit.org/blog/16535/meet-declarative-web-push/)
- [WebKit Features in Safari 18.4](https://webkit.org/blog/16574/webkit-features-in-safari-18-4/), [Safari 26.0](https://webkit.org/blog/17333/webkit-features-in-safari-26-0/)
- Safari release notes: [18.4](https://developer.apple.com/documentation/safari-release-notes/safari-18_4-release-notes.md), [18.5](https://developer.apple.com/documentation/safari-release-notes/safari-18_5-release-notes.md), [26.0](https://developer.apple.com/documentation/safari-release-notes/safari-26-release-notes.md), [26.2](https://developer.apple.com/documentation/safari-release-notes/safari-26_2-release-notes.md), [26.4](https://developer.apple.com/documentation/safari-release-notes/safari-26_4-release-notes.md), [26.5](https://developer.apple.com/documentation/safari-release-notes/safari-26_5-release-notes.md)
- [Apple DMA and apps in the EU](https://developer.apple.com/support/dma-and-apps-in-the-eu/)
- WebKit bugs: [258922](https://bugs.webkit.org/show_bug.cgi?id=258922), [319860](https://bugs.webkit.org/show_bug.cgi?id=319860), [294421](https://bugs.webkit.org/show_bug.cgi?id=294421), [264320](https://bugs.webkit.org/show_bug.cgi?id=264320), [273063](https://bugs.webkit.org/show_bug.cgi?id=273063), [279277](https://bugs.webkit.org/show_bug.cgi?id=279277), [284111](https://bugs.webkit.org/show_bug.cgi?id=284111), [268797](https://bugs.webkit.org/show_bug.cgi?id=268797), [291484](https://bugs.webkit.org/show_bug.cgi?id=291484), [291673](https://bugs.webkit.org/show_bug.cgi?id=291673)

Google, Chrome and Android
- [Badging API](https://developer.chrome.com/docs/capabilities/web-apis/badging-api)
- [Web push rate limits (Jan 2026)](https://developer.chrome.com/blog/web-push-rate-limits)
- [New in Chrome 84](https://developer.chrome.com/blog/new-in-chrome-84)
- [Automatic notification permission revocation (Oct 2025)](https://blog.google/chromium/automatic-notification-permission/)
- [Defenses against abusive notifications (Aug 2026)](https://blog.google/security/the-multi-layered-defenses-that-harden-chrome-against-abusive-notifications/)
- [Abusive notifications enforcement](https://support.google.com/webtools/answer/9799427)
- [Android WebAPK architecture](https://chromium.googlesource.com/chromium/src/+/HEAD/components/webapps/docs/android_architecture.md)
- [Android notification runtime permission](https://developer.android.com/develop/ui/views/notifications/notification-permission)
- [FCM message priority](https://firebase.google.com/docs/cloud-messaging/android/message-priority), [FCM JS client](https://firebase.google.com/docs/cloud-messaging/js/client), [Firebase pricing](https://firebase.google.com/pricing)
- web.dev: [overview](https://web.dev/articles/push-notifications-overview), [protocol](https://web.dev/articles/push-notifications-web-push-protocol), [display](https://web.dev/articles/push-notifications-display-a-notification), [behaviour](https://web.dev/articles/push-notifications-notification-behaviour)

Specs, MDN and other browsers
- [RFC 8030](https://www.rfc-editor.org/rfc/rfc8030), [RFC 8291](https://www.rfc-editor.org/rfc/rfc8291), [RFC 8292](https://www.rfc-editor.org/rfc/rfc8292)
- [Push API spec](https://w3c.github.io/push-api/), [PR #385 Declarative Web Push](https://github.com/w3c/push-api/pull/385), [Service Workers spec](https://w3c.github.io/ServiceWorker/)
- MDN: [Push API](https://developer.mozilla.org/en-US/docs/Web/API/Push_API), [PushManager](https://developer.mozilla.org/en-US/docs/Web/API/PushManager), [pushsubscriptionchange](https://developer.mozilla.org/en-US/docs/Web/API/ServiceWorkerGlobalScope/pushsubscriptionchange_event), [showNotification](https://developer.mozilla.org/en-US/docs/Web/API/ServiceWorkerRegistration/showNotification), [setAppBadge](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/setAppBadge), [openWindow](https://developer.mozilla.org/en-US/docs/Web/API/Clients/openWindow), [register](https://developer.mozilla.org/en-US/docs/Web/API/ServiceWorkerContainer/register), [Service-Worker-Allowed](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Service-Worker-Allowed), [expirationTime](https://developer.mozilla.org/en-US/docs/Web/API/PushSubscription/expirationTime)
- MDN browser-compat-data: [PushManager](https://github.com/mdn/browser-compat-data/blob/main/api/PushManager.json), [ServiceWorkerGlobalScope](https://github.com/mdn/browser-compat-data/blob/main/api/ServiceWorkerGlobalScope.json), [ServiceWorkerRegistration](https://github.com/mdn/browser-compat-data/blob/main/api/ServiceWorkerRegistration.json), [Navigator](https://github.com/mdn/browser-compat-data/blob/main/api/Navigator.json), [WindowClient](https://github.com/mdn/browser-compat-data/blob/main/api/WindowClient.json), [PushSubscription](https://github.com/mdn/browser-compat-data/blob/main/api/PushSubscription.json)
- Mozilla: [notification prompt restriction (Firefox 72)](https://blog.mozilla.org/futurereleases/2019/11/04/restricting-notification-permission-prompts-in-firefox/), [autopush HTTP API (obsolete)](https://autopush.readthedocs.io/en/latest/http.html), [autopush-rs](https://mozilla-services.github.io/autopush-rs/)
- Microsoft: [Edge PWA notifications and badges](https://learn.microsoft.com/en-us/microsoft-edge/progressive-web-apps/how-to/notifications-badges), [ForceBuiltInPushMessagingClient](https://learn.microsoft.com/en-us/deployedge/microsoft-edge-policies/ForceBuiltInPushMessagingClient)
- [Samsung Internet for Android overview](https://developer.samsung.com/internet/android/overview.html)

Stack and libraries
- Cloudflare: [static assets binding](https://developers.cloudflare.com/workers/static-assets/binding/), [headers](https://developers.cloudflare.com/workers/static-assets/headers/), [billing](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/), [Web Crypto](https://developers.cloudflare.com/workers/runtime-apis/web-crypto/)
- OpenNext: [Cloudflare](https://opennext.js.org/cloudflare), [static assets](https://opennext.js.org/cloudflare/howtos/assets)
- Convex: [runtimes](https://docs.convex.dev/functions/runtimes), [actions](https://docs.convex.dev/functions/actions), [scheduled functions](https://docs.convex.dev/scheduling/scheduled-functions)
- [web-push source](https://github.com/web-push-libs/web-push), [npm latest](https://registry.npmjs.org/web-push/latest)
- [@block65/webcrypto-web-push](https://github.com/block65/webcrypto-web-push)
- Serwist: [Next config](https://serwist.pages.dev/docs/next/config), [Turbopack](https://serwist.pages.dev/docs/next/turbo), [repo](https://github.com/serwist/serwist)
- OneSignal: [pricing](https://onesignal.com/pricing), [web push setup](https://documentation.onesignal.com/docs/web-push-setup)
- Secondary, for the 2024 EU reversal only: [MacRumors](https://www.macrumors.com/2024/03/01/apple-walks-back-decision-to-disable-eu-web-apps/)
