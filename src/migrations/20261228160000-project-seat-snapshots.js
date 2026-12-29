exports.up = function (db, cb) {
    db.runSql(
        `CREATE TABLE project_seat_snapshots (
            snapshot_date DATE NOT NULL,
            project_id TEXT NOT NULL,
            regular_users INTEGER NOT NULL,
            read_only_users INTEGER NOT NULL,
            contributors INTEGER NOT NULL,
            captured_at TIMESTAMPTZ NOT NULL DEFAULT now(),
            PRIMARY KEY (snapshot_date, project_id)
        )`,
        cb,
    );
};

exports.down = function (db, cb) {
    db.runSql('DROP TABLE project_seat_snapshots', cb);
};
