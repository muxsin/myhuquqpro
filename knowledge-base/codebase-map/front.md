# Front map (`front/`)

Layers and rules: [architecture/frontend.md](../architecture/frontend.md). Paths relative to `front/`.

## Project

| Path | Purpose |
| --- | --- |
| `package.json` | Next 16.5, React 19, next-intl, TanStack Query, Zod, Tailwind v4, shadcn/Radix, jspdf, @fontsource/geologica; scripts `dev`, `build`, `start`, `typecheck`, `lint`, `lint:files`, `test`, `test:watch`, `test:coverage`, `test:e2e` |
| `next.config.ts` | `output: 'standalone'`, `poweredByHeader: false`, security headers, `beforeFiles` `/api/:path*` rewrite (except `/api/revalidate`) -> `API_INTERNAL_URL`, `next-intl` plugin |
| `proxy.ts` | Next 16 proxy (`proxy.test.ts`): `next-intl` routing and per-request nonce + `Content-Security-Policy` |
| `tsconfig.json` | Strict TS (`noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`), `@/*` -> `./src/*` |
| `eslint.config.js` | Next core-web-vitals + TS, `boundaries` FSD layer/index rules, raw-hex ban outside `globals.css`, `dangerouslySetInnerHTML` ban outside `widgets/article-body/ui/article-body.tsx` |
| `postcss.config.mjs` | `@tailwindcss/postcss` |
| `vitest.config.ts` | jsdom, `test-setup.ts`, coverage 80% lines / 75% branches (`src/`, `app/`, `proxy.ts`) |
| `playwright.config.ts` | E2E in `e2e/` on `localhost:3000` (`desktop` 1440, `tablet` 768, `mobile` 390); runs `front` production start + `backend` `e2e:server` |
| `.env.example` | `NEXT_PUBLIC_API_URL`, `API_INTERNAL_URL`, `NEXT_PUBLIC_GA_ID`, `NEXT_PUBLIC_GOOGLE_CLIENT_ID`, `REVALIDATE_SECRET` |

## Routes (`app/`)

| Path | Purpose |
| --- | --- |
| `app/[locale]/layout.tsx` | `await connection()`, `x-nonce` header to `Ga4Analytics`, locale check, `setRequestLocale`, Geologica, providers, shell |
| `app/[locale]/page.tsx` | Locale home route rendering `HomeView` |
| `app/[locale]/{[...rest]/page.tsx,not-found.tsx,error.tsx}` | Localized catch-all `notFound()`, 404 screen (`EmptyState`), client error boundary (`ErrorState`) |
| `app/[locale]/{kirish,royxatdan-otish,parol-tiklash}/page.tsx` | Auth routes rendering `LoginView`, `RegisterView`, `PasswordResetView` (`?token`) |
| `app/[locale]/profil/page.tsx` | Profile route rendering `ProfileView` |
| `app/[locale]/profil/xatolar/page.tsx` | Mistakes/saved notebook route rendering `NotebookView` |
| `app/[locale]/profil/natijalar/page.tsx` | Results history route rendering `ResultsHistoryView` |
| `app/[locale]/testlar/page.tsx` | Topics and leaderboard route rendering `TopicsView` |
| `app/[locale]/testlar/[topic]/page.tsx` | Topic detail and start form route rendering `TopicDetailView` |
| `app/[locale]/imtihon/page.tsx` | National exam intro route rendering `ExamIntroView` |
| `app/[locale]/test/[attemptId]/page.tsx` | Active quiz route rendering `QuizView` |
| `app/[locale]/natija/[attemptId]/page.tsx` | Attempt result and review route rendering `ResultView` |
| `app/[locale]/kurs/page.tsx` | Course list route rendering `CourseListView` |
| `app/[locale]/kurs/[topic]/page.tsx` | Course workspace route rendering `CourseWorkspaceView` |
| `app/[locale]/sertifikat/[code]/page.tsx` | `force-dynamic` SSR certificate verify route (`noindex`, forwards client IP) rendering `CertificateVerifyView` |
| `app/[locale]/pro/page.tsx` | PRO status, code redeem, and coin purchase route rendering `ProView` |
| `app/[locale]/dokon/page.tsx` | Shop route (ISR `SHOP_REVALIDATE_SECONDS`, `?category` filter) rendering `ShopView` |
| `app/[locale]/maqolalar/page.tsx` | Articles list route (ISR `ARTICLES_REVALIDATE_SECONDS`, `?kategoriya`, SEO meta) rendering `ArticlesView` |
| `app/[locale]/maqolalar/[slug]/page.tsx` | Article reader route (ISR, `ScholarlyArticle` + `BreadcrumbList` JSON-LD, `citation_*` tags) rendering `ArticleView` |
| `app/api/revalidate/route.ts` | `POST /api/revalidate`: timing-safe `x-revalidate-secret`, Zod `{ tags }`, `revalidateTag` |

