CREATE EXTENSION IF NOT EXISTS "pg_trgm";--> statement-breakpoint
CREATE FUNCTION "public"."mhp_normalize"(input text) RETURNS text
LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $$
  SELECT translate(lower(coalesce(input, '')), U&'\02BB\02BC\2018\2019\0060', U&'\0027\0027\0027\0027\0027');
$$;--> statement-breakpoint
CREATE INDEX "questions_search_trgm_idx" ON "public"."questions"
USING gin ("public"."mhp_normalize"(
  coalesce("text"->>'uz', '') || ' ' || coalesce("text"->>'ru', '') || ' ' || coalesce("text"->>'en', '')
) gin_trgm_ops)
WHERE "bank" = 'practice' AND "is_active" = true AND "deleted_at" IS NULL;--> statement-breakpoint
CREATE INDEX "cheatsheet_items_search_trgm_idx" ON "public"."cheatsheet_items"
USING gin ("public"."mhp_normalize"(
  coalesce("topic"->>'uz', '') || ' ' || coalesce("topic"->>'ru', '') || ' ' || coalesce("topic"->>'en', '') || ' ' ||
  coalesce("metric"->>'uz', '') || ' ' || coalesce("metric"->>'ru', '') || ' ' || coalesce("metric"->>'en', '') || ' ' ||
  coalesce("rule"->>'uz', '') || ' ' || coalesce("rule"->>'ru', '') || ' ' || coalesce("rule"->>'en', '')
) gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "laws_search_trgm_idx" ON "public"."laws"
USING gin ("public"."mhp_normalize"(
  coalesce("number", '') || ' ' ||
  coalesce("title"->>'uz', '') || ' ' || coalesce("title"->>'ru', '') || ' ' || coalesce("title"->>'en', '')
) gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "articles_search_trgm_idx" ON "public"."articles"
USING gin ("public"."mhp_normalize"(
  coalesce("title"->>'uz', '') || ' ' || coalesce("title"->>'ru', '') || ' ' || coalesce("title"->>'en', '') || ' ' ||
  coalesce("summary"->>'uz', '') || ' ' || coalesce("summary"->>'ru', '') || ' ' || coalesce("summary"->>'en', '') || ' ' ||
  coalesce("body"->>'uz', '') || ' ' || coalesce("body"->>'ru', '') || ' ' || coalesce("body"->>'en', '')
) gin_trgm_ops)
WHERE "status" = 'published' AND "deleted_at" IS NULL;--> statement-breakpoint
CREATE INDEX "legal_terms_search_trgm_idx" ON "public"."legal_terms"
USING gin ("public"."mhp_normalize"(
  coalesce("en", '') || ' ' ||
  coalesce("translation"->>'uz', '') || ' ' || coalesce("translation"->>'ru', '') || ' ' || coalesce("translation"->>'en', '') || ' ' ||
  coalesce("category", '')
) gin_trgm_ops);
