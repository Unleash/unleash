exports.up = function (db, cb) {
    db.runSql(
        `
        CREATE TABLE IF NOT EXISTS consumption_daily_totals (
            day            date             NOT NULL,
            attribution_id integer          NOT NULL REFERENCES consumption_attributions (id),
            origin         text             NOT NULL,
            endpoint       smallint         NOT NULL,
            requests       bigint           NOT NULL,
            connections    double precision NOT NULL,
            PRIMARY KEY (day, attribution_id, origin, endpoint)
        ) WITH (fillfactor = 70);

        COMMENT ON COLUMN consumption_daily_totals.day IS 'UTC day the report''s period started on.';
        COMMENT ON COLUMN consumption_daily_totals.endpoint IS 'Same ids as consumption_reports.endpoint.';
        COMMENT ON COLUMN consumption_daily_totals.connections IS
            'Requests times their polling interval''s weight, fixed when the report is rolled up; 0 for frontend and streaming.';

        CREATE INDEX IF NOT EXISTS consumption_reports_not_rolled_up_idx
            ON consumption_reports (received_at)
            WHERE rolled_up_at IS NULL;
        `,
        cb,
    );
};

exports.down = function (db, cb) {
    db.runSql(
        `
        DROP INDEX IF EXISTS consumption_reports_not_rolled_up_idx;
        DROP TABLE IF EXISTS consumption_daily_totals;
        `,
        cb,
    );
};
