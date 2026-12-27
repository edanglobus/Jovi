-- History reads the changes of every business newest first, by page (B681).
set local lock_timeout = '5s';

create index if not exists admin_changes_newest on billing.admin_changes (changed_at desc, id desc);
