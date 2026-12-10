# Restore drill

Run on staging before launch and after any schema-heavy change. As postgres:

```bash
latest="$(ls -1 /srv/myhuquqpro/backups/myhuquqpro-*.dump | tail -n 1)"
start=$(date +%s)
createdb myhuquqpro_restore
pg_restore --no-owner --dbname=myhuquqpro_restore "$latest"
for t in users questions articles attempts ledger; do
  printf '%-10s %s %s\n' "$t" \
    "$(psql -Atd myhuquqpro -c "select count(*) from $t")" \
    "$(psql -Atd myhuquqpro_restore -c "select count(*) from $t")"
done
dropdb myhuquqpro_restore
echo "duration: $(( $(date +%s) - start )) s"
```

Pass: both counts match for every table (the source may have grown since the dump; then compare with rows created before the dump time). Off-server copy: download one `.age` file with `rclone`, decrypt with `age -d -i <owner key>`, and restore it the same way.

## Results

| Date | Host | Dump | Duration | Counts match |
| ---- | ---- | ---- | -------- | ------------ |
