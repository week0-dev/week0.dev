-- Replace any stored GitHub email with a synthetic placeholder keyed on
-- the GitHub account id. Going forward the better-auth github provider
-- never asks for the `user:email` scope and `mapProfileToUser` synthesizes
-- the same value on sign-in, so this migration brings existing rows in
-- line with the new policy of not storing GitHub emails.
UPDATE `user`
SET
  `email` = 'github-' || (
    SELECT `account_id`
    FROM `account`
    WHERE `account`.`user_id` = `user`.`id`
      AND `account`.`provider_id` = 'github'
    ORDER BY `created_at` ASC
    LIMIT 1
  ) || '@noreply.learnrobotics.dev',
  `email_verified` = 0
WHERE EXISTS (
  SELECT 1
  FROM `account`
  WHERE `account`.`user_id` = `user`.`id`
    AND `account`.`provider_id` = 'github'
);
