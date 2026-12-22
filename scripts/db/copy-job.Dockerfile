# The one-off Phase 0 copy job; see copy-job.sh. Built from the repository root.
FROM postgres:18
COPY scripts/db/copy-job.sh scripts/db/copy-from-supabase.sh scripts/db/copy-own-materials.sh db/migrations/0001_app_baseline.sql /job/
ENTRYPOINT ["bash", "/job/copy-job.sh"]
CMD []
