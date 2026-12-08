# Front map (`front/`)

Layers and rules: [architecture/frontend.md](../architecture/frontend.md). Paths relative to `front/`.

## Project

| Path | Purpose |
| --- | --- |
| `package.json` | Next 16.5, React 19, next-intl, TanStack Query, Zod, Tailwind v4, shadcn/Radix, jspdf, @fontsource/geologica; scripts `dev`, `build`, `start`, `typecheck`, `lint`, `lint:files`, `test`, `test:watch`, `test:coverage`, `test:e2e` |
| `next.config.ts` | `output: 'standalone'`, `poweredByHeader: false`, `images.remotePatterns` (`i.ytimg.com`), security headers, `beforeFiles` `/api/:path*` rewrite (except `/api/revalidate`) -> `API_INTERNAL_URL`, `next-intl` plugin |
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
| `app/[locale]/profil/{page,xatolar/page,natijalar/page}.tsx` | `ProfileView`, `NotebookView` (mistakes/saved), `ResultsHistoryView` |
| `app/[locale]/testlar/{page,[topic]/page}.tsx` | `TopicsView` (topics + leaderboard) and `TopicDetailView` (start form) |
| `app/[locale]/imtihon/page.tsx` | National exam intro route rendering `ExamIntroView` |
| `app/[locale]/test/[attemptId]/page.tsx` | Active quiz route rendering `QuizView` |
| `app/[locale]/natija/[attemptId]/page.tsx` | Attempt result and review route rendering `ResultView` |
| `app/[locale]/kurs/{page,[topic]/page}.tsx` | `CourseListView` and `CourseWorkspaceView` |
| `app/[locale]/sertifikat/[code]/page.tsx` | `force-dynamic` SSR certificate verify route (`noindex`, forwards client IP) rendering `CertificateVerifyView` |
| `app/[locale]/pro/page.tsx` | PRO status, code redeem, and coin purchase route rendering `ProView` |
| `app/[locale]/dokon/page.tsx` | Shop route (ISR `SHOP_REVALIDATE_SECONDS`, `?category` filter) rendering `ShopView` |
| `app/[locale]/maqolalar/{page,[slug]/page}.tsx` | `ArticlesView` (ISR, `?kategoriya`, SEO meta) and `ArticleView` (ISR, `ScholarlyArticle` + `BreadcrumbList` JSON-LD, `citation_*` tags) |
| `app/[locale]/video/page.tsx` | Video lessons route (ISR, SEO meta) rendering `VideoView` |
| `app/[locale]/audio/page.tsx` | Audio lectures route (ISR, `sp15` channel item, SEO meta) rendering `AudioView` |
| `app/[locale]/shpargalka/page.tsx` | Cheatsheet route (ISR, SEO meta) rendering `CheatsheetView` |
| `app/[locale]/legal-english/page.tsx` | Legal English route (ISR, SEO meta) rendering `LegalEnglishView` |
| `app/[locale]/maslahat/page.tsx` | Consulting & laws route (ISR, `LegalService` + `BreadcrumbList` JSON-LD, SEO meta) rendering `ConsultingView` |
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
| `src/views/{login,register,password-reset}/` | `LoginView`/`RegisterView` (`GuestOnly`, email + `GoogleAuthButton`), `PasswordResetView` (`?token`) |
| `src/views/profile/` | `ProfileView`: `RequireAuth`, `ProfileContent` (`ProSubscriptionTile`), `ProfileEditForm`, stats, `CertificateList`, `LogoutButton` |
| `src/views/{topics,topic}/` | `TopicsView` (active resume, demo, exam link, topics, `LeaderboardList`) and `TopicDetailView` (`StartAttemptForm`) |
| `src/views/exam-intro/` | `ExamIntroView`: national exam format, grading scale, `ProLock` (with `ProOffer`) / guest prompt, active exam resume, start action |
| `src/views/quiz/` | `QuizView`: active attempt runner (`ExamBar`, `QuestionCard`, keyboard shortcuts, finish) |
| `src/views/result/` | `ResultView`: `ResultSummary`, retry/notebook actions, certificate banner (`course_s3` >= 90%), `AttemptReview`, `/legal-english` back link |
| `src/views/{notebook,results-history}/` | `NotebookView` (`RequireAuth`, `NotebookList`) and `ResultsHistoryView` (`RequireAuth`, cursor-paginated attempts) |
| `src/views/{course-list,course-workspace}/` | `CourseListView` (12 topic cards) and `CourseWorkspaceView` (`LectureBody`, `MarkLectureReadButton`, `CourseStages`) |
| `src/views/certificate-verify/` | `CertificateVerifyView`: public verification states + `CertificateSheet` |
| `src/views/pro/` | `ProView`: PRO status card, `ProOffer`, `BuyProWithCoinsCard` |
| `src/views/shop/` | `ShopView`: `?category=` filter chips, 3/2/1-col `ShopItemCard` grid, `OrderDialog` |
| `src/views/{articles,article}/` | `ArticlesView` (`ArticleCategoryFilter`, `ArticleCard` grid) and `ArticleView` (`ArticleMeta`, `CopyLinkButton`, `ArticleBody`, TOC, `RelatedArticles`) |
| `src/views/video/` | `VideoView`: loading/error states + `VideoGrid` |
| `src/views/audio/` | `AudioView`: 12 lecture cards (`NN`, sample badge, `Tinglash`/`Matni`), `AudioPlayer`, speech synthesis queue, `sp15` channel link |
| `src/views/cheatsheet/` | `CheatsheetView`: 3-column table / <768 px cards, `SearchInput` over topic/metric/rule, `#cs-<pos>` anchors |
| `src/views/legal-english/` | `LegalEnglishView`: `LegalFlashcards`, 6 collocations, `LegalGlossary`, `StartLegalEnTestButton` |
| `src/views/consulting/` | `ConsultingView`: hero (`CONTACTS` Telegram/phone), 4 services, cases, 40 laws (`#law-<pos>`) + `lex.uz`; `lib/seo.ts` (`LegalService` + `BreadcrumbList`) |

