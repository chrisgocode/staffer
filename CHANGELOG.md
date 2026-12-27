# Changelog

## [1.2.1](https://github.com/chrisgocode/staffer/compare/v1.2.0...v1.2.1) (2026-12-27)


### Bug Fixes

* **app:** keep an update notice that appears as the last one closes ([#336](https://github.com/chrisgocode/staffer/issues/336)) ([c137cfa](https://github.com/chrisgocode/staffer/commit/c137cfa6beb08afb4967961ac86fcc047336b2c6))
* **app:** keep the page when one section fails to load ([#335](https://github.com/chrisgocode/staffer/issues/335)) ([ceae3d2](https://github.com/chrisgocode/staffer/commit/ceae3d285a678b29d8dd9c5fccc8e04851681f55))

## [1.2.0](https://github.com/chrisgocode/staffer/compare/v1.1.3...v1.2.0) (2026-12-27)


### Features

* **schedule:** add coverage targets, editing shortcuts and fullscreen (P2) ([#295](https://github.com/chrisgocode/staffer/issues/295)) ([b743dbb](https://github.com/chrisgocode/staffer/commit/b743dbb72c5727c3a657609aececa08a29fd241f))
* **schedule:** expand the week and simplify staff and shift labels (P0) ([#291](https://github.com/chrisgocode/staffer/issues/291)) ([e5cb0b0](https://github.com/chrisgocode/staffer/commit/e5cb0b06852962842109c72ac82d0b32a888cfbc))
* **schedule:** highlight availability and open detailed desktop views (P1) ([#292](https://github.com/chrisgocode/staffer/issues/292)) ([f28550e](https://github.com/chrisgocode/staffer/commit/f28550e54fd8b1f49afbe3697eca379d7968556a))
* **schedule:** make FullCalendar the desktop Week and Day editor ([#296](https://github.com/chrisgocode/staffer/issues/296)) ([c0af905](https://github.com/chrisgocode/staffer/commit/c0af905dadf332c6189fc647be22c8068c469d73))


### Bug Fixes

* **e2e:** stop the dev server when a local browser test run times out ([#306](https://github.com/chrisgocode/staffer/issues/306)) ([97858ed](https://github.com/chrisgocode/staffer/commit/97858edad36842ae274d35073628b3831e2741de))
* **schedule:** refuse a save only for the shifts it adds or moves ([#326](https://github.com/chrisgocode/staffer/issues/326)) ([d035c42](https://github.com/chrisgocode/staffer/commit/d035c42cc7a8b5d6823c6d5d29da6fd901f687dc))
* **schedule:** stop late and early classes crashing the phone Day view ([#325](https://github.com/chrisgocode/staffer/issues/325)) ([920bb71](https://github.com/chrisgocode/staffer/commit/920bb71a59ff4f61e17e062d41f376a2c3f3d488))


### Performance Improvements

* **analytics:** skip the unused surveys download ([#324](https://github.com/chrisgocode/staffer/issues/324)) ([efc4dde](https://github.com/chrisgocode/staffer/commit/efc4dde96aa7a7908a27d4eab78d0253d3547e43))
* **app:** let browsers keep hashed static files ([#319](https://github.com/chrisgocode/staffer/issues/319)) ([d1a3735](https://github.com/chrisgocode/staffer/commit/d1a373597272172afc94de735b859385e30841c0))
* **app:** switch tabs instantly by keeping live data and prefetching pages ([#309](https://github.com/chrisgocode/staffer/issues/309)) ([57b9b22](https://github.com/chrisgocode/staffer/commit/57b9b221d65cd7e4951725f278fd57f46416f428))
* **calendar:** answer a calendar feed poll with one database query ([#316](https://github.com/chrisgocode/staffer/issues/316)) ([58d2cfa](https://github.com/chrisgocode/staffer/commit/58d2cfa1abe2ceaa1ffefec0dfbc136605a7f120))
* **coverage:** load each volunteer's own shifts instead of the whole roster ([#307](https://github.com/chrisgocode/staffer/issues/307)) ([c33c780](https://github.com/chrisgocode/staffer/commit/c33c78015dddaaa7191646e5ad286dc1d9d0dc56))
* **e2e:** run local browser tests against a production build ([#313](https://github.com/chrisgocode/staffer/issues/313)) ([7fd6747](https://github.com/chrisgocode/staffer/commit/7fd6747268b7c8f370b56f7edb89c63af8b6ddc5))
* **events:** count pending signups with one query on the Events screen ([#327](https://github.com/chrisgocode/staffer/issues/327)) ([a4eee44](https://github.com/chrisgocode/staffer/commit/a4eee44e40aca562f7af92923fb05b181b55e818))
* **events:** load a student's past events only when they look back ([#331](https://github.com/chrisgocode/staffer/issues/331)) ([e5b4a6f](https://github.com/chrisgocode/staffer/commit/e5b4a6fbd9bf8d89db7dc915ade90e66386a54a2))
* **events:** load one event on the event page instead of all of them ([#315](https://github.com/chrisgocode/staffer/issues/315)) ([1e0c82c](https://github.com/chrisgocode/staffer/commit/1e0c82c636e3b134f199cf3e09b3fc0908fa574d))
* **people:** re-render only the person that changed ([#332](https://github.com/chrisgocode/staffer/issues/332)) ([2d38605](https://github.com/chrisgocode/staffer/commit/2d386053ce8c6e9baa7a7af9cfc4fbb260789a75))
* **schedule:** read each person once when loading a schedule ([#321](https://github.com/chrisgocode/staffer/issues/321)) ([cf601d9](https://github.com/chrisgocode/staffer/commit/cf601d9b6999124c973bacb813433a222040b91e))
* **schedule:** stop draft saves from reloading every open schedule ([#322](https://github.com/chrisgocode/staffer/issues/322)) ([735edf0](https://github.com/chrisgocode/staffer/commit/735edf0726ea7a3174b72065ed98c45869c67941))


### Dependencies

* bump @posthog/convex from 2.4.1 to 3.1.0 ([#301](https://github.com/chrisgocode/staffer/issues/301)) ([d1741a8](https://github.com/chrisgocode/staffer/commit/d1741a8e89734fa41bf37edfd6bed7cf79efc068))
* bump googleapis/release-please-action ([#297](https://github.com/chrisgocode/staffer/issues/297)) ([a37d232](https://github.com/chrisgocode/staffer/commit/a37d2327cca8f1678ffca39d3a1806d4cdb8a227))
* bump motion from 14.14.0 to 15.0.2 ([#300](https://github.com/chrisgocode/staffer/issues/300)) ([672e078](https://github.com/chrisgocode/staffer/commit/672e0783d47915a88496a77bba778ac5f543ebdd))
* bump posthog-node from 5.74.0 to 6.9.0 ([#302](https://github.com/chrisgocode/staffer/issues/302)) ([2838440](https://github.com/chrisgocode/staffer/commit/2838440b6b8cfc4581d162e328d90751904339f1))
* bump the holiday-scraper-minor-and-patch group ([#298](https://github.com/chrisgocode/staffer/issues/298)) ([c3d48d2](https://github.com/chrisgocode/staffer/commit/c3d48d2c32c13e13362696ddfb77399593b8320f))
* bump the minor-and-patch group across 1 directory with 52 updates ([#333](https://github.com/chrisgocode/staffer/issues/333)) ([bbc8baf](https://github.com/chrisgocode/staffer/commit/bbc8baff21f1e486ae3f4d39227b53d8b8629558))

## [1.1.3](https://github.com/chrisgocode/staffer/compare/v1.1.2...v1.1.3) (2026-12-17)


### Bug Fixes

* **deps:** upgrade @convex-dev/auth to 0.0.99 ([#288](https://github.com/chrisgocode/staffer/issues/288)) ([7eabdbb](https://github.com/chrisgocode/staffer/commit/7eabdbbf4d354b5a88dd5c2470bf99b173c0c2ef))

## [1.1.2](https://github.com/chrisgocode/staffer/compare/v1.1.1...v1.1.2) (2026-12-16)


### Bug Fixes

* **convex:** bundle @posthog/convex into Node actions ([#286](https://github.com/chrisgocode/staffer/issues/286)) ([dc5cfcf](https://github.com/chrisgocode/staffer/commit/dc5cfcfcb14aad0c19da281015acd17c75012901))

## [1.1.1](https://github.com/chrisgocode/staffer/compare/v1.1.0...v1.1.1) (2026-12-16)


### Bug Fixes

* **deploy:** stop setting Convex env vars the deploy key can't write ([#284](https://github.com/chrisgocode/staffer/issues/284)) ([c054f6d](https://github.com/chrisgocode/staffer/commit/c054f6db65c124f9224be7f06a05b04b28f09b07))

## [1.1.0](https://github.com/chrisgocode/staffer/compare/v1.0.1...v1.1.0) (2026-12-16)


### Features

* **deploy:** smart placement, source maps and one-click Worker rollback ([#280](https://github.com/chrisgocode/staffer/issues/280)) ([71331d8](https://github.com/chrisgocode/staffer/commit/71331d8532cd2322409aa02a244f2139bac50ff3))
* **observability:** report errors and feature usage to PostHog ([#282](https://github.com/chrisgocode/staffer/issues/282)) ([8645204](https://github.com/chrisgocode/staffer/commit/86452042923e5b522658115a91979b30b6f2ef9b))

## [1.0.1](https://github.com/chrisgocode/staffer/compare/v1.0.0...v1.0.1) (2026-12-15)


### Bug Fixes

* **schedule:** serve class schedule PDFs only to their signed-in owner ([#278](https://github.com/chrisgocode/staffer/issues/278)) ([b32a0f1](https://github.com/chrisgocode/staffer/commit/b32a0f14c5ee09a40c25a86685c5c63df6e08c47))

## [1.0.0](https://github.com/chrisgocode/staffer/compare/v0.3.0...v1.0.0) (2026-12-15)


### Features

* Pocket+ redesign for students, event managers and admins ([#225](https://github.com/chrisgocode/staffer/issues/225)) ([394368e](https://github.com/chrisgocode/staffer/commit/394368e56e7d2d396276ca4b923ed71e4a403a87))


### Dependencies

* bump actions/setup-node ([#160](https://github.com/chrisgocode/staffer/issues/160)) ([c357e37](https://github.com/chrisgocode/staffer/commit/c357e379a4d273c272420fc90ecb92f7b8352b5a))
* bump the holiday-scraper-minor-and-patch group ([#161](https://github.com/chrisgocode/staffer/issues/161)) ([1d517b6](https://github.com/chrisgocode/staffer/commit/1d517b6376f3916d6cc9a79e3faea923f3a760ea))
* bump the minor-and-patch group across 1 directory with 38 updates ([#263](https://github.com/chrisgocode/staffer/issues/263)) ([d669b5d](https://github.com/chrisgocode/staffer/commit/d669b5d49257638ef4366c47325e7bf61542cd5f))

## [0.3.0](https://github.com/chrisgocode/staffer/compare/v0.2.4...v0.3.0) (2026-12-15)


### chore

* release 0.3.0 ([#271](https://github.com/chrisgocode/staffer/issues/271)) ([68b263a](https://github.com/chrisgocode/staffer/commit/68b263a158620433c8057ac9738d3f7517d34b54))


### Features

* deploy production to Cloudflare Workers at nc-staffer.com ([#140](https://github.com/chrisgocode/staffer/issues/140)) ([4ec27e0](https://github.com/chrisgocode/staffer/commit/4ec27e0dfecf33ce1c4b7c3aa959073127da021a)), closes [#75](https://github.com/chrisgocode/staffer/issues/75)


### Performance Improvements

* **e2e:** run local browser tests through one command that queues and cleans up ([#252](https://github.com/chrisgocode/staffer/issues/252)) ([f2c8479](https://github.com/chrisgocode/staffer/commit/f2c84793f9048b1e24a295e27bdc1c82044255c6))

## [0.2.4](https://github.com/chrisgocode/staffer/compare/v0.2.3...v0.2.4) (2026-12-10)


### Dependencies

* bump the holiday-scraper-minor-and-patch group across 1 directory with 2 updates ([#109](https://github.com/chrisgocode/staffer/issues/109)) ([77f60cc](https://github.com/chrisgocode/staffer/commit/77f60cc3e84bb750a2d62c8134059e32b940b402))

## [0.2.3](https://github.com/chrisgocode/staffer/compare/v0.2.2...v0.2.3) (2026-12-10)


### Features

* store the schedule upload as one explicit state on users ([#125](https://github.com/chrisgocode/staffer/issues/125)) ([b583cf1](https://github.com/chrisgocode/staffer/commit/b583cf10f84b3ab7942b7b57198354650fffdd6d))

## [0.2.2](https://github.com/chrisgocode/staffer/compare/v0.2.1...v0.2.2) (2026-12-10)


### Bug Fixes

* **access:** one access state and redirect table for every page ([#123](https://github.com/chrisgocode/staffer/issues/123)) ([5a7b190](https://github.com/chrisgocode/staffer/commit/5a7b19014cf6e40371aecb665f4b556c77ab0855))
* **signups:** accept up to two timeslots and model the event dialog's mode explicitly ([#130](https://github.com/chrisgocode/staffer/issues/130)) ([1dbacde](https://github.com/chrisgocode/staffer/commit/1dbacde31c2ef1e0637b95f07fd83d18f551959d))
* **signups:** enforce past-event and missing-event rules on signup transitions ([#127](https://github.com/chrisgocode/staffer/issues/127)) ([3d224af](https://github.com/chrisgocode/staffer/commit/3d224af622cc0130beb9fb1f0dcf5c758d45b246)), closes [#115](https://github.com/chrisgocode/staffer/issues/115)

## [0.2.1](https://github.com/chrisgocode/staffer/compare/v0.2.0...v0.2.1) (2026-12-10)


### Features

* **access:** make the access grant lifecycle explicit and drop the env-list rollout ([#126](https://github.com/chrisgocode/staffer/issues/126)) ([a7ee7e5](https://github.com/chrisgocode/staffer/commit/a7ee7e5fa1717a56abe75cb7404472179dd54e34))
* **holiday-scraper:** close the failure and drift issues when a run succeeds ([#121](https://github.com/chrisgocode/staffer/issues/121)) ([fb3a5a4](https://github.com/chrisgocode/staffer/commit/fb3a5a448701c33dc96ae1d1264a9cda87b852c1))
* **preview:** deploy PR previews to Cloudflare Workers behind Access ([#138](https://github.com/chrisgocode/staffer/issues/138)) ([20345e2](https://github.com/chrisgocode/staffer/commit/20345e2126bb369b878b7bd2cbd3fbbf1f5c4e02))
* **preview:** one-click demo accounts on previews ([#136](https://github.com/chrisgocode/staffer/issues/136)) ([44b7684](https://github.com/chrisgocode/staffer/commit/44b7684e4610777797be49efdac30af788132ceb)), closes [#135](https://github.com/chrisgocode/staffer/issues/135)


### Bug Fixes

* **events:** decide upcoming vs past with one New York definition ([#122](https://github.com/chrisgocode/staffer/issues/122)) ([96285d0](https://github.com/chrisgocode/staffer/commit/96285d0401e3e7f89dc29dec9894555f6f889a2b)), closes [#114](https://github.com/chrisgocode/staffer/issues/114)

## [0.2.0](https://github.com/chrisgocode/staffer/compare/v0.1.2...v0.2.0) (2026-12-08)


### Features

* build and run the frontend as a Cloudflare Worker ([#77](https://github.com/chrisgocode/staffer/issues/77)) ([6eb73ba](https://github.com/chrisgocode/staffer/commit/6eb73ba6dc1789307a4e7869a09d517728f60694)), closes [#73](https://github.com/chrisgocode/staffer/issues/73)
* forward Google sign-in on PR previews through production Convex ([#103](https://github.com/chrisgocode/staffer/issues/103)) ([b70d13f](https://github.com/chrisgocode/staffer/commit/b70d13f5683e9eac2bb59e5a80c9afe50dbbdf26))
* **holiday-scraper:** persist Workers logs to the Cloudflare dashboard ([#110](https://github.com/chrisgocode/staffer/issues/110)) ([393ef7f](https://github.com/chrisgocode/staffer/commit/393ef7f50b1cf67d3b8a62a740b366a1e2432f71))
* **holiday-scraper:** run weekly, upload to Convex, and open issues on failure ([#102](https://github.com/chrisgocode/staffer/issues/102)) ([c58e1b1](https://github.com/chrisgocode/staffer/commit/c58e1b195a89811e2de1543c424f287f6db2651d))
* **holiday-scraper:** Worker package that parses and validates BU's calendar ([#78](https://github.com/chrisgocode/staffer/issues/78)) ([ca26e73](https://github.com/chrisgocode/staffer/commit/ca26e73dca069b24cbdf258ca0b69c6c7f0ff28f)), closes [#71](https://github.com/chrisgocode/staffer/issues/71)


### Bug Fixes

* close event capacity, shift validation, and calendar feed bugs ([#83](https://github.com/chrisgocode/staffer/issues/83)) ([f45b42a](https://github.com/chrisgocode/staffer/commit/f45b42aec7f4bcef7785e708436d45e54e2d4971))
* derive event capacity from signups and validate event input ([#95](https://github.com/chrisgocode/staffer/issues/95)) ([d2ab67e](https://github.com/chrisgocode/staffer/commit/d2ab67ec42255cc68ea846fa2d758409bcf53795))
* guard uploaded files and keep schedules until a new PDF parses ([#96](https://github.com/chrisgocode/staffer/issues/96)) ([c5213aa](https://github.com/chrisgocode/staffer/commit/c5213aad1d4728fefcb6de4a219cc2d06f66c7de))
* harden the calendar feed against injected lines and spec violations ([#98](https://github.com/chrisgocode/staffer/issues/98)) ([0f74017](https://github.com/chrisgocode/staffer/commit/0f7401764f60dd09f66839f1768ca553395a9020))
* make class conflicts semester-aware and share one conflict module ([#99](https://github.com/chrisgocode/staffer/issues/99)) ([b967c4c](https://github.com/chrisgocode/staffer/commit/b967c4c2d5e50b280715fe7ea0fdd68ba9f73736))
* protect nested pages in middleware and keep chosen names on sign-in ([#97](https://github.com/chrisgocode/staffer/issues/97)) ([1b3348f](https://github.com/chrisgocode/staffer/commit/1b3348f66e31080a4fb73014a10277b1b2eaacb0))
* run lint under TypeScript 7 and adopt oxlint 1.97 rules ([#107](https://github.com/chrisgocode/staffer/issues/107)) ([5755804](https://github.com/chrisgocode/staffer/commit/57558049fbeed3673aad0243799e4f8992e9fba5))


### Dependencies

* bump @convex-dev/auth to 0.0.96 ([#76](https://github.com/chrisgocode/staffer/issues/76)) ([d9b8997](https://github.com/chrisgocode/staffer/commit/d9b8997c0aa57b70aae8257c37e2aae2447c1c12)), closes [#69](https://github.com/chrisgocode/staffer/issues/69)
* bump @convex-dev/eslint-plugin from 5.0.1 to 6.0.0 ([#86](https://github.com/chrisgocode/staffer/issues/86)) ([76be95b](https://github.com/chrisgocode/staffer/commit/76be95b0e8140e263ae65ba382750beecfc02f90))
* bump @vercel/analytics from 1.3.1 to 2.0.1 ([#89](https://github.com/chrisgocode/staffer/issues/89)) ([66448af](https://github.com/chrisgocode/staffer/commit/66448afce49b2f8f8db2c837e481cbad0c4dc5e2))
* bump @vercel/speed-insights from 1.2.0 to 2.1.1 ([#88](https://github.com/chrisgocode/staffer/issues/88)) ([a7a70f4](https://github.com/chrisgocode/staffer/commit/a7a70f4834ad883520a0816ec0ed34b1b3185bcb))
* bump react-day-picker from 9.8.0 to 10.0.2 ([#91](https://github.com/chrisgocode/staffer/issues/91)) ([7500e4a](https://github.com/chrisgocode/staffer/commit/7500e4a39044ac1411d4ae62b645b70f8675db5b))
* bump react-resizable-panels from 2.1.9 to 4.27.0 ([#92](https://github.com/chrisgocode/staffer/issues/92)) ([8aef869](https://github.com/chrisgocode/staffer/commit/8aef86966f092e297f1d713870ac71ac374731e3))
* bump recharts from 2.15.4 to 3.11.1 ([#87](https://github.com/chrisgocode/staffer/issues/87)) ([411799d](https://github.com/chrisgocode/staffer/commit/411799da94b7ab3cfa3f51cf96c68f3803983ea8))
* bump the holiday-scraper-minor-and-patch group ([#100](https://github.com/chrisgocode/staffer/issues/100)) ([822b028](https://github.com/chrisgocode/staffer/commit/822b028bdd59afbc589f619ccaeca5125dd4cbc8))
* bump the minor-and-patch group across 1 directory with 5 updates ([#108](https://github.com/chrisgocode/staffer/issues/108)) ([a4a2f8a](https://github.com/chrisgocode/staffer/commit/a4a2f8a36ef50b6663366ca37d0b05aa3dcf156c))
* bump typescript from 5.9.3 to 7.0.2 ([#93](https://github.com/chrisgocode/staffer/issues/93)) ([9058cd7](https://github.com/chrisgocode/staffer/commit/9058cd74ce0f27a0a7bf59a3cace44e9a98d9950))
* bump typescript from 5.9.3 to 7.0.2 in /holiday-scraper ([#101](https://github.com/chrisgocode/staffer/issues/101)) ([197ed59](https://github.com/chrisgocode/staffer/commit/197ed59da34ea07b566f5c40419ea66dbf3d4e9b))
* bump vaul from 0.9.9 to 1.1.2 ([#90](https://github.com/chrisgocode/staffer/issues/90)) ([48cc3bf](https://github.com/chrisgocode/staffer/commit/48cc3bf761c94104f280c38cff91cd704f73748a))

## [0.1.2](https://github.com/chrisgocode/staffer/compare/v0.1.1...v0.1.2) (2026-12-03)


### Dependencies

* bump @convex-dev/auth to 0.0.95 (GHSA-c3rg-jwq9-3233) ([#60](https://github.com/chrisgocode/staffer/issues/60)) ([46de668](https://github.com/chrisgocode/staffer/commit/46de668ca24637bfe6460029a4816f054c2518b8))
* bump zod to 4.6.7 (GHSA-mrhx-c7xc-m3w5) ([#61](https://github.com/chrisgocode/staffer/issues/61)) ([61b7dd5](https://github.com/chrisgocode/staffer/commit/61b7dd5446fe5da3571e9cc368f76afaa3f9b7b7))

## [0.1.1](https://github.com/chrisgocode/staffer/compare/v0.1.0...v0.1.1) (2026-12-02)


### Dependencies

* batch the open Dependabot updates, including Next 16 and eslint 10 ([#43](https://github.com/chrisgocode/staffer/issues/43)) ([29a292c](https://github.com/chrisgocode/staffer/commit/29a292cca6bb86ee91cf077a0c8c54616f1a9f6b))
* bump certifi from 2025.11.12 to 2026.10.18 in /parser ([#25](https://github.com/chrisgocode/staffer/issues/25)) ([0f7fedd](https://github.com/chrisgocode/staffer/commit/0f7feddd33d98303d9f1b3a0c188ad6d48d6297a))
* bump idna from 3.11 to 3.15 in /parser ([#24](https://github.com/chrisgocode/staffer/issues/24)) ([8843999](https://github.com/chrisgocode/staffer/commit/8843999839b99b9912e5fe80ffbe0ce4c733a6f7))
* bump soupsieve from 2.8 to 4.0 in /parser ([#23](https://github.com/chrisgocode/staffer/issues/23)) ([d5672e0](https://github.com/chrisgocode/staffer/commit/d5672e05e16cffae755f166d80a2b9a9f991b30b))
* bump the parser-minor-and-patch group in /parser with 3 updates ([#41](https://github.com/chrisgocode/staffer/issues/41)) ([fca46e8](https://github.com/chrisgocode/staffer/commit/fca46e8e6a6ef902564e1bd3fbd884795ee71c94))
* bump urllib3 from 2.5.0 to 2.8.0 in /parser ([#26](https://github.com/chrisgocode/staffer/issues/26)) ([ae42997](https://github.com/chrisgocode/staffer/commit/ae429971e87275108c0d435383272156398e8a7f))

## [0.1.0](https://github.com/chrisgocode/staffer/compare/v0.1.0...v0.1.0) (2026-12-02)


### ci

* prefix Dependabot commits with deps ([#38](https://github.com/chrisgocode/staffer/issues/38)) ([76e5bf8](https://github.com/chrisgocode/staffer/commit/76e5bf835e47f751690d3cb92c2e0c26f8dd9679))
