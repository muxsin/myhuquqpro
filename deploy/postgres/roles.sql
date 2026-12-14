-- Run as postgres in the target database. Idempotent. ADR 0018.
DO $$
BEGIN
  EXECUTE format('REVOKE ALL ON DATABASE %I FROM PUBLIC', current_database());
  EXECUTE format('GRANT CONNECT ON DATABASE %I TO myhuquqpro', current_database());
  EXECUTE format('GRANT CONNECT ON DATABASE %I TO myhuquqpro_owner', current_database());
END
$$;

REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO myhuquqpro;
GRANT USAGE, CREATE ON SCHEMA public TO myhuquqpro_owner;

ALTER DEFAULT PRIVILEGES FOR ROLE myhuquqpro_owner IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO myhuquqpro;
ALTER DEFAULT PRIVILEGES FOR ROLE myhuquqpro_owner IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO myhuquqpro;

GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO myhuquqpro;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO myhuquqpro;

DO $$
BEGIN
  IF to_regclass('public.audit_log') IS NOT NULL THEN
    REVOKE UPDATE, DELETE, TRUNCATE ON public.audit_log FROM myhuquqpro;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'drizzle') THEN
    REVOKE ALL ON SCHEMA drizzle FROM myhuquqpro;
  END IF;
END
$$;
