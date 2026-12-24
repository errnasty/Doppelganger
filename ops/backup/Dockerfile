# The nightly copy of the database; see backup.sh. Built from the repository
# root. Its Postgres has to be the live one's version or newer.
FROM pgvector/pgvector:pg18
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl && rm -rf /var/lib/apt/lists/*
COPY ops/backup/backup.sh /job/backup.sh
USER postgres
ENTRYPOINT ["bash", "/job/backup.sh"]
CMD []
