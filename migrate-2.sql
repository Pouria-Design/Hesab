-- یک بار در Console دیتابیس hesab-db اجرا شود
CREATE TABLE IF NOT EXISTS categories (name TEXT PRIMARY KEY);
INSERT OR IGNORE INTO categories (name) VALUES ('خوراک'), ('حمل‌ونقل'), ('قبض'), ('خرید'), ('سلامت'), ('سایر');
-- حذف قانون‌های تکراری (همان کلیدواژه و همان دسته)
DELETE FROM rules WHERE id NOT IN (SELECT MIN(id) FROM rules GROUP BY keyword, category);