## Widgets (`src/widgets/`)

| Path | Purpose |
| --- | --- |
| `src/widgets/site-header/` | `SiteHeader`: `Logo`, nav links + Media (`Video`, `Audio`) and More dropdowns, `LanguageSwitch`, `ProBadge` + auth menu or sign-in, mobile `Sheet` |
| `src/widgets/site-footer/` | `SiteFooter`: brand, section links, support contacts, `/dev` link |
| `src/widgets/mobile-tab-bar/` | `MobileTabBar`: 4 bottom tabs `< md` (home, tests, articles, profile) |
| `src/widgets/{question-card,exam-bar}/` | `QuestionCard` (scenario, MCQ/open, explanation, flag/save), `ExamBar`, `ExamTimer` (server-synced, warning < 5 min), `QuestionMap` (28px squares) |
| `src/widgets/{result-summary,attempt-review}/` | `ResultSummary` (score ring, grade, XP/coins, topic bars) and `AttemptReview` (All/Wrong filter) |
| `src/widgets/leaderboard/` | `LeaderboardList`, `useLeaderboard`: top 10 by XP + current user row |
| `src/widgets/notebook-list/` | `NotebookList`, `useNotebook`: wrong/saved tabs, remove/clear, notebook practice |
| `src/widgets/{course-stages,certificate-list}/` | `CourseStages` (3 stages, locks, profile-name prompt) and `CertificateList` (verify link, `DownloadCertificateButtons`) |
| `src/widgets/{article-body,related-articles}/` | `ArticleBody` (`.article-prose` sole `dangerouslySetInnerHTML`) and `RelatedArticles` (up to 3 same-category `ArticleCard`s) |
| `src/widgets/video-grid/` | `VideoGrid`: "Barchasi" + 12 topic filter chips, single open `VideoCard`, empty link to `/testlar` |
| `src/widgets/audio-player/` | `AudioPlayer`: title, status badge, `0.9x`–`1.4x` `SegmentedControl`, pause/resume/stop, uz-voice note |
| `src/widgets/legal-flashcards/` | `LegalFlashcards`: 50 cards, click/Enter/Space flip, wrapping prev/next, `n / total` counter, `en-US` 0.92x speech |
| `src/widgets/legal-glossary/` | `LegalGlossary`: search over en/uz/category, speaker button per term, `#<term-id>` anchors |

## Features (`src/features/`)

