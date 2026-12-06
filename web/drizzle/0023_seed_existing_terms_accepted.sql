-- Pre-accept the new Terms of Service + Privacy Policy on behalf of
-- every GitHub-linked user that already existed before this feature
-- was introduced. Rationale: the terms-gate modal is intended for
-- new sign-ups. Existing signed-in users have been using the site
-- under the prior (less restrictive, email-collecting) policy and
-- would otherwise all get the modal on their next page load, which
-- is more disruptive than informative. If a future change to the
-- policy requires fresh consent, we can NULL this column back out
-- in a later migration.
UPDATE `user_config`
SET `terms_accepted_at` = unixepoch(),
    `updated_at` = unixepoch()
WHERE `terms_accepted_at` IS NULL
  AND EXISTS (
    SELECT 1 FROM `account`
    WHERE `account`.`user_id` = `user_config`.`user_id`
      AND `account`.`provider_id` = 'github'
  );
