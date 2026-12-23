# Components

Shared kit in `front/src/shared/ui/`, ported from the owner's reference kit and restyled with our tokens. Check here before building anything.

## Ported from the reference kit

| Group      | Components |
| ---------- | ---------- |
| Actions    | `Button` (default, soft, secondary, accent, destructive, ghost, outline, link; sizes lg 46, default 40, sm 32, icon variants; `loading` keeps width; off = `aria-disabled` + reason tooltip) |
| Fields     | `TextField` (floating label, 48px), `PasswordField`, `TextAreaField`, `Select`, `SelectField`, `DeferredSelect` (same look as `Select`, loads it on first use; for public pages with a script budget), `Checkbox`, `SearchInput` (debounced 500 ms), `Input` |
| Switching  | `Tabs`, `LocaleTabs` (one panel per locale for uz/ru/en form fields), `SegmentedControl`, `DropdownMenu`, `Popover`, `Tooltip`, `Sheet` (`size="wide"` for admin edit forms), `MoveButtons` (up/down icon pair for ordered lists; caller supplies both `aria-label`s) |
| Data       | `Card` (`CardTitle` `as` sets the heading level), `Badge` (success, warning, destructive, info, neutral, accent, solid), `Progress`, `DataTable` + `DataTablePagination` (admin), `TruncatedText`, `DetailList`, `Avatar`, `Separator` |
| Feedback   | `Toaster` (sonner), `Dialog` (`DialogFooter sticky` keeps actions in view when the content scrolls), `AlertDialog`, `ConfirmDialog`, `FormError`, `EmptyState`, `ErrorState`, `Skeleton` |
| Admin shell| `Sidebar`, `Toolbar`, `FilterPanel` |
| Brand      | `Logo` (wordmark "MyHuquq" + green "Pro"; mark for favicon) |

Not ported (no use here): money, quantity, colour, FIFO, import, source and printer components.

## Product components

