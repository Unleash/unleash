exports.up = function (db, cb) {
    db.runSql(
        `
        CREATE INDEX IF NOT EXISTS user_settings_expires_at_idx
            ON user_settings (expires_at)
            WHERE expires_at IS NOT NULL;
        `,
        cb,
    );
};

exports.down = function (db, cb) {
    db.runSql(
        `
        DROP INDEX IF EXISTS user_settings_expires_at_idx;
        `,
        cb,
    );
};
