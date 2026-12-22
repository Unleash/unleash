'use strict';

exports.up = function (db, cb) {
    db.runSql(
        `
        CREATE TABLE IF NOT EXISTS client_sdk_usage (
            environment       text        NOT NULL,
            token_projects    text[]      NOT NULL,
            app_name          text        NOT NULL,
            sdk_name          text        NOT NULL,
            sdk_version       text        NOT NULL,
            spec_version      text        NOT NULL,
            edge_spec_version text        NOT NULL,
            last_seen         timestamptz NOT NULL DEFAULT now(),
            PRIMARY KEY (environment, token_projects, app_name, sdk_name, sdk_version, spec_version, edge_spec_version)
        );
        `,
        cb,
    );
};

exports.down = function (db, cb) {
    db.runSql(`DROP TABLE IF EXISTS client_sdk_usage;`, cb);
};