## App (`src/app/`)

| Path | Purpose |
| --- | --- |
| `src/app/styles/globals.css` | Tokens (`:root` + `@theme inline`), type scale (`text-h1`..`text-reading`), container widths, `.article-prose` |
| `src/app/fonts/geologica.ts` | `Geologica` via `next/font/google` (`latin`, `latin-ext`, `cyrillic`, 400/500/600, `swap`) |
| `src/app/providers/` | `QueryProvider` (`QueryClient` defaults + `Toaster`) |
| `src/app/analytics/` | `Ga4Analytics` (`NEXT_PUBLIC_GA_ID`, nonce-aware script, route-change page views) |

## Views (`src/views/`)

| Path | Purpose |
| --- | --- |
| `src/views/home/` | `HomeView` placeholder home card linking to tests and course |
| `src/views/login/` | `LoginView`: `GuestOnly` + `LoginForm` + `GoogleAuthButton` |
| `src/views/register/` | `RegisterView`: `GuestOnly` + `RegisterForm` + `GoogleAuthButton` |
| `src/views/password-reset/` | `PasswordResetView`: `ForgotPasswordForm` or `ResetPasswordForm` (`?token`) |
| `src/views/profile/` | `ProfileView`: `RequireAuth`, `ProfileContent` (`ProSubscriptionTile`), `ProfileEditForm`, stats, `CertificateList`, `LogoutButton` |
| `src/views/topics/` | `TopicsView`: active attempt resume, demo start, national exam link, topic grid, `LeaderboardList` |
| `src/views/topic/` | `TopicDetailView`: topic info, `StartAttemptForm` |
| `src/views/exam-intro/` | `ExamIntroView`: national exam format, grading scale, `ProLock` (with `ProOffer`) / guest prompt, active exam resume, start action |
| `src/views/quiz/` | `QuizView`: active attempt runner (`ExamBar`, `QuestionCard`, keyboard shortcuts, finish) |
| `src/views/result/` | `ResultView`: `ResultSummary`, retry/notebook actions, certificate banner (`DownloadCertificateButtons` on `course_s3` >= 90%), `AttemptReview` |
| `src/views/notebook/` | `NotebookView`: `RequireAuth`, `NotebookList` (wrong/saved tabs, practice start) |
| `src/views/results-history/` | `ResultsHistoryView`: `RequireAuth`, cursor-paginated finished attempts |
| `src/views/course-list/` | `CourseListView`: banner, 12 topic cards with progress/certificate pills |
| `src/views/course-workspace/` | `CourseWorkspaceView`: `LectureBody`, `MarkLectureReadButton`, `CourseStages` |
| `src/views/certificate-verify/` | `CertificateVerifyView`: public verification states + `CertificateSheet` |
| `src/views/pro/` | `ProView`: PRO status card, `ProOffer`, `BuyProWithCoinsCard` |
| `src/views/shop/` | `ShopView`: `?category=` filter chips, 3/2/1-col `ShopItemCard` grid, `OrderDialog` |
| `src/views/articles/` | `ArticlesView`: Telegram paid-service link, `ArticleCategoryFilter` (`?kategoriya=`), `ArticleCard` grid, states |
| `src/views/article/` | `ArticleView`: 720 px column, `CategoryBadge`, `ArticleMeta`, `CopyLinkButton`, topic practice CTA, `ArticleBody`, sticky TOC (`>= lg`), `RelatedArticles` |

## Widgets (`src/widgets/`)

