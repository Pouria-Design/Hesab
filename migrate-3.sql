-- یک بار در Console دیتابیس hesab-db اجرا شود (بعد از migrate-2)
ALTER TABLE categories ADD COLUMN parent TEXT NOT NULL DEFAULT '';
