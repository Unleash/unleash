exports.up = function (db, cb) {
    db.runSql(
        `
        ALTER TABLE events
            ADD COLUMN IF NOT EXISTS auth_method TEXT,
            ADD COLUMN IF NOT EXISTS auth_token_id TEXT;
        `,
        cb,
    );
};

exports.down = function (db, cb) {
    db.runSql(
        `
        ALTER TABLE events
            DROP COLUMN IF EXISTS auth_token_id,
            DROP COLUMN IF EXISTS auth_method;
        `,
        cb,
    );
};