| Path | Purpose |
| --- | --- |
| `src/widgets/site-header/` | `SiteHeader`: `Logo`, nav links, `LanguageSwitch`, `ProBadge` + auth user menu (`CoinBalance`, `RankBadge`, `Profile`, `Results`, `PRO`, `Language`, `Sign out`) or sign-in, mobile `Sheet` |
| `src/widgets/site-footer/` | `SiteFooter`: brand, section links, support contacts, `/dev` link |
| `src/widgets/mobile-tab-bar/` | `MobileTabBar`: 4 bottom tabs `< md` (home, tests, articles, profile) |
| `src/widgets/question-card/` | `QuestionCard`: topic badge, counter, scenario, MCQ/open input, explanation, flag/save |
| `src/widgets/exam-bar/` | `ExamBar`, `ExamTimer` (`ui/exam-timer.tsx`, server-synced countdown with warning < 5 min and retry on expiry), `QuestionMap` (28px question squares), finish |
| `src/widgets/result-summary/` | `ResultSummary`: score ring, correct/total, grade, XP/coins, topic accuracy bars |
| `src/widgets/attempt-review/` | `AttemptReview`: All / Wrong filter and reviewed items |
| `src/widgets/leaderboard/` | `LeaderboardList`, `useLeaderboard`: top 10 by XP + current user row |
| `src/widgets/notebook-list/` | `NotebookList`, `useNotebook`: wrong/saved tabs, remove/clear, notebook practice |
| `src/widgets/course-stages/` | `CourseStages`: 3 stage cards (read, 80% s2, 90% s3), lock reasons, profile-name prompt |
| `src/widgets/certificate-list/` | `CertificateList`: user's certificates with verify link and `DownloadCertificateButtons` |
| `src/widgets/article-body/` | `ArticleBody`: `.article-prose` HTML renderer (sole `dangerouslySetInnerHTML` site) |
| `src/widgets/related-articles/` | `RelatedArticles`: up to 3 same-category `ArticleCard`s |

## Features (`src/features/`)

| Path | Purpose |
| --- | --- |
| `src/features/language-switch/` | `LanguageSwitch`: `UZ`/`RU`/`EN` `SegmentedControl` preserving path and query (`Suspense`) |
| `src/features/auth-by-email/` | `useLogin`, `LoginForm` (invalidates course/certificate/attempt caches) |
| `src/features/register/` | `useRegister`, `RegisterForm` (invalidates course/certificate/attempt caches) |
| `src/features/auth-by-google/` | `useGoogleAuth`, `GoogleAuthButton` (Google Identity Services; invalidates course/certificate/attempt caches) |
| `src/features/password-reset/` | `useForgotPassword`, `useResetPassword`, `ForgotPasswordForm`, `ResetPasswordForm` |
| `src/features/logout/` | `useLogout`, `LogoutButton` (clears TanStack Query cache) |
| `src/features/start-attempt/` | `useStartAttempt`, `StartAttemptForm` (timer choices) |
| `src/features/answer-question/` | `useAnswerQuestion` (1-4/A-D/Enter shortcuts, offline-safe retry) |
| `src/features/toggle-flag/` | `useToggleFlag`, `ToggleFlagButton` |
| `src/features/toggle-saved/` | `useToggleSaved`, `ToggleSavedButton` |
| `src/features/finish-attempt/` | `useFinishAttempt`, `FinishAttemptButton` (unanswered confirm) |
| `src/features/clear-notebook/` | `useClearNotebook`, `ClearNotebookButton` (`ConfirmDialog`) |
| `src/features/mark-lecture-read/` | `useMarkLectureRead`, `MarkLectureReadButton` |
| `src/features/start-course-stage/` | `useStartCourseStage`, `StartCourseStageButton` (`course_s2`/`course_s3`, `PROFILE_NAME_REQUIRED` prompt) |
| `src/features/download-certificate/` | `useDownloadCertificate`, `DownloadCertificateButtons`, `certificate-export.ts` (PNG 2400x1700, lazy `jspdf` A4 landscape PDF) |
| `src/features/redeem-pro-code/` | `redeemProCode`, `useRedeemProCode`, `ProOffer` (code input, benefits, Telegram link, invalidates session) |
| `src/features/buy-pro-with-coins/` | `buyProWithCoins`, `useBuyProWithCoins`, `BuyProWithCoinsCard` (`ConfirmDialog`, idempotent `requestId`) |
| `src/features/order-shop-item/` | `OrderDialog` (contacts + card details, copies order text + opens Telegram), `order-link.ts` |
| `src/features/filter-articles/` | `ArticleCategoryFilter`: 12 category chips (`all` + 11) synced to `?kategoriya=` |
| `src/features/copy-link/` | `CopyLinkButton`: copies canonical URL to clipboard with toast |

## Entities (`src/entities/`)

