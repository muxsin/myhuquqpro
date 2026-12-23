# Front map (`front/`)

Layers and rules: [architecture/frontend.md](../architecture/frontend.md). Paths relative to `front/`.

## Project

| Path | Purpose |
| --- | --- |
| `package.json` | Next 16.5, React 19, next-intl, TanStack Query, Zod, socket.io-client, Tailwind v4, shadcn/Radix, jspdf, @fontsource/geologica; scripts `dev`, `build`, `analyze`, `start`, `typecheck`, `lint`, `lint:files`, `test`, `test:watch`, `test:coverage`, `test:e2e`, `lhci` |
| `next.config.ts` | `output: 'standalone'`, `poweredByHeader: false`, `optimizePackageImports`, `@next/bundle-analyzer`, `images.remotePatterns` (`i.ytimg.com`), security headers + `max-age=86400` on static public assets, `beforeFiles` `/api/:path*` rewrite -> `API_INTERNAL_URL`, `afterFiles` `/:slug.html` -> `/uz/landing/:slug`, `redirects()`, `next-intl` plugin |
| `proxy.ts` | Next 16 proxy (`proxy.test.ts`): `next-intl` routing (skipped for `*.html`, matcher skips static/metadata files) and per-request nonce + `Content-Security-Policy` |
| `tsconfig.json` / `postcss.config.mjs` | Strict TS (`noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `@/*` -> `./src/*`); `@tailwindcss/postcss` |
| `eslint.config.js` | Next core-web-vitals + TS, `boundaries` FSD layer/index rules, raw-hex ban outside `globals.css`/`app/manifest.ts`, `dangerouslySetInnerHTML` ban outside `widgets/article-body/ui/article-body.tsx` |
| `lighthouserc.json` | LHCI mobile config: 3 runs median across 10 URLs, Perf >= 0.9, script <= 256,000 B, home LCP <= 2000 ms |
| `vitest.config.ts` | jsdom, `test-setup.ts`, coverage 80% lines / 75% branches (`src/`, `app/`, `proxy.ts`) |
| `playwright.config.ts` | E2E in `e2e/` on `localhost:3000` (`desktop` 1440, `tablet` 768, `mobile` 390); runs `front` production start + `backend` `e2e:server` |
| `.env.example` | `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_SOCKET_URL`, `API_INTERNAL_URL`, `NEXT_PUBLIC_GA_ID`, `NEXT_PUBLIC_GOOGLE_CLIENT_ID`, `REVALIDATE_SECRET` |

## Routes (`app/`)

| Path | Purpose |
| --- | --- |
| `app/[locale]/layout.tsx` | `await connection()`, `x-nonce` to `Ga4Analytics`, locale check, `setRequestLocale`, Geologica |
| `app/[locale]/(public)/layout.tsx` | `NextIntlClientProvider`, `QueryProvider`, `getTickerServer`, `LocaleShell` (`SiteHeader`, `NewsTicker`, `SiteFooter`, `MobileTabBar`, `HelpButton`) |
| `app/[locale]/(public)/page.tsx` | Home route: `buildMetadata`, `websiteJsonLd`/`organizationJsonLd`, server topics, leaderboard, shop items and 3 articles, `?q=` to `HomeView` |
| `app/[locale]/(public)/{[...rest]/page.tsx,not-found.tsx,error.tsx}` | Localized catch-all `notFound()` (`noindex`), 404 screen (`EmptyState`), client error boundary (`ErrorState`) |
| `app/[locale]/(public)/{kirish,royxatdan-otish,parol-tiklash}/page.tsx` | Auth routes rendering `LoginView`, `RegisterView`, `PasswordResetView` (`?token`) |
| `app/[locale]/(public)/profil/{page,xatolar/page,natijalar/page}.tsx` | `ProfileView`, `NotebookView` (mistakes/saved), `ResultsHistoryView` |
| `app/[locale]/(public)/testlar/{page,[topic]/page}.tsx` | `TopicsView` (topics + leaderboard) and `TopicDetailView` (start form) |
| `app/[locale]/(public)/imtihon/page.tsx` | National exam intro route rendering `ExamIntroView` |
| `app/[locale]/(public)/{test,natija}/[attemptId]/page.tsx` | Active quiz (`QuizView`, `noindex`) and result/review (`ResultView`, `noindex`) routes |
| `app/[locale]/(public)/kurs/{page,[topic]/page}.tsx` | `CourseListView` and `CourseWorkspaceView` |
| `app/[locale]/(public)/sertifikat/[code]/page.tsx` | `force-dynamic` SSR certificate verify route (`noindex`, forwards client IP) rendering `CertificateVerifyView` |
| `app/[locale]/(public)/pro/page.tsx` | PRO status, code redeem, and coin purchase route rendering `ProView` |
| `app/[locale]/(public)/dokon/page.tsx` | Shop route (ISR `SHOP_REVALIDATE_SECONDS`, `?category` filter) rendering `ShopView` |
| `app/[locale]/(public)/maqolalar/{page,[slug]/page}.tsx` | `ArticlesView` (ISR, `?kategoriya`, SEO meta) and `ArticleView` (ISR, `ScholarlyArticle` + `BreadcrumbList` JSON-LD, `citation_*` tags) |
| `app/[locale]/(public)/duel/{page,[slug]/page}.tsx` | `DuelView` (`?legacy=1`, `noindex`) and `DuelRoomView` (`noindex`) |
| `app/[locale]/(public)/{video,audio,shpargalka,legal-english,maslahat}/page.tsx` | ISR public media/study routes (SEO meta): `VideoView`, `AudioView` (`sp15`), `CheatsheetView`, `LegalEnglishView`, `ConsultingView` (`LegalService` + `BreadcrumbList` JSON-LD) |
| `app/[locale]/(public)/landing/[slug]/page.tsx` | Legacy `.html` rewrite target (ISR `uz` only, `dynamicParams = false`, `WebPage`/`LegalService` + `BreadcrumbList` JSON-LD) rendering `LandingView` |
| `app/[locale]/(public)/admin/**` | `layout.tsx` (`RequireAdmin`, `AdminShell`, noindex), `/admin` redirects to `/admin/users`; one `page.tsx` per section (users, pro-codes, questions, topics, lectures, articles + `new` + `[id]`, videos, cheatsheet, laws, legal-english, consulting, landing-pages, shop, ticker, audit-log) rendering `Admin*View` |
| `app/[locale]/dev/page.tsx` | Standalone owner route outside `(public)` shell (`buildMetadata`, `DevPage`) |
| `app/{sitemap,robots,manifest}.ts` | `sitemap.ts` (request-time, fetches cached 3600 s with `sitemap` tag, sections/topics/articles/6 `.html` landings), `robots.ts` (disallows `/api/`, `/admin*`, `/profil*`, `/test/`, `/natija*`, `/duel*`), `manifest.ts` (`/manifest.webmanifest`) |
| `app/page-metadata.test.ts` | Vitest verifying every `app/**/page.tsx` exports `metadata`/`generateMetadata` (`noindex` on `/admin/`, `[...rest]`) |
| `app/api/revalidate/route.ts` | `POST /api/revalidate`: timing-safe `x-revalidate-secret`, Zod `{ tags }`, `revalidateTag` |

## App (`src/app/`)

| Path | Purpose |
| --- | --- |
| `src/app/styles/globals.css` | Tokens (`:root` + `@theme inline`), type scale (`text-h1`..`text-reading`), container widths, `.article-prose` |
| `src/app/fonts/geologica.ts` | `Geologica` via `next/font/google` (`latin`, `cyrillic`, 400/500/600, `swap`) |
| `src/app/providers/` | `QueryProvider` (`QueryClient`, `AuthCookieHintProvider`, deferred `MountedToaster` via `mounted-toaster.tsx`), `LocaleShell` (`locale-shell.tsx`: omits shell on `/dev`, hides chrome on `/admin/*`) |
| `src/app/analytics/` | `Ga4Analytics` (`NEXT_PUBLIC_GA_ID`, nonce-aware script, route-change page views) |

## Views (`src/views/`)

| Path | Purpose |
| --- | --- |
| `src/views/home/` | `HomeView` (`LegacyHashRedirect`), `HomePracticeSection` (`HomeTestEntry`, `QuickStats`, `ShopPicks`, `TopicGrid`), then `HomeArticles`, `GlobalSearch`, `DtmCalculator`, `LeaderboardList`, `SectionsHub`, `HomeFaq` |
| `src/views/{login,register,password-reset}/` | `LoginView`/`RegisterView` (`GuestOnly`, `?next` via `resolveSafeNextPath`, email + `GoogleAuthButton`), `PasswordResetView` (`?token`) |
| `src/views/profile/` | `ProfileView`: `RequireAuth`, `ProfileContent` (`ProSubscriptionTile`, `MyDuelsList`), `ProfileEditForm`, stats, `CertificateList`, `LogoutButton` |
| `src/views/{topics,topic}/` | `TopicsView` (active resume, demo, exam link, topics, `LeaderboardList`) and `TopicDetailView` (`StartAttemptForm`) |
| `src/views/exam-intro/` | `ExamIntroView`: national exam format, grading scale, `ProLock` (with `ProOffer`) / guest prompt, active exam resume, start action |
| `src/views/quiz/` | `QuizView`: active attempt runner (duel `1v1` title, `ExamBar`, `QuestionCard`, keyboard shortcuts, finish) |
| `src/views/result/` | `ResultView`: `DuelResult` / `ShareDuelBox` (when duel), `ResultSummary`, retry/notebook actions, `CertificateBanner` (`course_s3` >= 90%), `ResultNextSteps` + `LiveShopPicks` + `TopicBreakdownCard` (demo, practice, exam; other kinds keep the breakdown inside the summary), `AttemptReview` |
| `src/views/{duel,duel-room}/` | `DuelView` (`?legacy=1`, `DuelInvite`, `MyDuelsList`) and `DuelRoomView` (auth prompt, waiting/share, invite/join, in-progress, lazy `DuelLiveRoom` (stays mounted after a live finish so the forfeit notice survives the refetch), `DuelResult`, expired/abandoned/taken) |
| `src/views/{notebook,results-history}/` | `NotebookView` (`RequireAuth`, `NotebookList`) and `ResultsHistoryView` (`RequireAuth`, cursor-paginated attempts) |
| `src/views/{course-list,course-workspace,certificate-verify}/` | `CourseListView` (12 topic cards), `CourseWorkspaceView` (`LectureBody`, `MarkLectureReadButton`, `CourseStages`), `CertificateVerifyView` (`CertificateSheet`) |
| `src/views/{pro,shop}/` | `ProView` (`ProOffer`, `BuyProWithCoinsCard`) and `ShopView` (`?category=`, `ShopItemCard` grid, `OrderDialog`) |
| `src/views/{articles,article}/` | `ArticlesView` (`ArticleCategoryFilter`, `ArticleCard` grid) and `ArticleView` (`ArticleMeta`, `CopyLinkButton`, `ArticleBody`, TOC, `ShopPicks`, `RelatedArticles`) |
| `src/views/{video,audio}/` | `VideoView` (`VideoGrid`) and `AudioView` (12 lecture cards, `AudioPlayer`, speech queue, `sp15` link) |
| `src/views/{cheatsheet,legal-english}/` | `CheatsheetView` (table/cards, `SearchInput`, `#cs-<pos>`) and `LegalEnglishView` (`LegalFlashcards`, 6 collocations, `LegalGlossary`, `StartLegalEnTestButton`) |
| `src/views/consulting/` | `ConsultingView`: hero (`CONTACTS` Telegram/phone), 4 services, cases, 40 laws (`#law-<pos>`) + `lex.uz`; `lib/seo.ts` (`LegalService` + `BreadcrumbList`) |
| `src/views/landing/` | `LandingView`: legacy landing card, links to `/testlar`/`/maqolalar`/`/maslahat`/Telegram, content blocks, sibling `.html` links |
| `src/views/dev/` | `DevPage`, `OwnerBar`, `DevFrame`, `useFrameStatus` (`model/use-frame-status.ts`: loading/loaded/fallback after 10 s) |
| `src/views/admin-{users,pro-codes,questions,topics,lectures,audit-log}/` | Table views with filters and pagination; `admin-questions` (filters in URL, import/export, edit sheet), `admin-topics`/`admin-lectures` (form sheets, delete, lecture reorder), `admin-audit-log` (filters, detail `Sheet`) |
| `src/views/admin-{articles,videos,cheatsheet,laws,legal-english,consulting,shop,landing-pages,ticker}/` | Articles table + editor; ordered lists (`AdminOrderedList`); `AdminLandingList`, `AdminTickerEditor` |

## Widgets (`src/widgets/`)

| Path | Purpose |
| --- | --- |
| `src/widgets/{site-header,site-footer,mobile-tab-bar}/` | `SiteHeader` (`Logo`, `nav-items.ts`, `HeaderNavMenu`, lazy `HeaderUserMenu` & `MobileNavSheet`, `LanguageSwitch`), `SiteFooter` (`OFFICIAL_SOURCES`, `CONTACTS`, `CopyCardButton`, `/dev`), `MobileTabBar` (5 bottom tabs `< md`) |
| `src/widgets/{news-ticker,help-button}/` | `NewsTicker` (40 px/s CSS marquee, pause, reduced-motion, safe `http(s)://` links) and `HelpButton` (floating Telegram bottom-left, hidden on `/admin`/`/dev`/`/test/*`) |
| `src/widgets/{home-test-entry,quick-stats,topic-grid,home-faq,sections-hub}/` | `HomeTestEntry` (level check hero: `model/level-state.ts`, `GradeScale`, `LevelCopy`, `HeroSizer`; 30 min demo, lazy `HomeExamProLock`), `QuickStats`, `TopicGrid` (`TopicCard`, `TopicPracticeButton`, `TopicTimerSelect`), `HomeFaq` (4 items + `FAQPage` JSON-LD via `buildFaqJsonLd`), `SectionsHub` (10 cards) |
| `src/widgets/{shop-picks,result-next-steps,home-articles}/` | `ShopPicks` (`Test bazasi`/`Kitob` by position, `OrderDialog`) and client `LiveShopPicks`; `ResultNextSteps` (up to 3 topics under 70%: topic test + related article, else exam link); `HomeArticles` (3 latest + `ArticleServiceCard`) |
| `src/widgets/{question-card,exam-bar}/` | `QuestionCard` (scenario, MCQ/open, explanation, flag/save), `ExamBar`, `ExamTimer` (server-synced, warning < 5 min), `QuestionMap` (28px squares) |
| `src/widgets/{result-summary,attempt-review}/` | `ResultSummary` (score ring, grade, XP/coins, topic bars) and `AttemptReview` (All/Wrong filter) |
| `src/widgets/{leaderboard,notebook-list}/` | `LeaderboardList`/`useLeaderboard` (top 10 by XP + current user, `initialData` SSR) and `NotebookList`/`useNotebook` (wrong/saved tabs, remove/clear, notebook practice) |
| `src/widgets/{duel-result,my-duels}/` | `DuelResult` (2-seat outcome + score/duration comparison) and `MyDuelsList` (paged duel history) |
| `src/widgets/duel-live/` | `DuelLiveRoom` (`useLiveDuel`, `live-error-key.ts` code to `duel.errors.live*`, session refresh and reconnect on `io server disconnect`, `useCountdown`, `Lobby`, `Countdown`, `LiveQuestion` keyboard 1–4, `DuelScoreboard`, `ReconnectBanner`) |
| `src/widgets/{course-stages,certificate-list}/` | `CourseStages` (3 stages, locks, profile-name prompt) and `CertificateList` (verify link, `DownloadCertificateButtons`) |
| `src/widgets/{article-body,related-articles}/` | `ArticleBody` (`.article-prose` sole `dangerouslySetInnerHTML`) and `RelatedArticles` (up to 3 same-category `ArticleCard`s) |
| `src/widgets/{video-grid,audio-player,admin-shell}/` | `VideoGrid` ("Barchasi" + 12 topic chips, `VideoCard`) and `AudioPlayer` (status, `0.9x`–`1.4x`, pause/resume/stop, uz-voice note); `AdminShell` (270 px sidebar card, header card, `AdminUserMenu`), `AdminSidebarNav`, `model/sections.ts` (15 sections) |
| `src/widgets/{legal-flashcards,legal-glossary}/` | `LegalFlashcards` (50 cards, flip, `en-US` 0.92x speech) and `LegalGlossary` (search, speaker, `#<term-id>` anchors) |

## Features (`src/features/`)

| Path | Purpose |
| --- | --- |
| `src/features/language-switch/` | `LanguageSwitch`: `UZ`/`RU`/`EN` `SegmentedControl` preserving path and query (`Suspense`) |
| `src/features/legacy-hash-redirect/` | `LegacyHashRedirect`: client redirect on home for `#maqola=` and `#duel` legacy hashes |
| `src/features/{dtm-calculator,global-search}/` | `DtmCalculator` (`calcDtmScore` pure scorer, clamped inputs; grade constants in `shared/config`) and `GlobalSearch` (500 ms debounce, quick chips, grouped hits, `?q=` init) |
| `src/features/{auth-by-email,register,auth-by-google,password-reset,logout}/` | `useLogin`/`LoginForm`, `useRegister`/`RegisterForm`, `useGoogleAuth`/`GoogleAuthButton` (invalidate course/cert/attempt caches), `ForgotPasswordForm`/`ResetPasswordForm`, `useLogout`/`LogoutButton` (clears query cache) |
| `src/features/{start-attempt,answer-question,toggle-flag,toggle-saved,finish-attempt,clear-notebook}/` | `StartAttemptForm`, `useAnswerQuestion` (1-4/A-D/Enter, offline retry), `ToggleFlagButton`, `ToggleSavedButton`, `FinishAttemptButton` (invalidates `duelKeys` on duel), `ClearNotebookButton` |
| `src/features/{mark-lecture-read,start-course-stage,download-certificate}/` | `MarkLectureReadButton`, `StartCourseStageButton` (`course_s2`/`course_s3`), `DownloadCertificateButtons` + `certificate-export.ts` (PNG + lazy `jspdf` PDF) |
| `src/features/{redeem-pro-code,buy-pro-with-coins}/` | `useRedeemProCode`/`ProOffer` (invalidates session), `useBuyProWithCoins`/`BuyProWithCoinsCard` (`ConfirmDialog`, `requestId`) |
| `src/features/order-shop-item/` | `OrderDialog` (contacts + card details, copies order text + opens Telegram), `order-link.ts` |
| `src/features/{filter-articles,copy-link,play-video,start-legal-en-test}/` | `ArticleCategoryFilter` (`?kategoriya=`), `CopyLinkButton`, `VideoCard` (`youtube-nocookie.com` embed), `StartLegalEnTestButton` (`legal_en` -> `/test/[attemptId]`) |
| `src/features/{create-duel,join-duel,share-duel}/` | `DuelInvite` (`link`\|`live` selector)/`useCreateDuel`, `JoinDuelButton`/`useJoinDuel`, `ShareDuelBox` (copy link + Telegram share) |
| `src/features/admin-{block-user,grant-pro,revoke-pro-code,create-pro-code}/` | Block/unblock, PRO grant/revoke (guarded buttons, 403 toast), revoke code, create code with one-time `CreatedCodePanel` |
| `src/features/admin-{edit-question,import-questions,export-questions}/` | Question form sheet (`question-form.ts` mapping), import (`readImportFile`, dry run then confirm, `ImportSummary`), export download |
| `src/features/admin-edit-{article,content,ticker}/` | Article markdown editor + preview; ordered-list kit (`AdminOrderedList`, `AdminLandingList`, `draft.ts`, `limits.ts`); `AdminTickerEditor` (`ticker-draft.ts`, reset) |

## Entities (`src/entities/`)

| Path | Purpose |
| --- | --- |
| `src/entities/session/` | `session-api.ts`, `schemas.ts` (`SessionUserSchema`, `SessionLevelSchema`), `use-session.ts`, `auth-cookie-hint.tsx`, `logout-state.ts`, `auth-errors.ts`, `guards.tsx` (`RequireAuth`, `RequireAdmin`, `GuestOnly`, `AuthGuardSkeleton`) |
| `src/entities/attempt/` | `attempt-api.ts` (incl. `getLeaderboardServer`), `schemas.ts`, `constants.ts`, `query-keys.ts`, `clock.ts`, `exam-section.ts`, `use-attempt-position-store.ts` (Zustand `sessionStorage`) |
| `src/entities/site/` | `get-ticker.ts` (`getTickerServer` `ticker` tag), `get-landing.ts` (`landing:<slug>`/`sitemap` tags), `safe-url.ts` (`getSafeHttpUrl`), `use-landing.ts`, `query-keys.ts`, `schemas.ts` |
| `src/entities/duel/` | `duel-api.ts`, `schemas.ts`, `live-events.ts` (Zod live Socket.IO event schemas), `query-keys.ts`, `use-duel.ts`, `use-my-duels.ts`, `format-duration.ts`, `DuelStatusBadge` |
| `src/entities/question/` | `AnswerOption` (idle, selected, correct, wrong, disabled) |
| `src/entities/topic/` | `topic-api.ts`, `schemas.ts`, `use-topics.ts`, `topic-icons.ts`, `TopicCard` |
| `src/entities/user/` | `isPro` (`model/is-pro.ts`), `ProBadge`, `ProSubscriptionTile`, `ProLock` (`offerContent` slot), `CoinBalance`, `RankBadge` |
| `src/entities/shop-item/` | `shop-api.ts` (client + server `shop` tag), `schemas.ts`, `categories.ts` (`SHOP_FILTER_CHIPS`), `query-keys.ts`, `use-shop-items.ts`, `ShopItemCard` |
| `src/entities/lecture/` | `lecture-api.ts` (client + server `lectures` tag), `schemas.ts` (`LectureItemSchema`, `AudioLectureSchema`), `use-lectures.ts`, `LectureBody` |
| `src/entities/course-progress/` | `course-api.ts`, `schemas.ts`, `query-keys.ts` (user-scoped `courseKeys`), `use-course.ts`, `StagePill` |
| `src/entities/certificate/` | `certificate-api.ts`, `schemas.ts`, `query-keys.ts`, `use-certificates.ts`, `certificate-svg.ts` (1200x850 + Geologica), `geologica-fonts.ts`, `CertificateSheet` |
| `src/entities/article/` | `article-api.ts` (client + server `articles`/`article:<slug>` tags), `schemas.ts`, `query-keys.ts`, `use-articles.ts`, `seo.ts`, `category-icons.ts`, `ArticleCard`, `ArticleMeta`, `ArticleServiceCard` (paid article service, tile/banner), `CategoryBadge` |
| `src/entities/video/` | `video-api.ts` (client + server `videos` tag), `schemas.ts`, `use-videos.ts`, `youtube.ts` (thumb + nocookie embed URLs) |
| `src/entities/{cheatsheet,legal-term,law}/` | `cheatsheet-api.ts`, `legal-english-api.ts` (`LegalTermSchema`, `CollocationSchema`), `law-api.ts` (`LawItemSchema`, `ConsultingCaseSchema`) + Zod schemas & hooks (`cheatsheet`, `legal-english`, `laws`, `consulting` tags) |
| `src/entities/{admin-user,admin-question,admin-topic,admin-lecture,audit-entry,pro-code}/` | `admin-*-api.ts`, `use-audit-log.ts`, `use-admin-pro-codes.ts`, schemas, query keys, list/mutation hooks (`article` adds `admin-article-api.ts`, `use-admin-articles.ts`) |

## Shared (`src/shared/`)

| Path | Purpose |
| --- | --- |
| `src/shared/api/` | `http-client.ts` (`apiFetch`, `ApiError`, `api-error-kind.ts`, `is-forbidden-error.ts`, credentials include, `Accept-Language`, single refresh on 401, Zod); `server-fetch.ts` (`serverFetch` with `API_INTERNAL_URL`, `revalidate`/`tags`, Zod); `socket-client.ts` (`createLiveSocket`, lazy `socket.io-client` import, cookie auth + 401 refresh retry) |
| `src/shared/config/` | `constants.ts`, `contacts.ts`, `routes.ts`, `grades.ts` (`DTM_GRADES`, `DTM_GRADE_SCORES`, `GRADE_MIN_PERCENT`), `ranks.ts`, `rank-schema.ts`, `article-categories.ts`, `csp.ts`, `site.ts` (`OWNER_NAME`, `OWNER_SITE_URL`, `DEV_FRAME_URL`, `LANDING_SLUGS`, `VERIFICATION_FILE`, `SITEMAP_CACHE_TAG`), `legacy.ts`, `legacy-redirects.ts`, `test-setup.ts` |
| `src/shared/i18n/` | `routing.ts` (`uz` `as-needed`, `ru`, `en`, `localeDetection: false`), `navigation.ts`, `request.ts`, `messages.ts` (key parity + legacy PRO code check in `messages.test.ts`), `messages/{uz,ru,en}.json` |
| `src/shared/lib/` | `cn.ts`, `date.ts`, `i18n-text.ts`, `i18n-text-schema.ts`, `toast.ts` (`toastSuccess`/`toastError` lazy `sonner`), `return-url.ts`, `route-segment.ts`, `seo/` (`build-metadata.ts`, `metadata.ts`, `json-ld-builders.ts`, `json-ld.tsx`), `i18n-draft.ts`, `use-debounced-value.ts`, `speech.ts` |
| `src/shared/ui/` | Actions (`button`, `button-disabled-tooltip`), Fields (`input`, `text-field`, `password-field`, `text-area-field`, `select`, `select-field`, `checkbox`, `search-input`), Switching (`tabs`, `segmented-control`, `dropdown-menu`, `popover`, `tooltip`, `sheet`, `locale-tabs`, `move-buttons`), Data (`card`, `badge`, `progress`, `data-table`, `data-table-pagination`, `truncated-text`, `detail-list`, `avatar`, `separator`), Feedback (`toaster`, `dialog`, `alert-dialog`, `confirm-dialog`, `form-error`, `empty-state`, `error-state`, `skeleton`), Brand (`logo`) |

## Public and E2E

| Path | Purpose |
| --- | --- |
| `public/` | `google257f225617b7ee27.html`, `logo.png`, `favicon.ico`, `favicon-48x48.png`, `favicon-192x192.png`, `apple-touch-icon.png` |
| `e2e/` | `shell.spec.ts`, `home.spec.ts`, `auth.spec.ts`, `practice.spec.ts`, `exam.spec.ts`, `course.spec.ts`, `pro.spec.ts`, `shop.spec.ts`, `articles.spec.ts`, `media.spec.ts`, `admin.spec.ts`, `admin-sections.spec.ts`, `admin-writes.spec.ts` (+ `admin-helpers.ts`), `duel.spec.ts`, `seo.spec.ts`, `dev.spec.ts`; `spec-map.txt` (path-to-spec map for `scripts/gate.sh`) |
