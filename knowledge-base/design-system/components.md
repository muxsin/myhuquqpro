# Components

Shared kit in `front/src/shared/ui/`, ported from the owner's reference kit and restyled with our tokens. Check here before building anything.

## Ported from the reference kit

| Group      | Components |
| ---------- | ---------- |
| Actions    | `Button` (default, soft, secondary, accent, destructive, ghost, outline, link; sizes lg 46, default 40, sm 32, icon variants; `loading` keeps width; off = `aria-disabled` + reason tooltip) |
| Fields     | `TextField` (floating label, 48px), `PasswordField`, `TextAreaField`, `Select`, `SelectField`, `Checkbox`, `SearchInput` (debounced 500 ms), `Input` |
| Switching  | `Tabs`, `SegmentedControl`, `DropdownMenu`, `Popover`, `Tooltip`, `Sheet` |
| Data       | `Card`, `Badge` (success, warning, destructive, info, neutral, accent, solid), `Progress`, `DataTable` + `DataTablePagination` (admin), `TruncatedText`, `DetailList`, `Avatar`, `Separator` |
| Feedback   | `Toaster` (sonner), `Dialog`, `AlertDialog`, `ConfirmDialog`, `FormError`, `EmptyState`, `ErrorState`, `Skeleton` |
| Admin shell| `Sidebar`, `Toolbar`, `FilterPanel` |
| Brand      | `Logo` (wordmark "MyHuquq" + green "Pro"; mark for favicon) |

Not ported (no use here): money, quantity, colour, FIFO, import, source and printer components.

## Product components

| Component            | Slice                          | Notes |
| -------------------- | ------------------------------ | ----- |
| `SiteHeader`         | `widgets/site-header`          | Logo, nav, language switch (UZ RU EN), sign in or user menu |
| `SiteFooter`         | `widgets/site-footer`          | Links, Telegram support, "Developed by Muxsinjon" link to `/dev` |
| `MobileTabBar`       | `widgets/mobile-tab-bar`       | 4 items: Home, Tests, Articles, Profile; < 768 only |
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
| `DuelInvite`         | `features/create-duel`         | Mode choice (link or live), copy link, share to Telegram |
| `DuelScoreboard`     | `widgets/duel-live`            | Both players, progress, live score |
| `LanguageSwitch`     | `features/language-switch`     | Segmented UZ RU EN |
| `DevFrame`           | `views/dev`                    | Full-screen iframe of `https://www.muxsinjon.uz/dev` with fallback link |

Add shadcn primitives with `npx shadcn@latest add <name>` in `front/`, then restyle them (the `new-component` skill).
