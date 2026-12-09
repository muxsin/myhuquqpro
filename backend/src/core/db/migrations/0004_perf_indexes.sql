CREATE INDEX "users_leaderboard_idx" ON "users" USING btree ("xp" DESC,"created_at","id") WHERE "users"."deleted_at" is null and "users"."blocked_at" is null;--> statement-breakpoint
CREATE INDEX "questions_active_bank_type_id_idx" ON "questions" USING btree ("bank","type","id") WHERE "questions"."is_active" = true and "questions"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "questions_active_topic_bank_id_idx" ON "questions" USING btree ("topic_id","bank","id","type") WHERE "questions"."is_active" = true and "questions"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "questions_active_y2_scenario_idx" ON "questions" USING btree ("scenario_set_id","id") WHERE "questions"."bank" = 'cert_y2' and "questions"."is_active" = true and "questions"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "articles_published_order_idx" ON "articles" USING btree ("published_at" DESC,"id" DESC) WHERE "articles"."status" = 'published' and "articles"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "articles_published_category_order_idx" ON "articles" USING btree ("category","published_at" DESC,"id" DESC) WHERE "articles"."status" = 'published' and "articles"."deleted_at" is null;--> statement-breakpoint
CREATE OR REPLACE FUNCTION "public"."mhp_normalize"(input text) RETURNS text
LANGUAGE plpgsql IMMUTABLE PARALLEL SAFE AS $$
BEGIN
  RETURN translate(lower(coalesce(input, '')), U&'\02BB\02BC\2018\2019\0060', U&'\0027\0027\0027\0027\0027');
END;
$$;
