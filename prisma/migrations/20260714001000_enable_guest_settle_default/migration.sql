-- Enable guest settlements by default for existing groups.
-- D1/SQLite does not support ALTER COLUMN SET DEFAULT; new rows use Prisma schema default.
UPDATE "SplitGroup" SET "guestCanSettle" = true WHERE "guestCanSettle" = 0;