| Path | Purpose |
| --- | --- |
| `src/features/language-switch/` | `LanguageSwitch`: `UZ`/`RU`/`EN` `SegmentedControl` preserving path and query (`Suspense`) |
| `src/features/{auth-by-email,register,auth-by-google,password-reset,logout}/` | `useLogin`/`LoginForm`, `useRegister`/`RegisterForm`, `useGoogleAuth`/`GoogleAuthButton` (invalidate course/cert/attempt caches), `ForgotPasswordForm`/`ResetPasswordForm`, `useLogout`/`LogoutButton` (clears query cache) |
| `src/features/start-attempt/` | `useStartAttempt`, `StartAttemptForm` (timer choices) |
| `src/features/answer-question/` | `useAnswerQuestion` (1-4/A-D/Enter shortcuts, offline-safe retry) |
| `src/features/{toggle-flag,toggle-saved}/` | `useToggleFlag`, `ToggleFlagButton`, `useToggleSaved`, `ToggleSavedButton` |
| `src/features/finish-attempt/` | `useFinishAttempt`, `FinishAttemptButton` (unanswered confirm) |
| `src/features/clear-notebook/` | `useClearNotebook`, `ClearNotebookButton` (`ConfirmDialog`) |
| `src/features/mark-lecture-read/` | `useMarkLectureRead`, `MarkLectureReadButton` |
| `src/features/start-course-stage/` | `useStartCourseStage`, `StartCourseStageButton` (`course_s2`/`course_s3`, `PROFILE_NAME_REQUIRED` prompt) |
| `src/features/download-certificate/` | `useDownloadCertificate`, `DownloadCertificateButtons`, `certificate-export.ts` (PNG 2400x1700, lazy `jspdf` A4 landscape PDF) |
| `src/features/{redeem-pro-code,buy-pro-with-coins}/` | `useRedeemProCode`/`ProOffer` (invalidates session), `useBuyProWithCoins`/`BuyProWithCoinsCard` (`ConfirmDialog`, `requestId`) |
| `src/features/order-shop-item/` | `OrderDialog` (contacts + card details, copies order text + opens Telegram), `order-link.ts` |
| `src/features/{filter-articles,copy-link}/` | `ArticleCategoryFilter` (12 chips synced to `?kategoriya=`) and `CopyLinkButton` (copies canonical URL with toast) |
| `src/features/play-video/` | `VideoCard`: 4:3 `i.ytimg.com` thumb (`next/image`) swapped for `youtube-nocookie.com` iframe on click + close |
| `src/features/start-legal-en-test/` | `useStartLegalEnTest`, `StartLegalEnTestButton` (`POST /attempts { kind: 'legal_en' }` -> `/test/[attemptId]`) |

## Entities (`src/entities/`)

