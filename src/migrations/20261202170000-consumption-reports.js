'use strict';

exports.up = function (db, cb) {
    db.runSql(
        `
        CREATE TABLE IF NOT EXISTS consumption_attributions (
            id          integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
            token_type  text,
            environment text,
            projects    text[] NOT NULL,
            application text,
            CONSTRAINT consumption_attributions_uniq
                UNIQUE NULLS NOT DISTINCT (token_type, environment, projects, application)
        );

        COMMENT ON TABLE consumption_attributions IS
            'What a token''s usage is attributed to. Never holds a token secret or selector, and never references the token tables, so deleting a token keeps its usage.';
        COMMENT ON COLUMN consumption_attributions.projects IS
            'Sorted project ids; {*} for a wildcard token; {} for unattributed usage, from keys that resolve to no token.';

        CREATE TABLE IF NOT EXISTS consumption_reports (
            collector_id   text        NOT NULL,
            seq            bigint      NOT NULL,
            received_at    timestamptz NOT NULL DEFAULT now(),
            period_start   timestamptz NOT NULL,
            period_end     timestamptz NOT NULL,
            origin         text        NOT NULL,
            attribution_id integer[]   NOT NULL,
            endpoint       smallint[]  NOT NULL,
            interval_ms    integer[]   NOT NULL,
            requests       bigint[]    NOT NULL,
            rolled_up_at   timestamptz,
            PRIMARY KEY (collector_id, seq)
        );

        COMMENT ON COLUMN consumption_reports.collector_id IS 'The edgeId of the collector that sealed the report.';
        COMMENT ON COLUMN consumption_reports.attribution_id IS 'consumption_attributions.id per entry.';
        COMMENT ON COLUMN consumption_reports.endpoint IS '0 unknown, 1 features, 2 metrics, 3 frontend, 4 streaming connections, 5 streaming events.';
        COMMENT ON COLUMN consumption_reports.interval_ms IS 'Interval bucket start in ms; 0 for the default interval and for counters without one; -1 unknown.';
        `,
        cb,
    );
};

exports.down = function (db, cb) {
    db.runSql(
        `
        DROP TABLE IF EXISTS consumption_reports;
        DROP TABLE IF EXISTS consumption_attributions;
        `,
        cb,
    );
};
