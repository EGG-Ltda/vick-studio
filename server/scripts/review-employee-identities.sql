-- READ ONLY: no name is inferred from the access login or changed automatically.
-- Review legacy shared person links with the team before correcting any identity.
SELECT e.id AS employee_id,e.person_id,e.display_name,p.name AS person_name,
       e.user_id,u.login AS access_login,
       (SELECT count(*) FROM employees other WHERE other.person_id=e.person_id) AS shared_records
FROM employees e JOIN persons p ON p.id=e.person_id JOIN app_users u ON u.id=e.user_id
WHERE EXISTS(SELECT 1 FROM employees other WHERE other.person_id=e.person_id AND other.id<>e.id)
ORDER BY e.person_id,e.id;