| Component            | Slice                          | Notes |
| -------------------- | ------------------------------ | ----- |
| `SiteHeader`         | `widgets/site-header`          | Logo, nav, language switch (UZ RU EN), sign in or user menu |
| `SiteFooter`         | `widgets/site-footer`          | Links, Telegram support, "Developed by Muxsinjon" link to `/dev` |
| `MobileTabBar`       | `widgets/mobile-tab-bar`       | 5 items: Home, Tests, Articles, Shop, Profile; < 768 only |
| `HomeTestEntry`      | `widgets/home-test-entry`      | Home hero: level check and exam buttons, `GradeScale` (grade, DTM points) |
| `ShopPicks`          | `widgets/shop-picks`           | Up to 3 or 4 `ShopItemCard` materials + shop link; hidden when empty |
| `ResultNextSteps`    | `widgets/result-next-steps`    | Weak topics with score badge, topic test and article buttons |
| `HomeArticles`       | `widgets/home-articles`        | 3 latest `ArticleCard` + `ArticleServiceCard` |
| `ArticleServiceCard` | `entities/article`             | Paid article service with price and Telegram; `tile` (home) or `banner` (`/maqolalar`) |
| `TopicCard`          | `entities/topic`               | Icon chip, title, question count, progress bar, PRO lock badge |
| `QuestionCard`       | `widgets/question-card`        | Topic badge, counter, question, options A–D, explanation; states below |
| `AnswerOption`       | `entities/question`            | idle, hover, selected, correct (green + check), wrong (red + x), disabled |
| `ExamBar`            | `widgets/exam-bar`             | Timer badge (warning under 5 min), question map, finish button |
| `QuestionMap`        | `widgets/exam-bar`             | 28px squares: current solid, answered soft, flagged dashed, empty grey |
| `ResultSummary`      | `widgets/result-summary`       | Score ring, correct/total, grade, XP/coins earned, review and retry |
| `LeaderboardList`    | `widgets/leaderboard`          | Rank, avatar initials, name, score; current user row highlighted |
| `ArticleCard`         | `entities/article`             | Category icon tile, `CategoryBadge`, reading time, title, 3-line summary, `ArticleMeta` |
| `ArticleMeta`         | `entities/article`             | Author, `DD.MM.YYYY` date, optional reading time (`tabular-nums`) |
| `CategoryBadge`       | `entities/article`             | Info `Badge` with localized category label |
| `ArticleCategoryFilter`| `features/filter-articles`    | 12 pill buttons (`all` + 11 categories) synced to `?kategoriya=` |
| `CopyLinkButton`      | `features/copy-link`           | Copies canonical URL to clipboard with 2 s check state + toast |
| `ArticleBody`         | `widgets/article-body`         | `.article-prose` sanitized HTML renderer (sole `dangerouslySetInnerHTML` site) |
| `RelatedArticles`     | `widgets/related-articles`     | Up to 3 same-category `ArticleCard` items |
| `ProBadge`           | `entities/user`                | Accent "PRO" or neutral "Bepul" pill in header and PRO page |
| `ProSubscriptionTile`| `entities/user`                | Profile subscription card ("PRO faol · DD.MM.YYYY gacha" / "Bepul") linking to `/pro` |
| `ProOffer`           | `features/redeem-pro-code`     | Benefits list, code field, activate (accent), Telegram contact line |
| `BuyProWithCoinsCard`| `features/buy-pro-with-coins`  | Coin balance, 5 000 coin / 30-day PRO `ConfirmDialog` or disabled reason |
| `ProLock`            | `entities/user`                | Lock badge + short reason; opens `ProOffer` via `offerContent` slot |
| `ShopItemCard`       | `entities/shop-item`           | Category badge, price in so'm (`tabular-nums`), title, 3-line description, order button |
| `OrderDialog`        | `features/order-shop-item`     | Contacts + card details modal; confirm opens Telegram and copies order text |
| `CoinBalance`        | `entities/user`                | Number with coin icon, tabular digits |
| `DuelInvite`         | `features/create-duel`         | Link-mode duel creation card (25 questions, 7 d TTL, guest sign-in or create) |
| `ShareDuelBox`       | `features/share-duel`          | Read-only duel URL input, copy link button (2 s check + toast), Telegram share link |
| `JoinDuelButton`     | `features/join-duel`           | FormError + accept challenge button (`POST /duels/:slug/join`) |
| `DuelStatusBadge`    | `entities/duel`                | `Badge` mapping `waiting`/`in_progress`/`finished`/`expired`/`abandoned` |
| `DuelResult`         | `widgets/duel-result`          | Outcome header + 2-column seat comparison cards (`tabular-nums` score + `mm:ss`, `(Siz)` tag) |
| `MyDuelsList`        | `widgets/my-duels`             | Paginated duel history card (`10/page`) with opponent, status/result badges, continue/view action |
| `DuelScoreboard`     | `widgets/duel-live`            | Both players, progress, live score |
| `LanguageSwitch`     | `features/language-switch`     | Segmented UZ RU EN |
| `DevFrame`           | `views/dev`                    | Full-screen iframe of `https://www.muxsinjon.uz/dev` with fallback link |
| `VideoCard`          | `features/play-video`          | 4:3 `i.ytimg.com` thumbnail via `next/image` → `youtube-nocookie.com` iframe on click, topic badge, close button |
| `VideoGrid`          | `widgets/video-grid`           | "Barchasi" + 12 topic filter chips, single active `VideoCard`, empty link to `/testlar` |
| `AudioPlayer`        | `widgets/audio-player`         | Status badge (`idle`/`playing`/`paused`/`ended`/`stopped`), `0.9x`–`1.4x` `SegmentedControl`, pause/resume/stop, uz-voice note |
| `LegalFlashcards`    | `widgets/legal-flashcards`     | Flip card (click/Enter/Space), wrapping prev/next, `n / total` counter, `en-US` `0.92x` pronunciation button |
| `LegalGlossary`      | `widgets/legal-glossary`       | Debounced search (`en`, `uz`, `category`), `#<term-id>` anchors, per-term `en-US` speaker button |

Add shadcn primitives with `npx shadcn@latest add <name>` in `front/`, then restyle them (the `new-component` skill).