| Path | Purpose |
| --- | --- |
| `src/entities/session/` | `session-api.ts`, `schemas.ts` (`SessionUserSchema`), `use-session.ts`, `logout-state.ts`, `auth-errors.ts`, `guards.tsx` (`RequireAuth`, `RequireAdmin`, `GuestOnly`, `AuthGuardSkeleton`) |
| `src/entities/attempt/` | `attempt-api.ts`, `schemas.ts` (`AttemptView`, `ResultItem`, `NotebookItem`), `query-keys.ts`, `clock.ts` (`computeServerClockOffset`, `computeRemainingSeconds`), `exam-section.ts`, `use-attempt-position-store.ts` (Zustand `sessionStorage` `mhp:attempt-positions`) |
| `src/entities/question/` | `AnswerOption` (idle, selected, correct, wrong, disabled) |
| `src/entities/topic/` | `topic-api.ts`, `schemas.ts`, `use-topics.ts`, `topic-icons.ts`, `TopicCard` |
| `src/entities/user/` | `isPro` (`model/is-pro.ts`), `ProBadge`, `ProSubscriptionTile`, `ProLock` (`offerContent` slot), `CoinBalance`, `RankBadge` |
| `src/entities/shop-item/` | `shop-api.ts` (client + server `shop` tag), `schemas.ts`, `categories.ts` (`SHOP_FILTER_CHIPS`), `query-keys.ts`, `use-shop-items.ts`, `ShopItemCard` |
| `src/entities/lecture/` | `lecture-api.ts` (client + server `lectures` tag), `schemas.ts` (`LectureItemSchema`, `AudioLectureSchema`), `use-lectures.ts`, `LectureBody` |
| `src/entities/course-progress/` | `course-api.ts`, `schemas.ts`, `query-keys.ts` (user-scoped `courseKeys`), `use-course.ts`, `StagePill` |
| `src/entities/certificate/` | `certificate-api.ts`, `schemas.ts`, `query-keys.ts`, `use-certificates.ts`, `certificate-svg.ts` (1200x850 + Geologica), `geologica-fonts.ts`, `CertificateSheet` |
| `src/entities/article/` | `article-api.ts` (client + server `articles`/`article:<slug>` tags), `schemas.ts`, `query-keys.ts`, `use-articles.ts`, `seo.ts`, `category-icons.ts`, `ArticleCard`, `ArticleMeta`, `CategoryBadge` |
| `src/entities/video/` | `video-api.ts` (client + server `videos` tag), `schemas.ts`, `use-videos.ts`, `youtube.ts` (thumb + nocookie embed URLs) |
| `src/entities/cheatsheet/` | `cheatsheet-api.ts` (client + server `cheatsheet` tag), `schemas.ts`, `use-cheatsheet.ts` |
| `src/entities/legal-term/` | `legal-english-api.ts` (client + server `legal-english` tag), `schemas.ts` (`LegalTermSchema`, `CollocationSchema`), `use-legal-english.ts` |
| `src/entities/law/` | `law-api.ts` (client + server `laws`/`consulting` tags), `schemas.ts` (`LawItemSchema`, `ConsultingCaseSchema`), `use-laws.ts`, `use-consulting.ts` |

## Shared (`src/shared/`)

| Path | Purpose |
| --- | --- |
| `src/shared/api/` | `http-client.ts` (`apiFetch`, `ApiError`, credentials include, `Accept-Language`, single refresh on 401, Zod); `server-fetch.ts` (`serverFetch` with `API_INTERNAL_URL`, `revalidate`/`tags`, Zod) |
| `src/shared/config/` | `constants.ts` (incl. `MEDIA_REVALIDATE_SECONDS`, cache tags, speech rates), `contacts.ts`, `routes.ts`, `ranks.ts`, `article-categories.ts`, `csp.ts`, `test-setup.ts` |
| `src/shared/i18n/` | `routing.ts` (`uz` `as-needed`, `ru`, `en`, `localeDetection: false`), `navigation.ts`, `request.ts`, `messages.ts` (key parity + legacy PRO code check in `messages.test.ts`), `messages/{uz,ru,en}.json` |
| `src/shared/lib/` | `cn.ts`, `date.ts`, `i18n-text.ts`, `route-segment.ts`, `seo.ts` (`buildLocalePath`, `buildPublicPageMetadata`, `serializeJsonLd`), `speech.ts` (`createSpeechController`, `splitTextIntoChunks`, `hasVoiceForLang`, `isSpeechSupported`) |
| `src/shared/ui/` | Actions (`button`), Fields (`input`, `text-field`, `password-field`, `text-area-field`, `select`, `select-field`, `checkbox`, `search-input`), Switching (`tabs`, `segmented-control`, `dropdown-menu`, `popover`, `tooltip`, `sheet`), Data (`card`, `badge`, `progress`, `data-table`, `data-table-pagination`, `truncated-text`, `detail-list`, `avatar`, `separator`), Feedback (`toaster`, `dialog`, `alert-dialog`, `confirm-dialog`, `form-error`, `empty-state`, `error-state`, `skeleton`), Brand (`logo`) |

## Public and E2E

| Path | Purpose |
| --- | --- |
| `public/` | `logo.png`, `favicon.ico`, `favicon-48x48.png`, `favicon-192x192.png`, `apple-touch-icon.png` |
| `e2e/` | `shell.spec.ts`, `auth.spec.ts`, `practice.spec.ts`, `exam.spec.ts`, `course.spec.ts`, `pro.spec.ts`, `shop.spec.ts`, `articles.spec.ts`, `media.spec.ts` (video/audio/cheatsheet/legal-english/consulting + uz/ru/en); `spec-map.txt` (path-to-spec map for `scripts/gate.sh`) |
