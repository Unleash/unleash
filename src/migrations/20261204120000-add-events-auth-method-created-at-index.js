exports.up = function (db, cb) {
    db.runSql(
        `
        CREATE INDEX IF NOT EXISTS events_auth_method_created_at_idx
            ON events (auth_method, created_at DESC)
            WHERE auth_method IS NOT NULL;
        `,
        cb,
    );
};

exports.down = function (db, cb) {
    db.runSql(
        `
        DROP INDEX IF EXISTS events_auth_method_created_at_idx;
        `,
        cb,
    );
};