| Path | Purpose |
| --- | --- |
| `src/entities/session/` | `session-api.ts`, `schemas.ts` (`SessionUserSchema`), `use-session.ts`, `logout-state.ts`, `auth-errors.ts`, `guards.tsx` (`RequireAuth`, `RequireAdmin`, `GuestOnly`, `AuthGuardSkeleton`) |
| `src/entities/attempt/` | `attempt-api.ts`, `schemas.ts` (`AttemptView`, `ResultItem`, `NotebookItem`), `query-keys.ts`, `clock.ts` (`computeServerClockOffset`, `computeRemainingSeconds`), `exam-section.ts`, `use-attempt-position-store.ts` (Zustand `sessionStorage` `mhp:attempt-positions`) |
| `src/entities/question/` | `AnswerOption` (idle, selected, correct, wrong, disabled) |
| `src/entities/topic/` | `topic-api.ts`, `schemas.ts`, `use-topics.ts`, `topic-icons.ts`, `TopicCard` |
| `src/entities/user/` | `isPro` (`model/is-pro.ts`), `ProBadge`, `ProSubscriptionTile`, `ProLock` (`offerContent` slot), `CoinBalance`, `RankBadge` |
| `src/entities/shop-item/` | `shop-api.ts` (client + server `shop` tag), `schemas.ts`, `categories.ts` (`SHOP_FILTER_CHIPS`), `query-keys.ts`, `use-shop-items.ts`, `ShopItemCard` |
| `src/entities/lecture/` | `schemas.ts` (`LectureItemSchema`), `LectureBody` (reading width) |
| `src/entities/course-progress/` | `course-api.ts`, `schemas.ts`, `query-keys.ts` (user-scoped `courseKeys`), `use-course.ts`, `StagePill` |
| `src/entities/certificate/` | `certificate-api.ts`, `schemas.ts`, `query-keys.ts`, `use-certificates.ts`, `certificate-svg.ts` (1200x850 + Geologica), `geologica-fonts.ts`, `CertificateSheet` |
| `src/entities/article/` | `article-api.ts` (client + server `articles`/`article:<slug>` tags), `schemas.ts`, `query-keys.ts`, `use-articles.ts`, `seo.ts`, `category-icons.ts`, `ArticleCard`, `ArticleMeta`, `CategoryBadge` |

## Shared (`src/shared/`)

| Path | Purpose |
| --- | --- |
| `src/shared/api/` | `http-client.ts` (`apiFetch`, `ApiError`, credentials include, `Accept-Language`, single refresh on 401, Zod); `server-fetch.ts` (`serverFetch` with `API_INTERNAL_URL`, `revalidate`/`tags`, Zod) |
| `src/shared/config/` | `constants.ts`, `contacts.ts`, `routes.ts`, `ranks.ts` (`RANK_ICON_MAP`, `RankInfoSchema`, `getRankIcon`), `article-categories.ts` (`ARTICLE_CATEGORIES`, `ARTICLE_FILTER_CHIPS`, `normalizeArticleCategoryFilter`, `articleCacheTag`, SEO/ISR constants), `csp.ts` (`buildCspHeader`, `generateNonce`), `test-setup.ts` |
| `src/shared/i18n/` | `routing.ts` (`uz` `as-needed`, `ru`, `en`, `localeDetection: false`), `navigation.ts`, `request.ts`, `messages.ts` (key parity + legacy PRO code check in `messages.test.ts`), `messages/{uz,ru,en}.json` |
| `src/shared/lib/` | `cn.ts` (`clsx` + `tailwind-merge` aware of `text-h1`..`text-reading`), `date.ts` (`formatShortDate`), `i18n-text.ts` (`pickI18nText`, `formatThinSpace`), `route-segment.ts` (`isSafeRouteSegment`) |
| `src/shared/ui/` | Actions (`button`), Fields (`input`, `text-field`, `password-field`, `text-area-field`, `select`, `select-field`, `checkbox`, `search-input`), Switching (`tabs`, `segmented-control`, `dropdown-menu`, `popover`, `tooltip`, `sheet`), Data (`card`, `badge`, `progress`, `data-table`, `data-table-pagination`, `truncated-text`, `detail-list`, `avatar`, `separator`), Feedback (`toaster`, `dialog`, `alert-dialog`, `confirm-dialog`, `form-error`, `empty-state`, `error-state`, `skeleton`), Brand (`logo`) |

## Public and E2E

| Path | Purpose |
| --- | --- |
| `public/` | `logo.png`, `favicon.ico`, `favicon-48x48.png`, `favicon-192x192.png`, `apple-touch-icon.png` |
| `e2e/` | `shell.spec.ts` (shell, locale, nav), `auth.spec.ts` (register, sign out/in, reset, XSS), `practice.spec.ts` (guest demo, topic practice, refresh resume, notebook), `exam.spec.ts` (PRO gate via `ProLock`/`/__e2e/grant-pro`, 45-question exam, refresh resume, finish, retry), `course.spec.ts` (read, s2/s3 stages, PNG export, verify page), `pro.spec.ts` (redeem code, badge/tile flip, exam lock, coin buy), `shop.spec.ts` (catalog, filters, order dialog), `articles.spec.ts` (list, filter, reader, SEO/TOC, copy link, guest practice, 404, uz/ru/en); `spec-map.txt` (path-to-spec map for `scripts/gate.sh`) |
