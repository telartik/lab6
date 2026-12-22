-- Структура бази даних для MySQL/MariaDB (лабораторна робота №6, бонус 3).
-- На хостингу таблиці створюються автоматично під час першого звернення до сайту,
-- але цей файл можна імпортувати вручну через phpMyAdmin.

CREATE TABLE IF NOT EXISTS survey_responses (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT,
    submitted_at DATETIME NOT NULL,
    respondent_name VARCHAR(100) NOT NULL,
    email VARCHAR(150) NOT NULL,
    legacy_file VARCHAR(120) DEFAULT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uq_legacy_file (legacy_file)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS survey_answers (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT,
    response_id INT UNSIGNED NOT NULL,
    question_key VARCHAR(16) NOT NULL,
    answer_text TEXT NOT NULL,
    PRIMARY KEY (id),
    KEY idx_answers_response (response_id),
    CONSTRAINT fk_answers_response FOREIGN KEY (response_id)
        REFERENCES survey_responses (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS survey_meta (
    meta_key VARCHAR(64) NOT NULL,
    meta_value VARCHAR(255) NOT NULL,
    PRIMARY KEY (meta_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
